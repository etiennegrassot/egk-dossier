import { describe, expect, it } from 'vitest'
import { dpeStatut, rendement } from './invest'

describe('rendement locatif', () => {
  it('bail mobilité : 3 500 €/mois, 90 % d’occupation, 20 % de gestion, coût total 853 652 €', () => {
    const r = rendement(853_652, 3_500, 90, 20)!
    expect(r.loyer_annuel).toBe(42_000)
    expect(r.loyer_encaisse).toBeCloseTo(37_800, 6)
    expect(r.revenu_net).toBeCloseTo(30_240, 6)
    expect(r.brut_pct).toBeCloseTo((42_000 / 853_652) * 100, 6)
    expect(r.net_pct).toBeCloseTo((30_240 / 853_652) * 100, 6)
  })
  it('sans loyer : pas de calcul', () => {
    expect(rendement(800_000, null, 90, 20)).toBeNull()
  })
})

describe('DPE et location', () => {
  it('G interdit depuis 2025', () => {
    expect(dpeStatut('G', '2026-11-30').niveau).toBe('interdit')
  })
  it('F : échéance 2028', () => {
    const s = dpeStatut('F', '2026-11-30')
    expect(s.niveau).toBe('echeance')
    expect(s.niveau !== 'ok' && s.depuis).toBe('2028-01-01')
    expect(s.niveau !== 'ok' && s.message).toContain('1er janvier 2028')
    expect(dpeStatut('F', '2028-01-01').niveau).toBe('interdit')
  })
  it('E : échéance 2034 ; A à D : rien', () => {
    expect(dpeStatut('E', '2026-11-30').niveau).toBe('echeance')
    expect(dpeStatut('D', '2026-11-30').niveau).toBe('ok')
    expect(dpeStatut(null).niveau).toBe('ok')
  })
})
