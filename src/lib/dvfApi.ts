/**
 * Accès aux services publics gratuits (sans compte, sans clé) :
 *  - api-adresse.data.gouv.fr : adresse → position GPS et code commune (arrondissement)
 *  - cadastre.data.gouv.fr    : découpage cadastral de la commune (sections)
 *  - app.dvf.etalab.gouv.fr   : ventes réelles DVF par section
 * Seule l'adresse du bien est transmise, jamais de donnée client.
 */
import { bboxOf, distanceToBbox, marketFromSales, RAYON_MAX, salesFromRows, type DvfRow, type MarketResult } from './dvf'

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

async function sectionsNear(p: GeoPoint, radius: number, signal?: AbortSignal): Promise<string[]> {
  const geo = await getJson<SectionsGeo>(`https://cadastre.data.gouv.fr/bundler/cadastre-etalab/communes/${p.citycode}/geojson/sections`, signal)
  return geo.features
    .filter((f) => distanceToBbox(p.lat, p.lon, bboxOf(f.geometry.coordinates)) <= radius)
    .map((f) => f.id.slice(5)) // « 75116000BS » → « 000BS »
}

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
  const maxRadius = RAYON_MAX
  const sections = await sectionsNear(point, maxRadius, signal)
  if (sections.length === 0) throw new Error('Aucune donnée cadastrale pour cette adresse.')
  let done = 0
  const lists = await pool(sections, 4, async (s) => {
    const rows = await mutations(point.citycode, s, signal).catch(() => [] as DvfRow[])
    onStep?.(`Lecture des ventes DVF… ${++done}/${sections.length}`)
    return rows
  })
  const market = marketFromSales(salesFromRows(lists.flat(), point), surface)
  if (!market.tous) throw new Error('Aucune vente d’appartement trouvée à proximité.')
  return { point, market }
}
