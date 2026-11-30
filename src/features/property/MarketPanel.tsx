import { useState } from 'react'
import type { MarketStats } from '../../lib/dvf'
import { lookupMarket, type MarketLookup } from '../../lib/dvfApi'
import { formatEur } from '../../lib/format'
import { Button } from '../../ui/ui'

const mois = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' })
const round100 = (n: number) => Math.round(n / 100) * 100

export function describeMarket(l: MarketLookup, s: MarketStats, comparables: boolean): string {
  const m = l.market
  return [
    `DVF : ${s.n} ventes d’appartements${comparables ? ` de ${m.surface_min} à ${m.surface_max} m²` : ''}`,
    `à moins de ${m.rayon_m} m de ${l.point.label}`,
    `${mois(s.depuis)} – ${mois(s.jusqua)}`,
    `fourchette ${formatEur(round100(s.q1))} – ${formatEur(round100(s.q3))}/m²`,
  ].join(', ')
}

/**
 * Prix du marché autour du bien, à partir des ventes réelles (DVF).
 * Un appui : on localise l'adresse, on lit les ventes voisines, on propose la médiane.
 */
export function MarketPanel({
  adresse,
  codePostal,
  surface,
  current,
  detail,
  onApply,
}: {
  adresse: string
  codePostal: string
  surface: number | null
  current: number | null
  detail: string | null | undefined
  onApply: (m2: number, detail: string) => void
}) {
  const [state, setState] = useState<{ kind: 'idle' } | { kind: 'busy'; step: string } | { kind: 'error'; msg: string } | { kind: 'ok'; data: MarketLookup }>({ kind: 'idle' })
  const canSearch = adresse.trim().length > 2 || /^\d{5}$/.test(codePostal)

  const run = async () => {
    if (!navigator.onLine) return setState({ kind: 'error', msg: 'Pas de réseau : la recherche des ventes nécessite une connexion. Vous pouvez saisir la médiane à la main.' })
    setState({ kind: 'busy', step: 'Localisation de l’adresse…' })
    try {
      const data = await lookupMarket(adresse, codePostal, surface, (step) => setState({ kind: 'busy', step }))
      setState({ kind: 'ok', data })
    } catch (e) {
      setState({ kind: 'error', msg: e instanceof Error ? e.message : 'Recherche impossible.' })
    }
  }

  const choice = (label: string, s: MarketStats, comparables: boolean) => {
    const v = round100(s.mediane)
    return (
      <button
        key={label}
        onClick={() => {
          onApply(v, describeMarket((state as { data: MarketLookup }).data, s, comparables))
          setState({ kind: 'idle' })
        }}
        className={`flex min-h-14 w-full items-center gap-3 rounded-xl border p-3 text-left ${current === v ? 'border-indigo-egk bg-[var(--accent-soft)]' : 'border-[var(--border)]'}`}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{label}</span>
          <span className="block text-xs text-[var(--muted)]">
            {s.n} ventes · {formatEur(round100(s.q1))} à {formatEur(round100(s.q3))}/m²
          </span>
        </span>
        <span className="num text-base font-bold">{formatEur(v)}/m²</span>
      </button>
    )
  }

  return (
    <div className="space-y-2">
      <Button variant="secondary" block disabled={!canSearch || state.kind === 'busy'} onClick={() => void run()}>
        {state.kind === 'busy' ? state.step : current ? 'Recalculer le prix du marché (DVF)' : 'Trouver le prix du marché (DVF)'}
      </Button>
      {!canSearch && <p className="text-xs text-[var(--muted)]">Renseignez l’adresse ou le code postal du bien (dans « Plus d’informations »).</p>}
      {state.kind === 'error' && <p className="text-xs text-corail">{state.msg}</p>}
      {state.kind === 'ok' && state.data.market.tous && (
        <div className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <p className="text-xs text-[var(--muted)]">
            Ventes d’appartements à moins de {state.data.market.rayon_m} m de {state.data.point.label}, {mois(state.data.market.tous.depuis)} – {mois(state.data.market.tous.jusqua)}.
            {state.data.point.precision !== 'housenumber' && ' Sans numéro de rue, le point est le centre de la rue ou du quartier.'} Touchez une valeur pour l’utiliser :
          </p>
          {state.data.market.comparables && choice(`Surfaces comparables (${state.data.market.surface_min}–${state.data.market.surface_max} m²)`, state.data.market.comparables, true)}
          {choice('Tous les appartements', state.data.market.tous, false)}
        </div>
      )}
      {detail && state.kind !== 'ok' && <p className="text-xs text-[var(--muted)]">{detail}</p>}
    </div>
  )
}
