import { Document, Font, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer"
import type { Style } from "@react-pdf/stylesheet"
import dmSans400 from '@fontsource/dm-sans/files/dm-sans-latin-400-normal.woff?url'
import dmSans500 from '@fontsource/dm-sans/files/dm-sans-latin-500-normal.woff?url'
import dmSans700 from '@fontsource/dm-sans/files/dm-sans-latin-700-normal.woff?url'
import urbanist600 from '@fontsource/urbanist/files/urbanist-latin-600-normal.woff?url'
import urbanist700 from '@fontsource/urbanist/files/urbanist-latin-700-normal.woff?url'
import { dpeStatut } from '../domain/invest'
import { formatEur, formatPct } from '../lib/format'
import type { DossierBien, DossierData } from './model'
import { T, type Texts } from './i18n'

Font.register({
  family: 'DM Sans',
  fonts: [
    { src: dmSans400, fontWeight: 400 },
    { src: dmSans500, fontWeight: 500 },
    { src: dmSans700, fontWeight: 700 },
  ],
})
Font.register({ family: 'Urbanist', fonts: [{ src: urbanist600, fontWeight: 600 }, { src: urbanist700, fontWeight: 700 }] })
// Pas de césure automatique (mots français coupés au mauvais endroit).
Font.registerHyphenationCallback((w) => [w])

const C = { indigo: '#3F3A96', lavande: '#ECEBFA', corail: '#F0764A', vert: '#2F7D5B', text: '#1C1B33', muted: '#64627E', border: '#E3E2F2', notaire: '#8F8AD6', hon: '#C9C6EE' }

const s = StyleSheet.create({
  page: { fontFamily: 'DM Sans', fontSize: 9.5, color: C.text, paddingTop: 36, paddingBottom: 48, paddingHorizontal: 36 },
  h1: { fontFamily: 'Urbanist', fontWeight: 700, fontSize: 26, color: C.indigo },
  h2: { fontFamily: 'Urbanist', fontWeight: 700, fontSize: 16, color: C.text, marginBottom: 6 },
  h3: { fontFamily: 'Urbanist', fontWeight: 700, fontSize: 11, color: C.indigo, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.6 },
  muted: { color: C.muted },
  row: { flexDirection: 'row' },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
  box: { borderWidth: 1, borderColor: C.border, borderRadius: 8, padding: 10 },
  soft: { backgroundColor: C.lavande, borderRadius: 8, padding: 10 },
  footer: { position: 'absolute', bottom: 20, left: 36, right: 36, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7.5, color: C.muted },
  badge: { alignSelf: 'flex-start', backgroundColor: '#E3F0EA', color: C.vert, borderRadius: 10, paddingVertical: 2, paddingHorizontal: 8, fontSize: 8.5, fontWeight: 500 },
})

const fe = (n: number | null | undefined, t: Texts) => formatEur(n, t === T.en ? 'en' : 'fr')
const fp = (n: number | null | undefined, t: Texts) => formatPct(n, t === T.en ? 'en' : 'fr')
const signed = (n: number, t: Texts) => `${n > 0 ? '+' : ''}${fp(n, t)}`

function Footer({ d, t }: { d: DossierData; t: Texts }) {
  return (
    <View style={s.footer} fixed>
      <Text>{`EGK Consulting · ${d.biens.length === 1 ? (d.biens[0]?.intitule ?? '') : `${t.dossier} · ${d.clientNom}`}`}</Text>
      <Text render={({ pageNumber, totalPages }) => `${t.page} ${pageNumber} / ${totalPages}`} />
    </View>
  )
}

function Line({ label, value, sub, bold, color, k = 1 }: { label: string; value: string; sub?: string; bold?: boolean; color?: string; k?: number }) {
  return (
    <View style={[s.between, { paddingVertical: 3, borderBottomWidth: 0.5, borderBottomColor: C.border }]}>
      <View style={{ flex: 1, paddingRight: 8 }}>
        <Text style={bold ? { fontWeight: 700 } : {}}>{label}</Text>
        {sub ? <Text style={[s.muted, { fontSize: 8 * k }]}>{sub}</Text> : null}
      </View>
      <Text style={{ fontWeight: bold ? 700 : 500, color: color ?? C.text }}>{value}</Text>
    </View>
  )
}

/** Barre des coûts face au budget. */
function CostBar({ b, d }: { b: DossierBien; d: DossierData }) {
  const parts = [
    { v: b.r.cible_fai, c: C.indigo },
    { v: b.r.notaire, c: C.notaire },
    { v: b.r.travaux_tot, c: C.corail },
    ...(d.showFees ? [{ v: b.r.honoraires, c: C.hon }] : []),
  ]
  const total = parts.reduce((a, p) => a + p.v, 0)
  const max = Math.max(total, d.budget ?? 0) * 1.04
  const bpos = d.budget ? (d.budget / max) * 100 : null
  return (
    <View style={{ marginTop: 8, height: 16, position: 'relative' }}>
      <View style={{ flexDirection: 'row', height: 10, marginTop: 3, backgroundColor: C.lavande, borderRadius: 5, overflow: 'hidden' }}>
        {parts.map((p, i) => (
          <View key={i} style={{ width: `${(p.v / max) * 100}%`, backgroundColor: p.c }} />
        ))}
      </View>
      {bpos !== null && <View style={{ position: 'absolute', left: `${bpos}%`, top: 0, width: 1.5, height: 16, backgroundColor: total > (d.budget ?? 0) ? C.corail : C.vert }} />}
    </View>
  )
}

function Cover({ d, t }: { d: DossierData; t: Texts }) {
  const reco = d.reco ? d.biens.find((b) => b.id === d.reco?.id) : undefined
  const date = d.date.toLocaleDateString(d.lang === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <Page size="A4" style={[s.page, { paddingTop: 0, paddingHorizontal: 0 }]}>
      <View style={{ backgroundColor: C.indigo, paddingHorizontal: 36, paddingTop: 48, paddingBottom: 36 }}>
        <View style={{ backgroundColor: '#fff', borderRadius: 12, width: 84, height: 84, alignItems: 'center', justifyContent: 'center' }}>
          <Image src={d.logo} style={{ width: 78, height: 78 }} />
        </View>
        <Text style={[s.h1, { color: '#fff', marginTop: 28, fontSize: 32 }]}>{t.dossier}</Text>
        <Text style={{ color: '#fff', fontSize: 13, marginTop: 6 }}>
          {t.preparePour} {d.clientNom} · {t.le} {date}
        </Text>
        <Text style={{ color: '#D9D7F5', fontSize: 11, marginTop: 4 }}>
          {t.biensSelectionnes(d.biens.length)}
          {d.typeLocation ? ` · ${t.typeLocation[d.typeLocation]}` : ''}
        </Text>
      </View>
      <View style={{ paddingHorizontal: 36, paddingTop: 24 }}>
        {d.comptant && <Text style={[s.badge, { marginBottom: 14 }]}>{t.comptant}</Text>}
        {reco && d.reco && (
          <View style={[s.soft, { borderLeftWidth: 4, borderLeftColor: C.indigo }]}>
            <Text style={s.h3}>{t.recommandation}</Text>
            <Text style={[s.h2, { marginBottom: 2 }]}>{reco.intitule}</Text>
            <Text>
              {`${d.showFees ? t.coutTotal : t.coutAcquisition}${t.sep}${fe(costOf(reco, d), t)} · ${fe(costOf(reco, d) / reco.surface, t)}${t.parM2}${reco.rendement ? ` · ${t.rendementNet} ${fp(reco.rendement.net_pct, t)}` : ''}`}
            </Text>
            <Text style={[s.muted, { marginTop: 4, fontSize: 8.5 }]}>
              {t.critere[d.reco.critere]}
              {t.perimetre[d.reco.perimetre] ? `, ${t.perimetre[d.reco.perimetre]}` : ''}.
            </Text>
          </View>
        )}
        <View style={{ marginTop: 18 }}>
          {d.biens.map((b, i) => (
            <View key={b.id} style={[s.between, { paddingVertical: 6, borderBottomWidth: 0.5, borderBottomColor: C.border }]}>
              <Text style={{ flex: 1 }}>
                {i + 1}. {b.intitule}
                {b.id === d.reco?.id ? `  ·  ${t.recommande}` : ''}
              </Text>
              <Text style={{ fontWeight: 500 }}>{fe(costOf(b, d), t)}</Text>
            </View>
          ))}
        </View>
        <Contact d={d} t={t} style={{ marginTop: 28 }} />
      </View>
      <Footer d={d} t={t} />
    </Page>
  )
}

/** Coût affiché : total, ou hors honoraires si l'affichage des honoraires est désactivé. */
const costOf = (b: DossierBien, d: DossierData) => (d.showFees ? b.r.cout_total : b.r.cout_total - b.r.honoraires)

function BienPage({ b, i, d, t }: { b: DossierBien; i: number; d: DossierData; t: Texts }) {
  const r = b.r
  // Fiche seule : tout est agrandi pour occuper la page (lisible sur un téléphone).
  const big = d.biens.length === 1
  const k = big ? 1.18 : 1
  const z = (n: number) => Math.round(n * k * 10) / 10
  const photoH = big ? 175 : 170
  const cost = costOf(b, d)
  const details = [
    `${t.surface} ${String(b.surface).replace('.', d.lang === 'en' ? '.' : ',')} m²`,
    b.etage !== null ? `${b.etage === 0 ? t.rdc : `${t.etage} ${b.etage}`}${b.ascenseur ? `, ${t.ascenseur}` : b.etage > 0 ? `, ${t.sansAscenseur}` : ''}` : null,
    b.dpe ? `${t.dpe} ${b.dpe}` : null,
    b.charges_mensuelles ? `${t.charges} ${fe(b.charges_mensuelles, t)}${t.parMois}` : null,
  ].filter(Boolean)
  const lieu = [b.adresse, b.quartier, b.code_postal].filter(Boolean).join(' · ')
  const annonceVsMarche = b.dvf_m2 ? ((r.net_affiche / b.surface - b.dvf_m2) / b.dvf_m2) * 100 : null
  const toutCompris = b.dvf_m2 ? ((cost / b.surface - b.dvf_m2) / b.dvf_m2) * 100 : null
  const dpe = d.missionType === 'investissement' ? dpeStatut(b.dpe) : null
  const [p1, ...others] = b.photos

  // Fiche seule avec photos : marché et travaux côte à côte pour tenir sur une page.
  const sideBySide = big && b.photos.length > 0 && !!b.dvf_m2 && !b.rendement
  const travauxBox = (mt: number, fl: number) => (
  <View style={[s.box, { marginTop: mt, flex: fl || undefined }]} wrap={false}>
      <Text style={[s.h3, { fontSize: z(11) }]}>{t.niveaux[b.niveau]}</Text>
      {b.niveau !== 'aucun' && <Text style={{ fontFamily: 'Urbanist', fontWeight: 700, fontSize: z(13), color: C.corail, marginBottom: 3 }}>{`${fe(r.cout_m2, t)}${t.parM2}`}</Text>}
      <Text>{t.niveauxDesc[b.niveau]}</Text>
      {b.niveau !== 'aucun' && (
        <Text style={[s.muted, { marginTop: 3, fontSize: z(8.5) }]}>
          {`${String(b.surface).replace('.', d.lang === 'en' ? '.' : ',')} m² × ${fe(r.cout_m2, t)}${t.parM2} = ${fe(r.travaux, t)}, + ${fp(d.hypotheses.aleas_pct, t)} ${t.aleas} = ${fe(r.travaux_tot, t)}`}
          {b.niveau === 'premium' ? `\n${t.fourchettePremium}` : ''}
        </Text>
      )}
      {b.renovation_egk && <Text style={[s.badge, { fontSize: z(8.5), marginTop: 5, backgroundColor: C.lavande, color: C.indigo }]}>{t.renovationEgk}</Text>}
      {dpe && dpe.niveau !== 'ok' && d.lang === 'fr' && <Text style={{ marginTop: 5, color: C.corail, fontSize: z(8.5) }}>{dpe.message}</Text>}
    </View>
  )

  return (
    <Page size="A4" style={[s.page, { fontSize: z(9.5) }]}>
      <View style={s.between}>
        <View style={{ flex: 1 }}>
          {d.biens.length > 1 && (
            <Text style={[s.muted, { fontSize: z(8.5) }]}>
              {t.bien} {i + 1}
              {b.id === d.reco?.id ? `  ·  ${t.recommande}` : ''}
            </Text>
          )}
          <Text style={[s.h2, { fontSize: z(18), marginBottom: 2 }]}>{b.intitule}</Text>
          {lieu ? <Text style={s.muted}>{lieu}</Text> : null}
          <Text style={[s.muted, { marginTop: 2 }]}>{details.join(' · ')}</Text>
        </View>
      </View>

      {b.photos.length > 0 && (
        <View style={[s.row, { marginTop: 10, height: photoH }]}>
          {p1 && <Image src={p1} style={{ flex: others.length ? 2 : 1, height: photoH, objectFit: 'cover', borderRadius: 6 }} />}
          {others.length > 0 && (
            <View style={{ flex: 1, marginLeft: 6 }}>
              {others.map((ph, k) => (
                <Image key={k} src={ph} style={{ height: others.length === 2 ? (photoH - 6) / 2 : photoH, marginTop: k ? 6 : 0, objectFit: 'cover', borderRadius: 6 }} />
              ))}
            </View>
          )}
        </View>
      )}

      <View style={[s.row, { marginTop: 12 }]}>
        {/* Prix */}
        <View style={[s.box, { flex: 1, marginRight: 8 }]}>
          <Text style={[s.h3, { fontSize: z(11) }]}>{t.prixAffiche}</Text>
          <Line k={k} label={r.ag > 0 ? `${t.prixAffiche}, ${t.fai}` : t.prixAffiche} value={fe(r.fai_affiche, t)} sub={`${fe(r.fai_affiche / b.surface, t)}${t.parM2}`} />
          {r.ag > 0 && <Line k={k} label={t.horsFai} value={fe(r.net_affiche, t)} />}
          <Line k={k} label={t.negociation} value={`−${fp(r.gain_nego_pct, t)}`} sub={`−${fe(r.gain_nego, t)}`} color={C.vert} />
          <View style={{ marginTop: 6, backgroundColor: C.lavande, borderRadius: 6, padding: 6 }}>
            <Text style={[s.muted, { fontSize: z(8) }]}>{t.prixNegocie}</Text>
            <Text style={{ fontFamily: 'Urbanist', fontWeight: 700, fontSize: z(15) }}>{fe(r.cible_fai, t)}</Text>
            <Text style={[s.muted, { fontSize: z(8) }]}>{[r.ag > 0 ? t.fai : null, `${fe(r.cible_fai / b.surface, t)}${t.parM2}`].filter(Boolean).join(' · ')}</Text>
            {r.ag > 0 && <Text style={[s.muted, { fontSize: z(8) }]}>{`${fe(r.cible_net, t)} ${t.horsFai}`}</Text>}
          </View>
          {d.comptant && <Text style={[s.badge, { fontSize: z(8.5), marginTop: 6 }]}>{t.comptant}</Text>}
        </View>

        {/* Coût */}
        <View style={[s.box, { flex: 1 }]}>
          <Text style={[s.h3, { fontSize: z(11) }]}>{d.showFees ? t.coutTotal : t.coutAcquisition}</Text>
          <Line k={k} label={t.prixNegocie} value={fe(r.cible_fai, t)} />
          <Line k={k} label={t.notaire} value={fe(r.notaire, t)} sub={`${fp(d.hypotheses.notaire_pct, t)} · ${t.horsFai}`} />
          <Line
            k={k}
            label={t.travaux}
            value={fe(r.travaux_tot, t)}
            sub={b.niveau === 'aucun' ? t.niveaux.aucun : `${t.niveaux[b.niveau]} · ${fe(r.cout_m2, t)}${t.parM2} + ${fp(d.hypotheses.aleas_pct, t)} ${t.aleas}`}
            color={r.travaux_tot > 0 ? C.corail : undefined}
          />
          {d.showFees && <Line k={k} label={t.honoraires} value={fe(r.honoraires, t)} sub={d.fees.vat_mode === 'TTC' ? t.ttc : t.ht} />}
          <View style={{ marginTop: 6, backgroundColor: C.indigo, borderRadius: 6, padding: 6 }}>
            <Text style={{ color: '#D9D7F5', fontSize: z(8) }}>{d.showFees ? t.coutTotal : t.coutAcquisition}</Text>
            <Text style={{ color: '#fff', fontFamily: 'Urbanist', fontWeight: 700, fontSize: z(15) }}>{fe(cost, t)}</Text>
            <Text style={{ color: '#D9D7F5', fontSize: z(8) }}>
              {`${fe(cost / b.surface, t)}${t.parM2} ${t.toutCompris}`}
            </Text>
          </View>
          <CostBar b={b} d={d} />
          {d.budget ? (
            <Text style={{ fontSize: z(8.5), marginTop: 2, color: cost <= d.budget ? C.vert : C.corail }}>
              {t.budget} {fe(d.budget, t)}{t.sep}{cost <= d.budget ? t.resteBudget(fe(d.budget - cost, t)) : t.depasseBudget(fe(cost - d.budget, t))}
            </Text>
          ) : null}
        </View>
      </View>

      {(b.dvf_m2 || b.rendement) && (
        <View style={[s.row, { marginTop: 8 }]}>
          {b.dvf_m2 ? (
            <View style={[s.soft, { flex: 1, marginRight: b.rendement ? 8 : 0 }]} wrap={false}>
              <Text style={[s.h3, { fontSize: z(11) }]}>{t.marche}</Text>
              <Text style={{ fontFamily: 'Urbanist', fontWeight: 700, fontSize: z(14) }}>
                {`${fe(b.dvf_m2, t)}${t.parM2}`}
              </Text>
              {annonceVsMarche !== null && (
                <Text style={{ marginTop: 3 }}>
                  {t.annonceVsMarche}{t.sep}<Text style={{ fontWeight: 700, color: annonceVsMarche > 0 ? C.corail : C.vert }}>{signed(annonceVsMarche, t)}</Text>
                </Text>
              )}
              {toutCompris !== null && (
                <Text>
                  {t.toutComprisVsMarche}{t.sep}<Text style={{ fontWeight: 700, color: toutCompris > 0 ? C.corail : C.vert }}>{signed(toutCompris, t)}</Text>
                </Text>
              )}
            </View>
          ) : null}
          {sideBySide && <View style={{ width: 8 }} />}
          {sideBySide && travauxBox(0, 1)}
          {b.rendement ? (
            <View style={[s.soft, { flex: 1 }]}>
              <Text style={[s.h3, { fontSize: z(11) }]}>
                {t.rendement}
                {d.typeLocation ? ` · ${t.typeLocation[d.typeLocation]}` : ''}
              </Text>
              <Text>
                {`${t.loyer}${t.sep}${fe(b.loyer_mensuel, t)}${t.parMois}`}
              </Text>
              <Text>
                {t.rendementBrut}{t.sep}<Text style={{ fontWeight: 700 }}>{fp(b.rendement.brut_pct, t)}</Text>
              </Text>
              <Text>
                {t.rendementNet}{t.sep}<Text style={{ fontWeight: 700 }}>{fp(b.rendement.net_pct, t)}</Text>
              </Text>
            </View>
          ) : null}
        </View>
      )}

      {!sideBySide && travauxBox(8, 0)}

      {b.note ? (
        <View style={[s.box, { marginTop: 8, borderLeftWidth: 3, borderLeftColor: C.indigo }]} wrap={false}>
          <Text style={[s.h3, { fontSize: z(11) }]}>{t.note}</Text>
          <Text>{b.note}</Text>
        </View>
      ) : null}
      {d.biens.length === 1 && (
        <View style={{ marginTop: 8 }} wrap={false}>
          <Text style={{ fontSize: z(8.5) }}>
            <Text style={{ fontWeight: 700 }}>{`${d.consultant.nom} · EGK Consulting`}</Text>
            {[d.consultant.telephone, d.consultant.email].filter(Boolean).map((v) => `  ·  ${v}`).join('')}
          </Text>
          <Text style={[s.muted, { fontSize: 7, marginTop: 2 }]}>{t.avertissement}</Text>
        </View>
      )}
      <Footer d={d} t={t} />
    </Page>
  )
}

function Contact({ d, t, style }: { d: DossierData; t: Texts; style?: Style }) {
  const c = d.consultant
  return (
    <View style={[s.box, style ?? {}]}>
      <Text style={s.h3}>{t.contact}</Text>
      <Text style={{ fontWeight: 700 }}>{c.nom}</Text>
      <Text style={s.muted}>EGK Consulting</Text>
      {c.telephone ? <Text>{c.telephone}</Text> : null}
      {c.email ? <Text>{c.email}</Text> : null}
    </View>
  )
}

function Summary({ d, t }: { d: DossierData; t: Texts }) {
  const f = d.fees
  const invest = d.biens.some((b) => b.rendement)
  const cols = [
    { k: t.bien, w: 2.2 },
    { k: t.surface, w: 0.8 },
    { k: t.prixAffiche, w: 1.2 },
    { k: t.prixNegocie, w: 1.2 },
    { k: d.showFees ? t.coutTotal : t.coutAcquisition, w: 1.3 },
    { k: `€${t.parM2}`, w: 1 },
    { k: invest ? t.rendementNet : t.vsMarche, w: 1.1 },
  ]
  return (
    <Page size="A4" style={s.page}>
      <Text style={s.h2}>{t.synthese}</Text>
      <View style={[s.row, { backgroundColor: C.indigo, borderRadius: 4, paddingVertical: 5, paddingHorizontal: 4 }]}>
        {cols.map((c) => (
          <Text key={c.k} style={{ flex: c.w, color: '#fff', fontSize: 7.5, fontWeight: 700, paddingHorizontal: 2 }}>
            {c.k}
          </Text>
        ))}
      </View>
      {d.biens.map((b, i) => {
        const cost = costOf(b, d)
        const last = invest ? (b.rendement ? fp(b.rendement.net_pct, t) : '—') : b.dvf_m2 ? signed(((cost / b.surface - b.dvf_m2) / b.dvf_m2) * 100, t) : '—'
        const vals = [`${i + 1}. ${b.intitule}`, `${String(b.surface).replace('.', ',')} m²`, fe(b.r.fai_affiche, t), fe(b.r.cible_fai, t), fe(cost, t), fe(cost / b.surface, t), last]
        return (
          <View key={b.id} style={[s.row, { paddingVertical: 5, paddingHorizontal: 4, borderBottomWidth: 0.5, borderBottomColor: C.border, backgroundColor: b.id === d.reco?.id ? C.lavande : '#fff' }]}>
            {vals.map((v, k) => (
              <Text key={k} style={{ flex: cols[k]?.w ?? 1, fontSize: 8.5, paddingHorizontal: 2, fontWeight: k === 4 ? 700 : 400 }}>
                {v}
              </Text>
            ))}
          </View>
        )
      })}

      {d.showFees && (
        <View style={[s.box, { marginTop: 16 }]}>
          <Text style={s.h3}>
            {t.honorairesTitre} ({f.vat_mode === 'TTC' ? t.ttc : t.ht})
          </Text>
          {f.mission_fee ? <Line label={t.forfaitMission} value={fe(f.mission_fee, t)} /> : null}
          <Text style={{ marginTop: 4 }}>
            {t.successFee(fp(f.success_pct, t))}
            {f.success_floor ? `, ${t.plancher(fe(f.success_floor, t))}` : ''}.
          </Text>
          {f.nego_bonus_pct ? <Text>{t.bonusNego(fp(f.nego_bonus_pct, t))}.</Text> : null}
          <Text style={[s.muted, { marginTop: 4 }]}>{t.exigibilite[f.trigger]}.</Text>
          <View style={{ marginTop: 6 }}>
            <Text style={[s.muted, { fontSize: 8 }]}>{t.parBien}</Text>
            {d.biens.map((b) => (
              <Line key={b.id} label={b.intitule} value={fe(b.r.honoraires - (f.vat_mode === 'TTC' ? f.mission_fee * 1.2 : f.mission_fee), t)} />
            ))}
          </View>
        </View>
      )}

      <View style={[s.box, { marginTop: 16 }]}>
        <Text style={s.h3}>{t.hypotheses}</Text>
        <Text>• {t.hypoNotaire(fp(d.hypotheses.notaire_pct, t))}</Text>
        <Text>• {t.hypoTravaux(fp(d.hypotheses.aleas_pct, t))}</Text>
        {d.biens.some((b) => b.dvf_m2) && <Text>• {t.hypoMarche}</Text>}
        {invest && <Text>• {t.hypoRendement}</Text>}
        <Text style={[s.muted, { marginTop: 6, fontSize: 8 }]}>{t.avertissement}</Text>
      </View>
      <Contact d={d} t={t} style={{ marginTop: 16 }} />
      <Footer d={d} t={t} />
    </Page>
  )
}

export function DossierDocument({ d }: { d: DossierData }) {
  const t = T[d.lang] as Texts
  const single = d.biens.length === 1
  return (
    <Document title={`EGK Consulting – ${t.dossier} – ${d.clientNom}`} author="EGK Consulting" creator="EGK Dossier">
      {!single && <Cover d={d} t={t} />}
      {d.biens.map((b, i) => (
        <BienPage key={b.id} b={b} i={i} d={d} t={t} />
      ))}
      {!single && <Summary d={d} t={t} />}
    </Document>
  )
}
