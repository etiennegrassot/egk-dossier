/**
 * Données du dossier PDF : tout est calculé ici (dans l'application), le PDF ne fait que mettre en page.
 */
import { toCalcSettings } from '../db/repo'
import { photoBlob, type Client, type Consultant, type EgkDb, type FeeStructure, type Mission, type Property, type Settings } from '../db/schema'
import { computeMission } from '../domain/compute'
import { INVEST_DEFAUTS, rendement, type Rendement, type TypeLocation } from '../domain/invest'
import type { CalcResult, Critere } from '../lib/calc'
import { decode } from '../lib/image'
import type { Lang } from '../lib/format'

export interface DossierBien {
  id: string
  intitule: string
  adresse: string
  quartier: string
  code_postal: string
  surface: number
  etage: number | null
  ascenseur: boolean
  dpe: string | null
  charges_mensuelles: number | null
  niveau: Property['niveau']
  renovation_egk: boolean
  note: string
  dvf_m2: number | null
  loyer_mensuel: number | null
  r: CalcResult
  rendement: Rendement | null
  photos: string[]
}

export interface DossierData {
  lang: Lang
  showFees: boolean
  date: Date
  clientNom: string
  budget: number | null
  consultant: Consultant
  missionType: Mission['type']
  comptant: boolean
  typeLocation: TypeLocation | null
  fees: FeeStructure
  hypotheses: { notaire_pct: number; aleas_pct: number }
  reco: { id: string; critere: Critere; perimetre: 'budget' | 'tous' | 'hors_budget' } | null
  biens: DossierBien[]
  logo: string
}

const PHOTO_MAX = 1000
const PHOTO_QUALITY = 0.72

/** Photo réduite pour le PDF (≈ 100 Ko) : garde le dossier sous 5 Mo. */
async function photoForPdf(blob: Blob): Promise<string> {
  const bmp = await decode(blob)
  const scale = Math.min(1, PHOTO_MAX / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * scale)
  c.height = Math.round(bmp.height * scale)
  c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return c.toDataURL('image/jpeg', PHOTO_QUALITY)
}

async function urlToDataUrl(url: string): Promise<string> {
  const blob = await (await fetch(url)).blob()
  return new Promise((res, rej) => {
    const fr = new FileReader()
    fr.onload = () => res(String(fr.result))
    fr.onerror = () => rej(fr.error)
    fr.readAsDataURL(blob)
  })
}

export async function buildDossier(
  db: EgkDb,
  opts: { client: Client; mission: Mission; settings: Settings; propertyIds: string[]; lang: Lang; showFees: boolean; logoUrl: string },
): Promise<DossierData> {
  const { client, mission, settings } = opts
  const props = (await db.properties.where('mission_id').equals(mission.id).sortBy('rang')).filter((p) => opts.propertyIds.includes(p.id))
  const { rows, reco } = computeMission(props, settings, mission, client)
  const tl = mission.type_location ?? 'bail_mobilite'
  const occ = mission.occupation_pct ?? INVEST_DEFAUTS[tl].occupation_pct
  const gest = mission.gestion_pct ?? INVEST_DEFAUTS[tl].gestion_pct

  const biens: DossierBien[] = []
  for (const { property: p, result } of rows) {
    if (!result) continue
    const photos = await db.photos.where('[property_id+ordre]').between([p.id, -Infinity], [p.id, Infinity]).toArray()
    biens.push({
      id: p.id,
      intitule: p.intitule,
      adresse: p.adresse,
      quartier: p.quartier,
      code_postal: p.code_postal,
      surface: p.surface,
      etage: p.etage,
      ascenseur: p.ascenseur,
      dpe: p.dpe,
      charges_mensuelles: p.charges_mensuelles,
      niveau: p.niveau,
      renovation_egk: p.renovation_egk,
      note: p.note_client,
      dvf_m2: p.dvf_m2,
      loyer_mensuel: p.loyer_mensuel,
      r: result,
      // Rendement calculé sur le coût présenté dans le dossier (avec ou sans honoraires).
      rendement: mission.type === 'investissement' ? rendement(opts.showFees ? result.cout_total : result.cout_total - result.honoraires, p.loyer_mensuel, occ, gest) : null,
      photos: await Promise.all(photos.slice(0, 3).map((ph) => photoForPdf(photoBlob(ph)).catch(() => ''))).then((l) => l.filter(Boolean)),
    })
  }

  return {
    lang: opts.lang,
    showFees: opts.showFees,
    date: new Date(),
    clientNom: client.nom,
    budget: client.budget,
    consultant: settings.consultant,
    missionType: mission.type,
    comptant: mission.type === 'investissement' && !!mission.comptant,
    typeLocation: mission.type === 'investissement' ? tl : null,
    fees: mission.honoraires,
    hypotheses: { notaire_pct: toCalcSettings(settings).notaire_pct, aleas_pct: settings.aleas_pct },
    reco: reco && biens.length > 1 ? reco : null,
    biens,
    logo: await urlToDataUrl(opts.logoUrl),
  }
}

/** Empreinte des chiffres envoyés : permet de savoir si le dossier a changé depuis l'envoi. */
export function versionChiffres(d: Pick<DossierData, 'biens' | 'showFees' | 'lang'>): string {
  const payload = JSON.stringify([d.lang, d.showFees, d.biens.map((b) => [b.id, Math.round(b.r.cout_total), Math.round(b.r.cible_fai), b.dvf_m2, b.loyer_mensuel])])
  let h = 0x811c9dc5
  for (let i = 0; i < payload.length; i++) {
    h ^= payload.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}
