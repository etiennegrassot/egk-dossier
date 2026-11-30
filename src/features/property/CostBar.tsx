import type { CalcResult } from '../../lib/calc'
import { formatEur } from '../../lib/format'

export const COST_SEGMENTS = [
  { key: 'cible_fai', label: 'Prix FAI négocié', color: '#3F3A96' },
  { key: 'notaire', label: 'Notaire', color: '#8F8AD6' },
  { key: 'travaux_tot', label: 'Travaux + aléas', color: '#F0764A' },
  { key: 'honoraires', label: 'Honoraires EGK', color: '#C9C6EE' },
] as const

/** Barre empilée des coûts, avec repère du budget s'il est renseigné. */
export function CostBar({ r, budget, legend = true }: { r: CalcResult; budget: number | null | undefined; legend?: boolean }) {
  const b = budget && budget > 0 ? budget : null
  const max = Math.max(r.cout_total, b ?? 0) * 1.04
  const budgetPos = b ? (b / max) * 100 : null
  const over = b !== null && r.cout_total > b
  return (
    <div>
      <div
        className="relative h-5 w-full overflow-visible rounded-full bg-[var(--accent-soft)]"
        role="img"
        aria-label={`Coût total ${formatEur(r.cout_total)}${b ? `, budget ${formatEur(b)}` : ''}`}
      >
        <div className="flex h-full overflow-hidden rounded-full">
          {COST_SEGMENTS.map((s) => (
            <div key={s.key} style={{ width: `${(r[s.key] / max) * 100}%`, background: s.color }} className="h-full border-r border-[var(--surface)] last:border-r-0" />
          ))}
        </div>
        {budgetPos !== null && (
          <div className="absolute -top-1.5 -bottom-1.5 w-0.5" style={{ left: `${budgetPos}%`, background: over ? '#F0764A' : '#2F7D5B' }}>
            <span
              className={`num absolute -top-5 -translate-x-1/2 text-[10px] font-semibold whitespace-nowrap ${over ? 'text-corail' : 'text-vert'}`}
            >
              Budget
            </span>
          </div>
        )}
      </div>
      {legend && (
        <ul className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1 text-xs text-[var(--muted)] sm:grid-cols-2">
          {COST_SEGMENTS.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span className="size-2.5 shrink-0 rounded-sm" style={{ background: s.color }} />
              <span className="truncate">{s.label}</span>
              <span className="num ml-auto text-[var(--text)]">{formatEur(r[s.key])}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
