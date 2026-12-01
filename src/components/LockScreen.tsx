import { useCallback, useEffect, useRef, useState } from 'react'
import { db, type Settings } from '../db/schema'
import { checkCode, RELOCK_AFTER_MS } from '../lib/lock'
import { ConfirmDialog } from '../ui/ui'
import { Keypad } from './Keypad'
import { Logo } from './Logo'

/** Verrou : à l'ouverture, et après 5 minutes passées hors de l'application. */
export function useLock(settings: Settings | undefined) {
  const [unlocked, setUnlocked] = useState(false)
  const hiddenAt = useRef<number | null>(null)
  useEffect(() => {
    const on = () => {
      if (document.visibilityState === 'hidden') hiddenAt.current = Date.now()
      else if (hiddenAt.current && Date.now() - hiddenAt.current > RELOCK_AFTER_MS) setUnlocked(false)
    }
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  // Sans code, l'application est ouverte : activer un code pendant la session ne la verrouille pas aussitôt.
  if (settings && !settings.lock && !unlocked) setUnlocked(true)
  const locked = !!settings?.lock && !unlocked
  return { locked, unlock: () => setUnlocked(true) }
}

export function LockScreen({ lock, onUnlock }: { lock: { hash: string; salt: string }; onUnlock: () => void }) {
  const [error, setError] = useState<string | null>(null)
  const [tries, setTries] = useState(0)
  const [forgot, setForgot] = useState(false)
  const submit = useCallback(
    async (code: string) => {
      if (await checkCode(code, lock)) onUnlock()
      else {
        setTries((t) => t + 1)
        setError('Code incorrect')
      }
    },
    [lock, onUnlock],
  )
  return (
    <div className="pt-safe pb-safe fixed inset-0 z-[80] flex flex-col items-center justify-center gap-6 bg-indigo-egk px-6 text-white">
      <Logo className="size-16" />
      <p className="text-lg font-semibold">Saisissez votre code</p>
      <Keypad onComplete={(c) => void submit(c)} error={error} dark />
      {tries >= 3 && (
        <button className="min-h-11 text-sm underline opacity-90" onClick={() => setForgot(true)}>
          Code oublié ?
        </button>
      )}
      <ConfirmDialog
        open={forgot}
        title="Code oublié"
        message={
          <>
            Sans le code, la seule solution est d’<strong>effacer toutes les données de ce téléphone</strong>, puis de restaurer votre dernière sauvegarde (Réglages › Restaurer une
            sauvegarde). Les données non sauvegardées seront perdues.
          </>
        }
        confirmLabel="Tout effacer"
        onCancel={() => setForgot(false)}
        onConfirm={async () => {
          await db.delete()
          location.reload()
        }}
      />
    </div>
  )
}
