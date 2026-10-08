# Recrut’Auto POC — conventions de développement

POC local (Vite + React 18 + TypeScript + React Router 6). Pas de git, pas de backend : tout ce qui
viendrait d’un serveur (LLM, Outlook, Teams, LinkedIn, DocuSign) est **simulé** dans le front, avec des
délais réalistes et des données déterministes.

Référence visuelle : `.reference/maquettes/*.dc.html` (une maquette par écran, HTML statique, valeurs
de style dans les attributs `style`). Elles sont aussi servies par le serveur de dev :
`http://localhost:5173/.reference/maquettes/<Nom>.dc.html`. Règles produit : `.reference/HANDOFF.md`
n’existe pas ici, lire `C:\Users\PierreBEUGNON\OneDrive - MeltingCode\Bureau\recrutauto-handoff\recrutauto-handoff\HANDOFF.md`.

## Règles de design (non négociables)

- **Tokens uniquement** (`src/styles/tokens.css`) : couleurs `--color-*`, tailles `--text-title|section|phrase|body|note`
  (40/26/20/15/12), espacements `--space-0..7` (4→64), rayons `--radius-element|bubble|pill`.
  Les quelques teintes dérivées des maquettes sont dans `src/styles/base.css` (`--mk-*`). Si une maquette
  utilise une autre teinte, déclare-la en tête de TON fichier CSS dans `:root` avec un commentaire.
- **Brique (`--color-brick`) = uniquement ce que l’assistant produit** (champ compris, texte non retouché,
  lecture d’une réponse, compte rendu rédigé). Jamais pour autre chose.
- **Statuts toujours en toutes lettres**, jamais par la couleur seule. Contrastes AA, cibles ≥ 44 px.
- **Microcopie française des maquettes = copie cible.** Ne promets pas un comportement non dessiné.
- **Genre** : ne jamais déduire le genre d’un prénom. Formulations neutres ou point médian
  (« intéressé·e », « recontacté·e », « Sa réponse » plutôt que « Ce qu’il a dit »).
- **Diplôme sensible** : aucun filtre, tri, badge ni statistique fondé sur l’école.
- Seuls les **A Players (≥ 95 %)** sont visibles dans les campagnes.
- Saisie du recruteur stockée et affichée **telle quelle** (REC-212).
- Petit écran : prévoir un rendu ≤ 900 px utilisable. `prefers-reduced-motion` respecté (base.css le gère).

## Ce qui existe (à réutiliser)

- **Mise en page** : `AppShell` (`src/components/AppShell.tsx`) — barre latérale (gérée par l’intégrateur,
  selon le rôle), props `header?` (barre de 56 px) et `mobileTitle?`. Classes : `.page`, `.page__inner`,
  `.page-bar` (`src/styles/shared.css`).
- **Typo** : `.t-title` (40), `.t-section` (26), `.t-phrase` (20), `.t-note` (12), `.h-sub` (titre 20 display),
  `.kicker` (étiquette en capitales brique foncé), `.muted`, `.ink`.
- **Boutons** : `.btn .btn--primary|--secondary|--quiet` (+ `.btn--small` = 40 px), `.row-btn` (36 px),
  `.link-btn .link-btn--muted`, `.icon-btn .icon-btn--44`, `.round-btn`.
- **Pastilles** : `.pill` + `--active` (encre), `--searching`, `--scoping`, `--sent`, `--draft_ready`,
  `--outline`, `--outline-soft`, `--ai` (rédigé par l’assistant), `--new`, `--c` (pointillés),
  `--score-A|B|C`. Composants `ScorePill`, `CandidateStatusPill`, `Avatar` (`components/campaign/bits.tsx`).
- **Formulaires** : `.field-input` (+ `--todo` pointillés « à compléter »), `.segmented`, `.searchbox`.
- **Divers** : `.progress` (brique) / `.progress--ink`, `.dots` (l’assistant écrit), `.skeleton`, `.avatar-r`
  (+ `--28`), `.person-chip` / `.person-avatar`, `Stepper` (`components/pipeline/Stepper.tsx`),
  `useToast()` (`components/Toast.tsx`, retour d’action 8 s avec « Annuler »), `.modal` (dialog natif).
- **Texte de l’assistant surligné tant qu’il n’est pas retouché** : `DraftEditor` / `DraftView`
  (`components/campaign/DraftEditor.tsx`) sur des `Segment[][]` (`{ text, ai }`), classe `.hl-ai`.
- **Profil complet** : `ProfilePane` (`components/profile/ProfilePane.tsx`). Lien « Voir le profil complet »
  d’un candidat de campagne : `/campagnes/:campaignId/candidats/:candidateId`.
- **Données campagnes** : `useStore()`, `useCampaign(id)` (`data/store.tsx`), sélecteurs dans
  `data/campaign.ts` (`fieldText`, `funnelOf`, `firstName`, `relativeTime`…), types dans `data/types.ts`,
  actions `useCandidateActions` (`lib/actions.ts` : `setScore`, `remove`…).
- **Données après la porte 1** : `usePipeline()` → `{ pipeline, dispatchPipeline }` (`data/pipeline/index.tsx`),
  sélecteurs `interviewsOf`, `proposalOf`, `relationOf`, `offerOf`, `stageOf`. Types dans
  `data/pipeline/types.ts`. Tranches : `interviews.ts` (créneaux + entretiens), `relations.ts`, `offers.ts`.
- **Équipe et vue** : `TEAM`, `member(id)`, `fullName`, `memberInitials` (`data/team.ts`) ;
  `useSession()` → `{ me, isRecruiter, viewAs(id) }` (`data/session.tsx`). Marc Dupuis (`marc`) est
  intervieweur et valideur ; « Voir ce que voit Marc » = `viewAs("marc")` puis navigation.
- **Dates** : `lib/dates.ts` (`formatTime` → « 14 h 00 », `formatDayLong` → « jeudi 8 octobre »,
  `relativeDay`, `formatWhen`, `untilLabel` → « dans 25 min »…) ; `dayAt(offset, h, m)` dans `data/seed.ts`.

## Propriété des fichiers (travail en parallèle)

Chaque agent ne modifie **que ses fichiers**. Les routes sont déjà déclarées dans `src/App.tsx` et
pointent vers des fichiers à remplir (exports nommés déjà fixés). Ne touche pas à `App.tsx`, `main.tsx`,
`Sidebar.tsx`, `AppShell.tsx`, ni aux fichiers d’un autre agent. Tu peux **ajouter** (Edit, pas Write)
des champs optionnels à tes propres interfaces dans `data/pipeline/types.ts`. Si tu as besoin d’autre
chose hors de ton périmètre, écris-le dans ton rapport final.

CSS : uniquement dans ton fichier (`src/styles/<zone>.css`, déjà importé), avec un préfixe de classes
propre à ta zone.

## Vérification

`npx tsc --noEmit` doit passer avant de rendre la main. N’utilise pas le navigateur (le serveur de dev
tourne déjà sur le port 5173 ; l’intégrateur fera la recette visuelle). Rapport final : fichiers créés,
routes, ce qui est simulé et comment le déclencher, écarts à la maquette, questions ouvertes.
