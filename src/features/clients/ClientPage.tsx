import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { createMission, defaultMissionForm, deleteMission, moveProperty, updateClient } from '../../db/actions'
import { deleteClientCascade } from '../../db/repo'
import { db, type Mission, type Property } from '../../db/schema'
import { computeMission, recoExplanation } from '../../domain/compute'
import { CLIENT_STATUT, MISSION_TYPE, TRIGGER } from '../../domain/labels'
import { INVEST_DEFAUTS, rendement, TYPE_LOCATION_LABEL } from '../../domain/invest'
import type { MissionForm } from '../../domain/schemas'
import { formatEur, formatPct } from '../../lib/format'
import { navigate } from '../../router/hashRouter'
import { Badge, Button, Card, ConfirmDialog, Empty, SectionTitle, useToast } from '../../ui/ui'
import { SendSheet } from '../send/SendSheet'

const CANAL: Record<string, string> = { partage: 'Partagé', whatsapp: 'WhatsApp', email: 'E-mail', telechargement: 'PDF téléchargé' }
import { AddPropertyButtons } from '../property/AddPropertyButtons'
import { PropertyCard } from '../property/PropertyCard'
import { usePhotoUrls } from '../property/usePhotoUrls'
import { ClientFormSheet } from './ClientFormSheet'
import { MissionFormSheet } from './MissionFormSheet'

export function ClientPage({ id, missionId }: { id: string; missionId?: string }) {
  const client = useLiveQuery(() => db.clients.get(id), [id])
  const settings = useLiveQuery(() => db.settings.get('main'))
  const missions = useLiveQuery(() => db.missions.where('client_id').equals(id).sortBy('created_at'), [id])
  const mission: Mission | undefined = missions?.find((m) => m.id === missionId) ?? missions?.at(-1)
  const properties = useLiveQuery(
    (): Promise<Property[]> => (mission ? db.properties.where('mission_id').equals(mission.id).sortBy('rang') : Promise.resolve([])),
    [mission?.id],
  )
  const firstPhotos = useLiveQuery(async () => {
    if (!properties?.length) return []
    const all = await db.photos.where('property_id').anyOf(properties.map((p) => p.id)).toArray()
    const first = new Map<string, (typeof all)[number]>()
    all.sort((a, b) => a.ordre - b.ordre).forEach((ph) => !first.has(ph.property_id) && first.set(ph.property_id, ph))
    return [...first.values()]
  }, [properties])
  const envois = useLiveQuery(() => db.envois.where('client_id').equals(id).reverse().sortBy('date'), [id])
  const photoUrls = usePhotoUrls(firstPhotos)
  const thumbByProp = useMemo(() => {
    const m = new Map<string, string>()
    firstPhotos?.forEach((ph) => {
      const u = photoUrls.get(ph.id)
      if (u) m.set(ph.property_id, u)
    })
    return m
  }, [firstPhotos, photoUrls])

  const [editClient, setEditClient] = useState(false)
  const [sending, setSending] = useState(false)
  const { toast, toastNode } = useToast()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [missionSheet, setMissionSheet] = useState<{ initial: MissionForm; mission?: Mission } | null>(null)
  const [confirmMissionDelete, setConfirmMissionDelete] = useState<Mission | null>(null)

  if (client === undefined || !settings || !missions) return null
  if (client === null || !client) return <Empty title="Client introuvable" />

  const computed = mission && properties ? computeMission(properties, settings, mission, client) : null
  const rental = mission?.type === 'location'
  const recoRow = computed?.reco ? computed.rows.find((r) => r.property.id === computed.reco?.id) : undefined

  const openNewMission = async () => setMissionSheet({ initial: await defaultMissionForm(db) })

  return (
    <div>
      <Card>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xl font-bold">{client.nom}</h2>
            <p className="text-sm text-[var(--muted)]">
              {[client.zones, client.surface_min || client.surface_max ? `${client.surface_min ?? '…'} à ${client.surface_max ?? '…'} m²` : null]
                .filter(Boolean)
                .join(' · ') || 'Critères à compléter'}
            </p>
          </div>
          <Badge tone={client.statut === 'gagne' ? 'vert' : client.statut === 'perdu' ? 'corail' : 'neutral'}>{CLIENT_STATUT[client.statut]}</Badge>
        </div>
        <dl className="num mt-3 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-xl bg-[var(--accent-soft)] p-2">
            <dt className="text-xs text-[var(--muted)]">Budget global</dt>
            <dd className="font-semibold">{client.budget ? formatEur(client.budget) : 'Non renseigné'}</dd>
          </div>
          <div className="rounded-xl bg-[var(--accent-soft)] p-2">
            <dt className="text-xs text-[var(--muted)]">Apport</dt>
            <dd className="font-semibold">{client.apport ? formatEur(client.apport) : '—'}</dd>
          </div>
        </dl>
        <div className="mt-3 flex flex-wrap gap-2">
          {client.telephone && (
            <a className="inline-flex min-h-11 items-center rounded-xl bg-[var(--accent-soft)] px-3 text-sm" href={`tel:${client.telephone.replace(/\s/g, '')}`}>
              Appeler
            </a>
          )}
          {client.email && (
            <a className="inline-flex min-h-11 items-center rounded-xl bg-[var(--accent-soft)] px-3 text-sm" href={`mailto:${client.email}`}>
              E-mail
            </a>
          )}
          <Button variant="ghost" onClick={() => setEditClient(true)}>
            Modifier
          </Button>
        </div>
        {client.notes && <p className="mt-2 text-sm whitespace-pre-line text-[var(--muted)]">{client.notes}</p>}
      </Card>

      {mission && (properties?.length ?? 0) > 0 && (
        <Button block className="mt-3" onClick={() => setSending(true)}>
          Envoyer au client
        </Button>
      )}
      <div className="mt-3">
        <AddPropertyButtons clientId={client.id} missionId={mission?.id} />
      </div>
      {mission && <SendSheet open={sending} onClose={() => setSending(false)} client={client} mission={mission} onSent={toast} />}
      {toastNode}

      <SectionTitle action={<Button variant="secondary" onClick={openNewMission}>+ Mission</Button>}>Missions</SectionTitle>
      {missions.length === 0 ? (
        <Empty title="Aucune mission">
          <p>Ajoutez une mission pour saisir des biens.</p>
        </Empty>
      ) : (
        <>
          {missions.length > 1 && (
            <div className="-mx-4 mb-2 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
              {missions.map((m) => (
                <button
                  key={m.id}
                  onClick={() => navigate({ name: 'client', id, mission: m.id }, true)}
                  aria-pressed={m.id === mission?.id}
                  className={`min-h-9 shrink-0 rounded-full px-3 text-sm font-medium ${
                    m.id === mission?.id ? 'bg-indigo-egk text-white' : 'bg-[var(--accent-soft)] text-[var(--muted)]'
                  }`}
                >
                  {MISSION_TYPE[m.type]}
                  {m.date_protocole ? ` · ${new Date(m.date_protocole).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' })}` : ''}
                </button>
              ))}
            </div>
          )}
          {mission && (
            <Card>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">
                    {MISSION_TYPE[mission.type]}
                    {mission.type === 'investissement' && mission.type_location ? ` · ${TYPE_LOCATION_LABEL[mission.type_location]}` : ''}
                  </p>
                  {mission.type === 'investissement' && mission.comptant && <Badge tone="vert">Achat comptant</Badge>}
                  <p className="text-xs text-[var(--muted)]">
                    {mission.date_protocole ? `Protocole du ${new Date(mission.date_protocole).toLocaleDateString('fr-FR')}` : 'Date du protocole non renseignée'}
                  </p>
                </div>
                <Button variant="ghost" onClick={() => setMissionSheet({ initial: { ...mission }, mission })}>
                  Modifier
                </Button>
              </div>
              <p className="num mt-2 text-sm">
                <span className="text-[var(--muted)]">Honoraires ({mission.honoraires.nom}) : </span>
                {rental
                  ? `${formatEur(mission.honoraires.rental_success_fee)} ${mission.honoraires.vat_mode}`
                  : [
                      mission.honoraires.mission_fee ? `${formatEur(mission.honoraires.mission_fee)} forfait` : null,
                      `${formatPct(mission.honoraires.success_pct)} du net vendeur`,
                      mission.honoraires.success_floor ? `plancher ${formatEur(mission.honoraires.success_floor)}` : null,
                      mission.honoraires.nego_bonus_pct ? `bonus ${formatPct(mission.honoraires.nego_bonus_pct)} de la négo` : null,
                    ]
                      .filter(Boolean)
                      .join(' + ') + ` ${mission.honoraires.vat_mode}`}
                <span className="block text-xs text-[var(--muted)]">{TRIGGER[mission.honoraires.trigger]}</span>
              </p>
            </Card>
          )}
        </>
      )}

      {mission && computed && (
        <>
          {!rental && recoRow?.result && computed.reco && (
            <Card className="mt-3 border-indigo-egk bg-[var(--accent-soft)]">
              <p className="text-xs font-semibold tracking-wide text-indigo-egk uppercase dark:text-[#c9c5ff]">Recommandation</p>
              <p className="mt-1 text-lg font-bold">{recoRow.property.intitule}</p>
              <p className="num text-sm">
                Coût total {formatEur(recoRow.result.cout_total)} · création de valeur {formatPct(recoRow.result.creation_valeur_pct)}
              </p>
              <p className={`mt-1 text-xs ${computed.reco.perimetre === 'hors_budget' ? 'text-corail' : 'text-[var(--muted)]'}`}>
                {recoExplanation(computed.reco)}
              </p>
            </Card>
          )}

          <SectionTitle>Biens ({computed.rows.length})</SectionTitle>
          {computed.rows.length === 0 ? (
            <Empty title="Aucun bien">
              <p>Utilisez « Ajouter un bien » en haut de la fiche.</p>
            </Empty>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {computed.rows.map((row, i) => (
                <PropertyCard
                  key={row.property.id}
                  p={row.property}
                  r={row.result}
                  budget={client.budget}
                  recommended={computed.reco?.id === row.property.id}
                  rental={rental}
                  rentalFee={mission.honoraires.rental_success_fee}
                  thumb={thumbByProp.get(row.property.id)}
                  rendementNet={
                    mission.type === 'investissement' && row.result
                      ? (rendement(
                          row.result.cout_total,
                          row.property.loyer_mensuel,
                          mission.occupation_pct ?? INVEST_DEFAUTS[mission.type_location ?? 'bail_mobilite'].occupation_pct,
                          mission.gestion_pct ?? INVEST_DEFAUTS[mission.type_location ?? 'bail_mobilite'].gestion_pct,
                        )?.net_pct ?? null)
                      : undefined
                  }
                  onMove={(dir) => void moveProperty(db, row.property.id, dir)}
                  isFirst={i === 0}
                  isLast={i === computed.rows.length - 1}
                />
              ))}
            </div>
          )}
        </>
      )}

      <SectionTitle>Historique des envois</SectionTitle>
      {envois && envois.length > 0 ? (
        <ul className="space-y-2">
          {envois.map((e) => (
            <li key={e.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm">
              <span className="flex justify-between gap-2">
                <span className="font-medium">{CANAL[e.canal]}</span>
                <span className="text-[var(--muted)]">{new Date(e.date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span>
              </span>
              <span className="block truncate text-xs text-[var(--muted)]">
                {e.property_ids.length} bien{e.property_ids.length > 1 ? 's' : ''} ·{' '}
                {e.property_ids
                  .map((pid) => properties?.find((p) => p.id === pid)?.intitule)
                  .filter(Boolean)
                  .join(', ') || e.fichier}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-[var(--muted)]">Aucun envoi pour l’instant.</p>
      )}

      <Button variant="ghost" block className="mt-8 text-corail!" onClick={() => setConfirmDelete(true)}>
        Supprimer le client et ses données
      </Button>

      <ClientFormSheet
        open={editClient}
        client={client}
        onClose={() => setEditClient(false)}
        onSubmit={async (data) => {
          await updateClient(db, client.id, data)
          setEditClient(false)
        }}
      />
      <MissionFormSheet
        open={!!missionSheet}
        initial={missionSheet?.initial ?? null}
        mission={missionSheet?.mission}
        onClose={() => setMissionSheet(null)}
        onSubmit={async (data) => {
          if (missionSheet?.mission) {
            await db.missions.update(missionSheet.mission.id, data)
          } else {
            const mid = await createMission(db, client.id, data)
            navigate({ name: 'client', id: client.id, mission: mid }, true)
          }
          setMissionSheet(null)
        }}
        onDelete={missionSheet?.mission ? () => setConfirmMissionDelete(missionSheet.mission ?? null) : undefined}
      />
      <ConfirmDialog
        open={!!confirmMissionDelete}
        title="Supprimer la mission ?"
        message="La mission, ses biens et leurs photos seront supprimés de ce téléphone. Cette action est définitive."
        confirmLabel="Supprimer"
        onCancel={() => setConfirmMissionDelete(null)}
        onConfirm={async () => {
          if (confirmMissionDelete) await deleteMission(db, confirmMissionDelete.id)
          setConfirmMissionDelete(null)
          setMissionSheet(null)
          navigate({ name: 'client', id: client.id }, true)
        }}
      />
      <ConfirmDialog
        open={confirmDelete}
        title="Supprimer ce client ?"
        message={
          <>
            <strong>{client.nom}</strong>, ses missions, ses biens, leurs photos et l’historique des envois seront définitivement supprimés de ce
            téléphone (droit à l’effacement RGPD). Les sauvegardes déjà exportées ne sont pas modifiées.
          </>
        }
        confirmLabel="Supprimer définitivement"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await deleteClientCascade(db, client.id)
          setConfirmDelete(false)
          navigate({ name: 'clients' }, true)
        }}
      />
    </div>
  )
}
