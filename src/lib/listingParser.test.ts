import { describe, expect, it } from 'vitest'
import { parseListing } from './listingParser'

describe('lecture d’annonce', () => {
  it('annonce d’agence type portail', () => {
    const r = parseListing(`Appartement 4 pièces 79 m²
Paris 16e - La Muette
850 000 €
10 759 €/m²
Avenue Mozart, au 4e étage avec ascenseur, bel appartement de 79 m² Carrez avec balcon de 5 m², cave et gardien.
2 chambres.
DPE : D
Charges de copropriété : 3 600 € / an
Honoraires : 4 % TTC à la charge de l'acquéreur
https://www.seloger.com/annonces/achat/appartement/paris-16eme-75/123456.htm`)
    expect(r.prix).toBe(850000)
    expect(r.surface).toBe(79)
    expect(r.pieces).toBe(4)
    expect(r.chambres).toBe(2)
    expect(r.code_postal).toBe('75016')
    expect(r.etage).toBe(4)
    expect(r.ascenseur).toBe(true)
    expect(r.dpe).toBe('D')
    expect(r.charges_mensuelles).toBe(300)
    expect(r.agence_pct).toBe(4)
    expect(r.source).toBe('agence')
    expect(r.adresse).toMatch(/^Avenue Mozart/)
    expect(r.lien_annonce).toContain('seloger.com')
    expect(r.atouts).toEqual(expect.arrayContaining(['balcon', 'cave', 'gardien']))
  })

  it('particulier, sans ascenseur, code postal explicite', () => {
    const r = parseListing('Particulier vend 3 pièces 62,5 m2, 2ème étage sans ascenseur, 75011. Prix : 640.000 euros. Charges 250 € par mois. Classe énergie E')
    expect(r.prix).toBe(640000)
    expect(r.surface).toBe(62.5)
    expect(r.etage).toBe(2)
    expect(r.ascenseur).toBe(false)
    expect(r.code_postal).toBe('75011')
    expect(r.charges_mensuelles).toBe(250)
    expect(r.dpe).toBe('E')
    expect(r.source).toBe('particulier')
    expect(r.agence_pct).toBe(0)
  })

  it('honoraires à la charge du vendeur → 0 % pour l’acquéreur', () => {
    const r = parseListing('Prix 990 000 € - Honoraires à la charge du vendeur. 99 m², rez-de-chaussée')
    expect(r.agence_pct).toBe(0)
    expect(r.source).toBe('agence')
    expect(r.etage).toBe(0)
  })

  it('ignore le prix au m² et les surfaces annexes', () => {
    const r = parseListing('Terrasse de 12 m². Surface habitable 93 m². 11 500 €/m². Prix 980 000 €')
    expect(r.surface).toBe(93)
    expect(r.prix).toBe(980000)
  })

  it('texte vide : rien d’inventé', () => {
    const r = parseListing('Très bel appartement lumineux')
    expect(r.prix).toBeUndefined()
    expect(r.surface).toBeUndefined()
    expect(r.atouts).toEqual([])
  })
})
