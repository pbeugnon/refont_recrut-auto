# Scoring

Noter chaque profil sourcé contre les critères du projet et ne garder que les A Players (≥ 95 %).

**État : à construire.** Propriétaire : un développeur à 100 % (voir `CODEOWNERS`).

## Ce que contient le module

| Dossier | Contenu | Lu par |
|---|---|---|
| `web/` | écrans, composants, hooks de l’étape | l’application (`apps/web`) |
| `domaine/` | types et règles de l’étape, sans React ni Node | `web/` et `api/` du module |
| `api/` | les routes de l’étape | `apps/api/routes.ts` |
| `contrat/` | ce que les autres modules ont le droit d’utiliser : `index.ts` (types, fonctions pures), `web.ts` (composants, réservé aux fronts) | les autres modules |

Écrans : `/campagnes/:id/candidats` (et les retirés).

API : `/api/scoring` : squelette qui répond déjà `GET /api/scoring/etat` (ce qui est simulé, ce qui reste à faire) et 501 sur toute autre route (`api/index.ts`).

## Aujourd’hui simulé dans le front

- les candidats et leur note sont tirés au hasard dans le navigateur (`domaine/candidates.ts`, `makeCandidates`)

## À construire

- noter chaque profil sourcé contre les critères du projet
- ne montrer que les A Players (≥ 95 %)
- expliquer la note critère par critère

Événement publié : « A Player retenu » (lu par Hunting). Les événements ne sont pas encore câblés : aujourd’hui les étapes se passent la main par l’état partagé du socle (`packages/socle/web/data/`). Voir `docs/ARCHITECTURE.md`.

## Reprise de recrutauto

Le dépôt actuel (DiametralGroup/recrutauto, branche `develop`) est découpé par fonction. Il se calera sur les étapes. Ce qui viendra se brancher ici :

- `back/src/features/verdict/` (jugement A Player)
- `back/src/features/campaign/matching_services.py` et `evaluate_all`
- front : `app/projects/ScoreDebugPage.tsx`, `services/candidateEvaluationApi.ts`

Correspondance établie d’après les noms de dossiers du dépôt, le 07/12 : à confirmer module par module au moment de la reprise.
