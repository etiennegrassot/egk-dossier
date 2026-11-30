import { zodResolver } from '@hookform/resolvers/zod'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Controller, useForm, useWatch, type Resolver } from 'react-hook-form'
import { deleteProperty } from '../../db/actions'
import { db, type Client, type Mission, type Property, type Settings } from '../../db/schema'
import { computeProperty } from '../../domain/compute'
import { DPE, NIVEAU_DESCRIPTION, NIVEAU_LABEL, PROPERTY_STATUT } from '../../domain/labels'
import { propertySchema, rentalPropertySchema, type PropertyForm } from '../../domain/schemas'
import { coutTravauxM2, type CalcResult } from '../../lib/calc'
import { formatEur, formatPct } from '../../lib/format'
import { toCalcSettings } from '../../db/repo'
import { href, navigate } from '../../router/hashRouter'
import { Button, Card, ConfirmDialog, Empty, NumInput, SectionTitle, Segmented, Select, TextInput, Toggle, useToast } from '../../ui/ui'
import { CostBar } from './CostBar'
import { MarketPanel } from './MarketPanel'
import { PhotoStrip } from './PhotoStrip'

const DVF_URL = 'https://explore.data.gouv.fr/fr/immobilier'

/**
 * Prix de l'annonce au m² face au marché. Les ventes DVF sont des prix nets vendeur :
 * la comparaison juste se fait hors frais d'agence.
 */
function MarketCompare({ result, surface, dvf }: { result: CalcResult; surface: number; dvf: number | null | undefined }) {
  if (!(surface > 0)) return null
  const faiM2 = result.fai_affiche / surface
  const netM2 = result.net_affiche / surface
  const cibleM2 = result.cible_net / surface
  const ecart = dvf ? ((netM2 - dvf) / dvf) * 100 : null
  return (
    <div className="mt-3 rounded-xl bg-[var(--accent-soft)] p-3">
      <dl className="num grid grid-cols-2 gap-x-3 gap-y-0.5 text-sm">
        <dt className="text-[var(--muted)]">Annonce, au m²</dt>
        <dd className="text-right">
          {formatEur(faiM2)}
          {result.ag > 0 && <span className="block text-xs text-[var(--muted)]">{formatEur(netM2)} hors frais d’agence</span>}
        </dd>
        <dt className="text-[var(--muted)]">Marché (DVF), au m²</dt>
        <dd className="text-right font-medium">{dvf ? formatEur(dvf) : 'à renseigner'}</dd>
        {ecart !== null && (
          <>
            <dt className="text-[var(--muted)]">Annonce vs marché</dt>
            <dd className={`text-right font-semibold ${ecart > 0 ? 'text-corail' : 'text-vert'}`}>
              {ecart > 0 ? '+' : ''}
              {formatPct(ecart)}
            </dd>
            <dt className="text-[var(--muted)]">Prix cible, au m²</dt>
            <dd className="text-right">{formatEur(cibleM2)}</dd>
          </>
        )}
      </dl>
      {ecart !== null && (
        <p className="mt-1 text-xs text-[var(--muted)]">
          {ecart > 0 ? `L’annonce est ${formatPct(ecart)} au-dessus des ventes réelles du secteur.` : `L’annonce est ${formatPct(-ecart)} sous les ventes réelles du secteur.`}
        </p>
      )}
    </div>
  )
}

/** Bloc repliable : garde la fiche courte, les réglages fins restent à un geste. */
function More({ title, summary, open, children }: { title: string; summary: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="group rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 py-2 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{title}</span>
          <span className="block truncate text-xs text-[var(--muted)]">{summary}</span>
        </span>
        <span className="text-[var(--muted)] transition-transform group-open:rotate-180" aria-hidden>
          ⌄
        </span>
      </summary>
      <div className="space-y-3 border-t border-[var(--border)] p-4">{children}</div>
    </details>
  )
}

export function PropertyPage({ id }: { id: string }) {
  const property = useLiveQuery(() => db.properties.get(id), [id])
  const mission = useLiveQuery(() => (property ? db.missions.get(property.mission_id) : undefined), [property?.mission_id])
  const client = useLiveQuery(() => (mission ? db.clients.get(mission.client_id) : undefined), [mission?.client_id])
  const settings = useLiveQuery(() => db.settings.get('main'))

  if (property === undefined || !settings) return null
  if (!property) return <Empty title="Bien introuvable" />
  if (!mission || !client) return null
  // La clé force un formulaire neuf si on passe d'un bien à l'autre.
  return <PropertyEditor key={property.id} property={property} mission={mission} client={client} settings={settings} />
}

function PropertyEditor({ property, mission, client, settings }: { property: Property; mission: Mission; client: Client; settings: Settings }) {
  const rental = mission.type === 'location'
  const { toast, toastNode } = useToast()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved' | 'invalid'>('idle')

  const { register, control, formState, trigger, setValue } = useForm<PropertyForm>({
    resolver: zodResolver(rental ? rentalPropertySchema : propertySchema) as Resolver<PropertyForm>,
    mode: 'onChange',
    defaultValues: property,
  })
  const values = useWatch({ control }) as PropertyForm
  const e = formState.errors

  // Enregistrement automatique : 400 ms après la dernière frappe, si la saisie est valide.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    setSaved('saving')
    const t = setTimeout(async () => {
      const parsed = (rental ? rentalPropertySchema : propertySchema).safeParse(values)
      if (!parsed.success) {
        setSaved('invalid')
        void trigger()
        return
      }
      await db.properties.update(property.id, { ...parsed.data, updated_at: Date.now() })
      setSaved('saved')
    }, 400)
    return () => clearTimeout(t)
  }, [values, property.id, rental, trigger])

  const result = useMemo(
    () => (rental ? null : computeProperty({ ...property, ...values }, settings, mission.honoraires, client)),
    [values, property, settings, mission.honoraires, client, rental],
  )
  const coutM2 = coutTravauxM2({ ...property, ...values }, toCalcSettings(settings))

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <a href={href({ name: 'client', id: client.id, mission: mission.id })} className="inline-flex min-h-11 items-center text-sm font-medium text-indigo-egk dark:text-[#c9c5ff]">
          ← {client.nom}
        </a>
        <span className={`text-xs ${saved === 'invalid' ? 'text-corail' : 'text-[var(--muted)]'}`} aria-live="polite">
          {saved === 'saving' ? 'Enregistrement…' : saved === 'saved' ? 'Enregistré ✓' : saved === 'invalid' ? 'À compléter' : ''}
        </span>
      </div>

      {/* Bandeau compact toujours visible pendant la saisie */}
      {result && (
        <div className="num sticky top-[calc(56px+env(safe-area-inset-top))] z-20 -mx-4 mb-2 flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg)]/95 px-4 py-2 text-sm backdrop-blur">
          <span>
            <span className="text-[var(--muted)]">Total </span>
            <strong>{formatEur(result.cout_total)}</strong>
          </span>
          <span className="text-[var(--muted)]">Négo {formatPct(result.gain_nego_pct)}</span>
          {result.ecart_budget !== null && (
            <span className={result.ecart_budget >= 0 ? 'text-vert' : 'text-corail'}>
              {result.ecart_budget >= 0 ? '+' : ''}
              {formatEur(result.ecart_budget)}
            </span>
          )}
        </div>
      )}

      {/* Projection en direct */}
      <Card>
        {rental ? (
          <dl className="num grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
            <dt className="text-[var(--muted)]">Loyer + charges</dt>
            <dd className="text-right font-semibold">{formatEur((values.loyer_mensuel ?? 0) + (values.charges_locatives ?? 0))}</dd>
            <dt className="text-[var(--muted)]">Dépôt de garantie</dt>
            <dd className="text-right">{formatEur(values.depot_garantie)}</dd>
            <dt className="text-[var(--muted)]">Honoraires EGK</dt>
            <dd className="text-right">
              {formatEur(mission.honoraires.rental_success_fee)} {mission.honoraires.vat_mode}
            </dd>
          </dl>
        ) : result ? (
          <>
            <div className="flex items-end justify-between gap-2">
              <div>
                <p className="text-xs text-[var(--muted)]">Coût total</p>
                <p className="num font-display text-2xl leading-tight font-bold">{formatEur(result.cout_total)}</p>
              </div>
              {result.ecart_budget !== null && (
                <div className="text-right">
                  <p className="text-xs text-[var(--muted)]">Écart budget</p>
                  <p className={`num font-semibold ${result.ecart_budget >= 0 ? 'text-vert' : 'text-corail'}`}>
                    {result.ecart_budget >= 0 ? '+' : ''}
                    {formatEur(result.ecart_budget)}
                  </p>
                </div>
              )}
            </div>
            <dl className="num mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-sm">
              <dt className="text-[var(--muted)]">Prix cible FAI</dt>
              <dd className="text-right font-medium">{formatEur(result.cible_fai)}</dd>
              <dt className="text-[var(--muted)]">Négociation</dt>
              <dd className="text-right">
                {formatEur(result.gain_nego)} · {formatPct(result.gain_nego_pct)}
              </dd>
              <dt className="text-[var(--muted)]">Revient / m²</dt>
              <dd className="text-right">{formatEur(result.revient_m2)}</dd>
              <dt className="text-[var(--muted)]">Création de valeur</dt>
              <dd className="text-right">{formatPct(result.creation_valeur_pct)}</dd>
            </dl>
            <MarketCompare result={result} surface={values.surface} dvf={values.dvf_m2} />
            {result.plafond_nego_atteint && (
              <p className="mt-1 text-xs text-corail">Négociation plafonnée à {formatPct(settings.nego_max_pct)}.</p>
            )}
            {!values.dvf_m2 && <p className="mt-1 text-xs text-[var(--muted)]">Sans DVF : négociation par défaut de {formatPct(settings.nego_defaut_pct)}.</p>}
            <div className="mt-6">
              <CostBar r={result} budget={client.budget} />
            </div>
          </>
        ) : (
          <p className="text-sm text-[var(--muted)]">Saisissez la surface et le prix pour voir la projection.</p>
        )}
      </Card>

      <SectionTitle>Photos</SectionTitle>
      <PhotoStrip propertyId={property.id} onMessage={toast} />

      <form className="space-y-3" onSubmit={(ev) => ev.preventDefault()} noValidate>
        <SectionTitle>Le bien</SectionTitle>
        <TextInput label="Intitulé" {...register('intitule')} error={e.intitule?.message} />
        <div className="grid grid-cols-2 gap-3">
          <Controller control={control} name="surface" render={({ field }) => <NumInput label="Surface" suffix="m²" value={field.value || null} onChange={(v) => field.onChange(v ?? 0)} error={e.surface?.message} />} />
          <Controller control={control} name="prix" render={({ field }) => <NumInput label={rental ? 'Prix (facultatif)' : 'Prix affiché'} suffix="€" integer value={field.value || null} onChange={(v) => field.onChange(v ?? 0)} error={e.prix?.message} />} />
        </div>

        {!rental && (
          <>
            <More
              title="Vendeur"
              summary={values.source === 'agence' ? `Agence ${formatPct(values.agence_pct)} · prix ${values.prix_fai ? 'frais d’agence inclus' : 'hors frais d’agence'}` : 'Particulier, sans frais d’agence'}
              open={!!e.agence_pct}
            >
              <Controller
                control={control}
                name="source"
                render={({ field }) => (
                  <Segmented label="Vendu par" value={field.value} onChange={field.onChange} options={[{ value: 'agence', label: 'Agence' }, { value: 'particulier', label: 'Particulier' }]} />
                )}
              />
              {values.source === 'agence' && (
                <div className="grid grid-cols-2 items-end gap-3">
                  <Controller control={control} name="agence_pct" render={({ field }) => <NumInput label="Frais d’agence" suffix="%" value={field.value} onChange={(v) => field.onChange(v ?? 0)} error={e.agence_pct?.message} />} />
                  <Controller control={control} name="prix_fai" render={({ field }) => <Toggle label="Prix FAI" hint="Frais d’agence inclus" checked={field.value} onChange={field.onChange} />} />
                </div>
              )}
            </More>

            <SectionTitle>Prix du marché</SectionTitle>
            <TextInput label="Adresse" autoComplete="off" placeholder="12 avenue Mozart" {...register('adresse')} />
            <div className="grid grid-cols-2 gap-3">
              <TextInput label="Code postal" inputMode="numeric" maxLength={5} {...register('code_postal')} error={e.code_postal?.message} />
              <TextInput label="Quartier" {...register('quartier')} />
            </div>
            <Controller
              control={control}
              name="dvf_m2"
              render={({ field }) => (
                <NumInput
                  label="Prix du marché (médiane DVF)"
                  suffix="€/m²"
                  integer
                  value={field.value}
                  onChange={(v) => {
                    field.onChange(v)
                    setValue('dvf_detail', v ? 'Saisie manuelle' : null, { shouldDirty: true })
                  }}
                  error={e.dvf_m2?.message}
                  hint="Prix au m² réellement payé lors des ventes récentes autour du bien."
                />
              )}
            />
            <MarketPanel
              adresse={values.adresse}
              codePostal={values.code_postal}
              surface={values.surface || null}
              current={values.dvf_m2}
              detail={values.dvf_detail}
              onApply={(m2, detail) => {
                setValue('dvf_m2', m2, { shouldDirty: true, shouldValidate: true })
                setValue('dvf_detail', detail, { shouldDirty: true })
              }}
            />
            <a href={DVF_URL} target="_blank" rel="noopener noreferrer" className="inline-block text-xs text-indigo-egk underline dark:text-[#c9c5ff]">
              Voir les ventes sur la carte officielle (explore.data.gouv.fr) ↗
            </a>

            <SectionTitle>Travaux</SectionTitle>
            <Controller
              control={control}
              name="niveau"
              render={({ field }) => (
                <Select
                  label="Niveau de travaux"
                  value={field.value}
                  onChange={(v) => v && field.onChange(v)}
                  options={(['aucun', 'embellissement', 'complete', 'premium'] as const).map((n) => ({
                    value: n,
                    label: n === 'aucun' ? NIVEAU_LABEL.fr[n] : `${NIVEAU_LABEL.fr[n]} (${formatEur(settings[`grille_${n}`])}/m²)`,
                  }))}
                />
              )}
            />
            <p className="text-xs text-[var(--muted)]">{NIVEAU_DESCRIPTION.fr[values.niveau]}</p>
            {values.niveau !== 'aucun' && (
              <More title="Ajuster le coût des travaux" summary={result ? `Travaux + aléas : ${formatEur(result.travaux_tot)}` : `${formatEur(coutM2)}/m²`} open={!!values.cout_specifique}>
              <Controller
                control={control}
                name="cout_specifique"
                render={({ field }) => (
                  <NumInput
                    label="Coût spécifique (option)"
                    suffix="€/m²"
                    integer
                    value={field.value}
                    onChange={field.onChange}
                    placeholder={String(coutM2)}
                    hint={result ? `Travaux ${formatEur(result.travaux)} + aléas ${formatPct(settings.aleas_pct)} = ${formatEur(result.travaux_tot)}` : undefined}
                  />
                )}
              />
              </More>
            )}
            <Controller control={control} name="renovation_egk" render={({ field }) => <Toggle label="Travaux réalisables par l’équipe Rénovation EGK" checked={field.value} onChange={field.onChange} />} />
          </>
        )}

        {rental && (
          <div className="grid grid-cols-2 gap-3">
            <Controller control={control} name="loyer_mensuel" render={({ field }) => <NumInput label="Loyer mensuel" suffix="€" value={field.value} onChange={field.onChange} />} />
            <Controller control={control} name="charges_locatives" render={({ field }) => <NumInput label="Charges" suffix="€" value={field.value} onChange={field.onChange} />} />
            <Controller control={control} name="depot_garantie" render={({ field }) => <NumInput label="Dépôt de garantie" suffix="€" value={field.value} onChange={field.onChange} />} />
          </div>
        )}

        <TextInput label="Note pour le client" multiline {...register('note_client')} hint="Reprise dans le dossier envoyé au client." />

        <More title="Plus d’informations" summary={rental ? 'Adresse, étage, DPE, lien de l’annonce, statut' : 'Étage, DPE, charges, lien de l’annonce, statut'}>
        {rental && (
          <>
            <TextInput label="Adresse" autoComplete="off" {...register('adresse')} />
            <div className="grid grid-cols-2 gap-3">
              <TextInput label="Code postal" inputMode="numeric" maxLength={5} {...register('code_postal')} error={e.code_postal?.message} />
              <TextInput label="Quartier" {...register('quartier')} />
            </div>
          </>
        )}
        <div className="grid grid-cols-2 items-end gap-3">
          <Controller control={control} name="etage" render={({ field }) => <NumInput label="Étage" integer value={field.value} onChange={field.onChange} error={e.etage?.message} />} />
          <Controller control={control} name="ascenseur" render={({ field }) => <Toggle label="Ascenseur" checked={field.value} onChange={field.onChange} />} />
          <Controller
            control={control}
            name="dpe"
            render={({ field }) => <Select label="DPE" value={field.value} allowEmpty="—" onChange={field.onChange} options={DPE.map((d) => ({ value: d, label: d }))} />}
          />
          <Controller control={control} name="charges_mensuelles" render={({ field }) => <NumInput label="Charges copro / mois" suffix="€" value={field.value} onChange={field.onChange} />} />
        </div>
        <TextInput label="Lien de l’annonce" type="url" inputMode="url" autoCapitalize="off" {...register('lien_annonce')} error={e.lien_annonce?.message} />
        {values.lien_annonce && !e.lien_annonce && (
          <a href={values.lien_annonce} target="_blank" rel="noopener noreferrer" className="text-sm text-indigo-egk underline dark:text-[#c9c5ff]">
            Ouvrir l’annonce ↗
          </a>
        )}

        <Controller
          control={control}
          name="statut"
          render={({ field }) => (
            <Select
              label="Statut"
              value={field.value}
              onChange={(v) => v && field.onChange(v)}
              options={Object.entries(PROPERTY_STATUT).map(([value, label]) => ({ value: value as PropertyForm['statut'], label }))}
            />
          )}
        />
        <Controller control={control} name="selectionne_pour_envoi" render={({ field }) => <Toggle label="Inclure dans le prochain envoi" checked={field.value} onChange={field.onChange} />} />
        </More>
      </form>

      <Button variant="ghost" block className="mt-8 text-corail!" onClick={() => setConfirmDelete(true)}>
        Supprimer ce bien
      </Button>
      <ConfirmDialog
        open={confirmDelete}
        title="Supprimer ce bien ?"
        message="Le bien et ses photos seront supprimés de ce téléphone."
        confirmLabel="Supprimer"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await deleteProperty(db, property.id)
          navigate({ name: 'client', id: client.id, mission: mission.id }, true)
        }}
      />
      {toastNode}
    </div>
  )
}
