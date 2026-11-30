import type { ClientForm, MissionForm } from '../domain/schemas'
import { newId } from './repo'
import type { Client, EgkDb, FeeModel, FeeStructure, Mission, MissionType, Property, Settings } from './schema'

export function feeFromModel(m: FeeModel): FeeStructure {
  return {
    nom: m.nom,
    mission_fee: m.mission_fee,
    success_pct: m.success_pct,
    success_floor: m.success_floor,
    nego_bonus_pct: m.nego_bonus_pct,
    rental_success_fee: m.rental_success_fee,
    trigger: m.trigger,
    vat_mode: m.vat_mode,
  }
}

export async function createClient(db: EgkDb, data: ClientForm): Promise<string> {
  const now = Date.now()
  const id = newId()
  await db.clients.add({ ...data, id, created_at: now, updated_at: now })
  return id
}

export async function updateClient(db: EgkDb, id: string, data: ClientForm) {
  await db.clients.update(id, { ...data, updated_at: Date.now() })
}

export async function createMission(db: EgkDb, client_id: string, data: MissionForm): Promise<string> {
  const id = newId()
  await db.missions.add({ ...data, id, client_id, created_at: Date.now() })
  await touchClient(db, client_id)
  return id
}

export async function defaultMissionForm(db: EgkDb, type: MissionType = 'residence_principale'): Promise<MissionForm> {
  const models = await db.fee_models.orderBy('code').toArray()
  const m = models[0]
  return {
    type,
    date_protocole: new Date().toISOString().slice(0, 10),
    statut: 'en_cours',
    fee_model_id: m?.id ?? null,
    honoraires: m
      ? feeFromModel(m)
      : { nom: 'Personnalisé', mission_fee: 0, success_pct: 0, success_floor: null, nego_bonus_pct: null, rental_success_fee: 0, trigger: 'acte', vat_mode: 'HT' },
  }
}

async function touchClient(db: EgkDb, client_id: string) {
  await db.clients.update(client_id, { updated_at: Date.now() })
}

export function newProperty(mission_id: string, settings: Settings, rang: number): Property {
  const now = Date.now()
  return {
    id: newId(),
    mission_id,
    intitule: 'Nouveau bien',
    adresse: '',
    code_postal: '',
    quartier: '',
    surface: 0,
    etage: null,
    ascenseur: false,
    dpe: null,
    charges_mensuelles: null,
    prix: 0,
    source: 'agence',
    agence_pct: settings.agence_defaut_pct,
    prix_fai: true,
    dvf_m2: null,
    dvf_detail: null,
    niveau: 'aucun',
    cout_specifique: null,
    nego_pct: null,
    renovation_egk: false,
    note_client: '',
    lien_annonce: '',
    statut: 'a_visiter',
    selectionne_pour_envoi: true,
    rang,
    loyer_mensuel: null,
    charges_locatives: null,
    depot_garantie: null,
    created_at: now,
    updated_at: now,
  }
}

export async function createProperty(db: EgkDb, mission_id: string): Promise<string> {
  const settings = await db.settings.get('main')
  if (!settings) throw new Error('Réglages absents')
  const last = await db.properties.where('mission_id').equals(mission_id).sortBy('rang')
  const rang = (last.at(-1)?.rang ?? -1) + 1
  const p = newProperty(mission_id, settings, rang)
  await db.properties.add(p)
  return p.id
}

export async function deleteProperty(db: EgkDb, id: string) {
  await db.transaction('rw', db.properties, db.photos, async () => {
    await db.photos.where('property_id').equals(id).delete()
    await db.properties.delete(id)
  })
}

export async function deleteMission(db: EgkDb, id: string) {
  await db.transaction('rw', db.missions, db.properties, db.photos, async () => {
    const ids = (await db.properties.where('mission_id').equals(id).primaryKeys()) as string[]
    await db.photos.where('property_id').anyOf(ids).delete()
    await db.properties.bulkDelete(ids)
    await db.missions.delete(id)
  })
}

/** Échange le rang d'un bien avec son voisin (dir = -1 vers le haut, +1 vers le bas). */
export async function moveProperty(db: EgkDb, id: string, dir: -1 | 1) {
  await db.transaction('rw', db.properties, async () => {
    const p = await db.properties.get(id)
    if (!p) return
    const list = await db.properties.where('mission_id').equals(p.mission_id).sortBy('rang')
    const i = list.findIndex((x) => x.id === id)
    const j = i + dir
    const other = list[j]
    if (j < 0 || !other) return
    // Renumérote pour éviter les rangs en double.
    list[i] = other
    list[j] = p
    await Promise.all(list.map((x, k) => db.properties.update(x.id, { rang: k })))
  })
}

/* ------------------------------------------------------------------ */
/* Données de démonstration (anonymisées)                              */
/* ------------------------------------------------------------------ */

export const DEMO_CLIENT_NAME = 'Client Démo'

export async function loadDemoData(db: EgkDb): Promise<string> {
  const settings = await db.settings.get('main')
  const modelA = await db.fee_models.where('code').equals('A').first()
  if (!settings || !modelA) throw new Error('Réglages absents')
  const now = Date.now()
  const client: Client = {
    id: newId(),
    nom: DEMO_CLIENT_NAME,
    email: '',
    telephone: '',
    langue: 'fr',
    budget: null,
    apport: null,
    zones: 'Paris 16e',
    surface_min: 75,
    surface_max: 100,
    notes: 'Données de démonstration : peuvent être supprimées à tout moment.',
    statut: 'actif',
    created_at: now,
    updated_at: now,
  }
  const mission: Mission = {
    id: newId(),
    client_id: client.id,
    type: 'residence_principale',
    date_protocole: new Date().toISOString().slice(0, 10),
    fee_model_id: modelA.id,
    honoraires: feeFromModel(modelA),
    statut: 'en_cours',
    created_at: now,
  }
  const base = (rang: number, p: Partial<Property>): Property => ({
    ...newProperty(mission.id, settings, rang),
    source: 'agence',
    agence_pct: 4,
    prix_fai: true,
    statut: 'visite',
    ...p,
  })
  const props: Property[] = [
    base(0, {
      intitule: 'La Muette, avenue Mozart',
      code_postal: '75016',
      quartier: 'La Muette',
      surface: 79,
      etage: 4,
      ascenseur: true,
      prix: 850_000,
      dvf_m2: 11_000,
      niveau: 'complete',
      note_client: '4e avec ascenseur, gardien, cave, cuisine ouvrable.',
    }),
    base(1, {
      intitule: 'Paris 16e, balcon plein sud',
      code_postal: '75116',
      surface: 77,
      etage: 4,
      ascenseur: true,
      dpe: 'D',
      prix: 880_000,
      dvf_m2: 11_000,
      niveau: 'embellissement',
      note_client: '4e avec ascenseur, balcon sud sur jardins.',
    }),
    base(2, {
      intitule: 'Ranelagh, boulevard Flandrin',
      code_postal: '75016',
      quartier: 'Ranelagh',
      surface: 93,
      dpe: 'D',
      prix: 980_000,
      dvf_m2: 11_500,
      niveau: 'complete',
      note_client: 'Résidence années 1960, balcon 5 m², aucun mur porteur intérieur.',
    }),
    base(3, {
      intitule: 'Iéna, vue tour Eiffel',
      code_postal: '75116',
      quartier: 'Iéna',
      surface: 99,
      etage: 2,
      ascenseur: false,
      dpe: 'E',
      charges_mensuelles: 600,
      prix: 990_000,
      dvf_m2: 13_000,
      niveau: 'premium',
      renovation_egk: true,
      note_client: 'Haussmannien, 2e sans ascenseur.',
    }),
  ]
  await db.transaction('rw', db.clients, db.missions, db.properties, async () => {
    await db.clients.add(client)
    await db.missions.add(mission)
    await db.properties.bulkAdd(props)
  })
  return client.id
}
