import type { CalcSettings } from '../lib/calc'
import { DEFAULT_AGENCE_PCT, DEFAULT_CALC_SETTINGS, DEFAULT_FEE_MODELS } from '../lib/defaults'
import { MAX_PHOTOS, type EgkDb, type FeeModel, type Photo, type Settings } from './schema'

export const newId = () => crypto.randomUUID()

export function defaultSettings(): Settings {
  const s = DEFAULT_CALC_SETTINGS
  return {
    id: 'main',
    notaire_pct: s.notaire_pct,
    aleas_pct: s.aleas_pct,
    decote_travaux_pct: s.decote_travaux_pct,
    nego_max_pct: s.nego_max_pct,
    nego_defaut_pct: s.nego_defaut_pct,
    agence_defaut_pct: DEFAULT_AGENCE_PCT,
    grille_embellissement: s.grille.embellissement,
    grille_complete: s.grille.complete,
    grille_premium: s.grille.premium,
    consultant: {
      nom: 'Etienne Grassot',
      telephone: '',
      email: '',
      signature: 'Etienne Grassot — EGK Consulting',
    },
    critere_reco: 'creation_valeur',
    derniere_sauvegarde: null,
  }
}

/** Crée les réglages et les 3 modèles d'honoraires au premier lancement. Idempotent. */
export async function ensureDefaults(db: EgkDb): Promise<void> {
  await db.transaction('rw', db.settings, db.fee_models, async () => {
    if (!(await db.settings.get('main'))) await db.settings.put(defaultSettings())
    if ((await db.fee_models.count()) === 0) {
      const models: FeeModel[] = DEFAULT_FEE_MODELS.map((m) => ({
        id: newId(),
        code: m.code,
        nom: m.nom,
        mission_fee: m.mission_fee,
        success_pct: m.success_pct,
        success_floor: m.success_floor ?? null,
        nego_bonus_pct: m.nego_bonus_pct ?? null,
        rental_success_fee: m.rental_success_fee,
        trigger: m.trigger,
        vat_mode: m.vat_mode,
      }))
      await db.fee_models.bulkAdd(models)
    }
  })
}

export function toCalcSettings(s: Settings): CalcSettings {
  return {
    notaire_pct: s.notaire_pct,
    aleas_pct: s.aleas_pct,
    decote_travaux_pct: s.decote_travaux_pct,
    nego_max_pct: s.nego_max_pct,
    nego_defaut_pct: s.nego_defaut_pct,
    grille: {
      embellissement: s.grille_embellissement,
      complete: s.grille_complete,
      premium: s.grille_premium,
    },
  }
}

export class PhotoLimitError extends Error {
  constructor() {
    super(`${MAX_PHOTOS} photos maximum par bien`)
  }
}

/** Ajoute une photo ; refuse au-delà de MAX_PHOTOS (vérifié dans la transaction). */
export async function addPhoto(db: EgkDb, property_id: string, blob: Blob): Promise<Photo> {
  // Lecture du fichier AVANT la transaction (une attente hors base fermerait la transaction).
  const data = await blob.arrayBuffer()
  const type = blob.type || 'image/jpeg'
  return db.transaction('rw', db.photos, async () => {
    const existing = await db.photos.where('property_id').equals(property_id).toArray()
    if (existing.length >= MAX_PHOTOS) throw new PhotoLimitError()
    const photo: Photo = {
      id: newId(),
      property_id,
      data,
      type,
      ordre: existing.reduce((m, p) => Math.max(m, p.ordre + 1), 0),
    }
    await db.photos.add(photo)
    return photo
  })
}

/** Suppression RGPD : client, missions, biens, photos et historique d'envois. */
export async function deleteClientCascade(db: EgkDb, client_id: string): Promise<void> {
  await db.transaction('rw', [db.clients, db.missions, db.properties, db.photos, db.envois], async () => {
    const missionIds = (await db.missions.where('client_id').equals(client_id).primaryKeys()) as string[]
    const propIds = (await db.properties.where('mission_id').anyOf(missionIds).primaryKeys()) as string[]
    await db.photos.where('property_id').anyOf(propIds).delete()
    await db.properties.bulkDelete(propIds)
    await db.missions.bulkDelete(missionIds)
    await db.envois.where('client_id').equals(client_id).delete()
    await db.clients.delete(client_id)
  })
}
