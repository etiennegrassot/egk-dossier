/**
 * Lecture du texte d'une photo ou d'une capture d'écran d'annonce, sur le téléphone (Tesseract, français).
 * L'image ne quitte jamais le téléphone. Seul le moteur de lecture est téléchargé à la première
 * utilisation (environ 6 Mo), puis conservé pour fonctionner hors connexion.
 */
import { decode } from './image'

const MAX_SIDE = 2200

/** Agrandit les petites captures, réduit les grandes photos, passe en niveaux de gris contrastés. */
async function prepare(file: Blob): Promise<HTMLCanvasElement> {
  const bmp = await decode(file)
  const longSide = Math.max(bmp.width, bmp.height)
  const scale = longSide < 1200 ? 1200 / longSide : Math.min(1, MAX_SIDE / longSide)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas indisponible')
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    const g = 0.299 * (d[i] ?? 0) + 0.587 * (d[i + 1] ?? 0) + 0.114 * (d[i + 2] ?? 0)
    // Contraste renforcé : texte foncé sur fond clair, ou l'inverse.
    const c = Math.max(0, Math.min(255, (g - 128) * 1.4 + 128))
    d[i] = d[i + 1] = d[i + 2] = c
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

export async function readImageText(file: Blob, onProgress?: (pct: number, label: string) => void): Promise<string> {
  onProgress?.(0, 'Préparation de l’image…')
  const canvas = await prepare(file)
  onProgress?.(0.05, 'Chargement du lecteur de texte…')
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker('fra', 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') onProgress?.(0.3 + m.progress * 0.7, 'Lecture du texte…')
      else if (/loading|initializ/i.test(m.status)) onProgress?.(0.05 + m.progress * 0.25, 'Chargement du lecteur de texte…')
    },
  })
  try {
    const { data } = await worker.recognize(canvas)
    return data.text
  } finally {
    await worker.terminate()
  }
}
