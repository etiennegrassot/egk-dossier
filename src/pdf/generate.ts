/**
 * Point d'entrée chargé à la demande (import dynamique) : la bibliothèque PDF n'alourdit pas
 * le premier chargement de l'application.
 */
import { pdf } from '@react-pdf/renderer'
import { createElement } from 'react'
import { DossierDocument } from './DossierDocument'
import type { DossierData } from './model'

export async function renderDossier(d: DossierData): Promise<Blob> {
  return pdf(createElement(DossierDocument, { d }) as never).toBlob()
}
