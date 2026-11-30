import { useState } from 'react'
import { createMission, createProperty, defaultMissionForm } from '../../db/actions'
import { db } from '../../db/schema'
import { navigate } from '../../router/hashRouter'
import { Button } from '../../ui/ui'
import { ImportListingSheet } from './ImportListingSheet'

/**
 * Ajout d'un bien à un client, en un geste : depuis une annonce (photo, capture, texte) ou à la main.
 * Si le client n'a pas encore de mission, une mission « résidence principale » est créée.
 */
export function AddPropertyButtons({ clientId, missionId, title = 'Ajouter un bien' }: { clientId: string; missionId?: string; title?: string }) {
  const [importMission, setImportMission] = useState<string | null>(null)

  const ensureMission = async () => missionId ?? (await createMission(db, clientId, await defaultMissionForm(db)))

  return (
    <div className="rounded-2xl border-2 border-dashed border-indigo-egk/40 p-3">
      <p className="mb-2 text-sm font-semibold">＋ {title}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={async () => setImportMission(await ensureMission())}>Depuis une annonce</Button>
        <Button
          variant="secondary"
          onClick={async () => {
            const pid = await createProperty(db, await ensureMission())
            navigate({ name: 'bien', id: pid })
          }}
        >
          Saisie manuelle
        </Button>
      </div>
      <p className="mt-2 text-xs text-[var(--muted)]">« Depuis une annonce » : photo, capture d’écran ou texte copié.</p>
      {importMission && <ImportListingSheet open missionId={importMission} onClose={() => setImportMission(null)} />}
    </div>
  )
}
