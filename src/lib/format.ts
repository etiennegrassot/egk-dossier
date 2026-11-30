const eur = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const eurEn = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const pct = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const pctEn = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** Espaces insécables fines → espaces insécables simples (rendu homogène, PDF compris). */
const norm = (s: string) => s.replace(/ /g, ' ')

export type Lang = 'fr' | 'en'

export function formatEur(n: number | null | undefined, lang: Lang = 'fr'): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—'
  return norm((lang === 'en' ? eurEn : eur).format(Math.round(n)))
}

export function formatPct(n: number | null | undefined, lang: Lang = 'fr'): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—'
  return lang === 'en' ? `${pctEn.format(n)}%` : norm(`${pct.format(n)} %`)
}
