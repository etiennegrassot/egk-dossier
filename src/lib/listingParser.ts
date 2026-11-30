/**
 * Lecture d'une annonce immobilière collée en texte (copie depuis SeLoger, Leboncoin, site d'agence,
 * ou texte récupéré d'une photo avec « Texte en direct » de l'iPhone).
 * Tout se fait sur le téléphone, sans serveur. Chaque champ trouvé est proposé, jamais imposé.
 */

export interface ParsedListing {
  intitule?: string
  prix?: number
  surface?: number
  pieces?: number
  chambres?: number
  code_postal?: string
  adresse?: string
  etage?: number
  ascenseur?: boolean
  dpe?: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G'
  charges_mensuelles?: number
  /** 0 si « honoraires à la charge du vendeur ». */
  agence_pct?: number
  source?: 'agence' | 'particulier'
  lien_annonce?: string
  /** Éléments utiles repris dans la note (balcon, cave, gardien…). */
  atouts: string[]
}

const NBSP = /[  ]/g

/** « 850 000 », « 850.000 », « 1 245 000,50 » → nombre. */
function toNumber(raw: string): number | null {
  let s = raw.replace(NBSP, ' ').trim()
  // Séparateurs de milliers : espace ou point suivi de 3 chiffres.
  s = s.replace(/[ .](?=\d{3}(\D|$))/g, '').replace(/\s/g, '').replace(',', '.')
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

const NUM = String.raw`\d{1,3}(?:[   .]\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?`

function arrondissementToCp(n: number): string | null {
  return n >= 1 && n <= 20 ? `750${String(n).padStart(2, '0')}` : null
}

const ATOUTS: [RegExp, string][] = [
  [/\bbalcon/i, 'balcon'],
  [/\bterrasse/i, 'terrasse'],
  [/\bcave\b/i, 'cave'],
  [/\bparking|\bbox\b|\bgarage/i, 'parking'],
  [/\bgardien|\bconcierge/i, 'gardien'],
  [/\bhaussmannien/i, 'haussmannien'],
  [/\bparquet/i, 'parquet'],
  [/\bmoulures?/i, 'moulures'],
  [/\bchemin[ée]es?/i, 'cheminée'],
  [/\bplein sud|\bexposition sud|\bexposé sud/i, 'exposé sud'],
  [/\bsans vis[- ]à[- ]vis/i, 'sans vis-à-vis'],
  [/\bvue (?:sur )?(?:la )?tour eiffel/i, 'vue tour Eiffel'],
  [/\bdernier étage/i, 'dernier étage'],
  [/\btravaux à prévoir|\bà rénover|\bà rafraîchir/i, 'travaux à prévoir'],
]

export function parseListing(input: string): ParsedListing {
  const text = input.replace(NBSP, ' ').replace(/\r/g, '')
  const lower = text.toLowerCase()
  const out: ParsedListing = { atouts: [] }

  // Lien de l'annonce
  const url = text.match(/https?:\/\/[^\s<>"]+/)
  if (url) out.lien_annonce = url[0].replace(/[).,;]+$/, '')

  // Surface : on privilégie « surface / habitable / Carrez », sinon le premier « xx m² » hors prix au m².
  const surfRe = new RegExp(String.raw`(${NUM})\s*m(?:²|2|\b)`, 'gi')
  const surfaces: { v: number; score: number }[] = []
  for (const m of text.matchAll(surfRe)) {
    const before = text.slice(Math.max(0, (m.index ?? 0) - 30), m.index).toLowerCase()
    if (/€\s*\/?\s*$|€ par $|prix au $/.test(before)) continue
    if (/€\s*\/\s*m/i.test(text.slice(m.index ?? 0, (m.index ?? 0) + m[0].length + 2))) continue
    const v = toNumber(m[1] ?? '')
    if (v === null || v < 9 || v > 2000) continue
    const score = /habitable|carrez|surface/.test(before) ? 2 : /balcon|terrasse|cave|jardin|séjour|chambre|cuisine/.test(before) ? -1 : 1
    surfaces.push({ v, score })
  }
  surfaces.sort((a, b) => b.score - a.score)
  if (surfaces[0] && surfaces[0].score >= 0) out.surface = surfaces[0].v

  // Prix : montants en euros plausibles, hors charges / taxe / prix au m² / honoraires.
  const priceRe = new RegExp(String.raw`(${NUM})\s*(?:€|euros?\b|eur\b)(?!\s*\/\s*m)`, 'gi')
  const prices: { v: number; score: number }[] = []
  for (const m of text.matchAll(priceRe)) {
    const v = toNumber(m[1] ?? '')
    if (v === null || v < 30_000 || v > 100_000_000) continue
    const ctx = text.slice(Math.max(0, (m.index ?? 0) - 40), m.index).toLowerCase()
    if (/charges|taxe|honoraires|frais|loyer|dont/.test(ctx)) continue
    const score = /prix|vente|€\s*fai|fai/.test(ctx) ? 2 : 1
    prices.push({ v, score })
  }
  prices.sort((a, b) => b.score - a.score || b.v - a.v)
  if (prices[0]) out.prix = prices[0].v

  // Pièces / chambres
  const pieces = lower.match(/(\d{1,2})\s*(?:pièces?|pieces?|p\.)\b/) ?? lower.match(/\bt(\d)\b|\bf(\d)\b/)
  if (pieces) out.pieces = Number(pieces[1] ?? pieces[2])
  const ch = lower.match(/(\d{1,2})\s*chambres?/)
  if (ch) out.chambres = Number(ch[1])

  // Code postal : 5 chiffres d'Île-de-France, sinon « Paris 16e », « 16ème arrondissement ».
  const cp = text.match(/\b(75\d{3}|7[78]\d{3}|9[1-5]\d{3})\b/)
  if (cp?.[1]) out.code_postal = cp[1] === '75116' ? '75116' : cp[1]
  else {
    const arr = lower.match(/paris\s*(\d{1,2})\s*(?:e|ème|eme|er)?\b/) ?? lower.match(/(\d{1,2})\s*(?:e|ème|eme|er)\s*arrondissement/)
    const c = arr ? arrondissementToCp(Number(arr[1])) : null
    if (c) out.code_postal = c
  }

  // Adresse (rue, avenue…)
  const adr = text.match(/\b(\d{1,4}\s*(?:bis|ter)?,?\s+)?((?:rue|avenue|av\.|boulevard|bd|place|quai|square|villa|allée|impasse|chaussée|cours)\s+[A-Za-zÀ-ÿ'’\- ]{2,40})/i)
  if (adr) out.adresse = `${adr[1] ?? ''}${adr[2] ?? ''}`.replace(/\s+/g, ' ').trim().replace(/[\s,.-]+$/, '')

  // Étage
  if (/rez[- ]de[- ]chauss[ée]e|\brdc\b/.test(lower)) out.etage = 0
  else {
    const et = lower.match(/(\d{1,2})\s*(?:e|ème|eme|er|è)\s*étage/) ?? lower.match(/étage\s*:?\s*(\d{1,2})/)
    if (et) out.etage = Number(et[1])
  }

  // Ascenseur
  if (/sans ascenseur|pas d['’]ascenseur|ascenseur\s*:?\s*non/.test(lower)) out.ascenseur = false
  else if (/ascenseur/.test(lower)) out.ascenseur = true

  // DPE
  const dpe =
    text.match(/(?:DPE|classe\s+énergie|classe\s+energie|diagnostic de performance énergétique)\s*:?\s*(?:classe\s*)?([A-G])\b/i) ??
    text.match(/\bénergie\s*:?\s*([A-G])\b/i)
  if (dpe?.[1]) out.dpe = dpe[1].toUpperCase() as ParsedListing['dpe']

  // Charges de copropriété
  const chg = lower.match(new RegExp(String.raw`charges[^\d€]{0,40}(${NUM})\s*(?:€|euros?)\s*(?:\/|par)?\s*(mois|an|année)?`))
  if (chg?.[1]) {
    const v = toNumber(chg[1])
    if (v !== null) out.charges_mensuelles = chg[2] && chg[2] !== 'mois' ? Math.round(v / 12) : v > 3000 ? Math.round(v / 12) : v
  }

  // Vendeur et honoraires
  if (/particulier|de particulier à particulier|sans frais d['’]agence/.test(lower)) {
    out.source = 'particulier'
    out.agence_pct = 0
  } else if (/honoraires?\s+(?:sont\s+)?(?:à la\s+)?charge\s+(?:du\s+)?vendeur|frais d['’]agence (?:à la )?charge (?:du )?vendeur/.test(lower)) {
    out.source = 'agence'
    out.agence_pct = 0
  } else {
    const hon = lower.match(/(?:honoraires?|frais d['’]agence)[^%]{0,80}?(\d{1,2}(?:[.,]\d{1,2})?)\s*%/)
    if (hon?.[1]) {
      out.source = 'agence'
      out.agence_pct = Number(hon[1].replace(',', '.'))
    }
  }

  for (const [re, label] of ATOUTS) if (re.test(text)) out.atouts.push(label)

  // Intitulé : « 3 pièces · 79 m² · Paris 16e » (complété par l'utilisateur au besoin).
  const parts: string[] = []
  if (out.pieces) parts.push(`${out.pieces} pièces`)
  if (out.adresse) parts.push(out.adresse)
  else if (out.code_postal?.startsWith('75')) parts.push(`Paris ${Number(out.code_postal.slice(3))}e`)
  if (parts.length) out.intitule = parts.join(' · ')

  return out
}
