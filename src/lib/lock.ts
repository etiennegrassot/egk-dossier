/**
 * Code de verrouillage à 4 chiffres. Seule une empreinte (SHA-256 salée) est enregistrée.
 * Il protège l'accès à l'écran, il ne chiffre pas les données du téléphone.
 */
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')

export const isValidCode = (code: string) => /^\d{4}$/.test(code)

export async function hashCode(code: string, salt: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${code}`)))
}

export async function makeLock(code: string): Promise<{ hash: string; salt: string }> {
  if (!isValidCode(code)) throw new Error('Le code doit comporter 4 chiffres')
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)).buffer)
  return { hash: await hashCode(code, salt), salt }
}

export async function checkCode(code: string, lock: { hash: string; salt: string }): Promise<boolean> {
  return (await hashCode(code, lock.salt)) === lock.hash
}

/** Verrouillage automatique après ce délai passé hors de l'application. */
export const RELOCK_AFTER_MS = 5 * 60 * 1000
