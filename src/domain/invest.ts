/**
 * Investissement locatif meublé : rendement et règles DPE.
 * Fonctions pures. Les hypothèses par défaut sont modifiables dans chaque mission.
 */

export type TypeLocation = 'bail_mobilite' | 'meuble_classique'

export const TYPE_LOCATION_LABEL: Record<TypeLocation, string> = {
  bail_mobilite: 'Bail mobilité',
  meuble_classique: 'Meublé classique',
}

/** Hypothèses de départ (à ajuster dans la mission) : taux d'occupation et frais de gestion. */
export const INVEST_DEFAUTS: Record<TypeLocation, { occupation_pct: number; gestion_pct: number }> = {
  bail_mobilite: { occupation_pct: 90, gestion_pct: 20 },
  meuble_classique: { occupation_pct: 97, gestion_pct: 8 },
}

export interface Rendement {
  loyer_annuel: number
  /** Loyer encaissé sur l'année, après vacance. */
  loyer_encaisse: number
  gestion: number
  /** Revenu annuel net des frais de gestion. */
  revenu_net: number
  brut_pct: number
  net_pct: number
}

/** Rendement sur le coût total (achat, agence, notaire, travaux, honoraires). */
export function rendement(coutTotal: number, loyerMensuel: number | null | undefined, occupationPct: number, gestionPct: number): Rendement | null {
  if (!loyerMensuel || loyerMensuel <= 0 || !(coutTotal > 0)) return null
  const loyer_annuel = loyerMensuel * 12
  const loyer_encaisse = loyer_annuel * (occupationPct / 100)
  const gestion = loyer_encaisse * (gestionPct / 100)
  const revenu_net = loyer_encaisse - gestion
  return {
    loyer_annuel,
    loyer_encaisse,
    gestion,
    revenu_net,
    brut_pct: (loyer_annuel / coutTotal) * 100,
    net_pct: (revenu_net / coutTotal) * 100,
  }
}

/* ------------------------------------------------------------------ */
/* DPE et location (France métropolitaine)                             */
/* ------------------------------------------------------------------ */

/**
 * Calendrier de la loi Climat et Résilience (loi n° 2021-1104), en vigueur au 30/11/2026 :
 * critère de décence énergétique pour toute location de résidence principale, meublée ou non,
 * bail mobilité compris. Un projet de loi (« relance et décentralisation du logement »),
 * adopté par l'Assemblée le 24/11/2026, supprimerait ce calendrier mais n'est pas définitif (CMP).
 */
export const DPE_REGLE_A_JOUR_AU = '30/11/2026'
export const DPE_INTERDICTIONS: Partial<Record<'E' | 'F' | 'G', string>> = {
  G: '2025-01-01',
  F: '2028-01-01',
  E: '2034-01-01',
}

export type DpeStatut = { niveau: 'ok' } | { niveau: 'interdit' | 'echeance'; depuis: string; message: string }

const dateFr = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ')

export function dpeStatut(dpe: string | null | undefined, aujourdhui = new Date().toISOString().slice(0, 10)): DpeStatut {
  const d = DPE_INTERDICTIONS[dpe as 'E' | 'F' | 'G']
  if (!dpe || !d) return { niveau: 'ok' }
  if (aujourdhui >= d) {
    return {
      niveau: 'interdit',
      depuis: d,
      message: `DPE ${dpe} : location interdite en l’état depuis le ${dateFr(d)} (décence énergétique, bail mobilité compris). Un DPE refait depuis 2026 (nouveau calcul) peut améliorer la note ; sinon, travaux à chiffrer.`,
    }
  }
  return {
    niveau: 'echeance',
    depuis: d,
    message: `DPE ${dpe} : location interdite à partir du ${dateFr(d)}, selon le calendrier en vigueur. Un projet de loi en cours pourrait l’assouplir.`,
  }
}
