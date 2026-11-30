import { describe, expect, it } from 'vitest'
import { fileName, firstName, T } from '../../pdf/i18n'
import { versionChiffres } from '../../pdf/model'
import { waNumber } from './SendSheet'

describe('envoi au client', () => {
  it('numéro WhatsApp international', () => {
    expect(waNumber('+33 6 12 34 56 78')).toBe('33612345678')
    expect(waNumber('06 12 34 56 78')).toBe('33612345678')
    expect(waNumber('00961 3 123 456')).toBe('9613123456')
  })
  it('nom de fichier sans accents ni espaces', () => {
    expect(fileName('fr', 'Roger Françis', new Date('2026-11-30'))).toBe('EGK_Dossier_Roger_Francis_2026-11-30.pdf')
    expect(fileName('en', 'R. Francis', new Date('2026-11-30'))).toBe('EGK_File_R_Francis_2026-11-30.pdf')
    expect(fileName('fr', 'Roger', new Date('2026-11-30'), 'La Muette, avenue Mozart')).toBe('EGK_Fiche_La_Muette_avenue_Mozart_2026-11-30.pdf')
  })
  it('message pré-rédigé FR/EN signé', () => {
    const fr = T.fr.message(firstName('Roger Francis'), 3, 'Etienne Grassot — EGK Consulting')
    expect(fr).toMatch(/^Bonjour Roger,/)
    expect(fr).toContain('des 3 biens')
    expect(T.fr.message('Roger', 1, 'E')).toContain('la fiche du bien')
    expect(fr.endsWith('Etienne Grassot — EGK Consulting')).toBe(true)
    expect(T.en.message('Roger', 1, 'E. G.')).toMatch(/^Dear Roger,[\s\S]*the property we have selected/)
  })
  it('empreinte des chiffres stable et sensible aux changements', () => {
    const b = (cout: number) => ({ id: 'a', r: { cout_total: cout, cible_fai: 800_000 }, dvf_m2: 11_000, loyer_mensuel: null }) as never
    const v1 = versionChiffres({ lang: 'fr', showFees: true, biens: [b(1_000_000)] })
    expect(versionChiffres({ lang: 'fr', showFees: true, biens: [b(1_000_000)] })).toBe(v1)
    expect(versionChiffres({ lang: 'fr', showFees: true, biens: [b(1_000_500)] })).not.toBe(v1)
  })
})
