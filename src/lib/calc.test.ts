import { describe, expect, it } from 'vitest'
import { calcProperty, prixMaxMarche, recommend, type CalcProperty } from './calc'
import { DEFAULT_CALC_SETTINGS as S, DEFAULT_FEE_MODELS, type FeeModelDefaults } from './defaults'
import { formatEur, formatPct } from './format'

const [A, B] = DEFAULT_FEE_MODELS as [FeeModelDefaults, FeeModelDefaults]

const agence = (prix: number, surface: number, dvf: number, niveau: CalcProperty['niveau']): CalcProperty => ({
  source: 'agence',
  agence_pct: 4,
  prix,
  prix_fai: true,
  surface,
  dvf_m2: dvf,
  niveau,
})

/** Tolérance ±1 € demandée par le cahier des charges. */
const near = (actual: number, expected: number) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1)

describe('cas de référence — client démo, modèle A', () => {
  const cases = [
    { p: agence(850_000, 79, 11_000, 'complete'), fai: 842_140, nego: '0,9', trav: 136_275, notaire: 64_780, total: 1_058_341 },
    { p: agence(880_000, 77, 11_000, 'embellissement'), fai: 852_852, nego: '3,1', trav: 61_985, notaire: 65_604, total: 995_742 },
    { p: agence(980_000, 93, 11_500, 'complete'), fai: 980_000, nego: '0,0', trav: 160_425, notaire: 75_385, total: 1_232_944 },
    { p: agence(990_000, 99, 13_000, 'premium'), fai: 990_000, nego: '0,0', trav: 284_625, notaire: 76_154, total: 1_368_058 },
  ]

  cases.forEach((c, i) => {
    it(`bien ${i + 1}`, () => {
      const r = calcProperty(c.p, S, A)
      near(r.cible_fai, c.fai)
      expect(formatPct(r.gain_nego_pct)).toBe(`${c.nego} %`)
      near(r.travaux_tot, c.trav)
      near(r.notaire, c.notaire)
      near(r.cout_total, c.total)
      expect(r.ecart_budget).toBeNull()
    })
  })

  it('recommandation par défaut : meilleure création de valeur', () => {
    const items = cases.map((c, i) => ({ id: i + 1, result: calcProperty(c.p, S, A) }))
    const reco = recommend(items)
    expect(reco).toEqual({ id: 4, critere: 'creation_valeur', perimetre: 'tous' })
    expect(recommend(items, 'revient_m2')?.id).toBe(2)
  })
})

describe('cas limites', () => {
  it('propriétaire en direct : 0 % agence, prix net', () => {
    const r = calcProperty(
      { source: 'particulier', agence_pct: 4, prix: 500_000, prix_fai: false, surface: 50, dvf_m2: null, niveau: 'aucun' },
      S,
      A,
    )
    expect(r.ag).toBe(0)
    expect(r.net_affiche).toBe(500_000)
    expect(r.agence_neg).toBe(0)
    near(r.cible_fai, 475_000)
  })

  it('agence, prix hors frais (non FAI)', () => {
    const r = calcProperty({ ...agence(500_000, 50, 0, 'aucun'), prix_fai: false }, S, A)
    expect(r.net_affiche).toBe(500_000)
    near(r.fai_affiche, 520_000)
  })

  it('sans DVF : négociation par défaut 5 %', () => {
    const r = calcProperty(agence(1_040_000, 80, 0, 'aucun'), S, A)
    near(r.cible_net, 950_000)
    expect(r.gain_nego_pct).toBeCloseTo(5, 6)
    expect(r.creation_valeur_pct).toBeNull()
    expect(r.valeur_marche).toBeNull()
  })

  it('plafond de négociation à 15 %', () => {
    const r = calcProperty(
      { source: 'particulier', agence_pct: 0, prix: 1_000_000, prix_fai: false, surface: 100, dvf_m2: 5_000, niveau: 'aucun' },
      S,
      A,
    )
    near(r.cible_net, 850_000)
    expect(r.plafond_nego_atteint).toBe(true)
  })

  it('plancher de success fee et bonus de négociation (modèle B, bien à 400 000 €)', () => {
    const r = calcProperty(
      { source: 'particulier', agence_pct: 0, prix: 400_000, prix_fai: false, surface: 40, dvf_m2: null, niveau: 'aucun' },
      S,
      B,
    )
    near(r.cible_net, 380_000)
    expect(r.success_ht).toBe(10_000) // 2 % × 380 000 = 7 600 < plancher
    expect(r.plancher_applique).toBe(true)
    near(r.bonus_ht, 2_000) // 10 % × 20 000
    near(r.honoraires, 15_000)
    near(r.cout_total, 380_000 + 30_400 + 15_000)
  })

  it('mode TTC : honoraires × 1,2', () => {
    const p = agence(850_000, 79, 11_000, 'complete')
    const ht = calcProperty(p, S, A)
    const ttc = calcProperty(p, S, { ...A, vat_mode: 'TTC' })
    near(ttc.honoraires, ht.honoraires_ht * 1.2)
    near(ttc.cout_total - ht.cout_total, ht.honoraires_ht * 0.2)
  })

  it('budget renseigné : écart et recommandation dans le budget', () => {
    const p1 = calcProperty(agence(850_000, 79, 11_000, 'complete'), S, A, 1_100_000)
    const p4 = calcProperty(agence(990_000, 99, 13_000, 'premium'), S, A, 1_100_000)
    near(p1.ecart_budget as number, 1_100_000 - 1_058_341)
    expect(p4.ecart_budget as number).toBeLessThan(0)
    expect(recommend([{ id: 'p1', result: p1 }, { id: 'p4', result: p4 }])).toEqual({
      id: 'p1',
      critere: 'creation_valeur',
      perimetre: 'budget',
    })
  })

  it('aucun bien dans le budget : signalé', () => {
    const p1 = calcProperty(agence(850_000, 79, 11_000, 'complete'), S, A, 500_000)
    expect(recommend([{ id: 1, result: p1 }])?.perimetre).toBe('hors_budget')
  })

  it('sans DVF nulle part : repli sur le prix de revient au m²', () => {
    const a = calcProperty(agence(800_000, 80, 0, 'aucun'), S, A)
    const b = calcProperty(agence(800_000, 100, 0, 'aucun'), S, A)
    expect(recommend([{ id: 'a', result: a }, { id: 'b', result: b }])).toEqual({
      id: 'b',
      critere: 'revient_m2',
      perimetre: 'tous',
    })
  })

  it('bien sans travaux et coût spécifique', () => {
    const sans = calcProperty({ ...agence(850_000, 79, 11_000, 'aucun'), cout_specifique: 999 }, S, A)
    expect(sans.travaux_tot).toBe(0)
    const spe = calcProperty({ ...agence(850_000, 79, 11_000, 'complete'), cout_specifique: 1_000 }, S, A)
    near(spe.travaux_tot, 79 * 1_000 * 1.15)
  })

  it('format fr-FR', () => {
    expect(formatEur(1_245_275.4)).toBe('1 245 275 €')
    expect(formatPct(7.44)).toBe('7,4 %')
  })
})

describe('prix maximum compatible avec le marché', () => {
  it('le coût tout compris au prix max égale la valeur de marché', () => {
    const p = { ...agence(900_000, 80.6, 10_700, 'embellissement') }
    const m = prixMaxMarche(p, S, A)!
    expect(m.deja_ok).toBe(false)
    // Coût au prix max (sans règle de négo) : achat FAI + notaire + travaux + honoraires = marché
    const r = calcProperty(p, S, A)
    const hon = 3000 + 0.015 * m.net
    const total = m.fai + m.net * 0.08 + r.travaux_tot + hon
    near(total, 10_700 * 80.6)
    expect(m.baisse_pct).toBeGreaterThan(10)
  })
  it('déjà compatible : pas de baisse', () => {
    const m = prixMaxMarche(agence(500_000, 80, 12_000, 'aucun'), S, A)!
    expect(m.deja_ok).toBe(true)
    expect(m.baisse_pct).toBe(0)
  })
  it('sans DVF : rien à calculer', () => {
    expect(prixMaxMarche(agence(500_000, 80, 0, 'aucun'), S, A)).toBeNull()
  })
})

describe('simulateur de négociation', () => {
  it('20 % sur 900 000 € FAI, agence 4 %', () => {
    const r = calcProperty({ ...agence(900_000, 80.6, 0, 'embellissement'), nego_pct: 20 }, S, A)
    expect(r.nego_mode).toBe('manuel')
    near(r.cible_fai, 720_000)
    near(r.cible_net, 720_000 / 1.04)
    near(r.agence_neg, 720_000 - 720_000 / 1.04)
    near(r.notaire, (720_000 / 1.04) * 0.08)
    expect(r.gain_nego_pct).toBeCloseTo(20, 6)
  })
  it('au-delà du plafond automatique de 15 % (30 %)', () => {
    const r = calcProperty({ ...agence(1_000_000, 100, 11_000, 'aucun'), nego_pct: 30 }, S, A)
    near(r.cible_fai, 700_000)
    expect(r.plafond_nego_atteint).toBe(false)
  })
  it('null : règle automatique inchangée', () => {
    const auto = calcProperty(agence(850_000, 79, 11_000, 'complete'), S, A)
    const nul = calcProperty({ ...agence(850_000, 79, 11_000, 'complete'), nego_pct: null }, S, A)
    expect(nul.cible_fai).toBe(auto.cible_fai)
    expect(auto.nego_mode).toBe('auto')
  })
})
