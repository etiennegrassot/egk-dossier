import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { computeMission } from '../domain/compute'
import { createProperty, loadDemoData, moveProperty } from './actions'
import { ensureDefaults, newId } from './repo'
import { EgkDb } from './schema'

let db: EgkDb
beforeEach(async () => {
  db = new EgkDb(`test-${newId()}`)
  await db.open()
  await ensureDefaults(db)
})
afterEach(async () => {
  await db.delete()
})

describe('saisie', () => {
  it('les données de démo restituent les chiffres de référence de bout en bout', async () => {
    const cid = await loadDemoData(db)
    const client = await db.clients.get(cid)
    const mission = await db.missions.where('client_id').equals(cid).first()
    const props = await db.properties.where('mission_id').equals(mission!.id).sortBy('rang')
    const settings = await db.settings.get('main')
    const { rows, reco } = computeMission(props, settings!, mission!, client)
    const totals = rows.map((r) => Math.round(r.result!.cout_total))
    expect(totals).toEqual([1_058_341, 995_742, 1_232_944, 1_368_058])
    expect(reco?.id).toBe(props[3]!.id)
  })

  it('un bien écarté sort de la recommandation', async () => {
    const cid = await loadDemoData(db)
    const mission = (await db.missions.where('client_id').equals(cid).first())!
    const props = await db.properties.where('mission_id').equals(mission.id).sortBy('rang')
    await db.properties.update(props[3]!.id, { statut: 'ecarte' })
    const fresh = await db.properties.where('mission_id').equals(mission.id).sortBy('rang')
    const { reco } = computeMission(fresh, (await db.settings.get('main'))!, mission, await db.clients.get(cid))
    expect(reco?.id).not.toBe(props[3]!.id)
  })

  it('nouveau bien en dernier, réordonnable', async () => {
    const mid = newId()
    const a = await createProperty(db, mid)
    const b = await createProperty(db, mid)
    expect((await db.properties.get(b))!.rang).toBe(1)
    expect((await db.properties.get(a))!.agence_pct).toBe(4)
    await moveProperty(db, b, -1)
    const order = (await db.properties.where('mission_id').equals(mid).sortBy('rang')).map((p) => p.id)
    expect(order).toEqual([b, a])
  })
})
