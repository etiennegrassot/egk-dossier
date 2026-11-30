import type { NiveauTravaux } from '../lib/calc'
import type { Lang } from '../lib/format'
import type { ClientStatut, MissionStatut, MissionType, PropertyStatut } from '../db/schema'
import type { Trigger } from '../lib/defaults'

export const CLIENT_STATUT: Record<ClientStatut, string> = {
  actif: 'Actif',
  en_negociation: 'En négociation',
  gagne: 'Gagné',
  perdu: 'Perdu',
  archive: 'Archivé',
}

export const MISSION_TYPE: Record<MissionType, string> = {
  residence_principale: 'Résidence principale',
  investissement: 'Investissement',
  location: 'Location',
}

export const MISSION_STATUT: Record<MissionStatut, string> = {
  en_cours: 'En cours',
  terminee: 'Terminée',
  abandonnee: 'Abandonnée',
}

export const PROPERTY_STATUT: Record<PropertyStatut, string> = {
  a_visiter: 'À visiter',
  visite: 'Visité',
  offre: 'Offre',
  compromis: 'Compromis',
  acte: 'Acte',
  ecarte: 'Écarté',
}

export const TRIGGER: Record<Trigger, string> = {
  acte: 'À l’acte',
  compromis: 'Au compromis',
  '50_50': '50 % compromis / 50 % acte',
}

export const NIVEAU_LABEL: Record<Lang, Record<NiveauTravaux, string>> = {
  fr: {
    aucun: 'Sans travaux',
    embellissement: 'Embellissement',
    complete: 'Rénovation complète',
    premium: 'Rénovation premium / haussmannien',
  },
  en: {
    aucun: 'No works',
    embellissement: 'Cosmetic refresh',
    complete: 'Full renovation',
    premium: 'Premium / Haussmannian renovation',
  },
}

export const NIVEAU_DESCRIPTION: Record<Lang, Record<NiveauTravaux, string>> = {
  fr: {
    aucun: 'Bien en bon état, aucun travaux à prévoir.',
    embellissement: 'Peintures, sols, rafraîchissement cuisine et salle d’eau, sans reprise des réseaux.',
    complete:
      'Électricité et plomberie aux normes, cuisine et salle de bains neuves, sols, murs et plafonds repris.',
    premium:
      'Redistribution des volumes, prestations haut de gamme, menuiseries et finitions sur mesure, restauration des éléments d’époque.',
  },
  en: {
    aucun: 'Property in good condition, no works required.',
    embellissement: 'Painting, flooring, kitchen and shower room refresh, without rewiring or replumbing.',
    complete:
      'Electrics and plumbing brought up to standard, new kitchen and bathroom, floors, walls and ceilings redone.',
    premium:
      'Reconfigured layout, high-end fittings, bespoke joinery and finishes, restoration of period features.',
  },
}

export const DPE = ['A', 'B', 'C', 'D', 'E', 'F', 'G'] as const
