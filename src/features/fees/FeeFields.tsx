import { Controller, type Control, type FieldErrors, type FieldPath, type FieldValues } from 'react-hook-form'
import { TRIGGER } from '../../domain/labels'
import type { FeeStructureForm } from '../../domain/schemas'
import { NumInput, Segmented, Select } from '../../ui/ui'

/**
 * Champs d'une structure d'honoraires, réutilisés dans les modèles (Réglages)
 * et dans la copie propre à chaque mission. `prefix` = '' ou 'honoraires.'.
 */
export function FeeFields<T extends FieldValues>({
  control,
  prefix,
  errors,
  showRental,
}: {
  control: Control<T>
  prefix: '' | 'honoraires.'
  errors?: FieldErrors<FeeStructureForm>
  showRental?: boolean
}) {
  const n = (k: keyof FeeStructureForm) => `${prefix}${k}` as FieldPath<T>
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Controller control={control} name={n('mission_fee')} render={({ field }) => <NumInput label="Forfait mission" suffix="€" value={field.value} onChange={field.onChange} error={errors?.mission_fee?.message} hint="Une fois par mission" />} />
        <Controller control={control} name={n('success_pct')} render={({ field }) => <NumInput label="Success fee" suffix="%" value={field.value} onChange={field.onChange} error={errors?.success_pct?.message} hint="Du prix net vendeur" />} />
        <Controller control={control} name={n('success_floor')} render={({ field }) => <NumInput label="Plancher (option)" suffix="€" value={field.value} onChange={field.onChange} error={errors?.success_floor?.message} hint="Par bien" />} />
        <Controller control={control} name={n('nego_bonus_pct')} render={({ field }) => <NumInput label="Bonus négo (option)" suffix="%" value={field.value} onChange={field.onChange} error={errors?.nego_bonus_pct?.message} hint="Du gain de négociation" />} />
      </div>
      {showRental && (
        <Controller control={control} name={n('rental_success_fee')} render={({ field }) => <NumInput label="Honoraires de location" suffix="€" value={field.value} onChange={field.onChange} error={errors?.rental_success_fee?.message} />} />
      )}
      <Controller
        control={control}
        name={n('trigger')}
        render={({ field }) => (
          <Select
            label="Exigibilité"
            value={field.value}
            onChange={(v) => v && field.onChange(v)}
            options={Object.entries(TRIGGER).map(([value, label]) => ({ value: value as FeeStructureForm['trigger'], label }))}
          />
        )}
      />
      <Controller
        control={control}
        name={n('vat_mode')}
        render={({ field }) => (
          <Segmented label="Montants exprimés" value={field.value} onChange={field.onChange} options={[{ value: 'HT', label: 'HT' }, { value: 'TTC', label: 'TTC (TVA 20 %)' }]} />
        )}
      />
    </div>
  )
}
