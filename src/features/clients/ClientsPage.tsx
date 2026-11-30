import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../../db/schema'
import type { ClientStatut } from '../../db/schema'
import { CLIENT_STATUT } from '../../domain/labels'
import { formatEur } from '../../lib/format'
import { href, navigate } from '../../router/hashRouter'
import { Badge, Button, Empty } from '../../ui/ui'
import { createClient, createMission, defaultMissionForm } from '../../db/actions'
import { ClientFormSheet } from './ClientFormSheet'
import { BACKUP_REMINDER_DAYS, daysSince } from '../settings/BackupSection'

const FILTERS: { value: ClientStatut | 'tous' | 'ouverts'; label: string }[] = [
  { value: 'ouverts', label: 'En cours' },
  { value: 'tous', label: 'Tous' },
  { value: 'gagne', label: 'Gagnés' },
  { value: 'perdu', label: 'Perdus' },
  { value: 'archive', label: 'Archivés' },
]

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function ClientsPage() {
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['value']>('ouverts')
  const [creating, setCreating] = useState(false)

  const clients = useLiveQuery(() => db.clients.orderBy('updated_at').reverse().toArray())
  const settings = useLiveQuery(() => db.settings.get('main'))
  const counts = useLiveQuery(async () => {
    const [missions, props] = await Promise.all([db.missions.toArray(), db.properties.toArray()])
    const byMission = new Map<string, number>()
    props.forEach((p) => byMission.set(p.mission_id, (byMission.get(p.mission_id) ?? 0) + 1))
    const byClient = new Map<string, number>()
    missions.forEach((m) => byClient.set(m.client_id, (byClient.get(m.client_id) ?? 0) + (byMission.get(m.id) ?? 0)))
    return byClient
  })

  if (!clients) return null
  const days = daysSince(settings?.derniere_sauvegarde)
  const remind = clients.length > 0 && settings && (days === null || days >= BACKUP_REMINDER_DAYS)

  const list = clients.filter((c) => {
    if (filter === 'ouverts' && !(c.statut === 'actif' || c.statut === 'en_negociation')) return false
    if (filter !== 'ouverts' && filter !== 'tous' && c.statut !== filter) return false
    if (q && !norm(`${c.nom} ${c.zones} ${c.email}`).includes(norm(q))) return false
    return true
  })

  return (
    <div className="space-y-3">
      {remind && (
        <button
          onClick={() => navigate({ name: 'reglages' })}
          className="flex w-full items-center gap-3 rounded-2xl border border-corail/40 bg-corail/10 p-3 text-left text-sm"
        >
          <span className="text-xl" aria-hidden>
            ⚠︎
          </span>
          <span className="flex-1">
            <span className="block font-medium">{days === null ? 'Aucune sauvegarde de vos données' : `Dernière sauvegarde il y a ${days} jours`}</span>
            <span className="block text-[var(--muted)]">Vos données ne sont que sur ce téléphone. Sauvegarder maintenant ›</span>
          </span>
        </button>
      )}
      <div className="flex gap-2">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Rechercher un client, une zone…"
          aria-label="Rechercher"
          className="min-h-11 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-base outline-none focus:border-indigo-egk"
        />
        <Button onClick={() => setCreating(true)} aria-label="Ajouter un client">
          + Client
        </Button>
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            aria-pressed={filter === f.value}
            className={`min-h-9 shrink-0 rounded-full px-3 text-sm font-medium ${
              filter === f.value ? 'bg-indigo-egk text-white' : 'bg-[var(--accent-soft)] text-[var(--muted)]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <Empty title={clients.length === 0 ? 'Aucun client pour l’instant' : 'Aucun client ne correspond'}>
          {clients.length === 0 && <p>Créez votre premier client, ou chargez les données de démonstration dans Réglages.</p>}
        </Empty>
      ) : (
        <ul className="space-y-2">
          {list.map((c) => (
            <li key={c.id}>
              <a
                href={href({ name: 'client', id: c.id })}
                className="flex min-h-16 items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 active:bg-[var(--accent-soft)]"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] font-display font-bold text-indigo-egk dark:text-[#c9c5ff]">
                  {c.nom.trim().charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{c.nom}</span>
                  <span className="block truncate text-xs text-[var(--muted)]">
                    {[c.zones, c.budget ? `Budget ${formatEur(c.budget)}` : null, `${counts?.get(c.id) ?? 0} bien(s)`]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <Badge tone={c.statut === 'gagne' ? 'vert' : c.statut === 'perdu' ? 'corail' : c.statut === 'en_negociation' ? 'indigo' : 'neutral'}>
                  {CLIENT_STATUT[c.statut]}
                </Badge>
              </a>
            </li>
          ))}
        </ul>
      )}

      <ClientFormSheet
        open={creating}
        onClose={() => setCreating(false)}
        onSubmit={async (data) => {
          const id = await createClient(db, data)
          // Une mission « résidence principale » est créée d'office : on peut saisir des biens tout de suite.
          await createMission(db, id, await defaultMissionForm(db))
          setCreating(false)
          navigate({ name: 'client', id })
        }}
      />
    </div>
  )
}
