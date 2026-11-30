import type { Property } from '../../db/schema'
import { NIVEAU_LABEL, PROPERTY_STATUT } from '../../domain/labels'
import type { CalcResult } from '../../lib/calc'
import { formatEur, formatPct } from '../../lib/format'
import { href } from '../../router/hashRouter'
import { Badge } from '../../ui/ui'
import { CostBar } from './CostBar'

export function PropertyCard({
  p,
  r,
  budget,
  recommended,
  rental,
  rentalFee,
  thumb,
  rendementNet,
  onMove,
  isFirst,
  isLast,
}: {
  p: Property
  r: CalcResult | null
  budget: number | null
  recommended: boolean
  rental: boolean
  rentalFee: number
  thumb?: string
  /** Rendement net de gestion (missions d'investissement). */
  rendementNet?: number | null
  onMove: (dir: -1 | 1) => void
  isFirst: boolean
  isLast: boolean
}) {
  const ecart = r?.ecart_budget ?? null
  return (
    <article
      className={`rounded-2xl border bg-[var(--surface)] ${recommended ? 'border-indigo-egk ring-1 ring-indigo-egk' : 'border-[var(--border)]'} ${
        p.statut === 'ecarte' ? 'opacity-60' : ''
      }`}
    >
      <a href={href({ name: 'bien', id: p.id })} className="block p-4 pb-2 active:bg-[var(--accent-soft)] rounded-t-2xl">
        <header className="mb-2 flex items-start gap-3">
          {thumb ? (
            <img src={thumb} alt="" className="size-14 shrink-0 rounded-xl object-cover" />
          ) : (
            <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-xs text-[var(--muted)]">Photo</span>
          )}
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-base leading-tight font-semibold">{p.intitule}</h3>
            <p className="truncate text-xs text-[var(--muted)]">
              {[p.surface ? `${p.surface} m²` : null, p.code_postal || null, rental ? null : NIVEAU_LABEL.fr[p.niveau]].filter(Boolean).join(' · ')}
            </p>
            <div className="mt-1 flex flex-wrap gap-1">
              {recommended && <Badge tone="indigo">Recommandé</Badge>}
              <Badge tone={p.statut === 'ecarte' ? 'corail' : 'neutral'}>{PROPERTY_STATUT[p.statut]}</Badge>
              {p.selectionne_pour_envoi && <Badge>À envoyer</Badge>}
            </div>
          </div>
        </header>

        {rental ? (
          <dl className="num grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
            <dt className="text-[var(--muted)]">Loyer mensuel</dt>
            <dd className="text-right">{formatEur(p.loyer_mensuel)}</dd>
            <dt className="text-[var(--muted)]">Charges</dt>
            <dd className="text-right">{formatEur(p.charges_locatives)}</dd>
            <dt className="text-[var(--muted)]">Dépôt de garantie</dt>
            <dd className="text-right">{formatEur(p.depot_garantie)}</dd>
            <dt className="text-[var(--muted)]">Honoraires EGK</dt>
            <dd className="text-right">{formatEur(rentalFee)}</dd>
          </dl>
        ) : r ? (
          <>
            <dl className="num grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
              <dt className="text-[var(--muted)]">Prix cible FAI</dt>
              <dd className="text-right">{formatEur(r.cible_fai)}</dd>
              <dt className="text-[var(--muted)]">Négociation</dt>
              <dd className="text-right">{formatPct(r.gain_nego_pct)}</dd>
              <dt className="font-semibold">Coût total</dt>
              <dd className="text-right font-semibold">{formatEur(r.cout_total)}</dd>
              {ecart !== null && (
                <>
                  <dt className="text-[var(--muted)]">Écart budget</dt>
                  <dd className={`text-right font-medium ${ecart >= 0 ? 'text-vert' : 'text-corail'}`}>
                    {ecart >= 0 ? '+' : ''}
                    {formatEur(ecart)}
                  </dd>
                </>
              )}
              <dt className="text-[var(--muted)]">Revient / m²</dt>
              <dd className="text-right">{formatEur(r.revient_m2)}</dd>
              {rendementNet !== undefined && (
                <>
                  <dt className="text-[var(--muted)]">Rendement net</dt>
                  <dd className="text-right font-medium">{rendementNet === null ? 'loyer à saisir' : formatPct(rendementNet)}</dd>
                </>
              )}
              <dt className="text-[var(--muted)]">Création de valeur</dt>
              <dd className="text-right">{formatPct(r.creation_valeur_pct)}</dd>
            </dl>
            <div className="mt-3">
              <CostBar r={r} budget={budget} legend={false} />
            </div>
          </>
        ) : (
          <p className="text-sm text-corail">Saisir la surface et le prix pour lancer le calcul.</p>
        )}
      </a>
      <footer className="flex justify-end gap-1 px-2 pb-2">
        <button aria-label="Monter" disabled={isFirst} onClick={() => onMove(-1)} className="min-h-11 min-w-11 rounded-xl text-[var(--muted)] disabled:opacity-30">
          ↑
        </button>
        <button aria-label="Descendre" disabled={isLast} onClick={() => onMove(1)} className="min-h-11 min-w-11 rounded-xl text-[var(--muted)] disabled:opacity-30">
          ↓
        </button>
      </footer>
    </article>
  )
}
