import { useCallback, useState } from 'react'
import { Keypad } from '../../components/Keypad'
import { db, type Settings } from '../../db/schema'
import { checkCode, makeLock } from '../../lib/lock'
import { Card, SectionTitle, Sheet, Toggle } from '../../ui/ui'

type Step = { kind: 'new1' } | { kind: 'new2'; first: string } | { kind: 'off' }

/** Activer, désactiver le code de verrouillage à 4 chiffres. */
export function LockSection({ settings, onMessage }: { settings: Settings; onMessage: (m: string) => void }) {
  const [step, setStep] = useState<Step | null>(null)
  const [error, setError] = useState<string | null>(null)
  const enabled = !!settings.lock

  const onCode = useCallback(
    async (code: string) => {
      if (!step) return
      setError(null)
      if (step.kind === 'new1') return setStep({ kind: 'new2', first: code })
      if (step.kind === 'new2') {
        if (code !== step.first) {
          setError('Les deux codes sont différents, recommencez.')
          return setStep({ kind: 'new1' })
        }
        await db.settings.update('main', { lock: await makeLock(code) })
        setStep(null)
        return onMessage('Code de verrouillage activé ✓')
      }
      if (step.kind === 'off' && settings.lock) {
        if (!(await checkCode(code, settings.lock))) return setError('Code incorrect')
        await db.settings.update('main', { lock: null })
        setStep(null)
        onMessage('Code de verrouillage désactivé')
      }
    },
    [step, settings.lock, onMessage],
  )

  const title = step?.kind === 'new1' ? 'Choisissez un code' : step?.kind === 'new2' ? 'Confirmez le code' : 'Code actuel'

  return (
    <>
      <SectionTitle>Sécurité</SectionTitle>
      <Card>
        <Toggle
          label="Code de verrouillage"
          hint={enabled ? 'Demandé à l’ouverture et après 5 minutes hors de l’application' : '4 chiffres demandés à l’ouverture de l’application'}
          checked={enabled}
          onChange={(v) => {
            setError(null)
            setStep(v ? { kind: 'new1' } : { kind: 'off' })
          }}
        />
        <p className="mt-1 text-xs text-[var(--muted)]">Le code protège l’accès à l’application. En cas d’oubli, il faudra effacer les données et restaurer une sauvegarde.</p>
      </Card>
      <Sheet open={!!step} title={title} onClose={() => setStep(null)}>
        <div className="py-2">
          <Keypad onComplete={(c) => void onCode(c)} error={error} />
        </div>
      </Sheet>
    </>
  )
}
