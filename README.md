# EGK Dossier Acquisition

L'application de présentation d'EGK Consulting : elle sert à chiffrer en direct, devant le client, les appartements sélectionnés (négociation, notaire, travaux, honoraires, prix du marché), puis à lui envoyer un dossier PDF.

**Adresse :** https://etiennegrassot.github.io/egk-dossier/

> Vérifiez l'adresse lettre par lettre : **github**.io, et non « githib » ni « gitub ». Une faute de frappe mène à un site inconnu et affiche « Cette connexion n'est pas privée ».

---

## 1. Installer l'application sur le téléphone

Une connexion correcte (4G/5G ou Wi-Fi) est nécessaire **la première fois**. Ensuite, l'application fonctionne hors connexion.

### iPhone (Safari obligatoire)

1. Ouvrez **Safari** (pas Chrome ni Gmail) et tapez l'adresse ci-dessus.
2. Attendez que la liste « Clients » s'affiche.
3. Touchez le bouton **Partager** (carré avec une flèche vers le haut), en bas de l'écran.
4. Faites défiler la liste et choisissez **« Sur l'écran d'accueil »**. Si le choix n'apparaît pas, touchez « Modifier les actions » en bas de la liste.
5. Vérifiez que l'option **« Ouvrir en tant qu'app web »** est activée, puis touchez **Ajouter**.
6. Ouvrez l'application depuis l'icône EGK : elle s'affiche en plein écran, sans barre d'adresse.

### Android (Chrome)

1. Ouvrez **Chrome** et tapez l'adresse ci-dessus.
2. Touchez le menu **⋮** en haut à droite.
3. Choisissez **« Installer l'application »** ou **« Ajouter à l'écran d'accueil »**.
4. Confirmez. L'icône EGK apparaît avec vos autres applications.

### Si l'écran reste blanc

- Rouvrez l'application avec une meilleure connexion : le premier chargement télécharge l'application entière.
- Si cela persiste, ouvrez l'adresse dans Safari, puis touchez **« Recharger »** sur l'écran d'attente s'il apparaît. Une page de diagnostic est aussi disponible : https://etiennegrassot.github.io/egk-dossier/diag.html. Elle ne touche pas à vos données.

---

## 2. Où sont mes données ?

- **Toutes les données restent sur votre téléphone** : clients, biens, photos, dossiers envoyés. Rien n'est envoyé sur un serveur, et rien n'est dans le code publié sur GitHub.
- Une contrepartie : **si le téléphone est perdu, cassé ou réinitialisé, les données disparaissent**, sauf si vous avez une sauvegarde.
- Les seules connexions vers l'extérieur sont anonymes : la recherche du prix du marché (données publiques DVF de l'État) et la lecture de texte sur une photo d'annonce. Aucun nom de client n'y est envoyé.

## 3. Sauvegarder (à faire chaque semaine)

1. Onglet **Réglages**, section **Sauvegarde**, en haut.
2. Recommandé : activez **« Protéger par un mot de passe »** et choisissez un mot de passe. **Notez-le** : sans lui, la sauvegarde ne peut pas être ouverte, y compris par un informaticien.
3. Touchez **« Sauvegarder maintenant »**, puis **« Enregistrer »**.
4. Choisissez **« Enregistrer dans Fichiers » → iCloud Drive** (ou Google Drive sur Android), ou envoyez-vous le fichier par e-mail.

Le fichier s'appelle par exemple `EGK_Sauvegarde_2026-12-01.egk`. Un bandeau orange vous le rappelle sur la page Clients si votre dernière sauvegarde date de plus de 7 jours.

## 4. Restaurer (nouveau téléphone ou données perdues)

1. Installez l'application (section 1).
2. **Réglages › Sauvegarde › « Choisir le fichier de sauvegarde »**, puis sélectionnez le fichier `.egk`.
3. Saisissez le mot de passe s'il y en a un. L'application affiche le contenu (nombre de clients, biens, photos).
4. Touchez **« Restaurer ces données »**, puis confirmez. Attention : les données présentes sur le téléphone sont **remplacées**.

## 5. Code de verrouillage

**Réglages › Sécurité** : un code à 4 chiffres est demandé à l'ouverture, puis après 5 minutes passées hors de l'application.

- Le code empêche un tiers d'ouvrir l'application sur votre téléphone. Il ne chiffre pas les données.
- **Code oublié ?** Après 3 essais, l'application propose d'effacer les données. Il faut ensuite restaurer une sauvegarde.

## 6. Utilisation au quotidien

| Je veux… | Où |
|---|---|
| Créer un client | Clients › **+ Client** |
| Ajouter un appartement | Fiche client › **Depuis une annonce** (photo, capture d'écran ou texte copié) ou **Saisie manuelle** |
| Connaître le prix du marché | Fiche bien › Prix du marché › saisir l'adresse › **Trouver le prix du marché (DVF)** |
| Simuler une négociation devant le client | Fiche bien › curseur de négociation (0 à 30 %) |
| Comparer les honoraires A / B / C | Onglet **Honoraires** |
| Envoyer un bien seul | Fiche bien › **Envoyer cette fiche au client** (sans les honoraires EGK) |
| Envoyer le dossier complet | Fiche client › **Envoyer au client** |
| Modifier la grille travaux, les taux, mes coordonnées | **Réglages** |
| Essayer l'application sans vrais clients | Réglages › **Charger les données de démonstration** |

## 7. Mises à jour

Les nouvelles versions s'installent toutes seules au prochain lancement avec une connexion. Si un bandeau **« Nouvelle version disponible »** apparaît, touchez **Mettre à jour**. Vos données ne sont pas touchées.

## 8. Ce que coûte l'hébergement

**0 €.** L'application est publiée par **GitHub Pages** (gratuit) depuis le compte `etiennegrassot`. Elle n'a ni serveur, ni base de données en ligne, ni abonnement.

---

## Partie technique (pour un développeur ou pour Claude)

Vite + React + TypeScript strict, Tailwind CSS, vite-plugin-pwa, Dexie (IndexedDB), Zod, React Hook Form, @react-pdf/renderer (chargé à la demande), Vitest et Playwright.

Prérequis : Node.js 22 ou plus récent.

```bash
npm install          # installer les dépendances
npm run dev          # version de travail sur http://localhost:5173/egk-dossier/
npm test             # tests unitaires (moteur de calcul, sauvegarde, verrouillage…)
npm run test:e2e     # parcours complets en émulation iPhone 14 et Pixel 7
npm run deploy       # tests, construction et publication sur GitHub Pages
```

- Le premier `npm run test:e2e` peut demander `npx playwright install webkit chromium`.
- `npm run deploy` publie le dossier `dist` sur la branche `gh-pages`. GitHub Pages la sert en une à deux minutes.
- Le dossier du projet est synchronisé avec iCloud. Le script de publication supprime les doublons créés par iCloud (`fichier 2.js`).
- Les règles DPE (calendrier d'interdiction de location) sont dans `src/domain/invest.ts`, à jour au 30/11/2026. Mettez-les à jour quand la loi « relance et décentralisation du logement » sera promulguée.
- Ne jamais mettre de sauvegarde `.egk` ni de PDF client dans le dépôt : `.gitignore` les exclut.

### Organisation

| Dossier | Contenu |
|---|---|
| `src/lib/` | Moteur de calcul (`calc.ts`), prix du marché DVF, lecture d'annonce, sauvegarde, verrouillage |
| `src/domain/` | Règles métier : calcul par mission, comparaison des honoraires, investissement locatif, DPE, libellés |
| `src/db/` | Base locale Dexie et actions (clients, missions, biens, photos, démonstration) |
| `src/features/` | Écrans : clients, fiche bien, honoraires, envoi, réglages |
| `src/pdf/` | Dossier et fiche PDF (FR/EN) |
| `e2e/` | Parcours Playwright |
