# Speedway POC — conventions de développement

POC (Vite + React + TypeScript + React Router), découpé par étape du recrutement : voir
`docs/ARCHITECTURE.md` pour l’arborescence, les règles d’import et qui possède quoi. Scoping et
Sourcing ont un back (`/api`, Groq et base fictive) ; ce qui viendrait d’un autre serveur (Outlook,
Teams, LinkedIn, DocuSign) est **simulé** dans le front, avec des délais réalistes et des données
déterministes.

Référence visuelle : `.reference/maquettes/*.dc.html` (une maquette par écran, HTML statique, valeurs
de style dans les attributs `style`). Elles sont aussi servies par le serveur de dev :
`http://localhost:5173/.reference/maquettes/<Nom>.dc.html`. Règles produit : `.reference/HANDOFF.md`
n’existe pas ici, lire `C:\Users\PierreBEUGNON\OneDrive - MeltingCode\Bureau\recrutauto-handoff\recrutauto-handoff\HANDOFF.md`.

## Règles de design (non négociables)

- **Tokens uniquement** (`packages/socle/styles/tokens.css`) : couleurs `--color-*`, tailles `--text-title|section|phrase|body|note`
  (40/26/20/15/12), espacements `--space-0..7` (4→64), rayons `--radius-element|bubble|pill`.
  Les quelques teintes dérivées des maquettes sont dans `packages/socle/styles/base.css` (`--mk-*`). Si une maquette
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

- **Mise en page** : `AppShell` (`packages/socle/web/composants/AppShell.tsx`) — barre latérale (gérée par l’intégrateur,
  selon le rôle), props `header?` (barre de 56 px) et `mobileTitle?`. Classes : `.page`, `.page__inner`,
  `.page-bar` (`packages/socle/styles/shared.css`).
- **Typo** : `.t-title` (40), `.t-section` (26), `.t-phrase` (20), `.t-note` (12), `.h-sub` (titre 20 display),
  `.kicker` (étiquette en capitales brique foncé), `.muted`, `.ink`.
- **Boutons** : `.btn .btn--primary|--secondary|--quiet` (+ `.btn--small` = 40 px), `.row-btn` (36 px),
  `.link-btn .link-btn--muted`, `.icon-btn .icon-btn--44`, `.round-btn`.
- **Pastilles** : `.pill` + `--active` (encre), `--searching`, `--scoping`, `--sent`, `--draft_ready`,
  `--outline`, `--outline-soft`, `--ai` (rédigé par l’assistant), `--new`, `--c` (pointillés),
  `--score-A|B|C`. Composants `ScorePill`, `CandidateStatusPill`, `Avatar` (`packages/socle/web/composants/campaign/bits.tsx`).
- **Formulaires** : `.field-input` (+ `--todo` pointillés « à compléter »), `.segmented`, `.searchbox`.
- **Divers** : `.progress` (brique) / `.progress--ink`, `.dots` (l’assistant écrit), `.skeleton`, `.avatar-r`
  (+ `--28`), `.person-chip` / `.person-avatar`, `Stepper` (`packages/socle/web/composants/pipeline/Stepper.tsx`),
  `useToast()` (`packages/socle/web/composants/Toast.tsx`, retour d’action 8 s avec « Annuler »), `.modal` (dialog natif).
- **Texte de l’assistant surligné tant qu’il n’est pas retouché** : `DraftEditor` / `DraftView`
  (`packages/socle/web/composants/campaign/DraftEditor.tsx`) sur des `Segment[][]` (`{ text, ai }`), classe `.hl-ai`.
- **Profil complet** : `ProfilePane` (`packages/socle/web/composants/profile/ProfilePane.tsx`). Lien « Voir le profil complet »
  d’un candidat de campagne : `/campagnes/:campaignId/candidats/:candidateId`.
- **Données campagnes** : `useStore()`, `useCampaign(id)` (`packages/socle/web/data/store.tsx`), sélecteurs dans
  `packages/socle/domaine/data/campaign.ts` (`fieldText`, `funnelOf`, `firstName`, `relativeTime`…), types dans `packages/socle/domaine/data/types.ts`,
  actions `useCandidateActions` (`modules/hunting/web/lib/actions.ts` : `setScore`, `remove`…).
- **Données après la porte 1** : `usePipeline()` → `{ pipeline, dispatchPipeline }` (`packages/socle/web/data/pipeline/index.tsx`),
  sélecteurs `interviewsOf`, `proposalOf`, `relationOf`, `offerOf`, `stageOf`. Types dans
  `packages/socle/domaine/data/pipeline/types.ts`. Tranches : `interviews.ts` (créneaux + entretiens), `relations.ts`, `offers.ts`.
- **Équipe et vue** : `TEAM`, `member(id)`, `fullName`, `memberInitials` (`packages/socle/domaine/data/team.ts`) ;
  `useSession()` → `{ me, isRecruiter, viewAs(id) }` (`packages/socle/web/data/session.tsx`). Marc Dupuis (`marc`) est
  intervieweur et valideur ; « Voir ce que voit Marc » = `viewAs("marc")` puis navigation.
- **Dates** : `packages/socle/domaine/dates.ts` (`formatTime` → « 14 h 00 », `formatDayLong` → « jeudi 8 octobre »,
  `relativeDay`, `formatWhen`, `untilLabel` → « dans 25 min »…) ; `dayAt(offset, h, m)` dans `packages/socle/domaine/data/seed.ts`.

## Propriété des fichiers (travail en parallèle)

Chaque propriétaire d’étape ne modifie **que son module** (`modules/<étape>/`, voir `CODEOWNERS`). Ce
qu’il veut d’une autre étape passe par le contrat de celle-ci (`contrat/index.ts`, ou `contrat/web.ts`
pour un composant) : ajouter un nom à un contrat se demande à son propriétaire, et le lead relit.
La coquille (`apps/web/App.tsx`, `main.tsx`), `Sidebar.tsx`, `AppShell.tsx`, l’état partagé et la liste
des routes `/api` (`apps/api/routes.ts`) appartiennent au socle. Tu peux **ajouter** des champs
optionnels à tes propres interfaces dans `packages/socle/domaine/data/pipeline/types.ts` ; pour le
reste du socle, écris le besoin dans ton rapport.

CSS : uniquement dans la feuille de ton module (`modules/<étape>/web/styles/<zone>.css`), avec un
préfixe de classes propre à ta zone. Les tokens et les feuilles communes sont dans
`packages/socle/styles/`.

## Vérification

`npm run typecheck` (front et back) et `npm run frontieres` (aucun nouvel import hors des règles)
doivent passer avant de rendre la main ; `npm run build` lance les deux. Rapport final : fichiers
créés, routes, ce qui est simulé et comment le déclencher, écarts à la maquette, questions ouvertes.
