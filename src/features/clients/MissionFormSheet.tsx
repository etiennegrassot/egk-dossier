import { zodResolver } from '@hookform/resolvers/zod'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { feeFromModel } from '../../db/actions'
import { db, type Mission } from '../../db/schema'
import { MISSION_STATUT, MISSION_TYPE } from '../../domain/labels'
import { missionSchema, type MissionForm } from '../../domain/schemas'
import { Button, Select, Sheet, TextInput } from '../../ui/ui'
import { FeeFields } from '../fees/FeeFields'

export function MissionFormSheet({
  open,
  initial,
  mission,
  onClose,
  onSubmit,
  onDelete,
}: {
  open: boolean
  initial: MissionForm | null
  mission?: Mission
  onClose: () => void
  onSubmit: (data: MissionForm) => Promise<void>
  onDelete?: () => void
}) {
  const models = useLiveQuery(() => db.fee_models.orderBy('code').toArray())
  const { register, control, handleSubmit, reset, setValue, formState } = useForm<MissionForm>({
    resolver: zodResolver(missionSchema),
  })
  useEffect(() => {
    if (open && initial) reset(initial)
  }, [open, initial, reset])
  const type = useWatch({ control, name: 'type' })
  const e = formState.errors

  return (
    <Sheet open={open && !!initial} title={mission ? 'Modifier la mission' : 'Nouvelle mission'} onClose={onClose}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3" noValidate>
        <Controller
          control={control}
          name="type"
          render={({ field }) => (
            <Select
              label="Type de mission"
              value={field.value}
              onChange={(v) => v && field.onChange(v)}
              options={Object.entries(MISSION_TYPE).map(([value, label]) => ({ value: value as MissionForm['type'], label }))}
            />
          )}
        />
        <TextInput label="Date du protocole" type="date" {...register('date_protocole', { setValueAs: (v: string) => v || null })} />
        <Controller
          control={control}
          name="statut"
          render={({ field }) => (
            <Select
              label="Statut"
              value={field.value}
              onChange={(v) => v && field.onChange(v)}
              options={Object.entries(MISSION_STATUT).map(([value, label]) => ({ value: value as MissionForm['statut'], label }))}
            />
          )}
        />

        <h3 className="pt-2 text-base font-bold">Honoraires</h3>
        <Controller
          control={control}
          name="fee_model_id"
          render={({ field }) => (
            <Select
              label="Partir du modèle"
              value={field.value}
              allowEmpty="Personnalisé"
              onChange={(v) => {
                field.onChange(v)
                const m = models?.find((x) => x.id === v)
                if (m) setValue('honoraires', feeFromModel(m), { shouldDirty: true })
              }}
              options={(models ?? []).map((m) => ({ value: m.id, label: m.nom }))}
            />
          )}
        />
        <p className="text-xs text-[var(--muted)]">Copie modifiable : changer ces montants n’affecte pas le modèle.</p>
        <FeeFields control={control} prefix="honoraires." errors={e.honoraires} showRental={type === 'location'} />

        <Button type="submit" block disabled={formState.isSubmitting}>
          Enregistrer
        </Button>
        {onDelete && (
          <Button variant="ghost" block className="text-corail!" onClick={onDelete}>
            Supprimer la mission
          </Button>
        )}
      </form>
    </Sheet>
  )
}
