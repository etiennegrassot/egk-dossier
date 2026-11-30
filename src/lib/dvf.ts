/**
 * Prix du marché à partir des ventes réelles DVF (Demandes de valeurs foncières, DGFiP / Etalab).
 * Fonctions pures : regroupement des lignes par vente, filtre géographique, statistiques.
 */

/** Ligne brute renvoyée par app.dvf.etalab.gouv.fr (valeurs en texte, « None » / « nan » si vide). */
export interface DvfRow {
  id_mutation: string
  date_mutation: string
  nature_mutation: string
  valeur_fonciere: string
  type_local: string
  surface_reelle_bati: string
  nombre_pieces_principales?: string
  adresse_numero?: string
  adresse_nom_voie?: string
  longitude: string
  latitude: string
}

export interface Sale {
  id: string
  date: string
  prix: number
  surface: number
  pieces: number | null
  prix_m2: number
  adresse: string
  distance_m: number
}

export interface MarketStats {
  n: number
  mediane: number
  q1: number
  q3: number
  depuis: string
  jusqua: string
}

export interface MarketResult {
  rayon_m: number
  tous: MarketStats | null
  /** Ventes de surface comparable (±35 %), si assez nombreuses. */
  comparables: MarketStats | null
  surface_min: number | null
  surface_max: number | null
  ventes: Sale[]
}

const num = (s: string | undefined): number | null => {
  if (s === undefined || s === null || s === '' || s === 'None' || s === 'nan') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

/** Distance en mètres entre deux points GPS. */
export function distanceM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLon = (lon2 - lon1) * rad
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

/**
 * Ne garde que les ventes d'UN appartement (avec éventuellement cave ou parking),
 * pour que le prix au m² ait un sens. Les ventes en bloc, maisons et locaux sont écartées.
 */
export function salesFromRows(rows: DvfRow[], center: { lat: number; lon: number }): Sale[] {
  const byId = new Map<string, DvfRow[]>()
  for (const r of rows) {
    const list = byId.get(r.id_mutation)
    if (list) list.push(r)
    else byId.set(r.id_mutation, [r])
  }
  const sales: Sale[] = []
  for (const [id, lines] of byId) {
    const first = lines[0]
    if (!first || first.nature_mutation !== 'Vente') continue
    const apparts = lines.filter((l) => l.type_local === 'Appartement')
    const autres = lines.filter((l) => l.type_local !== 'Appartement' && l.type_local !== 'Dépendance' && l.type_local !== 'None' && l.type_local !== '')
    if (apparts.length !== 1 || autres.length > 0) continue
    const a = apparts[0] as DvfRow
    const prix = num(a.valeur_fonciere)
    const surface = num(a.surface_reelle_bati)
    const lat = num(a.latitude)
    const lon = num(a.longitude)
    if (!prix || !surface || lat === null || lon === null) continue
    if (surface < 9 || surface > 1000) continue
    const prix_m2 = prix / surface
    // Valeurs aberrantes (erreurs de saisie, cessions symboliques).
    if (prix_m2 < 1000 || prix_m2 > 60000) continue
    sales.push({
      id,
      date: a.date_mutation,
      prix,
      surface,
      pieces: num(a.nombre_pieces_principales),
      prix_m2,
      adresse: [a.adresse_numero, a.adresse_nom_voie].filter((x) => x && x !== 'None').join(' '),
      distance_m: distanceM(center.lat, center.lon, lat, lon),
    })
  }
  return sales
}

function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  const a = sorted[lo] as number
  const b = sorted[hi] as number
  return a + (b - a) * (pos - lo)
}

export function stats(sales: Sale[]): MarketStats | null {
  if (sales.length === 0) return null
  const v = sales.map((s) => s.prix_m2).sort((a, b) => a - b)
  const dates = sales.map((s) => s.date).sort()
  return {
    n: sales.length,
    mediane: quantile(v, 0.5),
    q1: quantile(v, 0.25),
    q3: quantile(v, 0.75),
    depuis: dates[0] as string,
    jusqua: dates[dates.length - 1] as string,
  }
}

/** Date ISO décalée de `months` mois en arrière. */
export function monthsBefore(iso: string, months: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() - months)
  return d.toISOString().slice(0, 10)
}

export const MIN_VENTES = 12
export const RAYONS = [300, 500, 800, 1200] as const
export const RAYON_MAX = 1200

/**
 * Prix du marché : ventes des 24 derniers mois disponibles, dans le plus petit rayon
 * qui réunit au moins MIN_VENTES ventes. Ajoute la médiane des surfaces comparables.
 */
export function marketFromSales(all: Sale[], surface: number | null, months = 24): MarketResult {
  const latest = all.reduce((m, s) => (s.date > m ? s.date : m), '')
  const since = latest ? monthsBefore(latest, months) : ''
  const recent = all.filter((s) => s.date >= since)
  let rayon: number = RAYON_MAX
  for (const r of RAYONS) {
    if (recent.filter((s) => s.distance_m <= r).length >= MIN_VENTES) {
      rayon = r
      break
    }
  }
  const ventes = recent.filter((s) => s.distance_m <= rayon).sort((a, b) => a.distance_m - b.distance_m)
  const smin = surface ? Math.round(surface * 0.65) : null
  const smax = surface ? Math.round(surface * 1.35) : null
  const comp = smin !== null && smax !== null ? ventes.filter((s) => s.surface >= smin && s.surface <= smax) : []
  return {
    rayon_m: rayon,
    tous: stats(ventes),
    comparables: comp.length >= 6 ? stats(comp) : null,
    surface_min: smin,
    surface_max: smax,
    ventes,
  }
}

/** Distance (m, approchée) entre un point et le rectangle englobant d'une géométrie GeoJSON. */
export function distanceToBbox(lat: number, lon: number, bbox: [number, number, number, number]): number {
  const [minLon, minLat, maxLon, maxLat] = bbox
  const cLat = Math.min(Math.max(lat, minLat), maxLat)
  const cLon = Math.min(Math.max(lon, minLon), maxLon)
  return distanceM(lat, lon, cLat, cLon)
}

type Coords = number[] | Coords[]
export function bboxOf(coords: Coords): [number, number, number, number] {
  const b: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity]
  const walk = (c: Coords) => {
    if (typeof c[0] === 'number') {
      const [x, y] = c as number[]
      if (x === undefined || y === undefined) return
      b[0] = Math.min(b[0], x)
      b[1] = Math.min(b[1], y)
      b[2] = Math.max(b[2], x)
      b[3] = Math.max(b[3], y)
    } else (c as Coords[]).forEach(walk)
  }
  walk(coords)
  return b
}
