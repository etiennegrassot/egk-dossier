import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const EUR = (n: string) => new RegExp(n.replace(/ /g, '\\s'))

async function loadDemo(page: Page) {
  await page.goto('#/reglages')
  await page.getByRole('button', { name: 'Charger les données de démonstration' }).click()
  await page.waitForURL(/#\/clients\/./, { waitUntil: 'commit' })
}

test('1 · nouveau client, saisie d’un bien et projection en direct', async ({ page }) => {
  await page.goto('#/clients')
  await page.getByRole('button', { name: 'Ajouter un client' }).click()
  const nom = page.getByLabel('Nom')
  // Le formulaire se réinitialise à l'ouverture : on attend qu'il garde la saisie.
  await expect(async () => {
    await nom.fill('Client Test')
    await page.waitForTimeout(100)
    await expect(nom).toHaveValue('Client Test', { timeout: 100 })
  }).toPass()
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await page.waitForURL(/#\/clients\/./, { waitUntil: 'commit' })
  await expect(page.getByRole('heading', { name: 'Client Test' })).toBeVisible()

  await page.getByRole('button', { name: 'Saisie manuelle' }).first().click()
  await page.waitForURL(/#\/biens\//, { waitUntil: 'commit' })
  await page.getByLabel('Intitulé').fill('Avenue Mozart')
  await page.getByLabel('Surface').fill('79')
  await page.getByLabel('Prix affiché').fill('850000')

  // La projection apparaît dès que le prix et la surface sont saisis.
  await expect(page.getByText('Coût total pour le client')).toBeVisible()
  await expect(page.getByText('Enregistré ✓')).toBeVisible()

  // Le bien est bien rattaché au client.
  await page.goto('#/clients')
  await expect(page.getByText(/Client Test/)).toBeVisible()
  await expect(page.getByText(/1 bien\(s\)/)).toBeVisible()
})

test('2 · démonstration : chiffres de référence, honoraires A/B/C et fiche PDF', async ({ page }) => {
  await loadDemo(page)
  // Coûts totaux de référence du cahier des charges (modèle A).
  for (const v of ['1 058 341', '995 742', '1 232 944', '1 368 058']) await expect(page.getByText(EUR(v)).first()).toBeVisible()

  await page.getByRole('button', { name: 'Honoraires' }).click()
  await page.getByRole('button', { name: /La Muette/ }).click()
  await expect(page.getByText('En vigueur')).toBeVisible()
  await expect(page.getByText(EUR('15 146 €')).first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'B — Recommandé' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'C — Marché' })).toBeVisible()

  // Fiche d'un bien : génération du PDF sur le téléphone.
  await page.goto('#/clients')
  await page.getByRole('link', { name: /Client Démo/ }).click()
  await page.locator('article a').first().click()
  await page.waitForURL(/#\/biens\//, { waitUntil: 'commit' })
  await page.getByRole('button', { name: /Envoyer cette fiche/ }).click()
  const pdf = page.getByRole('link', { name: /^(PDF|Télécharger le PDF)$/ })
  await expect(pdf).toBeVisible({ timeout: 30_000 })
  const [download] = await Promise.all([page.waitForEvent('download'), pdf.click()])
  expect(download.suggestedFilename()).toMatch(/^EGK_Fiche_La_Muette.*\.pdf$/)
  const bytes = readFileSync((await download.path())!)
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-')
})

test('3 · sauvegarde protégée, restauration sur un autre téléphone, code de verrouillage', async ({ page, browser }, info) => {
  await loadDemo(page)
  await page.goto('#/clients')
  await expect(page.getByText('Aucune sauvegarde de vos données')).toBeVisible()

  await page.goto('#/reglages')
  await page.getByRole('switch', { name: /Protéger par un mot de passe/ }).click()
  await page.getByLabel('Mot de passe de la sauvegarde').fill('Mozart-2026')
  await page.getByRole('button', { name: 'Sauvegarder maintenant' }).click()
  await expect(page.getByText('Sauvegarde prête ✓')).toBeVisible()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Télécharger le fichier' }).click()])
  const file = info.outputPath('test.egk')
  await download.saveAs(file)
  await page.goto('#/clients')
  await expect(page.getByText('Aucune sauvegarde de vos données')).toHaveCount(0)

  // Second téléphone, vide.
  const other = await browser.newContext({ ...info.project.use, baseURL: info.project.use.baseURL })
  const q = await other.newPage()
  await q.goto('#/reglages')
  await q.setInputFiles('[data-testid=restore-input]', file)
  await q.getByLabel('Mot de passe de la sauvegarde').last().fill('faux')
  await q.getByRole('button', { name: 'Ouvrir la sauvegarde' }).click()
  await expect(q.getByText('Mot de passe incorrect.')).toBeVisible()
  await q.getByLabel('Mot de passe de la sauvegarde').last().fill('Mozart-2026')
  await q.getByRole('button', { name: 'Ouvrir la sauvegarde' }).click()
  await expect(q.getByText(/1 client\(s\) · 4 bien\(s\)/)).toBeVisible()
  await q.getByRole('button', { name: 'Restaurer ces données' }).click()
  await q.getByRole('button', { name: 'Restaurer', exact: true }).click()
  await q.goto('#/clients')
  await expect(q.getByText(/Client Démo/)).toBeVisible()

  // Code de verrouillage.
  await q.goto('#/reglages')
  await q.getByRole('switch', { name: /Code de verrouillage/ }).click()
  const tape = async (code: string) => {
    for (const k of code) await q.getByRole('button', { name: k, exact: true }).click()
  }
  await expect(q.getByText('Choisissez un code')).toBeVisible()
  await tape('2580')
  await expect(q.getByText('Confirmez le code')).toBeVisible()
  await tape('2580')
  await expect(q.getByText('Code de verrouillage activé ✓')).toBeVisible()
  await q.reload()
  await expect(q.getByText('Saisissez votre code')).toBeVisible()
  await tape('1111')
  await expect(q.getByText('Code incorrect')).toBeVisible()
  await tape('2580')
  await expect(q.getByText('Saisissez votre code')).toHaveCount(0)
  await other.close()
})
