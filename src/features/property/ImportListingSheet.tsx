import { useMemo, useState } from 'react'
import { createProperty } from '../../db/actions'
import { db, type Property } from '../../db/schema'
import { formatEur, formatPct } from '../../lib/format'
import { parseListing, type ParsedListing } from '../../lib/listingParser'
import { navigate } from '../../router/hashRouter'
import { Button, Sheet } from '../../ui/ui'

type Row = { key: string; label: string; value: string; apply: (p: Partial<Property>) => void }

function rowsOf(r: ParsedListing): Row[] {
  const rows: Row[] = []
  const add = (key: string, label: string, value: string, apply: Row['apply']) => rows.push({ key, label, value, apply })
  if (r.intitule) add('intitule', 'Intitulé', r.intitule, (p) => (p.intitule = r.intitule))
  if (r.prix) add('prix', 'Prix affiché', formatEur(r.prix), (p) => (p.prix = r.prix))
  if (r.surface) add('surface', 'Surface', `${String(r.surface).replace('.', ',')} m²`, (p) => (p.surface = r.surface))
  if (r.source)
    add('source', 'Vendeur', r.source === 'particulier' ? 'Particulier' : `Agence, ${formatPct(r.agence_pct ?? 0)} à la charge de l’acquéreur`, (p) => {
      p.source = r.source
      if (r.agence_pct !== undefined) p.agence_pct = r.agence_pct
    })
  if (r.code_postal) add('code_postal', 'Code postal', r.code_postal, (p) => (p.code_postal = r.code_postal ?? ''))
  if (r.adresse) add('adresse', 'Adresse', r.adresse, (p) => (p.adresse = r.adresse ?? ''))
  if (r.etage !== undefined) add('etage', 'Étage', r.etage === 0 ? 'Rez-de-chaussée' : `${r.etage}e`, (p) => (p.etage = r.etage ?? null))
  if (r.ascenseur !== undefined) add('ascenseur', 'Ascenseur', r.ascenseur ? 'Oui' : 'Non', (p) => (p.ascenseur = !!r.ascenseur))
  if (r.dpe) add('dpe', 'DPE', r.dpe, (p) => (p.dpe = r.dpe ?? null))
  if (r.charges_mensuelles) add('charges', 'Charges', `${formatEur(r.charges_mensuelles)} / mois`, (p) => (p.charges_mensuelles = r.charges_mensuelles ?? null))
  const details = [r.chambres ? `${r.chambres} chambre${r.chambres > 1 ? 's' : ''}` : null, ...r.atouts].filter(Boolean)
  if (details.length) add('note', 'Note pour le client', details.join(', '), (p) => (p.note_client = capitalize(details.join(', ')) + '.'))
  if (r.lien_annonce) add('lien', 'Lien de l’annonce', r.lien_annonce, (p) => (p.lien_annonce = r.lien_annonce ?? ''))
  return rows
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Crée un bien à partir du texte d'une annonce (copié, ou lu sur une photo avec « Texte en direct »). */
export function ImportListingSheet({ open, missionId, onClose }: { open: boolean; missionId: string; onClose: () => void }) {
  const [text, setText] = useState('')
  const [excluded, setExcluded] = useState<Set<string>>(new Set())
  const parsed = useMemo(() => (text.trim().length > 10 ? parseListing(text) : null), [text])
  const rows = useMemo(() => (parsed ? rowsOf(parsed) : []), [parsed])
  const canPaste = typeof navigator !== 'undefined' && !!navigator.clipboard?.readText

  const reset = () => {
    setText('')
    setExcluded(new Set())
  }

  return (
    <Sheet
      open={open}
      title="Bien depuis une annonce"
      onClose={() => {
        reset()
        onClose()
      }}
    >
      <div className="space-y-3">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-[var(--muted)]">
          <li>Copiez le texte de l’annonce (site, appli, e-mail de l’agence).</li>
          <li>
            Sur une <strong>photo ou une capture d’écran</strong> : ouvrez-la dans Photos, appuyez longuement sur le texte, « Tout sélectionner » puis « Copier ».
          </li>
          <li>Collez ci-dessous : les informations sont reconnues automatiquement.</li>
        </ol>
        {canPaste && (
          <Button
            variant="secondary"
            block
            onClick={async () => {
              try {
                setText(await navigator.clipboard.readText())
              } catch {
                /* l’utilisateur a refusé : il peut coller à la main */
              }
            }}
          >
            Coller le texte copié
          </Button>
        )}
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={5}
          placeholder="Ou collez le texte ici…"
          aria-label="Texte de l’annonce"
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-base outline-none focus:border-indigo-egk"
        />

        {parsed && (
          <div>
            <p className="mb-1 text-sm font-medium">{rows.length ? 'Informations trouvées (touchez pour exclure)' : 'Aucune information reconnue.'}</p>
            <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
              {rows.map((r) => {
                const off = excluded.has(r.key)
                return (
                  <li key={r.key}>
                    <button
                      className={`flex min-h-11 w-full items-start gap-3 px-3 py-2 text-left text-sm ${off ? 'opacity-40 line-through' : ''}`}
                      onClick={() =>
                        setExcluded((s) => {
                          const n = new Set(s)
                          if (n.has(r.key)) n.delete(r.key)
                          else n.add(r.key)
                          return n
                        })
                      }
                    >
                      <span className={`mt-0.5 ${off ? 'text-[var(--muted)]' : 'text-vert'}`}>{off ? '○' : '✓'}</span>
                      <span className="w-28 shrink-0 text-[var(--muted)]">{r.label}</span>
                      <span className="num min-w-0 flex-1 break-words">{r.value}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
            {rows.length > 0 && !parsed.prix && <p className="mt-1 text-xs text-corail">Prix non trouvé : à saisir sur la fiche.</p>}
            {rows.length > 0 && !parsed.surface && <p className="mt-1 text-xs text-corail">Surface non trouvée : à saisir sur la fiche.</p>}
          </div>
        )}

        <Button
          block
          disabled={!rows.length}
          onClick={async () => {
            const id = await createProperty(db, missionId)
            const patch: Partial<Property> = {}
            rows.filter((r) => !excluded.has(r.key)).forEach((r) => r.apply(patch))
            await db.properties.update(id, { ...patch, updated_at: Date.now() })
            reset()
            onClose()
            navigate({ name: 'bien', id })
          }}
        >
          Créer le bien
        </Button>
        <p className="text-xs text-[var(--muted)]">
          Le texte est analysé sur le téléphone, rien n’est envoyé. Vérifiez ensuite la fiche : médiane DVF et niveau de travaux restent à renseigner.
        </p>
      </div>
    </Sheet>
  )
}
