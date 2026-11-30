/** Convertit une saisie « 1 245 275,5 » ou « 7,4 » en nombre ; vide ou invalide → null. */
export function parseNum(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v !== 'string') return null
  const s = v.replace(/[\s  €%]/g, '').replace(',', '.')
  if (s === '') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

/** Affichage d'un nombre dans un champ de saisie (virgule décimale, sans séparateur de milliers). */
export function numToInput(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return ''
  return String(n).replace('.', ',')
}
