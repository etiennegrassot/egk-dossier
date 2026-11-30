/**
 * Accès aux services publics gratuits (sans compte, sans clé) :
 *  - api-adresse.data.gouv.fr : adresse → position GPS et code commune (arrondissement)
 *  - cadastre.data.gouv.fr    : découpage cadastral de la commune (sections)
 *  - app.dvf.etalab.gouv.fr   : ventes réelles DVF par section
 * Seule l'adresse du bien est transmise, jamais de donnée client.
 */
import { bboxOf, distanceToBbox, marketFromSales, MIN_VENTES, RAYON_MAX, RAYONS, salesFromRows, type DvfRow, type MarketResult } from './dvf'

export interface GeoPoint {
  lat: number
  lon: number
  citycode: string
  label: string
  /** 'housenumber' | 'street' | 'municipality'… : précision du point. */
  precision: string
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const r = await fetch(url, { signal })
  if (!r.ok) throw new Error(`Service indisponible (${r.status})`)
  return (await r.json()) as T
}

export async function geocode(adresse: string, codePostal: string, signal?: AbortSignal): Promise<GeoPoint | null> {
  const q = [adresse, codePostal].filter(Boolean).join(' ').trim()
  if (q.length < 3) return null
  const params = new URLSearchParams({ q, limit: '1' })
  if (/^\d{5}$/.test(codePostal)) params.set('postcode', codePostal)
  type Res = { features: { geometry: { coordinates: [number, number] }; properties: { citycode: string; label: string; type: string; score: number } }[] }
  const res = await getJson<Res>(`https://api-adresse.data.gouv.fr/search/?${params}`, signal)
  const f = res.features[0]
  if (!f || f.properties.score < 0.4) return null
  return {
    lon: f.geometry.coordinates[0],
    lat: f.geometry.coordinates[1],
    citycode: f.properties.citycode,
    label: f.properties.label,
    precision: f.properties.type,
  }
}

type SectionsGeo = { features: { id: string; geometry: { coordinates: never } }[] }

async function mutations(citycode: string, section: string, signal?: AbortSignal): Promise<DvfRow[]> {
  const r = await getJson<{ mutations: DvfRow[] }>(`https://app.dvf.etalab.gouv.fr/api/mutations3/${citycode}/${section}`, signal)
  return r.mutations ?? []
}

/** Exécute des tâches avec au plus `n` en parallèle (réseau mobile). */
async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let i = 0
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const k = i++
        out[k] = await fn(items[k] as T)
      }
    }),
  )
  return out
}

export interface MarketLookup {
  point: GeoPoint
  market: MarketResult
}

export async function lookupMarket(
  adresse: string,
  codePostal: string,
  surface: number | null,
  onStep?: (s: string) => void,
  signal?: AbortSignal,
): Promise<MarketLookup> {
  onStep?.('Localisation de l’adresse…')
  const point = await geocode(adresse, codePostal, signal)
  if (!point) throw new Error('Adresse introuvable. Renseignez l’adresse (ou au moins le code postal) du bien.')
  onStep?.('Recherche des ventes autour du bien…')
  const geo = await getJson<SectionsGeo>(`https://cadastre.data.gouv.fr/bundler/cadastre-etalab/communes/${point.citycode}/geojson/sections`, signal)
  const all = geo.features.map((f) => ({ id: f.id.slice(5), d: distanceToBbox(point.lat, point.lon, bboxOf(f.geometry.coordinates)) }))
  if (!all.some((s) => s.d <= RAYON_MAX)) throw new Error('Aucune donnée cadastrale pour cette adresse.')

  // On élargit le cercle seulement si nécessaire : moins de requêtes sur réseau mobile.
  const fetched = new Set<string>()
  const rows: DvfRow[] = []
  let failed = 0
  for (const r of RAYONS) {
    const todo = all.filter((s) => s.d <= r && !fetched.has(s.id)).map((s) => s.id)
    let done = 0
    const lists = await pool(todo, 3, async (s) => {
      const res = await withRetry(() => mutations(point.citycode, s, signal)).catch(() => {
        failed++
        return [] as DvfRow[]
      })
      onStep?.(`Lecture des ventes à moins de ${r} m… ${++done}/${todo.length}`)
      return res
    })
    todo.forEach((s) => fetched.add(s))
    rows.push(...lists.flat())
    const recent = marketFromSales(salesFromRows(rows, point), surface)
    if (recent.tous && recent.rayon_m <= r && recent.tous.n >= MIN_VENTES) break
  }
  const market = marketFromSales(salesFromRows(rows, point), surface)
  if (!market.tous) throw new Error(failed ? 'Le service DVF ne répond pas, réessayez dans un instant.' : 'Aucune vente d’appartement trouvée à proximité.')
  return { point, market }
}

/** Le service DVF limite les requêtes rapprochées : on réessaie après une courte pause. */
async function withRetry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  let last: unknown
  for (let i = 0; i < tries; i++) {
    try {
      return await fn()
    } catch (e) {
      last = e
      if ((e as Error)?.name === 'AbortError') throw e
      await new Promise((r) => setTimeout(r, 500 * (i + 1)))
    }
  }
  throw last
}
