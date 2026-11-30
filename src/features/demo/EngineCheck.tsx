import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/schema'
import { toCalcSettings } from '../../db/repo'
import { calcProperty, recommend } from '../../lib/calc'
import { formatEur, formatPct } from '../../lib/format'
import { REFERENCE_CASES } from './referenceCases'

const NIVEAU: Record<string, string> = {
  aucun: 'Sans travaux',
  embellissement: 'Embellissement',
  complete: 'Rénovation complète',
  premium: 'Rénovation premium',
}

/** Écran de démonstration du Lot 1 : moteur alimenté par les réglages stockés sur le téléphone. */
export function EngineCheck() {
  const settings = useLiveQuery(() => db.settings.get('main'))
  const modelA = useLiveQuery(() => db.fee_models.where('code').equals('A').first())
  if (!settings || !modelA) return <p className="p-4 text-[var(--muted)]">Chargement…</p>

  const s = toCalcSettings(settings)
  const rows = REFERENCE_CASES.map((c, i) => ({ id: i, c, r: calcProperty(c.p, s, modelA) }))
  const reco = recommend(rows.map(({ id, r }) => ({ id, result: r })), settings.critere_reco)

  return (
    <div className="space-y-3">
      <p className="text-sm text-[var(--muted)]">
        Contrôle du moteur sur les 4 biens de référence, modèle {modelA.nom}, notaire {formatPct(settings.notaire_pct)}.
      </p>
      {rows.map(({ id, c, r }) => {
        const ok = Math.abs(r.cout_total - c.attendu) <= 1
        const isReco = reco?.id === id
        return (
          <article key={id} className={`rounded-2xl border bg-[var(--surface)] p-4 ${isReco ? 'border-indigo-egk ring-1 ring-indigo-egk' : 'border-[var(--border)]'}`}>
            <header className="mb-2 flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold leading-tight">{c.titre}</h3>
                <p className="text-xs text-[var(--muted)]">
                  {c.p.surface} m² · {NIVEAU[c.p.niveau]} · DVF {formatEur(c.p.dvf_m2)}/m²
                </p>
              </div>
              {isReco && <span className="shrink-0 rounded-full bg-indigo-egk px-2 py-0.5 text-xs font-medium text-white">Recommandé</span>}
            </header>
            <dl className="num grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
              <dt className="text-[var(--muted)]">Prix cible FAI</dt>
              <dd className="text-right">{formatEur(r.cible_fai)}</dd>
              <dt className="text-[var(--muted)]">Négociation</dt>
              <dd className="text-right">{formatPct(r.gain_nego_pct)}</dd>
              <dt className="text-[var(--muted)]">Travaux + aléas</dt>
              <dd className="text-right text-corail">{formatEur(r.travaux_tot)}</dd>
              <dt className="text-[var(--muted)]">Notaire</dt>
              <dd className="text-right">{formatEur(r.notaire)}</dd>
              <dt className="text-[var(--muted)]">Honoraires</dt>
              <dd className="text-right">{formatEur(r.honoraires)}</dd>
              <dt className="font-semibold">Coût total</dt>
              <dd className="text-right font-semibold">{formatEur(r.cout_total)}</dd>
              <dt className="text-[var(--muted)]">Création de valeur</dt>
              <dd className="text-right">{formatPct(r.creation_valeur_pct)}</dd>
            </dl>
            <p className={`mt-2 text-xs font-medium ${ok ? 'text-vert' : 'text-corail'}`}>
              {ok ? '✓ Conforme au cas de test' : `✗ Attendu ${formatEur(c.attendu)}`}
            </p>
          </article>
        )
      })}
      {reco && (
        <p className="text-xs text-[var(--muted)]">
          Critère de recommandation : {reco.critere === 'creation_valeur' ? 'meilleure création de valeur' : 'plus faible prix de revient au m²'}.
        </p>
      )}
    </div>
  )
}
