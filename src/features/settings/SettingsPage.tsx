import { zodResolver } from '@hookform/resolvers/zod'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { DEMO_CLIENT_NAME, loadDemoData } from '../../db/actions'
import { newId } from '../../db/repo'
import { db, type FeeModel, type Settings } from '../../db/schema'
import { TRIGGER } from '../../domain/labels'
import { feeStructureSchema, settingsSchema, type FeeStructureForm, type SettingsForm } from '../../domain/schemas'
import { formatEur, formatPct } from '../../lib/format'
import { navigate } from '../../router/hashRouter'
import { Button, Card, ConfirmDialog, NumInput, SectionTitle, Segmented, Sheet, TextInput, useToast } from '../../ui/ui'
import { FeeFields } from '../fees/FeeFields'
import { BackupSection } from './BackupSection'
import { LockSection } from './LockSection'

export function SettingsPage() {
  const settings = useLiveQuery(() => db.settings.get('main'))
  const models = useLiveQuery(() => db.fee_models.orderBy('code').toArray())
  const { toast, toastNode } = useToast()
  const [editing, setEditing] = useState<FeeModel | 'new' | null>(null)

  if (!settings || !models) return null
  return (
    <div>
      <BackupSection settings={settings} onMessage={toast} />
      <LockSection settings={settings} onMessage={toast} />
      <SettingsForm settings={settings} onSaved={() => toast('Réglages enregistrés')} />

      <SectionTitle action={<Button variant="secondary" onClick={() => setEditing('new')}>+ Modèle</Button>}>Modèles d’honoraires</SectionTitle>
      <ul className="space-y-2">
        {models.map((m) => (
          <li key={m.id}>
            <button onClick={() => setEditing(m)} className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 text-left active:bg-[var(--accent-soft)]">
              <span className="block font-semibold">{m.nom}</span>
              <span className="num block text-xs text-[var(--muted)]">
                {[
                  `${formatEur(m.mission_fee)} forfait`,
                  `${formatPct(m.success_pct)}`,
                  m.success_floor ? `plancher ${formatEur(m.success_floor)}` : null,
                  m.nego_bonus_pct ? `bonus négo ${formatPct(m.nego_bonus_pct)}` : null,
                  m.vat_mode,
                  TRIGGER[m.trigger],
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-[var(--muted)]">Chaque mission garde sa propre copie : modifier un modèle ne change pas les missions existantes.</p>

      <DemoData onDone={toast} />


      <FeeModelSheet model={editing} count={models.length} onClose={() => setEditing(null)} onSaved={() => toast('Modèle enregistré')} />
      {toastNode}
    </div>
  )
}

function SettingsForm({ settings, onSaved }: { settings: Settings; onSaved: () => void }) {
  const { register, control, handleSubmit, reset, formState } = useForm<SettingsForm>({
    resolver: zodResolver(settingsSchema),
    defaultValues: settings,
  })
  useEffect(() => reset(settings), [settings, reset])
  const e = formState.errors
  const num = (name: keyof SettingsForm & string, label: string, suffix: string, hint?: string) => (
    <Controller
      control={control}
      name={name as 'notaire_pct'}
      render={({ field }) => <NumInput label={label} suffix={suffix} value={field.value} onChange={field.onChange} error={e[name as 'notaire_pct']?.message} hint={hint} />}
    />
  )

  return (
    <form
      noValidate
      onSubmit={handleSubmit(async (data) => {
        await db.settings.update('main', data)
        onSaved()
      })}
      className="space-y-3"
    >
      <SectionTitle>Grille travaux</SectionTitle>
      <div className="grid grid-cols-3 gap-2">
        {num('grille_embellissement', 'Embellis.', '€/m²')}
        {num('grille_complete', 'Complète', '€/m²')}
        {num('grille_premium', 'Premium', '€/m²')}
      </div>

      <SectionTitle>Taux</SectionTitle>
      <div className="grid grid-cols-2 gap-3">
        {num('notaire_pct', 'Frais de notaire', '%', 'Du prix net vendeur')}
        {num('agence_defaut_pct', 'Agence par défaut', '%', 'Usuel : 2 à 5 %')}
        {num('aleas_pct', 'Aléas travaux', '%')}
        {num('decote_travaux_pct', 'Décote travaux', '%', 'Part déduite du DVF')}
        {num('nego_max_pct', 'Négo maximale', '%')}
        {num('nego_defaut_pct', 'Négo sans DVF', '%')}
      </div>
      <Controller
        control={control}
        name="critere_reco"
        render={({ field }) => (
          <Segmented
            label="Critère de recommandation"
            value={field.value}
            onChange={field.onChange}
            options={[
              { value: 'creation_valeur', label: 'Création de valeur' },
              { value: 'revient_m2', label: 'Revient au m²' },
            ]}
          />
        )}
      />

      <SectionTitle>Consultant</SectionTitle>
      <TextInput label="Nom" {...register('consultant.nom')} error={e.consultant?.nom?.message} />
      <TextInput label="Téléphone" type="tel" inputMode="tel" {...register('consultant.telephone')} />
      <TextInput label="E-mail" type="email" inputMode="email" autoCapitalize="off" {...register('consultant.email')} error={e.consultant?.email?.message} />
      <TextInput label="Signature des messages" multiline {...register('consultant.signature')} />

      <div className="pb-safe sticky bottom-[calc(64px+env(safe-area-inset-bottom))] z-10 bg-[var(--bg)] py-2">
        <Button type="submit" block disabled={!formState.isDirty || formState.isSubmitting}>
          {formState.isDirty ? 'Enregistrer les réglages' : 'Réglages à jour'}
        </Button>
      </div>
    </form>
  )
}

function FeeModelSheet({ model, count, onClose, onSaved }: { model: FeeModel | 'new' | null; count: number; onClose: () => void; onSaved: () => void }) {
  const { register, control, handleSubmit, reset, formState } = useForm<FeeStructureForm>({ resolver: zodResolver(feeStructureSchema) })
  const [confirm, setConfirm] = useState(false)
  useEffect(() => {
    if (model === 'new')
      reset({ nom: '', mission_fee: 0, success_pct: 0, success_floor: null, nego_bonus_pct: null, rental_success_fee: 0, trigger: 'acte', vat_mode: 'HT' })
    else if (model) reset(model)
  }, [model, reset])
  return (
    <>
      <Sheet open={!!model} title={model === 'new' ? 'Nouveau modèle' : 'Modifier le modèle'} onClose={onClose}>
        <form
          noValidate
          className="space-y-3"
          onSubmit={handleSubmit(async (data) => {
            if (model === 'new') await db.fee_models.add({ ...data, id: newId(), code: String.fromCharCode(65 + count) })
            else if (model) await db.fee_models.update(model.id, data)
            onSaved()
            onClose()
          })}
        >
          <TextInput label="Nom du modèle" {...register('nom')} error={formState.errors.nom?.message} />
          <FeeFields control={control} prefix="" errors={formState.errors} showRental />
          <Button type="submit" block>
            Enregistrer
          </Button>
          {model !== 'new' && count > 1 && (
            <Button variant="ghost" block className="text-corail!" onClick={() => setConfirm(true)}>
              Supprimer le modèle
            </Button>
          )}
        </form>
      </Sheet>
      <ConfirmDialog
        open={confirm}
        title="Supprimer ce modèle ?"
        message="Les missions qui l’utilisent gardent leur copie des honoraires."
        confirmLabel="Supprimer"
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          if (model && model !== 'new') await db.fee_models.delete(model.id)
          setConfirm(false)
          onClose()
        }}
      />
    </>
  )
}

function DemoData({ onDone }: { onDone: (m: string) => void }) {
  const existing = useLiveQuery(() => db.clients.where('nom').equals(DEMO_CLIENT_NAME).count())
  return (
    <>
      <SectionTitle>Démonstration</SectionTitle>
      <Card>
        <p className="text-sm">Ajoute un client fictif avec les 4 biens de référence (Paris 16e, modèle A) pour essayer l’application.</p>
        <Button
          variant="secondary"
          block
          className="mt-3"
          onClick={async () => {
            const id = await loadDemoData(db)
            onDone('Données de démonstration ajoutées')
            navigate({ name: 'client', id })
          }}
        >
          {existing ? 'Ajouter un autre client démo' : 'Charger les données de démonstration'}
        </Button>
      </Card>
    </>
  )
}
