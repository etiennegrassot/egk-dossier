import type { ReactNode } from 'react'
import type { FeeStructure, Settings } from '../../db/schema'
import { NIVEAU_LABEL } from '../../domain/labels'
import type { CalcResult, NiveauTravaux, PrixMaxMarche } from '../../lib/calc'
import { formatEur, formatPct } from '../../lib/format'

/**
 * Projection lisible de haut en bas :
 * prix affiché − négociation = prix d'achat visé ; + notaire + travaux + honoraires = coût total ;
 * puis le verdict face au budget et au marché.
 */
export function Projection({
  r,
  surface,
  dvf,
  niveau,
  coutM2,
  settings,
  fees,
  budget,
  max,
  onFindMarket,
}: {
  r: CalcResult
  surface: number
  dvf: number | null | undefined
  niveau: NiveauTravaux
  coutM2: number
  settings: Settings
  fees: FeeStructure
  budget: number | null
  max: PrixMaxMarche | null
  onFindMarket: () => void
}) {
  const m2 = (v: number) => `${formatEur(v / surface)}/m²`

  const raisonNego = !dvf
    ? `${formatPct(settings.nego_defaut_pct)} par défaut, faute de prix du marché`
    : r.plafond_nego_atteint
      ? `plafonnée à ${formatPct(settings.nego_max_pct)}`
      : r.gain_nego < 1
        ? 'aucune : l’annonce est sous la valeur du marché'
        : `pour revenir à la valeur du marché${r.travaux > 0 ? `, moins ${formatPct(settings.decote_travaux_pct)} des travaux` : ''}`

  const honDetail = [
    fees.mission_fee ? `${formatEur(fees.mission_fee)} de forfait` : null,
    r.plancher_applique ? `plancher ${formatEur(fees.success_floor)}` : `${formatPct(fees.success_pct)} du prix net`,
    r.bonus_ht > 0 ? `bonus ${formatEur(r.bonus_ht)}` : null,
  ]
    .filter(Boolean)
    .join(' + ')

  const travauxDetail =
    niveau === 'aucun'
      ? 'aucun travaux prévu'
      : `${NIVEAU_LABEL.fr[niveau]} : ${String(surface).replace('.', ',')} m² × ${formatEur(coutM2)} + ${formatPct(settings.aleas_pct)} d’aléas`

  const surMarche = r.creation_valeur_pct !== null ? -r.creation_valeur_pct : null

  return (
    <div className="num">
      {/* Point de départ */}
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <p className="text-xs text-[var(--muted)]">Prix affiché{r.ag > 0 ? ' (frais d’agence inclus)' : ''}</p>
          <p className="font-display text-2xl leading-tight font-bold">{formatEur(r.fai_affiche)}</p>
        </div>
        <p className="text-right text-sm text-[var(--muted)]">
          {String(surface).replace('.', ',')} m²
          <br />
          {m2(r.fai_affiche)}
        </p>
      </div>

      {/* Calcul pas à pas */}
      <ol className="mt-3 space-y-2 border-t border-[var(--border)] pt-3 text-sm">
        <Line sign="−" label="Négociation visée" detail={raisonNego} value={r.gain_nego > 0 ? `−${formatEur(r.gain_nego)}` : '0 €'} tone="vert" extra={r.gain_nego > 0 ? formatPct(r.gain_nego_pct) : undefined} />
        <Line sign="=" label="Prix d’achat visé" detail={r.ag > 0 ? `dont agence ${formatPct(r.ag * 100)} : ${formatEur(r.agence_neg)}` : 'vendu sans frais d’agence'} value={formatEur(r.cible_fai)} strong />
        <Line sign="+" label={`Frais de notaire (${formatPct(settings.notaire_pct)})`} value={formatEur(r.notaire)} />
        <Line sign="+" label="Travaux" detail={travauxDetail} value={formatEur(r.travaux_tot)} tone={r.travaux_tot > 0 ? 'corail' : undefined} />
        <Line sign="+" label={`Honoraires EGK${fees.vat_mode === 'TTC' ? ' TTC' : ''}`} detail={honDetail} value={formatEur(r.honoraires)} />
      </ol>

      {/* Résultat */}
      <div className="mt-3 flex items-baseline justify-between gap-2 rounded-xl bg-indigo-egk px-3 py-2 text-white">
        <div>
          <p className="text-xs opacity-80">= Coût total pour le client</p>
          <p className="font-display text-2xl leading-tight font-bold">{formatEur(r.cout_total)}</p>
        </div>
        <p className="text-right text-sm opacity-90">
          soit {m2(r.cout_total)}
          <br />
          tout compris
        </p>
      </div>

      {/* Verdicts */}
      <div className="mt-3 space-y-2">
        {budget ? (
          <Verdict ok={(r.ecart_budget ?? 0) >= 0} title={`Budget ${formatEur(budget)}`}>
            {(r.ecart_budget ?? 0) >= 0 ? `Reste ${formatEur(r.ecart_budget)} de marge.` : `Dépasse le budget de ${formatEur(-(r.ecart_budget ?? 0))}.`}
          </Verdict>
        ) : null}

        {dvf ? (
          <Verdict ok={max?.deja_ok ?? (surMarche ?? 0) <= 0} title={`Marché : ${formatEur(dvf)}/m² (ventes réelles)`}>
            <span className="block">
              Annonce : {m2(r.net_affiche)} hors frais d’agence, soit{' '}
              <strong>
                {((r.net_affiche / surface - dvf) / dvf) * 100 > 0 ? '+' : ''}
                {formatPct(((r.net_affiche / surface - dvf) / dvf) * 100)}
              </strong>{' '}
              par rapport au marché.
            </span>
            {surMarche !== null && (
              <span className="block">
                Tout compris : {m2(r.cout_total)}, soit{' '}
                <strong>
                  {surMarche > 0 ? '+' : ''}
                  {formatPct(surMarche)}
                </strong>{' '}
                {surMarche > 0 ? 'au-dessus' : 'en dessous'} du marché.
              </span>
            )}
            {max && !max.deja_ok && (
              <span className="mt-1 block font-medium">
                Pour que le client ne paie pas plus que le marché, tout compris : prix d’achat maximum {formatEur(max.fai)}
                {r.ag > 0 ? ' FAI' : ''} ({max.baisse_pct >= 100 ? 'impossible' : `−${formatPct(max.baisse_pct)} sur l’annonce`}).
              </span>
            )}
            {max?.deja_ok && <span className="mt-1 block font-medium">Même tout compris, le client ne paie pas plus que le marché.</span>}
          </Verdict>
        ) : (
          <div className="rounded-xl border border-corail/40 bg-corail/10 p-3 text-sm">
            <p className="font-medium">Prix du marché non renseigné</p>
            <p className="text-[var(--muted)]">Sans lui, la négociation est fixée à {formatPct(settings.nego_defaut_pct)} par défaut et on ne peut pas juger si le bien est compétitif.</p>
            <button onClick={onFindMarket} className="mt-2 min-h-11 w-full rounded-xl bg-indigo-egk text-sm font-medium text-white">
              Trouver le prix du marché
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function Line({ sign, label, detail, value, extra, strong, tone }: { sign: string; label: string; detail?: string; value: string; extra?: string; strong?: boolean; tone?: 'vert' | 'corail' }) {
  return (
    <li className={`flex items-start gap-2 ${strong ? 'font-semibold' : ''}`}>
      <span className="w-3 shrink-0 text-center text-[var(--muted)]" aria-hidden>
        {sign}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block">{label}</span>
        {detail && <span className="block text-xs font-normal text-[var(--muted)]">{detail}</span>}
      </span>
      <span className={`text-right whitespace-nowrap ${tone === 'vert' ? 'text-vert' : tone === 'corail' ? 'text-corail' : ''}`}>
        {value}
        {extra && <span className="block text-xs text-[var(--muted)]">{extra}</span>}
      </span>
    </li>
  )
}

function Verdict({ ok, title, children }: { ok: boolean; title: string; children: ReactNode }) {
  return (
    <div className={`rounded-xl border p-3 text-sm ${ok ? 'border-vert/40 bg-vert/10' : 'border-corail/40 bg-corail/10'}`}>
      <p className="font-medium">
        <span className={ok ? 'text-vert' : 'text-corail'}>{ok ? '✓ ' : '! '}</span>
        {title}
      </p>
      <div className="text-[var(--text)]">{children}</div>
    </div>
  )
}
