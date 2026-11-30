/**
 * Moteur de calcul EGK — fonctions pures, sans dépendance.
 * Aucun arrondi ici : les arrondis se font uniquement à l'affichage (voir format.ts).
 */

export type Source = 'agence' | 'particulier'
export type NiveauTravaux = 'aucun' | 'embellissement' | 'complete' | 'premium'
export type VatMode = 'HT' | 'TTC'

export const TVA = 0.2

export interface CalcSettings {
  notaire_pct: number
  aleas_pct: number
  decote_travaux_pct: number
  nego_max_pct: number
  nego_defaut_pct: number
  grille: Record<Exclude<NiveauTravaux, 'aucun'>, number>
}

export interface CalcProperty {
  source: Source
  /** Frais d'agence en % (ignoré si source = particulier). */
  agence_pct: number
  /** Prix affiché. */
  prix: number
  /** true si le prix affiché inclut les frais d'agence (FAI). */
  prix_fai: boolean
  surface: number
  /** Médiane DVF en €/m² ; 0 ou absent = pas de donnée. */
  dvf_m2?: number | null
  niveau: NiveauTravaux
  /** Coût des travaux €/m² spécifique au bien (remplace la grille). */
  cout_specifique?: number | null
  /**
   * Négociation choisie (simulateur), en % du prix affiché FAI. Absent ou null :
   * règle automatique (marché DVF moins décote travaux, ou négociation par défaut, plafonnée).
   */
  nego_pct?: number | null
}

export interface CalcFeeModel {
  mission_fee: number
  success_pct: number
  success_floor?: number | null
  nego_bonus_pct?: number | null
  vat_mode: VatMode
}

export interface CalcResult {
  ag: number
  net_affiche: number
  fai_affiche: number
  cout_m2: number
  travaux: number
  travaux_tot: number
  valeur_marche: number | null
  cible_net: number
  /** true si le plafond de négociation a limité la cible. */
  plafond_nego_atteint: boolean
  /** 'manuel' si la négociation vient du simulateur, 'auto' sinon. */
  nego_mode: 'auto' | 'manuel'
  agence_neg: number
  cible_fai: number
  notaire: number
  gain_nego: number
  gain_nego_pct: number
  /** Honoraires détaillés, HT. */
  mission_fee_ht: number
  success_ht: number
  plancher_applique: boolean
  bonus_ht: number
  honoraires_ht: number
  /** Honoraires retenus dans le coût total (TTC si vat_mode = TTC). */
  honoraires: number
  cout_total: number
  ecart_budget: number | null
  revient_m2: number | null
  creation_valeur_pct: number | null
}

const pos = (n: number | null | undefined): number =>
  typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0

export function coutTravauxM2(p: CalcProperty, s: CalcSettings): number {
  if (p.niveau === 'aucun') return 0
  const specifique = p.cout_specifique
  if (typeof specifique === 'number' && Number.isFinite(specifique) && specifique >= 0) return specifique
  return s.grille[p.niveau]
}

export function calcProperty(
  p: CalcProperty,
  s: CalcSettings,
  fee: CalcFeeModel,
  budget?: number | null,
): CalcResult {
  const ag = p.source === 'agence' ? pos(p.agence_pct) / 100 : 0
  const net_affiche = p.prix_fai ? p.prix / (1 + ag) : p.prix
  const fai_affiche = net_affiche * (1 + ag)

  const cout_m2 = coutTravauxM2(p, s)
  const travaux = p.surface * cout_m2
  const travaux_tot = travaux * (1 + s.aleas_pct / 100)

  const dvf = pos(p.dvf_m2)
  let valeur_marche: number | null = null
  let cible_net: number
  if (dvf > 0) {
    valeur_marche = dvf * p.surface
    cible_net = Math.min(net_affiche, valeur_marche - travaux * (s.decote_travaux_pct / 100))
  } else {
    cible_net = net_affiche * (1 - s.nego_defaut_pct / 100)
  }
  const plancher_nego = net_affiche * (1 - s.nego_max_pct / 100)
  let plafond_nego_atteint = cible_net < plancher_nego
  cible_net = Math.max(cible_net, plancher_nego)

  // Simulateur : la négociation choisie s'applique au prix affiché FAI, sans plafond.
  const manuel = typeof p.nego_pct === 'number' && Number.isFinite(p.nego_pct)
  if (manuel) {
    const x = Math.min(Math.max(p.nego_pct as number, 0), 100) / 100
    cible_net = (fai_affiche * (1 - x)) / (1 + ag)
    plafond_nego_atteint = false
  }

  const agence_neg = cible_net * ag
  const cible_fai = cible_net + agence_neg
  const notaire = cible_net * (s.notaire_pct / 100)
  const gain_nego = fai_affiche - cible_fai
  const gain_nego_pct = fai_affiche > 0 ? (gain_nego / fai_affiche) * 100 : 0

  const success_brut = (fee.success_pct / 100) * cible_net
  const floor = pos(fee.success_floor)
  const success_ht = Math.max(success_brut, floor)
  const plancher_applique = floor > success_brut
  const bonus_ht = (pos(fee.nego_bonus_pct) / 100) * Math.max(gain_nego, 0)
  const mission_fee_ht = pos(fee.mission_fee)
  const honoraires_ht = mission_fee_ht + success_ht + bonus_ht
  const honoraires = fee.vat_mode === 'TTC' ? honoraires_ht * (1 + TVA) : honoraires_ht

  const cout_total = cible_fai + notaire + travaux_tot + honoraires
  const ecart_budget = typeof budget === 'number' && budget > 0 ? budget - cout_total : null
  const revient_m2 = p.surface > 0 ? cout_total / p.surface : null
  const creation_valeur_pct = dvf > 0 && revient_m2 !== null ? ((dvf - revient_m2) / dvf) * 100 : null

  return {
    ag,
    net_affiche,
    fai_affiche,
    cout_m2,
    travaux,
    travaux_tot,
    valeur_marche,
    cible_net,
    plafond_nego_atteint,
    nego_mode: manuel ? 'manuel' : 'auto',
    agence_neg,
    cible_fai,
    notaire,
    gain_nego,
    gain_nego_pct,
    mission_fee_ht,
    success_ht,
    plancher_applique,
    bonus_ht,
    honoraires_ht,
    honoraires,
    cout_total,
    ecart_budget,
    revient_m2,
    creation_valeur_pct,
  }
}

/* ------------------------------------------------------------------ */
/* Recommandation                                                      */
/* ------------------------------------------------------------------ */

export type Critere = 'creation_valeur' | 'revient_m2'

export interface Recommendation<Id> {
  id: Id
  /** Critère réellement utilisé (peut différer du critère demandé si aucune donnée DVF). */
  critere: Critere
  /** 'budget' = choisi parmi les biens dans le budget ; 'tous' = pas de budget ; 'hors_budget' = aucun bien dans le budget. */
  perimetre: 'budget' | 'tous' | 'hors_budget'
}

export function recommend<Id>(
  items: ReadonlyArray<{ id: Id; result: CalcResult }>,
  critere: Critere = 'creation_valeur',
): Recommendation<Id> | null {
  if (items.length === 0) return null

  const avecBudget = items.some((i) => i.result.ecart_budget !== null)
  let perimetre: Recommendation<Id>['perimetre'] = 'tous'
  let pool = items
  if (avecBudget) {
    const dansBudget = items.filter((i) => (i.result.ecart_budget ?? 0) >= 0)
    if (dansBudget.length > 0) {
      pool = dansBudget
      perimetre = 'budget'
    } else {
      perimetre = 'hors_budget'
    }
  }

  let used: Critere = critere
  if (critere === 'creation_valeur') {
    const avecDvf = pool.filter((i) => i.result.creation_valeur_pct !== null)
    if (avecDvf.length > 0) {
      const best = avecDvf.reduce((a, b) =>
        (b.result.creation_valeur_pct as number) > (a.result.creation_valeur_pct as number) ? b : a,
      )
      return { id: best.id, critere: used, perimetre }
    }
    used = 'revient_m2'
  }

  const avecM2 = pool.filter((i) => i.result.revient_m2 !== null)
  if (avecM2.length === 0) return null
  const best = avecM2.reduce((a, b) =>
    (b.result.revient_m2 as number) < (a.result.revient_m2 as number) ? b : a,
  )
  return { id: best.id, critere: used, perimetre }
}

/* ------------------------------------------------------------------ */
/* Prix maximum compatible avec le marché                              */
/* ------------------------------------------------------------------ */

export interface PrixMaxMarche {
  /** Prix net vendeur maximum pour que le coût tout compris ne dépasse pas la valeur de marché. */
  net: number
  /** Même prix, frais d'agence inclus (à comparer au prix affiché). */
  fai: number
  /** Baisse nécessaire par rapport au prix affiché FAI, en % (0 si le prix affiché convient déjà). */
  baisse_pct: number
  /** true si le prix affiché est déjà compatible avec le marché. */
  deja_ok: boolean
}

/**
 * Prix d'achat le plus élevé pour lequel le coût total (achat, agence, notaire, travaux et aléas,
 * honoraires) reste égal à la valeur de marché du bien (médiane DVF × surface).
 * Le coût total croît avec le prix : recherche par dichotomie, au centime près.
 */
export function prixMaxMarche(p: CalcProperty, s: CalcSettings, fee: CalcFeeModel): PrixMaxMarche | null {
  const dvf = pos(p.dvf_m2)
  if (!(dvf > 0) || !(p.surface > 0) || !(p.prix > 0)) return null
  const base = calcProperty(p, s, fee)
  const plafond = dvf * p.surface
  const cost = (net: number) => {
    // On fixe le prix d'achat net : même calcul que calcProperty, sans la règle de négociation.
    const ag = base.ag
    const fai = net * (1 + ag)
    const succ = Math.max((fee.success_pct / 100) * net, pos(fee.success_floor))
    const bonus = (pos(fee.nego_bonus_pct) / 100) * Math.max(base.fai_affiche - fai, 0)
    const hon = (pos(fee.mission_fee) + succ + bonus) * (fee.vat_mode === 'TTC' ? 1 + TVA : 1)
    return fai + net * (s.notaire_pct / 100) + base.travaux_tot + hon
  }
  if (cost(base.net_affiche) <= plafond) {
    return { net: base.net_affiche, fai: base.fai_affiche, baisse_pct: 0, deja_ok: true }
  }
  let lo = 0
  let hi = base.net_affiche
  if (cost(lo) > plafond) return { net: 0, fai: 0, baisse_pct: 100, deja_ok: false }
  for (let i = 0; i < 60 && hi - lo > 0.01; i++) {
    const mid = (lo + hi) / 2
    if (cost(mid) <= plafond) lo = mid
    else hi = mid
  }
  const fai = lo * (1 + base.ag)
  return { net: lo, fai, baisse_pct: ((base.fai_affiche - fai) / base.fai_affiche) * 100, deja_ok: false }
}
