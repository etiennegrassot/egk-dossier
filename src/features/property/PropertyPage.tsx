import { zodResolver } from '@hookform/resolvers/zod'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Controller, useForm, useWatch, type Resolver } from 'react-hook-form'
import { deleteProperty } from '../../db/actions'
import { db, type Client, type Mission, type Property, type Settings } from '../../db/schema'
import { computeProperty, toCalcFee, toCalcProperty } from '../../domain/compute'
import { DPE, NIVEAU_DESCRIPTION, NIVEAU_LABEL, PROPERTY_STATUT } from '../../domain/labels'
import { propertySchema, rentalPropertySchema, type PropertyForm } from '../../domain/schemas'
import { coutTravauxM2, prixMaxMarche } from '../../lib/calc'
import { formatEur, formatPct } from '../../lib/format'
import { toCalcSettings } from '../../db/repo'
import { href, navigate } from '../../router/hashRouter'
import { Button, Card, ConfirmDialog, Empty, NumInput, SectionTitle, Segmented, Select, TextInput, Toggle, useToast } from '../../ui/ui'
import { AddPropertyButtons } from './AddPropertyButtons'
import { SendSheet } from '../send/SendSheet'
import { MarketPanel } from './MarketPanel'
import { PhotoStrip } from './PhotoStrip'
import { INVEST_DEFAUTS, TYPE_LOCATION_LABEL } from '../../domain/invest'
import { Projection } from './Projection'

const DVF_URL = 'https://explore.data.gouv.fr/fr/immobilier'

const FIELD_LABEL: Record<string, string> = {
  intitule: 'intitulé',
  surface: 'surface',
  prix: 'prix',
  agence_pct: 'frais d’agence',
  dvf_m2: 'prix du marché',
  code_postal: 'code postal (5 chiffres)',
  etage: 'étage',
  lien_annonce: 'lien de l’annonce',
  charges_mensuelles: 'charges',
  cout_specifique: 'coût des travaux',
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
  const invest = mission.type === 'investissement'
  const { toast, toastNode } = useToast()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [sending, setSending] = useState(false)
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved' | 'invalid'>('idle')
  const [missing, setMissing] = useState<string[]>([])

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
        // On enregistre tout ce qui est correct ; seuls les champs en erreur gardent leur ancienne valeur.
        const bad = new Set(parsed.error.issues.map((i) => String(i.path[0])))
        const patch = Object.fromEntries(Object.entries(values).filter(([k]) => !bad.has(k)))
        await db.properties.update(property.id, { ...patch, updated_at: Date.now() })
        setMissing([...bad].map((k) => FIELD_LABEL[k] ?? k))
        setSaved('invalid')
        void trigger()
        return
      }
      await db.properties.update(property.id, { ...parsed.data, updated_at: Date.now() })
      setMissing([])
      setSaved('saved')
    }, 400)
    return () => clearTimeout(t)
  }, [values, property.id, rental, trigger])

  const result = useMemo(
    () => (rental ? null : computeProperty({ ...property, ...values }, settings, mission.honoraires, client)),
    [values, property, settings, mission.honoraires, client, rental],
  )
  const coutM2 = coutTravauxM2({ ...property, ...values }, toCalcSettings(settings))
  const autoResult = useMemo(
    () => (rental || values.nego_pct == null ? result : computeProperty({ ...property, ...values, nego_pct: null }, settings, mission.honoraires, client)),
    [rental, result, property, values, settings, mission.honoraires, client],
  )
  const maxMarche = useMemo(
    () => (result ? prixMaxMarche(toCalcProperty({ ...property, ...values }), toCalcSettings(settings), toCalcFee(mission.honoraires)) : null),
    [result, property, values, settings, mission.honoraires],
  )

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <a href={href({ name: 'client', id: client.id, mission: mission.id })} className="inline-flex min-h-11 items-center text-sm font-medium text-indigo-egk dark:text-[#c9c5ff]">
          ← {client.nom}
        </a>
        <span className={`text-xs ${saved === 'invalid' ? 'text-corail' : 'text-[var(--muted)]'}`} aria-live="polite">
          {saved === 'saving' ? 'Enregistrement…' : saved === 'saved' ? 'Enregistré ✓' : saved === 'invalid' ? `À corriger : ${missing.join(', ')}` : ''}
        </span>
      </div>

      {/* Bandeau compact toujours visible pendant la saisie */}
      {result && (
        <div className="num sticky top-[calc(56px+env(safe-area-inset-top))] z-20 -mx-4 mb-2 flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg)]/95 px-4 py-2 text-xs backdrop-blur">
          <span>
            <span className="block text-[var(--muted)]">Négo −{formatPct(result.gain_nego_pct)}</span>
            <strong className="text-sm">{formatEur(result.cible_fai)}</strong>
          </span>
          <span className="text-center">
            <span className="block text-[var(--muted)]">Coût total</span>
            <strong className="text-sm">{formatEur(result.cout_total)}</strong>
          </span>
          {result.ecart_budget !== null ? (
            <span className="text-right">
              <span className="block text-[var(--muted)]">Marge budget</span>
              <strong className={`text-sm ${result.ecart_budget >= 0 ? 'text-vert' : 'text-corail'}`}>
                {result.ecart_budget >= 0 ? '+' : ''}
                {formatEur(result.ecart_budget)}
              </strong>
            </span>
          ) : (
            <span className="text-right">
              <span className="block text-[var(--muted)]">€/m² tout compris</span>
              <strong className="text-sm">{formatEur(result.revient_m2)}</strong>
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
          <Projection
            r={result}
            autoPct={autoResult?.gain_nego_pct ?? 0}
            onNego={(v) => setValue('nego_pct', v, { shouldDirty: true })}
            surface={values.surface}
            dvf={values.dvf_m2}
            niveau={values.niveau}
            coutM2={coutM2}
            settings={settings}
            fees={mission.honoraires}
            budget={client.budget}
            max={maxMarche}
            invest={
              invest
                ? {
                    comptant: !!mission.comptant,
                    type_location: mission.type_location ?? 'bail_mobilite',
                    occupation_pct: mission.occupation_pct ?? INVEST_DEFAUTS[mission.type_location ?? 'bail_mobilite'].occupation_pct,
                    gestion_pct: mission.gestion_pct ?? INVEST_DEFAUTS[mission.type_location ?? 'bail_mobilite'].gestion_pct,
                    loyer_mensuel: values.loyer_mensuel,
                    dpe: values.dpe,
                  }
                : undefined
            }
            onFindMarket={() => document.getElementById('marche')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          />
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
        {invest && (
          <Controller
            control={control}
            name="loyer_mensuel"
            render={({ field }) => (
              <NumInput
                label={`Loyer mensuel visé, hors charges (${TYPE_LOCATION_LABEL[mission.type_location ?? 'bail_mobilite']})`}
                suffix="€"
                integer
                value={field.value}
                onChange={field.onChange}
                hint="Sert au calcul du rendement dans la simulation."
              />
            )}
          />
        )}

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

            <div id="marche" className="scroll-mt-28" />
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
          <a href={/^https?:\/\//i.test(values.lien_annonce) ? values.lien_annonce : `https://${values.lien_annonce}`} target="_blank" rel="noopener noreferrer" className="text-sm text-indigo-egk underline dark:text-[#c9c5ff]">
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

      {!rental && result && (
        <Button variant="secondary" block className="mt-8" onClick={() => setSending(true)}>
          Envoyer cette fiche au client
        </Button>
      )}
      <SendSheet open={sending} onClose={() => setSending(false)} client={client} mission={mission} preselect={[property.id]} onSent={toast} />

      <div className="mt-6">
        <AddPropertyButtons clientId={client.id} missionId={mission.id} title={`Ajouter un autre bien pour ${client.nom}`} />
      </div>

      <Button variant="ghost" block className="mt-6 text-corail!" onClick={() => setConfirmDelete(true)}>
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
