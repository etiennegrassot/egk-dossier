import type { CalcFeeModel, CalcSettings } from './calc'

export const DEFAULT_CALC_SETTINGS: CalcSettings = {
  notaire_pct: 8,
  aleas_pct: 15,
  decote_travaux_pct: 50,
  nego_max_pct: 15,
  nego_defaut_pct: 5,
  grille: { embellissement: 700, complete: 1500, premium: 2500 },
}

export const DEFAULT_AGENCE_PCT = 4

export type Trigger = 'acte' | 'compromis' | '50_50'

export interface FeeModelDefaults extends CalcFeeModel {
  code: string
  nom: string
  rental_success_fee: number
  trigger: Trigger
}

export const DEFAULT_FEE_MODELS: FeeModelDefaults[] = [
  {
    code: 'A',
    nom: 'A — Actuel',
    mission_fee: 3000,
    success_pct: 1.5,
    success_floor: null,
    nego_bonus_pct: null,
    rental_success_fee: 0,
    trigger: 'acte',
    vat_mode: 'HT',
  },
  {
    code: 'B',
    nom: 'B — Recommandé',
    mission_fee: 3000,
    success_pct: 2,
    success_floor: 10000,
    nego_bonus_pct: 10,
    rental_success_fee: 0,
    trigger: 'acte',
    vat_mode: 'HT',
  },
  {
    code: 'C',
    nom: 'C — Marché',
    mission_fee: 0,
    success_pct: 3,
    success_floor: null,
    nego_bonus_pct: null,
    rental_success_fee: 0,
    trigger: 'acte',
    vat_mode: 'HT',
  },
]
