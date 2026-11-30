export const MAX_DIMENSION = 1600
export const JPEG_QUALITY = 0.8

/** Dimensions cibles en conservant les proportions (plus grand côté ≤ max). */
export function fitWithin(w: number, h: number, max = MAX_DIMENSION): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(w, h))
  return { width: Math.round(w * scale), height: Math.round(h * scale) }
}

export function isHeic(file: Blob & { name?: string }): boolean {
  return /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name ?? '')
}

export async function decode(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch (err) {
    if (!isHeic(file)) throw err
    // Navigateurs incapables de lire le HEIC (Chrome Android, ordinateur) : conversion à la demande.
    const { default: heic2any } = await import('heic2any')
    const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 })
    return createImageBitmap(Array.isArray(out) ? (out[0] as Blob) : out)
  }
}

/** Redimensionne (1 600 px max) et recompresse en JPEG 0,8, sur le téléphone. */
export async function compressImage(file: Blob): Promise<Blob> {
  const bmp = await decode(file)
  const { width, height } = fitWithin(bmp.width, bmp.height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas indisponible')
  ctx.drawImage(bmp, 0, 0, width, height)
  bmp.close()
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', JPEG_QUALITY))
  if (!blob) throw new Error('Compression impossible')
  return blob
}
