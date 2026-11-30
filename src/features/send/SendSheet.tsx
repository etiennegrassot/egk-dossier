import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import logoUrl from '../../../assets-src/logo-egk.jpg'
import { newId } from '../../db/repo'
import { db, type Client, type Envoi, type Mission } from '../../db/schema'
import type { Lang } from '../../lib/format'
import { fileName, firstName, T } from '../../pdf/i18n'
import { buildDossier, versionChiffres } from '../../pdf/model'
import { Button, Segmented, Sheet, Toggle } from '../../ui/ui'

type Ready = { file: File; url: string; version: string; ids: string[] }

/** Numéro pour wa.me : chiffres seulement, indicatif international sans « + ». */
export function waNumber(tel: string): string {
  let d = tel.replace(/[^\d+]/g, '')
  if (d.startsWith('+')) d = d.slice(1)
  else if (d.startsWith('00')) d = d.slice(2)
  else if (d.startsWith('0') && d.length === 10) d = `33${d.slice(1)}` // numéro français saisi sans indicatif
  return d
}

/**
 * Envoi au client : on choisit les biens, la langue et l'affichage des honoraires, le PDF est généré
 * sur le téléphone, puis partagé (feuille de partage native) ou envoyé par WhatsApp / e-mail.
 */
export function SendSheet({
  open,
  onClose,
  client,
  mission,
  preselect,
  onSent,
}: {
  open: boolean
  onClose: () => void
  client: Client
  mission: Mission
  /** Biens cochés à l'ouverture (sinon : ceux marqués « à envoyer »). */
  preselect?: string[]
  onSent: (msg: string) => void
}) {
  const settings = useLiveQuery(() => db.settings.get('main'))
  const props = useLiveQuery(() => db.properties.where('mission_id').equals(mission.id).sortBy('rang'), [mission.id])
  const [ids, setIds] = useState<Set<string>>(new Set())
  const [lang, setLang] = useState<Lang>(client.langue)
  const [showFees, setShowFees] = useState(true)
  const [message, setMessage] = useState('')
  const [edited, setEdited] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState<Ready | null>(null)

  // Réinitialise à chaque ouverture.
  useEffect(() => {
    if (!open || !props) return
    setIds(new Set(preselect ?? props.filter((p) => p.selectionne_pour_envoi && p.statut !== 'ecarte').map((p) => p.id)))
    setLang(client.langue)
    setEdited(false)
    setReady(null)
    setError(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, props === undefined])

  const signature = settings?.consultant.signature || settings?.consultant.nom || 'EGK Consulting'
  const defaultMessage = useMemo(() => T[lang].message(firstName(client.nom), Math.max(ids.size, 1), signature), [lang, client.nom, ids.size, signature])
  useEffect(() => {
    if (!edited) setMessage(defaultMessage)
  }, [defaultMessage, edited])

  // Libère l'URL du PDF.
  useEffect(() => () => {
    if (ready) URL.revokeObjectURL(ready.url)
  }, [ready])

  const valid = (props ?? []).filter((p) => p.surface > 0 && p.prix > 0)
  const canShareFiles = (f: File) => typeof navigator.canShare === 'function' && navigator.canShare({ files: [f] })

  const generate = async () => {
    if (!settings || ids.size === 0) return
    setBusy(true)
    setError(null)
    try {
      const data = await buildDossier(db, { client, mission, settings, propertyIds: [...ids], lang, showFees, logoUrl })
      const { renderDossier } = await import('../../pdf/generate')
      const blob = await renderDossier(data)
      const file = new File([blob], fileName(lang, client.nom), { type: 'application/pdf' })
      setReady({ file, url: URL.createObjectURL(file), version: versionChiffres(data), ids: data.biens.map((b) => b.id) })
    } catch (e) {
      setError(`Le PDF n’a pas pu être créé (${e instanceof Error ? e.message : 'erreur inconnue'}).`)
    } finally {
      setBusy(false)
    }
  }

  const record = async (canal: Envoi['canal']) => {
    if (!ready) return
    await db.envois.add({ id: newId(), client_id: client.id, date: Date.now(), canal, property_ids: ready.ids, fichier: ready.file.name, version_chiffres: ready.version })
  }

  const share = async () => {
    if (!ready) return
    try {
      await navigator.share({ files: [ready.file], title: T[lang].sujet, text: message })
      await record('partage')
      onSent('Dossier envoyé ✓')
      onClose()
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') setError('Le partage a échoué. Utilisez le téléchargement ci-dessous.')
    }
  }

  const hint = lang === 'fr' ? '\n\n(Le dossier PDF est joint à ce message.)' : '\n\n(The PDF file is attached to this message.)'
  const waHref = `https://wa.me/${client.telephone ? waNumber(client.telephone) : ''}?text=${encodeURIComponent(message)}`
  const mailHref = `mailto:${encodeURIComponent(client.email)}?subject=${encodeURIComponent(T[lang].sujet)}&body=${encodeURIComponent(message + hint)}`

  return (
    <Sheet open={open} title="Envoyer au client" onClose={onClose}>
      {!ready ? (
        <div className="space-y-4">
          <div>
            <p className="mb-1 text-sm font-medium text-[var(--muted)]">Biens à inclure</p>
            {valid.length === 0 && <p className="text-sm text-corail">Aucun bien complet (surface et prix) dans cette mission.</p>}
            <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
              {valid.map((p) => {
                const on = ids.has(p.id)
                return (
                  <li key={p.id}>
                    <button
                      className="flex min-h-12 w-full items-center gap-3 px-3 text-left"
                      onClick={() =>
                        setIds((s) => {
                          const n = new Set(s)
                          if (on) n.delete(p.id)
                          else n.add(p.id)
                          return n
                        })
                      }
                      aria-pressed={on}
                    >
                      <span className={`flex size-6 shrink-0 items-center justify-center rounded-md border-2 ${on ? 'border-indigo-egk bg-indigo-egk text-white' : 'border-[var(--border)]'}`}>{on ? '✓' : ''}</span>
                      <span className="min-w-0 flex-1 truncate text-sm">{p.intitule}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
          <Segmented label="Langue du dossier" value={lang} onChange={setLang} options={[{ value: 'fr', label: 'Français' }, { value: 'en', label: 'English' }]} />
          <Toggle label="Afficher les honoraires EGK" hint={showFees ? 'Inclus dans le coût total et détaillés' : 'Coût présenté hors honoraires'} checked={showFees} onChange={setShowFees} />
          <div>
            <label htmlFor="send-msg" className="mb-1 block text-sm font-medium text-[var(--muted)]">
              Message d’accompagnement
            </label>
            <textarea
              id="send-msg"
              value={message}
              onChange={(e) => {
                setEdited(true)
                setMessage(e.target.value)
              }}
              rows={7}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-base outline-none focus:border-indigo-egk"
            />
          </div>
          {error && <p className="text-sm text-corail">{error}</p>}
          <Button block disabled={busy || ids.size === 0} onClick={() => void generate()}>
            {busy ? 'Création du dossier…' : `Créer le dossier PDF (${ids.size} bien${ids.size > 1 ? 's' : ''})`}
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="rounded-xl bg-[var(--accent-soft)] p-3 text-sm">
            <p className="font-medium">Dossier prêt ✓</p>
            <p className="text-[var(--muted)]">
              {ready.file.name} · {(ready.file.size / 1024 / 1024).toFixed(1).replace('.', ',')} Mo
            </p>
          </div>
          {canShareFiles(ready.file) ? (
            <Button block onClick={() => void share()}>
              Partager (WhatsApp, Mail, Messages…)
            </Button>
          ) : (
            <p className="text-sm text-[var(--muted)]">
              Ce téléphone ne permet pas de partager un fichier directement. Téléchargez le PDF, puis joignez-le au message WhatsApp ou à l’e-mail.
            </p>
          )}
          <a
            href={ready.url}
            download={ready.file.name}
            onClick={() => void record('telechargement')}
            className="flex min-h-11 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-sm font-medium text-indigo-egk dark:text-[#c9c5ff]"
          >
            Télécharger le PDF
          </a>
          <div className="grid grid-cols-2 gap-2">
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void record('whatsapp')}
              className="flex min-h-11 items-center justify-center rounded-xl border border-[var(--border)] text-sm font-medium"
            >
              WhatsApp
            </a>
            <a href={mailHref} onClick={() => void record('email')} className="flex min-h-11 items-center justify-center rounded-xl border border-[var(--border)] text-sm font-medium">
              E-mail
            </a>
          </div>
          <p className="text-xs text-[var(--muted)]">WhatsApp et e-mail ouvrent le message pré-rempli : pensez à y joindre le PDF téléchargé.</p>
          {error && <p className="text-sm text-corail">{error}</p>}
          <Button variant="ghost" block onClick={() => setReady(null)}>
            ← Modifier le dossier
          </Button>
        </div>
      )}
    </Sheet>
  )
}
