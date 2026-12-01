import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { feeFromModel, loadDemoData } from '../db/actions'
import { ensureDefaults, newId } from '../db/repo'
import { EgkDb } from '../db/schema'
import { compareFees, sameFees, type FeeOption } from './feesCompare'

let db: EgkDb
beforeEach(async () => {
  db = new EgkDb(`f-${newId()}`)
  await db.open()
  await ensureDefaults(db)
})
afterEach(() => db.delete())

describe('simulateur d’honoraires', () => {
  it('compare A, B et C sur les biens de démonstration', async () => {
    await loadDemoData(db)
    const settings = (await db.settings.get('main'))!
    const models = await db.fee_models.orderBy('code').toArray()
    const props = await db.properties.orderBy('rang').toArray()
    const options: FeeOption[] = models.map((m) => ({ key: m.id, code: m.code, nom: m.nom, fees: feeFromModel(m) }))
    const rows = compareFees(props, settings, options, undefined)
    expect(rows).toHaveLength(4)

    const muette = rows[0]!
    const [a, b, c] = muette.cells
    // Référence du cahier des charges : modèle A → coût total 1 058 341 €.
    expect(Math.round(a!.result.cout_total)).toBe(1_058_341)
    expect(a!.delta).toBe(0)
    const net = a!.result.cible_net
    expect(a!.honoraires).toBeCloseTo(3000 + 0.015 * net, 6)
    expect(c!.honoraires).toBeCloseTo(0.03 * net, 6)
    expect(c!.delta).toBeCloseTo(0.015 * net - 3000, 6)
    // B : plancher 10 000 €, bonus 10 % du gain de négociation.
    const succesB = Math.max(0.02 * net, 10_000)
    expect(b!.honoraires).toBeCloseTo(3000 + succesB + 0.1 * b!.result.gain_nego, 6)
    // Seuls les honoraires changent le coût total.
    expect(c!.result.cout_total - a!.result.cout_total).toBeCloseTo(c!.delta, 6)
  })

  it('ignore les biens sans prix ni surface', async () => {
    await loadDemoData(db)
    const settings = (await db.settings.get('main'))!
    const m = (await db.fee_models.toArray())[0]!
    const props = await db.properties.toArray()
    props[0]!.prix = 0
    const rows = compareFees(props, settings, [{ key: 'x', code: 'A', nom: 'A', fees: feeFromModel(m) }], undefined)
    expect(rows).toHaveLength(3)
  })

  it('reconnaît une structure identique', async () => {
    const [a, b] = await db.fee_models.orderBy('code').toArray()
    expect(sameFees(feeFromModel(a!), { ...feeFromModel(a!), nom: 'autre' })).toBe(true)
    expect(sameFees(feeFromModel(a!), feeFromModel(b!))).toBe(false)
  })
})
