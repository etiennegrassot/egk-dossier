import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadDemoData } from '../db/actions'
import { addPhoto, ensureDefaults, newId } from '../db/repo'
import { EgkDb, photoBlob } from '../db/schema'
import { exportBackup, InvalidBackupError, isEncrypted, readBackup, restoreBackup, WrongPasswordError } from './backup'

let a: EgkDb
let b: EgkDb
beforeEach(async () => {
  a = new EgkDb(`a-${newId()}`)
  b = new EgkDb(`b-${newId()}`)
  await Promise.all([a.open(), b.open()])
  await ensureDefaults(a)
  await ensureDefaults(b)
})
afterEach(async () => {
  await Promise.all([a.delete(), b.delete()])
})

async function seed() {
  const cid = await loadDemoData(a)
  const p = (await a.properties.toArray())[0]!
  await addPhoto(a, p.id, new Blob([new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9])], { type: 'image/jpeg' }))
  await addPhoto(a, p.id, new Blob([new Uint8Array([0xff, 0xd8, 9, 9, 0xff, 0xd9])], { type: 'image/jpeg' }))
  await a.settings.update('main', { notaire_pct: 7.5 })
  return { cid, pid: p.id }
}

describe('sauvegarde .egk', () => {
  it('export puis import sur un autre téléphone : tout est restitué, photos comprises', async () => {
    const { cid, pid } = await seed()
    const { bytes, summary } = await exportBackup(a)
    expect(summary).toMatchObject({ clients: 1, biens: 4, photos: 2 })
    expect(isEncrypted(bytes)).toBe(false)

    const parsed = await readBackup(bytes)
    const res = await restoreBackup(b, parsed)
    expect(res.photos).toBe(2)
    expect((await b.clients.get(cid))?.nom).toBe('Client Démo')
    expect(await b.properties.count()).toBe(4)
    expect((await b.settings.get('main'))?.notaire_pct).toBe(7.5)
    const photos = await b.photos.where('property_id').equals(pid).sortBy('ordre')
    expect([...new Uint8Array(await photoBlob(photos[0]!).arrayBuffer())]).toEqual([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9])
    expect(photoBlob(photos[1]!).type).toBe('image/jpeg')
  })

  it('remplace les données existantes du téléphone de destination', async () => {
    await seed()
    await loadDemoData(b)
    await loadDemoData(b)
    expect(await b.clients.count()).toBe(2)
    await restoreBackup(b, await readBackup((await exportBackup(a)).bytes))
    expect(await b.clients.count()).toBe(1)
  })

  it('chiffrée par mot de passe : illisible sans, restituée avec', async () => {
    await seed()
    const { bytes } = await exportBackup(a, 'secret-2026')
    expect(isEncrypted(bytes)).toBe(true)
    await expect(readBackup(bytes)).rejects.toBeInstanceOf(WrongPasswordError)
    await expect(readBackup(bytes, 'mauvais')).rejects.toBeInstanceOf(WrongPasswordError)
    const parsed = await readBackup(bytes, 'secret-2026')
    expect(parsed.data.clients).toHaveLength(1)
    expect(parsed.photoBytes.size).toBe(2)
  })

  it('conserve le code de verrouillage du téléphone de destination', async () => {
    await seed()
    await b.settings.update('main', { lock: { hash: 'h', salt: 's' } })
    await restoreBackup(b, await readBackup((await exportBackup(a)).bytes))
    expect((await b.settings.get('main'))?.lock).toEqual({ hash: 'h', salt: 's' })
  })

  it('refuse un fichier qui n’est pas une sauvegarde', async () => {
    await expect(readBackup(new TextEncoder().encode('bonjour'))).rejects.toBeInstanceOf(InvalidBackupError)
  })
})
