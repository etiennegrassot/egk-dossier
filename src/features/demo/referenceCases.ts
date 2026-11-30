import type { CalcProperty } from '../../lib/calc'

/** Cas de référence anonymisés (cahier des charges §10) — servent aussi d'auto-contrôle dans l'app. */
export const REFERENCE_CASES: { titre: string; p: CalcProperty; attendu: number }[] = [
  { titre: 'La Muette, avenue Mozart', attendu: 1_058_341, p: { source: 'agence', agence_pct: 4, prix: 850_000, prix_fai: true, surface: 79, dvf_m2: 11_000, niveau: 'complete' } },
  { titre: 'Paris 16e, balcon plein sud', attendu: 995_742, p: { source: 'agence', agence_pct: 4, prix: 880_000, prix_fai: true, surface: 77, dvf_m2: 11_000, niveau: 'embellissement' } },
  { titre: 'Ranelagh, boulevard Flandrin', attendu: 1_232_944, p: { source: 'agence', agence_pct: 4, prix: 980_000, prix_fai: true, surface: 93, dvf_m2: 11_500, niveau: 'complete' } },
  { titre: 'Iéna, vue tour Eiffel', attendu: 1_368_058, p: { source: 'agence', agence_pct: 4, prix: 990_000, prix_fai: true, surface: 99, dvf_m2: 13_000, niveau: 'premium' } },
]
