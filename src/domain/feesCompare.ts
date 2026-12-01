import type { Client, FeeStructure, Property, Settings } from '../db/schema'
import type { CalcResult } from '../lib/calc'
import { computeProperty } from './compute'

export interface FeeOption {
  key: string
  /** Libellé court (« A », « Mission »…). */
  code: string
  nom: string
  fees: FeeStructure
}

export interface FeeCell {
  option: FeeOption
  result: CalcResult
  /** Honoraires facturés au client pour ce bien (forfait inclus, TTC si le modèle est TTC). */
  honoraires: number
  /** Écart d'honoraires avec l'option de référence (positif = plus cher pour le client). */
  delta: number
}

export interface FeeRow {
  property: Property
  cells: FeeCell[]
}

/**
 * Compare plusieurs structures d'honoraires sur les biens d'une mission.
 * La première option sert de référence (en pratique : les honoraires actuels de la mission).
 * Les biens sans prix ou sans surface sont ignorés.
 */
export function compareFees(
  properties: Property[],
  settings: Settings,
  options: FeeOption[],
  client: Pick<Client, 'budget'> | undefined,
): FeeRow[] {
  const rows: FeeRow[] = []
  for (const property of properties) {
    const results = options.map((o) => computeProperty(property, settings, o.fees, client))
    if (results.some((r) => r === null)) continue
    const ref = (results[0] as CalcResult).honoraires
    rows.push({
      property,
      cells: options.map((option, i) => {
        const result = results[i] as CalcResult
        return { option, result, honoraires: result.honoraires, delta: result.honoraires - ref }
      }),
    })
  }
  return rows
}

/** Deux structures sont identiques sur tout ce qui entre dans le calcul. */
export function sameFees(a: FeeStructure, b: FeeStructure): boolean {
  return (
    a.mission_fee === b.mission_fee &&
    a.success_pct === b.success_pct &&
    (a.success_floor ?? 0) === (b.success_floor ?? 0) &&
    (a.nego_bonus_pct ?? 0) === (b.nego_bonus_pct ?? 0) &&
    a.vat_mode === b.vat_mode
  )
}
