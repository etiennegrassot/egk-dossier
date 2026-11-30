import type { ReactNode } from 'react'
import type { FeeStructure, Settings } from '../../db/schema'
import { NIVEAU_LABEL } from '../../domain/labels'
import type { CalcResult, NiveauTravaux, PrixMaxMarche } from '../../lib/calc'
import { formatEur, formatPct } from '../../lib/format'
import { DPE_REGLE_A_JOUR_AU, dpeStatut, rendement, TYPE_LOCATION_LABEL, type TypeLocation } from '../../domain/invest'

export interface InvestInfo {
  comptant: boolean
  type_location: TypeLocation
  occupation_pct: number
  gestion_pct: number
  loyer_mensuel: number | null | undefined
  dpe: string | null | undefined
}

const PRESETS = [10, 15, 20, 25, 30]
const NEGO_MAX_SLIDER = 30

/**
 * Simulateur en direct, à manipuler devant le client :
 * prix affiché → négociation (curseur) → nouveau prix FAI / hors FAI → enveloppes notaire et travaux
 * → honoraires → coût total → verdicts budget et marché.
 */
export function Projection({
  r,
  autoPct,
  surface,
  dvf,
  niveau,
  coutM2,
  settings,
  fees,
  budget,
  max,
  invest,
  onNego,
  onFindMarket,
}: {
  r: CalcResult
  /** Négociation que donnerait la règle automatique EGK. */
  autoPct: number
  surface: number
  dvf: number | null | undefined
  niveau: NiveauTravaux
  coutM2: number
  settings: Settings
  fees: FeeStructure
  budget: number | null
  max: PrixMaxMarche | null
  invest?: InvestInfo
  onNego: (pct: number | null) => void
  onFindMarket: () => void
}) {
  const s = String(surface).replace('.', ',')
  const m2 = (v: number) => `${formatEur(v / surface)}/m²`
  const pct = Math.round(r.gain_nego_pct * 10) / 10
  const manuel = r.nego_mode === 'manuel'
  const agence = r.ag > 0

  const travauxDetail =
    niveau === 'aucun' ? 'Aucun travaux prévu' : `${NIVEAU_LABEL.fr[niveau]} : ${s} m² × ${formatEur(coutM2)} + ${formatPct(settings.aleas_pct)} d’aléas`
  const honDetail = [
    fees.mission_fee ? `${formatEur(fees.mission_fee)} de forfait` : null,
    r.plancher_applique ? `plancher ${formatEur(fees.success_floor)}` : `${formatPct(fees.success_pct)} du prix hors FAI`,
    r.bonus_ht > 0 ? `bonus négociation ${formatEur(r.bonus_ht)}` : null,
  ]
    .filter(Boolean)
    .join(' + ')
  const surMarche = r.creation_valeur_pct !== null ? -r.creation_valeur_pct : null
  const rdt = invest ? rendement(r.cout_total, invest.loyer_mensuel, invest.occupation_pct, invest.gestion_pct) : null
  const dpe = invest ? dpeStatut(invest.dpe) : null

  return (
    <div className="num">
      {/* 1. Prix affiché */}
      <p className="text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">Prix affiché</p>
      <div className="mt-1 grid grid-cols-2 gap-2">
        <Tile label={agence ? 'Prix FAI' : 'Prix'} value={formatEur(r.fai_affiche)} sub={m2(r.fai_affiche)} />
        <Tile label="Prix hors FAI" value={formatEur(r.net_affiche)} sub={agence ? `agence ${formatPct(r.ag * 100)} : ${formatEur(r.fai_affiche - r.net_affiche)}` : 'sans frais d’agence'} />
      </div>

      {/* 2. Négociation */}
      <div className="mt-4 rounded-2xl bg-[var(--accent-soft)] p-3">
        <div className="flex items-baseline justify-between">
          <p className="text-sm font-semibold">Négociation</p>
          <p className="font-display text-3xl font-bold text-indigo-egk dark:text-[#c9c5ff]">
            −{formatPct(pct)}
          </p>
        </div>
        {invest?.comptant && (
          <p className="mt-1 inline-block rounded-full bg-vert/15 px-2 py-0.5 text-xs font-medium text-vert">
            Achat comptant, sans condition suspensive de prêt
          </p>
        )}
        <input
          type="range"
          min={0}
          max={NEGO_MAX_SLIDER}
          step={0.5}
          value={Math.min(pct, NEGO_MAX_SLIDER)}
          onChange={(e) => onNego(Number(e.target.value))}
          aria-label="Négociation en pourcentage du prix affiché"
          className="mt-2 h-11 w-full cursor-pointer accent-[#3F3A96]"
        />
        <div className="flex justify-between text-[10px] text-[var(--muted)]" aria-hidden>
          <span>0 %</span>
          <span>10 %</span>
          <span>20 %</span>
          <span>30 %</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p}
              onClick={() => onNego(p)}
              aria-pressed={manuel && pct === p}
              className={`min-h-10 min-w-12 rounded-full px-3 text-sm font-medium ${manuel && pct === p ? 'bg-indigo-egk text-white' : 'bg-[var(--surface)] text-[var(--text)]'}`}
            >
              {p} %
            </button>
          ))}
          <button
            onClick={() => onNego(null)}
            aria-pressed={!manuel}
            className={`min-h-10 rounded-full px-3 text-sm font-medium ${!manuel ? 'bg-indigo-egk text-white' : 'bg-[var(--surface)] text-[var(--text)]'}`}
          >
            Règle EGK ({formatPct(autoPct)})
          </button>
        </div>
        <p className="mt-2 text-xs text-[var(--muted)]">
          {manuel
            ? `Simulation : ${formatPct(pct)} de négociation sur le prix affiché.`
            : !dvf
              ? `Règle EGK : ${formatPct(settings.nego_defaut_pct)} par défaut, faute de prix du marché.`
              : r.plafond_nego_atteint
                ? `Règle EGK : valeur du marché, plafonnée à ${formatPct(settings.nego_max_pct)}.`
                : 'Règle EGK : retour à la valeur du marché, moins la moitié des travaux.'}
        </p>
      </div>

      {/* 3. Nouveau prix */}
      <p className="mt-4 text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">Nouveau prix</p>
      <div className="mt-1 grid grid-cols-2 gap-2">
        <Tile label={agence ? 'Prix FAI négocié' : 'Prix négocié'} value={formatEur(r.cible_fai)} sub={m2(r.cible_fai)} strong />
        <Tile label="Prix hors FAI" value={formatEur(r.cible_net)} sub={agence ? `agence ${formatPct(r.ag * 100)} : ${formatEur(r.agence_neg)}` : 'net vendeur'} strong />
      </div>
      <p className="mt-1 text-right text-sm text-vert">Économie : {formatEur(r.gain_nego)}</p>

      {/* 4. Enveloppes */}
      <p className="mt-4 text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">Enveloppes</p>
      <ul className="mt-1 space-y-2 text-sm">
        <Line label="Notaire" detail={`${formatPct(settings.notaire_pct)} du prix hors FAI`} value={formatEur(r.notaire)} />
        <Line label="Travaux" detail={travauxDetail} value={formatEur(r.travaux_tot)} tone={r.travaux_tot > 0 ? 'corail' : undefined} />
        <Line label={`Honoraires EGK${fees.vat_mode === 'TTC' ? ' TTC' : ''}`} detail={honDetail} value={formatEur(r.honoraires)} />
      </ul>

      {/* 5. Total */}
      <div className="mt-3 flex items-baseline justify-between gap-2 rounded-xl bg-indigo-egk px-3 py-2 text-white">
        <div>
          <p className="text-xs opacity-80">Coût total pour le client</p>
          <p className="font-display text-2xl leading-tight font-bold">{formatEur(r.cout_total)}</p>
        </div>
        <p className="text-right text-sm opacity-90">
          soit {m2(r.cout_total)}
          <br />
          tout compris
        </p>
      </div>

      {/* Rendement (investissement) */}
      {invest && (
        <div className="mt-3 rounded-xl border border-[var(--border)] p-3 text-sm">
          <p className="text-xs font-semibold tracking-wide text-[var(--muted)] uppercase">Rendement · {TYPE_LOCATION_LABEL[invest.type_location]}</p>
          {rdt ? (
            <>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Tile label="Rendement brut" value={formatPct(rdt.brut_pct)} sub={`${formatEur(rdt.loyer_annuel)} de loyer par an`} />
                <Tile label="Rendement net de gestion" value={formatPct(rdt.net_pct)} sub={`${formatEur(rdt.revenu_net)} par an`} strong />
              </div>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Hypothèses : {formatEur(invest.loyer_mensuel)}/mois hors charges, occupation {formatPct(invest.occupation_pct)}, gestion {formatPct(invest.gestion_pct)}. Rendement calculé sur le coût total, avant charges de copropriété, taxe foncière et impôts.
              </p>
            </>
          ) : (
            <p className="mt-1 text-[var(--muted)]">Saisissez le loyer mensuel visé pour voir le rendement.</p>
          )}
        </div>
      )}

      {/* 6. Verdicts */}
      <div className="mt-3 space-y-2">
        {budget ? (
          <Verdict ok={(r.ecart_budget ?? 0) >= 0} title={`Budget ${formatEur(budget)}`}>
            {(r.ecart_budget ?? 0) >= 0 ? `Reste ${formatEur(r.ecart_budget)} de marge.` : `Dépasse le budget de ${formatEur(-(r.ecart_budget ?? 0))}.`}
          </Verdict>
        ) : null}
        {dpe && dpe.niveau !== 'ok' && (
          <Verdict ok={false} title={dpe.niveau === 'interdit' ? 'DPE : location interdite en l’état' : 'DPE : échéance à anticiper'}>
            {dpe.message}
            <span className="mt-1 block text-xs text-[var(--muted)]">Règles à jour au {DPE_REGLE_A_JOUR_AU}.</span>
          </Verdict>
        )}
        {dvf ? (
          <Verdict ok={(surMarche ?? 0) <= 0} title={`Marché : ${formatEur(dvf)}/m² (ventes réelles)`}>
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
            {max && !max.deja_ok && max.baisse_pct < 100 && (
              <span className="mt-1 block">
                Pour ne pas dépasser le marché tout compris : négociation de <strong>{formatPct(max.baisse_pct)}</strong>, soit {formatEur(max.fai)}
                {agence ? ' FAI' : ''}.{' '}
                <button className="font-medium text-indigo-egk underline dark:text-[#c9c5ff]" onClick={() => onNego(Math.round(max.baisse_pct * 2) / 2)}>
                  Simuler
                </button>
              </span>
            )}
          </Verdict>
        ) : (
          <div className="rounded-xl border border-corail/40 bg-corail/10 p-3 text-sm">
            <p className="font-medium">Prix du marché non renseigné</p>
            <p className="text-[var(--muted)]">Il permet de juger si le prix, négociation comprise, est compétitif.</p>
            <button onClick={onFindMarket} className="mt-2 min-h-11 w-full rounded-xl bg-indigo-egk text-sm font-medium text-white">
              Trouver le prix du marché
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function Tile({ label, value, sub, strong }: { label: string; value: string; sub?: string; strong?: boolean }) {
  return (
    <div className={`rounded-xl border p-2.5 ${strong ? 'border-indigo-egk bg-[var(--surface)]' : 'border-[var(--border)]'}`}>
      <p className="text-xs text-[var(--muted)]">{label}</p>
      <p className={`leading-tight font-bold ${strong ? 'text-lg' : 'text-base'}`}>{value}</p>
      {sub && <p className="text-xs text-[var(--muted)]">{sub}</p>}
    </div>
  )
}

function Line({ label, detail, value, tone }: { label: string; detail?: string; value: string; tone?: 'corail' }) {
  return (
    <li className="flex items-start gap-2">
      <span className="min-w-0 flex-1">
        <span className="block">{label}</span>
        {detail && <span className="block text-xs text-[var(--muted)]">{detail}</span>}
      </span>
      <span className={`text-right font-medium whitespace-nowrap ${tone === 'corail' ? 'text-corail' : ''}`}>{value}</span>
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
