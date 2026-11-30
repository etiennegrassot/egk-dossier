import { z } from 'zod'

const montant = z.number({ error: 'Montant requis' }).min(0, 'Doit être positif')
const montantOpt = z.number().min(0, 'Doit être positif').nullable()
const pct = (max = 100) => z.number({ error: 'Pourcentage requis' }).min(0, 'Doit être positif').max(max, `${max} % maximum`)

export const clientSchema = z.object({
  nom: z.string().trim().min(1, 'Nom requis'),
  email: z.union([z.literal(''), z.email('E-mail invalide')]),
  telephone: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\+?[0-9 ().-]{6,20}$/.test(v), 'Téléphone invalide (ex. +33 6 12 34 56 78)'),
  langue: z.enum(['fr', 'en']),
  budget: montantOpt,
  apport: montantOpt,
  zones: z.string(),
  surface_min: montantOpt,
  surface_max: montantOpt,
  notes: z.string(),
  statut: z.enum(['actif', 'en_negociation', 'gagne', 'perdu', 'archive']),
})
export type ClientForm = z.infer<typeof clientSchema>

export const feeStructureSchema = z.object({
  nom: z.string().trim().min(1, 'Nom requis'),
  mission_fee: montant,
  success_pct: pct(),
  success_floor: montantOpt,
  nego_bonus_pct: pct().nullable(),
  rental_success_fee: montant,
  trigger: z.enum(['acte', 'compromis', '50_50']),
  vat_mode: z.enum(['HT', 'TTC']),
})
export type FeeStructureForm = z.infer<typeof feeStructureSchema>

export const missionSchema = z.object({
  type: z.enum(['residence_principale', 'investissement', 'location']),
  date_protocole: z.string().nullable(),
  statut: z.enum(['en_cours', 'terminee', 'abandonnee']),
  fee_model_id: z.string().nullable(),
  honoraires: feeStructureSchema,
  comptant: z.boolean().optional(),
  type_location: z.enum(['bail_mobilite', 'meuble_classique']).optional(),
  occupation_pct: z.number().min(0).max(100).optional(),
  gestion_pct: z.number().min(0).max(100).optional(),
})
export type MissionForm = z.infer<typeof missionSchema>

export const propertySchema = z.object({
  intitule: z.string().trim().min(1, 'Intitulé requis'),
  adresse: z.string(),
  code_postal: z.string().refine((v) => v === '' || /^\d{5}$/.test(v), 'Code postal à 5 chiffres'),
  quartier: z.string(),
  surface: z.number({ error: 'Surface requise' }).positive('Surface requise'),
  etage: z.number().int('Nombre entier').nullable(),
  ascenseur: z.boolean(),
  dpe: z.enum(['A', 'B', 'C', 'D', 'E', 'F', 'G']).nullable(),
  charges_mensuelles: montantOpt,
  prix: z.number({ error: 'Prix requis' }).positive('Prix requis'),
  source: z.enum(['agence', 'particulier']),
  agence_pct: pct(20),
  prix_fai: z.boolean(),
  dvf_m2: montantOpt,
  dvf_detail: z.string().nullable().optional(),
  niveau: z.enum(['aucun', 'embellissement', 'complete', 'premium']),
  cout_specifique: montantOpt,
  nego_pct: z.number().min(0).max(50).nullable().optional(),
  renovation_egk: z.boolean(),
  note_client: z.string(),
  // Lien tolérant : « www.seloger.com/… » est accepté, « https:// » est ajouté à l'ouverture.
  lien_annonce: z.string().trim().refine((v) => v === '' || /^(https?:\/\/)?[\w-]+(\.[\w-]+)+\S*$/i.test(v), 'Lien invalide'),
  statut: z.enum(['a_visiter', 'visite', 'offre', 'compromis', 'acte', 'ecarte']),
  selectionne_pour_envoi: z.boolean(),
  loyer_mensuel: montantOpt,
  charges_locatives: montantOpt,
  depot_garantie: montantOpt,
})
export type PropertyForm = z.infer<typeof propertySchema>

/** Le bien de location n'a pas besoin de prix d'achat : on le tolère à 0. */
export const rentalPropertySchema = propertySchema.extend({
  prix: z.number().min(0),
})

export const settingsSchema = z.object({
  notaire_pct: pct(20),
  aleas_pct: pct(),
  decote_travaux_pct: pct(),
  nego_max_pct: pct(),
  nego_defaut_pct: pct(),
  agence_defaut_pct: pct(20),
  grille_embellissement: montant,
  grille_complete: montant,
  grille_premium: montant,
  critere_reco: z.enum(['creation_valeur', 'revient_m2']),
  consultant: z.object({
    nom: z.string().trim().min(1, 'Nom requis'),
    telephone: z.string(),
    email: z.union([z.literal(''), z.email('E-mail invalide')]),
    signature: z.string(),
  }),
})
export type SettingsForm = z.infer<typeof settingsSchema>
