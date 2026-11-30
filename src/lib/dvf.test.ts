import { describe, expect, it } from 'vitest'
import { bboxOf, distanceM, distanceToBbox, marketFromSales, monthsBefore, salesFromRows, stats, type DvfRow, type Sale } from './dvf'

const C = { lat: 48.8539, lon: 2.2695 }

const row = (p: Partial<DvfRow>): DvfRow => ({
  id_mutation: 'm1',
  date_mutation: '2026-03-01',
  nature_mutation: 'Vente',
  valeur_fonciere: '850000.0',
  type_local: 'Appartement',
  surface_reelle_bati: '79.0',
  nombre_pieces_principales: '3.0',
  adresse_numero: '12',
  adresse_nom_voie: 'AV MOZART',
  longitude: String(C.lon),
  latitude: String(C.lat),
  ...p,
})

describe('ventes DVF', () => {
  it('garde un appartement vendu avec sa cave, écarte les ventes en bloc et les maisons', () => {
    const sales = salesFromRows(
      [
        row({ id_mutation: 'a' }),
        row({ id_mutation: 'a', type_local: 'Dépendance', surface_reelle_bati: 'nan' }),
        row({ id_mutation: 'b' }),
        row({ id_mutation: 'b', valeur_fonciere: '850000.0' }), // 2 appartements : écartée
        row({ id_mutation: 'c', type_local: 'Maison' }),
        row({ id_mutation: 'd', nature_mutation: 'Echange' }),
        row({ id_mutation: 'e', valeur_fonciere: '1.0' }), // prix symbolique
        row({ id_mutation: 'f', surface_reelle_bati: 'None' }),
      ],
      C,
    )
    expect(sales.map((s) => s.id)).toEqual(['a'])
    expect(sales[0]?.prix_m2).toBeCloseTo(850000 / 79, 6)
    expect(sales[0]?.adresse).toBe('12 AV MOZART')
    expect(sales[0]?.distance_m).toBeLessThan(1)
  })

  it('distance GPS', () => {
    // ~111 m par millième de degré de latitude
    expect(distanceM(48.85, 2.27, 48.851, 2.27)).toBeGreaterThan(105)
    expect(distanceM(48.85, 2.27, 48.851, 2.27)).toBeLessThan(115)
    expect(distanceToBbox(48.85, 2.27, [2.26, 48.84, 2.28, 48.86])).toBe(0)
    expect(bboxOf([[[[2.1, 48.1], [2.3, 48.4]]]] as never)).toEqual([2.1, 48.1, 2.3, 48.4])
  })

  it('médiane et quartiles', () => {
    const s = (p: number): Sale => ({ id: String(p), date: '2026-01-01', prix: p * 50, surface: 50, pieces: 2, prix_m2: p, adresse: '', distance_m: 100 })
    const r = stats([s(10000), s(11000), s(12000), s(13000), s(20000)])
    expect(r?.mediane).toBe(12000)
    expect(r?.q1).toBe(11000)
    expect(r?.q3).toBe(13000)
    expect(stats([])).toBeNull()
  })

  it('rayon adaptatif, 24 derniers mois, surfaces comparables', () => {
    const mk = (i: number, dist: number, date: string, surface = 80): Sale => ({
      id: String(i), date, prix: 11000 * surface, surface, pieces: 3, prix_m2: 11000 + i, adresse: '', distance_m: dist,
    })
    const sales = [
      ...Array.from({ length: 5 }, (_, i) => mk(i, 200, '2026-05-01')),
      ...Array.from({ length: 10 }, (_, i) => mk(10 + i, 450, '2025-09-01', 40)),
      mk(99, 100, '2023-01-01'), // trop ancienne
    ]
    const r = marketFromSales(sales, 80)
    expect(r.rayon_m).toBe(500)
    expect(r.tous?.n).toBe(15)
    expect(r.ventes.every((v) => v.date >= '2024-05-01')).toBe(true)
    expect(r.comparables).toBeNull() // seulement 5 ventes entre 52 et 108 m²
    expect(r.surface_min).toBe(52)
    expect(monthsBefore('2026-05-01', 24)).toBe('2024-05-01')
  })
})
