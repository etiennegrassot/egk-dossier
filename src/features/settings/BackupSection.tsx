import { useEffect, useRef, useState } from 'react'
import { db, type Settings } from '../../db/schema'
import { backupFileName, exportBackup, isEncrypted, readBackup, restoreBackup, summarize, WrongPasswordError, type ParsedBackup } from '../../lib/backup'
import { Button, Card, ConfirmDialog, SectionTitle, TextInput, Toggle } from '../../ui/ui'

export const BACKUP_REMINDER_DAYS = 7

export function daysSince(ts: number | null | undefined): number | null {
  return ts ? Math.floor((Date.now() - ts) / 86_400_000) : null
}

const kb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} Ko` : `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`)
const dateFr = (ts: number) => new Date(ts).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })

/** Sauvegarde, restauration et espace de stockage. */
export function BackupSection({ settings, onMessage }: { settings: Settings; onMessage: (m: string) => void }) {
  const [protect, setProtect] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState<{ file: File; url: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [importBytes, setImportBytes] = useState<Uint8Array | null>(null)
  const [importPassword, setImportPassword] = useState('')
  const [parsed, setParsed] = useState<ParsedBackup | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const [storage, setStorage] = useState<{ usage: number; quota: number; persisted: boolean } | null>(null)
  const refreshStorage = async () => {
    const est = await navigator.storage?.estimate?.().catch(() => null)
    const persisted = (await navigator.storage?.persisted?.().catch(() => false)) ?? false
    if (est) setStorage({ usage: est.usage ?? 0, quota: est.quota ?? 0, persisted })
  }
  useEffect(() => {
    void refreshStorage()
  }, [])
  useEffect(() => () => {
    if (ready) URL.revokeObjectURL(ready.url)
  }, [ready])

  const days = daysSince(settings.derniere_sauvegarde)
  const late = days === null || days >= BACKUP_REMINDER_DAYS

  const prepare = async () => {
    setError(null)
    if (protect && password.length < 4) return setError('Mot de passe : 4 caractères minimum.')
    setBusy(true)
    try {
      const { bytes } = await exportBackup(db, protect ? password : undefined)
      const file = new File([bytes as BlobPart], backupFileName(), { type: 'application/octet-stream' })
      setReady({ file, url: URL.createObjectURL(file) })
    } catch (e) {
      setError(`Sauvegarde impossible (${e instanceof Error ? e.message : 'erreur'}).`)
    } finally {
      setBusy(false)
    }
  }
  const markSaved = async (msg: string) => {
    await db.settings.update('main', { derniere_sauvegarde: Date.now() })
    onMessage(msg)
  }
  const share = async () => {
    if (!ready) return
    try {
      await navigator.share({ files: [ready.file], title: 'Sauvegarde EGK Dossier' })
      await markSaved('Sauvegarde enregistrée ✓')
      setReady(null)
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') setError('Le partage a échoué : utilisez « Télécharger ».')
    }
  }
  const canShare = ready && typeof navigator.canShare === 'function' && navigator.canShare({ files: [ready.file] })

  const openFile = async (f: File | undefined) => {
    setImportError(null)
    setParsed(null)
    setImportPassword('')
    if (!f) return
    const bytes = new Uint8Array(await f.arrayBuffer())
    setImportBytes(bytes)
    if (!isEncrypted(bytes)) await parse(bytes)
  }
  const parse = async (bytes: Uint8Array, pwd?: string) => {
    setImportError(null)
    try {
      setParsed(await readBackup(bytes, pwd))
    } catch (e) {
      setImportError(e instanceof WrongPasswordError ? 'Mot de passe incorrect.' : e instanceof Error ? e.message : 'Fichier illisible.')
    }
  }
  const resetImport = () => {
    setImportBytes(null)
    setParsed(null)
    setImportError(null)
    if (fileInput.current) fileInput.current.value = ''
  }

  return (
    <>
      <SectionTitle>Sauvegarde</SectionTitle>
      <Card className={late ? 'border-corail/50' : ''}>
        <p className="text-sm">
          {settings.derniere_sauvegarde ? (
            <>
              Dernière sauvegarde : <strong>{dateFr(settings.derniere_sauvegarde)}</strong>
              {days !== null && days >= 1 ? ` (il y a ${days} jour${days > 1 ? 's' : ''})` : ''}
            </>
          ) : (
            <strong>Aucune sauvegarde pour l’instant.</strong>
          )}
        </p>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Vos données n’existent que sur ce téléphone. La sauvegarde crée un fichier « .egk » (données et photos) à ranger dans iCloud Drive, Google Drive ou à vous envoyer par
          e-mail.
        </p>

        {!ready ? (
          <div className="mt-3 space-y-3">
            <Toggle label="Protéger par un mot de passe" hint="Recommandé si le fichier passe par e-mail ou un cloud" checked={protect} onChange={setProtect} />
            {protect && (
              <TextInput
                label="Mot de passe de la sauvegarde"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                hint="Notez-le : sans lui, la sauvegarde est illisible, y compris pour nous."
              />
            )}
            {error && <p className="text-sm text-corail">{error}</p>}
            <Button block disabled={busy} onClick={() => void prepare()}>
              {busy ? 'Préparation…' : 'Sauvegarder maintenant'}
            </Button>
          </div>
        ) : (
          <div className="mt-3 space-y-2">
            <p className="rounded-xl bg-vert/10 p-3 text-sm">
              <span className="font-medium text-vert">Sauvegarde prête ✓</span>
              <span className="block text-[var(--muted)]">
                {ready.file.name} · {kb(ready.file.size)}
              </span>
            </p>
            {canShare && (
              <Button block onClick={() => void share()}>
                Enregistrer (iCloud Drive, e-mail…)
              </Button>
            )}
            <a
              href={ready.url}
              download={ready.file.name}
              onClick={() => void markSaved('Sauvegarde téléchargée ✓')}
              className="flex min-h-11 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-sm font-medium text-indigo-egk dark:text-[#c9c5ff]"
            >
              Télécharger le fichier
            </a>
            {error && <p className="text-sm text-corail">{error}</p>}
            <Button variant="ghost" block onClick={() => setReady(null)}>
              Annuler
            </Button>
          </div>
        )}
      </Card>

      <SectionTitle>Restaurer une sauvegarde</SectionTitle>
      <Card>
        <p className="text-xs text-[var(--muted)]">Pour changer de téléphone ou récupérer vos données : choisissez un fichier « .egk ». Vous verrez son contenu avant de confirmer.</p>
        <input ref={fileInput} type="file" hidden onChange={(e) => void openFile(e.target.files?.[0])} data-testid="restore-input" />
        {!importBytes && (
          <Button variant="secondary" block className="mt-3" onClick={() => fileInput.current?.click()}>
            Choisir le fichier de sauvegarde
          </Button>
        )}
        {importBytes && !parsed && isEncrypted(importBytes) && (
          <div className="mt-3 space-y-2">
            <TextInput label="Mot de passe de la sauvegarde" type="password" autoComplete="current-password" value={importPassword} onChange={(e) => setImportPassword(e.target.value)} />
            <Button block onClick={() => void parse(importBytes, importPassword)}>
              Ouvrir la sauvegarde
            </Button>
          </div>
        )}
        {importError && <p className="mt-2 text-sm text-corail">{importError}</p>}
        {parsed && (
          <div className="mt-3 space-y-2 text-sm">
            <div className="rounded-xl bg-[var(--accent-soft)] p-3">
              <p className="font-medium">Sauvegarde du {dateFr(parsed.data.created_at)}</p>
              <p className="text-[var(--muted)]">
                {summarize(parsed.data).clients} client(s) · {summarize(parsed.data).biens} bien(s) · {parsed.photoBytes.size} photo(s) · {summarize(parsed.data).envois} envoi(s)
              </p>
            </div>
            <Button block onClick={() => setConfirm(true)}>
              Restaurer ces données
            </Button>
          </div>
        )}
        {importBytes && (
          <Button variant="ghost" block className="mt-1" onClick={resetImport}>
            Annuler
          </Button>
        )}
      </Card>

      {storage && (
        <>
          <SectionTitle>Stockage</SectionTitle>
          <Card>
            <p className="text-sm">
              Espace utilisé : <strong>{kb(storage.usage)}</strong>
              {storage.quota ? <span className="text-[var(--muted)]"> sur {kb(storage.quota)} disponibles</span> : null}
            </p>
            <p className={`mt-1 text-xs ${storage.persisted ? 'text-vert' : 'text-[var(--muted)]'}`}>
              {storage.persisted ? '✓ Stockage protégé contre l’effacement automatique.' : 'Le téléphone pourrait effacer ces données s’il manque d’espace : sauvegardez régulièrement.'}
            </p>
            {!storage.persisted && navigator.storage?.persist && (
              <Button
                variant="secondary"
                block
                className="mt-2"
                onClick={async () => {
                  const ok = await navigator.storage.persist().catch(() => false)
                  onMessage(ok ? 'Stockage protégé ✓' : 'Le téléphone n’a pas accordé la protection : pensez aux sauvegardes.')
                  void refreshStorage()
                }}
              >
                Protéger le stockage
              </Button>
            )}
          </Card>
        </>
      )}

      <ConfirmDialog
        open={confirm}
        title="Remplacer les données ?"
        message={
          <>
            Toutes les données actuelles de ce téléphone (clients, biens, photos, envois, réglages) seront <strong>remplacées</strong> par celles de la sauvegarde. Le code de
            verrouillage de ce téléphone est conservé.
          </>
        }
        confirmLabel="Restaurer"
        danger={false}
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          if (!parsed) return
          try {
            const res = await restoreBackup(db, parsed)
            onMessage(`Restauré : ${res.clients} client(s), ${res.biens} bien(s), ${res.photos} photo(s) ✓`)
            resetImport()
          } catch (e) {
            setImportError(`Restauration impossible (${e instanceof Error ? e.message : 'erreur'}). Vos données n’ont pas été modifiées.`)
          } finally {
            setConfirm(false)
            void refreshStorage()
          }
        }}
      />
    </>
  )
}
