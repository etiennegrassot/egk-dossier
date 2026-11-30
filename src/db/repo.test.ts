import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { EgkDb, MAX_PHOTOS, photoBlob } from './schema'
import { addPhoto, deleteClientCascade, ensureDefaults, newId, PhotoLimitError } from './repo'

let db: EgkDb

beforeEach(async () => {
  db = new EgkDb(`test-${newId()}`)
  await db.open()
})
afterEach(async () => {
  await db.delete()
})

describe('base locale', () => {
  it('crée réglages et modèles A/B/C une seule fois', async () => {
    await ensureDefaults(db)
    await ensureDefaults(db)
    const s = await db.settings.get('main')
    expect(s?.notaire_pct).toBe(8)
    expect(s?.agence_defaut_pct).toBe(4)
    const codes = (await db.fee_models.toArray()).map((m) => m.code).sort()
    expect(codes).toEqual(['A', 'B', 'C'])
  })

  it('refuse la 4e photo', async () => {
    const pid = newId()
    for (let i = 0; i < MAX_PHOTOS; i++) await addPhoto(db, pid, new Blob(['x']))
    await expect(addPhoto(db, pid, new Blob(['x']))).rejects.toBeInstanceOf(PhotoLimitError)
    expect(await db.photos.where('property_id').equals(pid).count()).toBe(MAX_PHOTOS)
    const first = await db.photos.where('property_id').equals(pid).first()
    expect(first?.data).toBeInstanceOf(ArrayBuffer)
    expect(await photoBlob(first!).text()).toBe('x')
  })

  it('supprime un client et toutes ses données', async () => {
    const cid = newId()
    const mid = newId()
    const pid = newId()
    const now = Date.now()
    await db.clients.add({
      id: cid, nom: 'Client Démo', email: '', telephone: '', langue: 'fr', budget: null, apport: null,
      zones: '', surface_min: null, surface_max: null, notes: '', statut: 'actif', created_at: now, updated_at: now,
    })
    await db.missions.add({
      id: mid, client_id: cid, type: 'residence_principale', date_protocole: null, fee_model_id: null,
      statut: 'en_cours', created_at: now,
      honoraires: { nom: 'A', mission_fee: 3000, success_pct: 1.5, success_floor: null, nego_bonus_pct: null, rental_success_fee: 0, trigger: 'acte', vat_mode: 'HT' },
    })
    await db.properties.add({ id: pid, mission_id: mid } as never)
    await addPhoto(db, pid, new Blob(['x']))
    await db.envois.add({ id: newId(), client_id: cid, date: now, canal: 'partage', property_ids: [pid], fichier: 'x.pdf', version_chiffres: 'v' })

    await deleteClientCascade(db, cid)
    expect(await db.clients.count()).toBe(0)
    expect(await db.missions.count()).toBe(0)
    expect(await db.properties.count()).toBe(0)
    expect(await db.photos.count()).toBe(0)
    expect(await db.envois.count()).toBe(0)
  })
})
