import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { DEMO_CLIENT_NAME, feeFromModel, loadDemoData } from '../../db/actions'
import { db, type FeeModel, type Settings } from '../../db/schema'
import { computeMission } from '../../domain/compute'
import { compareFees, sameFees, type FeeCell, type FeeOption } from '../../domain/feesCompare'
import { MISSION_TYPE } from '../../domain/labels'
import { formatEur, formatPct } from '../../lib/format'
import { href, navigate } from '../../router/hashRouter'
import { Badge, Button, Card, ConfirmDialog, Empty, SectionTitle, Select, useToast } from '../../ui/ui'
import { EngineCheck } from '../demo/EngineCheck'

const LAST_KEY = 'egk.honoraires.mission'
const readLast = () => {
  try {
    return localStorage.getItem(LAST_KEY)
  } catch {
    return null
  }
}
const writeLast = (v: string) => {
  try {
    localStorage.setItem(LAST_KEY, v)
  } catch {
    /* navigation privée : sans importance */
  }
}

/** Simulateur : compare les modèles d'honoraires A/B/C sur les biens d'une mission d'achat. */
export function FeesPage() {
  const data = useLiveQuery(async () => {
    const [clients, missions, models, settings] = await Promise.all([
      db.clients.orderBy('updated_at').reverse().toArray(),
      db.missions.toArray(),
      db.fee_models.orderBy('code').toArray(),
      db.settings.get('main'),
    ])
    const choices = clients.flatMap((c) =>
      missions.filter((m) => m.client_id === c.id && m.type !== 'location').map((m) => ({ client: c, mission: m })),
    )
    return { choices, models, settings }
  })
  const [missionId, setMissionId] = useState<string | null>(readLast)

  if (!data?.settings) return null
  const { choices, models, settings } = data

  if (choices.length === 0)
    return (
      <Empty title="Aucune mission d’achat">
        <p>Le simulateur compare les modèles d’honoraires sur les biens d’une mission. Créez un client, ou chargez la démonstration.</p>
        <Button
          variant="secondary"
          className="mt-3"
          onClick={async () => {
            const id = await loadDemoData(db)
            const m = await db.missions.where('client_id').equals(id).first()
            if (m) {
              writeLast(m.id)
              setMissionId(m.id)
            }
          }}
        >
          Charger « {DEMO_CLIENT_NAME} »
        </Button>
      </Empty>
    )

  const current = choices.find((c) => c.mission.id === missionId) ?? choices[0]!
  return (
    <div className="space-y-3">
      <Select
        label="Mission"
        value={current.mission.id}
        onChange={(v) => {
          if (!v) return
          writeLast(v)
          setMissionId(v)
        }}
        options={choices.map((c) => ({ value: c.mission.id, label: `${c.client.nom} — ${MISSION_TYPE[c.mission.type]}` }))}
      />
      <MissionFees key={current.mission.id} missionId={current.mission.id} models={models} settings={settings} />
      <details className="pt-4 text-sm">
        <summary className="cursor-pointer text-[var(--muted)]">Contrôle du moteur de calcul</summary>
        <div className="mt-3">
          <EngineCheck />
        </div>
      </details>
    </div>
  )
}

function MissionFees({ missionId, models, settings }: { missionId: string; models: FeeModel[]; settings: Settings }) {
  const data = useLiveQuery(async () => {
    const mission = await db.missions.get(missionId)
    if (!mission) return null
    const [client, properties] = await Promise.all([db.clients.get(mission.client_id), db.properties.where('mission_id').equals(missionId).sortBy('rang')])
    return { mission, client, properties }
  }, [missionId])
  const [selected, setSelected] = useState<string | null>(null)
  const [applying, setApplying] = useState<FeeModel | null>(null)
  const { toast, toastNode } = useToast()

  const computed = useMemo(() => {
    if (!data) return null
    const { mission, client, properties } = data
    // Référence : les honoraires actuels de la mission, puis les modèles qui en diffèrent.
    const matching = models.find((m) => sameFees(feeFromModel(m), mission.honoraires))
    const ref: FeeOption = matching
      ? { key: matching.id, code: matching.code, nom: matching.nom, fees: mission.honoraires }
      : { key: 'mission', code: '★', nom: `${mission.honoraires.nom} (personnalisé)`, fees: mission.honoraires }
    const options = [ref, ...models.filter((m) => m !== matching).map((m) => ({ key: m.id, code: m.code, nom: m.nom, fees: feeFromModel(m) }))]
    const active = properties.filter((p) => p.statut !== 'ecarte')
    const rows = compareFees(active.length ? active : properties, settings, options, client)
    const { reco } = computeMission(properties, settings, mission, client)
    return { rows, options, reco, ref }
  }, [data, models, settings])

  if (!data || !computed) return null
  const { mission } = data
  const { rows, options, reco, ref } = computed

  if (rows.length === 0)
    return (
      <Empty title="Aucun bien chiffré dans cette mission">
        <p>Ajoutez un bien avec son prix et sa surface pour comparer les honoraires.</p>
        <Button variant="secondary" className="mt-3" onClick={() => navigate({ name: 'client', id: mission.client_id, mission: mission.id })}>
          Ouvrir la fiche client
        </Button>
      </Empty>
    )

  const row = rows.find((r) => r.property.id === selected) ?? rows.find((r) => r.property.id === reco?.id) ?? rows[0]!
  const multi = rows.length > 1

  return (
    <div className="space-y-3">
      {multi && (
        <div>
          <p className="mb-1 text-sm font-medium text-[var(--muted)]">Si le client achète…</p>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
            {rows.map((r) => (
              <button
                key={r.property.id}
                onClick={() => setSelected(r.property.id)}
                aria-pressed={r === row}
                ref={r === row ? (el) => el?.scrollIntoView({ block: 'nearest', inline: 'center' }) : undefined}
                className={`min-h-9 max-w-[60vw] shrink-0 truncate rounded-full px-3 text-sm font-medium ${
                  r === row ? 'bg-indigo-egk text-white' : 'bg-[var(--accent-soft)] text-[var(--muted)]'
                }`}
              >
                {r.property.id === reco?.id ? '★ ' : ''}
                {r.property.intitule || 'Bien sans nom'}
              </button>
            ))}
          </div>
        </div>
      )}
      <p className="text-xs text-[var(--muted)]">
        <a className="underline" href={href({ name: 'bien', id: row.property.id })}>
          {row.property.intitule || 'Bien sans nom'}
        </a>{' '}
        {' · '}
        {row.cells[0]!.result.gain_nego_pct >= 0.05
          ? `prix négocié ${formatEur(row.cells[0]!.result.cible_fai)} FAI (${formatPct(-row.cells[0]!.result.gain_nego_pct)})`
          : `prix affiché ${formatEur(row.cells[0]!.result.cible_fai)} FAI, sans négociation`}
      </p>

      {row.cells.map((cell) => (
        <FeeCard key={cell.option.key} cell={cell} isRef={cell.option === ref} onApply={() => setApplying(models.find((m) => m.id === cell.option.key) ?? null)} />
      ))}

      {multi && (
        <>
          <SectionTitle>Tous les biens</SectionTitle>
          <Card className="overflow-x-auto p-0!">
            <table className="num w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[var(--muted)]">
                  <th className="p-2 font-medium">Bien</th>
                  {options.map((o) => (
                    <th key={o.key} className="p-2 text-right font-medium">
                      {o.code}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.property.id} className={`border-t border-[var(--border)] ${r === row ? 'bg-[var(--accent-soft)]' : ''}`} onClick={() => setSelected(r.property.id)}>
                    <td className="max-w-[9rem] truncate p-2">{r.property.intitule || 'Bien sans nom'}</td>
                    {r.cells.map((c) => (
                      <td key={c.option.key} className="p-2 text-right whitespace-nowrap">
                        {formatEur(c.honoraires)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
      <p className="text-xs text-[var(--muted)]">
        Honoraires pour un bien acheté, forfait mission inclus. Le forfait n’est dû qu’une fois par mission, même si plusieurs biens sont achetés. Les prix négociés sont ceux de la projection de chaque bien.
      </p>

      <ConfirmDialog
        open={!!applying}
        danger={false}
        title="Changer les honoraires de la mission ?"
        message={
          <>
            Les honoraires de cette mission passeront au modèle <b>{applying?.nom}</b>. Les coûts totaux et les prochains dossiers envoyés en tiendront compte. Les PDF déjà envoyés ne changent pas.
          </>
        }
        confirmLabel="Appliquer"
        onCancel={() => setApplying(null)}
        onConfirm={async () => {
          if (applying) await db.missions.update(mission.id, { honoraires: feeFromModel(applying), fee_model_id: applying.id })
          setApplying(null)
          toast('Honoraires de la mission mis à jour')
        }}
      />
      {toastNode}
    </div>
  )
}

function FeeCard({ cell, isRef, onApply }: { cell: FeeCell; isRef: boolean; onApply: () => void }) {
  const { option, result: r } = cell
  const f = option.fees
  const ttc = f.vat_mode === 'TTC'
  const line = (label: string, v: number) => (
    <>
      <dt className="text-[var(--muted)]">{label}</dt>
      <dd className="text-right">{formatEur(v)}</dd>
    </>
  )
  return (
    <Card className={isRef ? 'border-indigo-egk ring-1 ring-indigo-egk' : ''}>
      <header className="mb-2 flex items-start justify-between gap-2">
        <h3 className="font-semibold leading-tight">{option.nom}</h3>
        {isRef ? (
          <Badge tone="indigo">En vigueur</Badge>
        ) : (
          <span className={`num shrink-0 text-sm font-semibold ${cell.delta > 0.5 ? 'text-corail' : cell.delta < -0.5 ? 'text-vert' : 'text-[var(--muted)]'}`}>
            {cell.delta > 0.5 ? '+' : ''}
            {Math.abs(cell.delta) < 0.5 ? 'identique' : formatEur(cell.delta)}
          </span>
        )}
      </header>
      <p className="num text-2xl font-bold text-indigo-egk dark:text-[#c9c5ff]">
        {formatEur(cell.honoraires)} <span className="text-sm font-medium text-[var(--muted)]">{f.vat_mode}</span>
      </p>
      <dl className="num mt-2 grid grid-cols-[1fr_auto] gap-y-0.5 [&>dd]:pl-3 text-sm">
        {r.mission_fee_ht > 0 && line('Forfait mission', r.mission_fee_ht)}
        {line(`Success fee ${formatPct(f.success_pct)}${r.plancher_applique ? ' (plancher)' : ''}`, r.success_ht)}
        {r.bonus_ht > 0 && line(`Bonus négo ${formatPct(f.nego_bonus_pct ?? 0)}`, r.bonus_ht)}
        {ttc && line('TVA 20 %', r.honoraires - r.honoraires_ht)}
        <dt className="mt-1 border-t border-[var(--border)] pt-1 font-medium">Coût total client</dt>
        <dd className="mt-1 border-t border-[var(--border)] pt-1 text-right font-medium">{formatEur(r.cout_total)}</dd>
      </dl>
      {!isRef && option.key !== 'mission' && (
        <Button variant="ghost" block className="mt-2" onClick={onApply}>
          Appliquer à cette mission
        </Button>
      )}
    </Card>
  )
}
