import Dexie, { type EntityTable } from 'dexie'
import type { NiveauTravaux, Source, VatMode } from '../lib/calc'
import type { Lang } from '../lib/format'
import type { Trigger } from '../lib/defaults'

export interface Consultant {
  nom: string
  telephone: string
  email: string
  signature: string
}

export interface Settings {
  id: 'main'
  notaire_pct: number
  aleas_pct: number
  decote_travaux_pct: number
  nego_max_pct: number
  nego_defaut_pct: number
  agence_defaut_pct: number
  grille_embellissement: number
  grille_complete: number
  grille_premium: number
  consultant: Consultant
  critere_reco: 'creation_valeur' | 'revient_m2'
  derniere_sauvegarde: number | null
  /** Code de verrouillage (empreinte, jamais le code en clair) ; null = désactivé. */
  lock?: { hash: string; salt: string } | null
}

export type ClientStatut = 'actif' | 'en_negociation' | 'gagne' | 'perdu' | 'archive'

export interface Client {
  id: string
  nom: string
  email: string
  telephone: string
  langue: Lang
  budget: number | null
  apport: number | null
  zones: string
  surface_min: number | null
  surface_max: number | null
  notes: string
  statut: ClientStatut
  created_at: number
  updated_at: number
}

export type MissionType = 'residence_principale' | 'investissement' | 'location'
export type MissionStatut = 'en_cours' | 'terminee' | 'abandonnee'

export interface FeeStructure {
  nom: string
  mission_fee: number
  success_pct: number
  success_floor: number | null
  nego_bonus_pct: number | null
  rental_success_fee: number
  trigger: Trigger
  vat_mode: VatMode
}

export interface FeeModel extends FeeStructure {
  id: string
  code: string
}

export interface Mission {
  id: string
  client_id: string
  type: MissionType
  date_protocole: string | null
  /** Copie modifiable du modèle d'honoraires choisi. */
  honoraires: FeeStructure
  fee_model_id: string | null
  statut: MissionStatut
  created_at: number
  /** Investissement locatif uniquement. */
  comptant?: boolean
  type_location?: 'bail_mobilite' | 'meuble_classique'
  occupation_pct?: number
  gestion_pct?: number
}

export type PropertyStatut = 'a_visiter' | 'visite' | 'offre' | 'compromis' | 'acte' | 'ecarte'

export interface Property {
  id: string
  mission_id: string
  intitule: string
  adresse: string
  code_postal: string
  quartier: string
  surface: number
  etage: number | null
  ascenseur: boolean
  dpe: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | null
  charges_mensuelles: number | null
  prix: number
  source: Source
  agence_pct: number
  prix_fai: boolean
  dvf_m2: number | null
  /** Détail de la médiane DVF retenue (source, rayon, période, nombre de ventes). */
  dvf_detail?: string | null
  niveau: NiveauTravaux
  cout_specifique: number | null
  /** Négociation choisie dans le simulateur (% du prix FAI) ; null = règle automatique. */
  nego_pct?: number | null
  renovation_egk: boolean
  note_client: string
  lien_annonce: string
  statut: PropertyStatut
  selectionne_pour_envoi: boolean
  rang: number
  /** Mission location uniquement. */
  loyer_mensuel: number | null
  charges_locatives: number | null
  depot_garantie: number | null
  created_at: number
  updated_at: number
}

export const MAX_PHOTOS = 3

export interface Photo {
  id: string
  property_id: string
  /**
   * Image JPEG stockée en données brutes : Safari refuse parfois de stocker un fichier (Blob)
   * dans la base locale (navigation privée, certaines versions), jamais des données brutes.
   */
  data?: ArrayBuffer
  type?: string
  /** Anciennes photos (avant la correction) : conservées et toujours lisibles. */
  blob?: Blob
  ordre: number
}

/** Image d'une photo, quel que soit son format de stockage. */
export function photoBlob(p: Photo): Blob {
  if (p.data) return new Blob([p.data], { type: p.type || 'image/jpeg' })
  return p.blob ?? new Blob([], { type: 'image/jpeg' })
}

export interface Envoi {
  id: string
  client_id: string
  date: number
  canal: 'partage' | 'whatsapp' | 'email' | 'telechargement'
  property_ids: string[]
  fichier: string
  /** Empreinte des chiffres envoyés (réglages + biens) pour savoir si le dossier a changé depuis. */
  version_chiffres: string
}

export class EgkDb extends Dexie {
  settings!: EntityTable<Settings, 'id'>
  clients!: EntityTable<Client, 'id'>
  missions!: EntityTable<Mission, 'id'>
  fee_models!: EntityTable<FeeModel, 'id'>
  properties!: EntityTable<Property, 'id'>
  photos!: EntityTable<Photo, 'id'>
  envois!: EntityTable<Envoi, 'id'>

  constructor(name = 'egk-dossier-acquisition') {
    super(name)
    this.version(1).stores({
      settings: 'id',
      clients: 'id, nom, statut, updated_at',
      missions: 'id, client_id',
      fee_models: 'id, code',
      properties: 'id, mission_id, rang',
      photos: 'id, property_id, [property_id+ordre]',
      envois: 'id, client_id, date',
    })
  }
}

export const db = new EgkDb()
