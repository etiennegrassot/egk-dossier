import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { Controller, useForm } from 'react-hook-form'
import type { Client } from '../../db/schema'
import { CLIENT_STATUT } from '../../domain/labels'
import { clientSchema, type ClientForm } from '../../domain/schemas'
import { Button, NumInput, Segmented, Select, Sheet, TextInput } from '../../ui/ui'

const EMPTY: ClientForm = {
  nom: '',
  email: '',
  telephone: '',
  langue: 'fr',
  budget: null,
  apport: null,
  zones: '',
  surface_min: null,
  surface_max: null,
  notes: '',
  statut: 'actif',
}

export function ClientFormSheet({
  open,
  client,
  onClose,
  onSubmit,
}: {
  open: boolean
  client?: Client
  onClose: () => void
  onSubmit: (data: ClientForm) => Promise<void>
}) {
  const { register, control, handleSubmit, reset, formState } = useForm<ClientForm>({
    resolver: zodResolver(clientSchema),
    defaultValues: EMPTY,
  })
  useEffect(() => {
    if (open) reset(client ? { ...EMPTY, ...client } : EMPTY)
  }, [open, client, reset])
  const e = formState.errors

  return (
    <Sheet open={open} title={client ? 'Modifier le client' : 'Nouveau client'} onClose={onClose}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3" noValidate>
        <TextInput label="Nom" autoComplete="off" {...register('nom')} error={e.nom?.message} />
        <TextInput label="Téléphone (international)" type="tel" inputMode="tel" placeholder="+33 6 12 34 56 78" {...register('telephone')} error={e.telephone?.message} />
        <TextInput label="E-mail" type="email" inputMode="email" autoCapitalize="off" {...register('email')} error={e.email?.message} />
        <div className="grid grid-cols-2 gap-3">
          <Controller control={control} name="budget" render={({ field }) => <NumInput label="Budget global" suffix="€" integer value={field.value} onChange={field.onChange} error={e.budget?.message} />} />
          <Controller control={control} name="apport" render={({ field }) => <NumInput label="Apport" suffix="€" integer value={field.value} onChange={field.onChange} error={e.apport?.message} />} />
        </div>
        <TextInput label="Zones recherchées" placeholder="Paris 16e, Neuilly…" {...register('zones')} />
        <div className="grid grid-cols-2 gap-3">
          <Controller control={control} name="surface_min" render={({ field }) => <NumInput label="Surface min" suffix="m²" value={field.value} onChange={field.onChange} />} />
          <Controller control={control} name="surface_max" render={({ field }) => <NumInput label="Surface max" suffix="m²" value={field.value} onChange={field.onChange} />} />
        </div>
        <Controller
          control={control}
          name="langue"
          render={({ field }) => (
            <Segmented label="Langue du dossier" value={field.value} onChange={field.onChange} options={[{ value: 'fr', label: 'Français' }, { value: 'en', label: 'English' }]} />
          )}
        />
        <Controller
          control={control}
          name="statut"
          render={({ field }) => (
            <Select
              label="Statut"
              value={field.value}
              onChange={(v) => v && field.onChange(v)}
              options={Object.entries(CLIENT_STATUT).map(([value, label]) => ({ value: value as ClientForm['statut'], label }))}
            />
          )}
        />
        <TextInput label="Notes" multiline {...register('notes')} />
        <Button type="submit" block disabled={formState.isSubmitting}>
          Enregistrer
        </Button>
      </form>
    </Sheet>
  )
}
