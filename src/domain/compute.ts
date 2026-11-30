import { toCalcSettings } from '../db/repo'
import type { Client, FeeStructure, Mission, Property, Settings } from '../db/schema'
import { calcProperty, recommend, type CalcFeeModel, type CalcProperty, type CalcResult } from '../lib/calc'

export function toCalcProperty(p: Pick<Property, 'source' | 'agence_pct' | 'prix' | 'prix_fai' | 'surface' | 'dvf_m2' | 'niveau' | 'cout_specifique' | 'nego_pct'>): CalcProperty {
  return {
    source: p.source,
    agence_pct: p.agence_pct,
    prix: p.prix,
    prix_fai: p.prix_fai,
    surface: p.surface,
    dvf_m2: p.dvf_m2,
    niveau: p.niveau,
    cout_specifique: p.cout_specifique,
    nego_pct: p.nego_pct ?? null,
  }
}

export function toCalcFee(f: FeeStructure): CalcFeeModel {
  return {
    mission_fee: f.mission_fee,
    success_pct: f.success_pct,
    success_floor: f.success_floor,
    nego_bonus_pct: f.nego_bonus_pct,
    vat_mode: f.vat_mode,
  }
}

/** Calcul d'un bien avec les réglages, la structure d'honoraires de sa mission et le budget du client. */
export function computeProperty(
  p: Parameters<typeof toCalcProperty>[0],
  settings: Settings,
  fees: FeeStructure,
  client: Pick<Client, 'budget'> | undefined,
): CalcResult | null {
  if (!(p.surface > 0) || !(p.prix > 0)) return null
  return calcProperty(toCalcProperty(p), toCalcSettings(settings), toCalcFee(fees), client?.budget ?? null)
}

export interface ComputedProperty {
  property: Property
  result: CalcResult | null
}

/** Calcule tous les biens d'une mission (hors biens écartés pour la recommandation). */
export function computeMission(
  properties: Property[],
  settings: Settings,
  mission: Mission,
  client: Client | undefined,
) {
  const rows: ComputedProperty[] = properties.map((property) => ({
    property,
    result: mission.type === 'location' ? null : computeProperty(property, settings, mission.honoraires, client),
  }))
  const candidates = rows
    .filter((r): r is { property: Property; result: CalcResult } => r.result !== null && r.property.statut !== 'ecarte')
    .map((r) => ({ id: r.property.id, result: r.result }))
  const reco = recommend(candidates, settings.critere_reco)
  return { rows, reco }
}

export const CRITERE_LABEL = {
  creation_valeur: 'meilleure création de valeur',
  revient_m2: 'plus faible prix de revient au m²',
} as const

export function recoExplanation(reco: NonNullable<ReturnType<typeof recommend>>): string {
  const crit = `Critère : ${CRITERE_LABEL[reco.critere]}`
  if (reco.perimetre === 'budget') return `${crit}, parmi les biens dans le budget.`
  if (reco.perimetre === 'hors_budget') return `${crit}. Attention : aucun bien n’entre dans le budget.`
  return `${crit}.`
}
