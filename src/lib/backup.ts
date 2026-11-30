/**
 * Sauvegarde complète en un fichier « .egk » : une archive ZIP (données JSON + photos JPEG),
 * éventuellement chiffrée par mot de passe (AES-GCM 256, clé dérivée par PBKDF2).
 * Tout se fait sur le téléphone ; le fichier part où l'utilisateur le décide (iCloud Drive, e-mail…).
 */
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate'
import { photoBlob, type Client, type EgkDb, type Envoi, type FeeModel, type Mission, type Photo, type Property, type Settings } from '../db/schema'

export const BACKUP_FORMAT = 'egk-dossier-backup'
export const BACKUP_VERSION = 1
const MAGIC = strToU8('EGKENC1')
const PBKDF2_ITER = 250_000

export interface BackupData {
  format: typeof BACKUP_FORMAT
  version: number
  created_at: number
  settings: Settings | null
  clients: Client[]
  missions: Mission[]
  fee_models: FeeModel[]
  properties: Property[]
  envois: Envoi[]
  photos: { id: string; property_id: string; ordre: number; type: string; file: string }[]
}

export interface BackupSummary {
  created_at: number
  clients: number
  biens: number
  photos: number
  envois: number
}

export const summarize = (d: BackupData): BackupSummary => ({
  created_at: d.created_at,
  clients: d.clients.length,
  biens: d.properties.length,
  photos: d.photos.length,
  envois: d.envois.length,
})

/* ------------------------------------------------------------------ */
/* Chiffrement                                                         */
/* ------------------------------------------------------------------ */

async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', strToU8(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: PBKDF2_ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export function isEncrypted(bytes: Uint8Array): boolean {
  return MAGIC.every((b, i) => bytes[i] === b)
}

async function encrypt(plain: Uint8Array, password: string): Promise<Uint8Array> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(password, salt)
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain as BufferSource))
  const out = new Uint8Array(MAGIC.length + 16 + 12 + cipher.length)
  out.set(MAGIC, 0)
  out.set(salt, MAGIC.length)
  out.set(iv, MAGIC.length + 16)
  out.set(cipher, MAGIC.length + 28)
  return out
}

export class WrongPasswordError extends Error {
  constructor() {
    super('Mot de passe incorrect')
  }
}
export class InvalidBackupError extends Error {}

async function decrypt(bytes: Uint8Array, password: string): Promise<Uint8Array> {
  const salt = bytes.slice(MAGIC.length, MAGIC.length + 16)
  const iv = bytes.slice(MAGIC.length + 16, MAGIC.length + 28)
  const key = await deriveKey(password, salt)
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, bytes.slice(MAGIC.length + 28)))
  } catch {
    throw new WrongPasswordError()
  }
}

/* ------------------------------------------------------------------ */
/* Export                                                              */
/* ------------------------------------------------------------------ */

export async function exportBackup(db: EgkDb, password?: string): Promise<{ bytes: Uint8Array; summary: BackupSummary }> {
  const [settings, clients, missions, fee_models, properties, envois, photos] = await Promise.all([
    db.settings.get('main'),
    db.clients.toArray(),
    db.missions.toArray(),
    db.fee_models.toArray(),
    db.properties.toArray(),
    db.envois.toArray(),
    db.photos.toArray(),
  ])
  const files: Zippable = {}
  const photoIndex: BackupData['photos'] = []
  for (const p of photos) {
    const file = `photos/${p.id}.jpg`
    files[file] = [new Uint8Array(await photoBlob(p).arrayBuffer()), { level: 0 }] // JPEG déjà compressé
    photoIndex.push({ id: p.id, property_id: p.property_id, ordre: p.ordre, type: p.type ?? p.blob?.type ?? 'image/jpeg', file })
  }
  const data: BackupData = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    created_at: Date.now(),
    settings: settings ?? null,
    clients,
    missions,
    fee_models,
    properties,
    envois,
    photos: photoIndex,
  }
  files['data.json'] = strToU8(JSON.stringify(data))
  const zip = zipSync(files, { level: 6 })
  return { bytes: password ? await encrypt(zip, password) : zip, summary: summarize(data) }
}

export function backupFileName(date = new Date()): string {
  return `EGK_Sauvegarde_${date.toISOString().slice(0, 10)}.egk`
}

/* ------------------------------------------------------------------ */
/* Lecture et restauration                                             */
/* ------------------------------------------------------------------ */

export interface ParsedBackup {
  data: BackupData
  photoBytes: Map<string, Uint8Array>
}

export async function readBackup(bytes: Uint8Array, password?: string): Promise<ParsedBackup> {
  let zipBytes = bytes
  if (isEncrypted(bytes)) {
    if (!password) throw new WrongPasswordError()
    zipBytes = await decrypt(bytes, password)
  }
  let entries: Record<string, Uint8Array>
  try {
    entries = unzipSync(zipBytes)
  } catch {
    throw new InvalidBackupError('Ce fichier n’est pas une sauvegarde EGK valide.')
  }
  const json = entries['data.json']
  if (!json) throw new InvalidBackupError('Sauvegarde incomplète (données absentes).')
  const data = JSON.parse(strFromU8(json)) as BackupData
  if (data.format !== BACKUP_FORMAT || !Array.isArray(data.clients) || !Array.isArray(data.properties)) {
    throw new InvalidBackupError('Ce fichier n’est pas une sauvegarde EGK valide.')
  }
  if (data.version > BACKUP_VERSION) throw new InvalidBackupError('Sauvegarde créée par une version plus récente : mettez l’application à jour.')
  const photoBytes = new Map<string, Uint8Array>()
  for (const p of data.photos ?? []) {
    const b = entries[p.file]
    if (b) photoBytes.set(p.id, b)
  }
  return { data, photoBytes }
}

/** Remplace toutes les données du téléphone par celles de la sauvegarde (une seule transaction). */
export async function restoreBackup(db: EgkDb, parsed: ParsedBackup): Promise<BackupSummary> {
  const { data, photoBytes } = parsed
  const photos: Photo[] = (data.photos ?? [])
    .filter((p) => photoBytes.has(p.id))
    .map((p) => {
      const b = photoBytes.get(p.id) as Uint8Array
      return { id: p.id, property_id: p.property_id, ordre: p.ordre, type: p.type, data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }
    })
  await db.transaction('rw', [db.settings, db.clients, db.missions, db.fee_models, db.properties, db.photos, db.envois], async () => {
    await Promise.all([db.clients.clear(), db.missions.clear(), db.fee_models.clear(), db.properties.clear(), db.photos.clear(), db.envois.clear()])
    if (data.settings) {
      // Le code de verrouillage du téléphone actuel est conservé (il ne voyage pas avec la sauvegarde).
      const current = await db.settings.get('main')
      await db.settings.put({ ...data.settings, id: 'main', lock: current?.lock ?? null })
    }
    await db.clients.bulkAdd(data.clients)
    await db.missions.bulkAdd(data.missions ?? [])
    await db.fee_models.bulkAdd(data.fee_models ?? [])
    await db.properties.bulkAdd(data.properties)
    await db.envois.bulkAdd(data.envois ?? [])
    await db.photos.bulkAdd(photos)
  })
  return { ...summarize(data), photos: photos.length }
}
