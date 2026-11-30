import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { addPhoto, PhotoLimitError } from '../../db/repo'
import { db, MAX_PHOTOS } from '../../db/schema'
import { compressImage } from '../../lib/image'
import { usePhotoUrls } from './usePhotoUrls'

/** Photos d'un bien : appareil photo ou galerie, compression locale, 3 maximum. */
export function PhotoStrip({ propertyId, onMessage }: { propertyId: string; onMessage: (m: string) => void }) {
  const photos = useLiveQuery(() => db.photos.where('[property_id+ordre]').between([propertyId, -Infinity], [propertyId, Infinity]).toArray(), [propertyId])
  const urls = usePhotoUrls(photos)
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const count = photos?.length ?? 0
  const full = count >= MAX_PHOTOS

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    try {
      for (const f of Array.from(files)) {
        let jpeg: Blob
        try {
          jpeg = await compressImage(f)
        } catch {
          onMessage('Photo illisible, essayez un autre format')
          continue
        }
        try {
          await addPhoto(db, propertyId, jpeg)
        } catch (e) {
          if (e instanceof PhotoLimitError) {
            onMessage(`${MAX_PHOTOS} photos maximum par bien`)
            break
          }
          onMessage('Photo non enregistrée : mémoire du téléphone indisponible (navigation privée ?)')
        }
      }
    } finally {
      setBusy(false)
      if (camera.current) camera.current.value = ''
      if (gallery.current) gallery.current.value = ''
    }
  }

  const move = async (id: string, dir: -1 | 1) => {
    if (!photos) return
    const i = photos.findIndex((p) => p.id === id)
    const a = photos[i]
    const b = photos[i + dir]
    if (!a || !b) return
    await db.transaction('rw', db.photos, async () => {
      await db.photos.update(a.id, { ordre: b.ordre })
      await db.photos.update(b.id, { ordre: a.ordre })
    })
  }

  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        {photos?.map((p, i) => (
          <figure key={p.id} className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[var(--accent-soft)]">
            <img src={urls.get(p.id)} alt={`Photo ${i + 1}`} className="size-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 flex justify-between bg-gradient-to-t from-black/60 to-transparent p-0.5">
              <button aria-label="Déplacer à gauche" disabled={i === 0} onClick={() => void move(p.id, -1)} className="min-h-9 min-w-9 text-white disabled:opacity-0">
                ←
              </button>
              <button aria-label="Supprimer la photo" onClick={() => void db.photos.delete(p.id)} className="min-h-9 min-w-9 text-lg text-white">
                ×
              </button>
              <button aria-label="Déplacer à droite" disabled={i === count - 1} onClick={() => void move(p.id, 1)} className="min-h-9 min-w-9 text-white disabled:opacity-0">
                →
              </button>
            </div>
          </figure>
        ))}
        {Array.from({ length: Math.max(0, MAX_PHOTOS - count) }).map((_, i) => (
          <div key={`empty-${i}`} className="flex aspect-[4/3] items-center justify-center rounded-xl border border-dashed border-[var(--border)] text-xs text-[var(--muted)]">
            {busy && i === 0 ? 'Compression…' : `Photo ${count + i + 1}`}
          </div>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button
          disabled={full || busy}
          onClick={() => camera.current?.click()}
          className="min-h-11 rounded-xl bg-indigo-egk text-sm font-medium text-white disabled:opacity-40"
        >
          Prendre une photo
        </button>
        <button
          disabled={full || busy}
          onClick={() => gallery.current?.click()}
          className="min-h-11 rounded-xl bg-[var(--accent-soft)] text-sm font-medium text-indigo-egk disabled:opacity-40 dark:text-[#c9c5ff]"
        >
          Galerie
        </button>
      </div>
      <p className="mt-1 text-xs text-[var(--muted)]">
        {count}/{MAX_PHOTOS} photos · réduites à 1 600 px sur le téléphone
      </p>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void onFiles(e.target.files)} />
      <input ref={gallery} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(e) => void onFiles(e.target.files)} data-testid="gallery-input" />
    </div>
  )
}
