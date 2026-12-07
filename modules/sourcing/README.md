# Sourcing

Trouver les profils qui répondent au besoin : compter, filtrer, affiner la recherche avec l’assistant.

**État : construit.** Propriétaire : un développeur à 100 % (voir `CODEOWNERS`).

## Ce que contient le module

| Dossier | Contenu | Lu par |
|---|---|---|
| `web/` | écrans, composants, hooks de l’étape | l’application (`apps/web`) |
| `domaine/` | types et règles de l’étape, sans React ni Node | `web/` et `api/` du module |
| `api/` | les routes de l’étape | `apps/api/routes.ts` |
| `contrat/` | ce que les autres modules ont le droit d’utiliser : `index.ts` (types, fonctions pures), `web.ts` (composants, réservé aux fronts) | les autres modules |

Écrans : 15 `/profils`, le compte de 01b et 01e, le panneau « Affiner la recherche » des candidats.

API : `/api/base` (base fictive `data/speedway.db` en lecture ; `POST /conseil` : conseils sur les filtres par Groq)

## Aujourd’hui simulé dans le front

- la base est fictive (200 000 lignes générées par `npm run base`)

## À construire

- brancher une vraie source de profils à la place de la base fictive

Événement publié : « profils sourcés » (lus par Scoring). Les événements ne sont pas encore câblés : aujourd’hui les étapes se passent la main par l’état partagé du socle (`packages/socle/web/data/`). Voir `docs/ARCHITECTURE.md`.

## Reprise de recrutauto

Le dépôt actuel (DiametralGroup/recrutauto, branche `develop`) est découpé par fonction. Il se calera sur les étapes. Ce qui viendra se brancher ici :

- `back/src/features/search/` (Elasticsearch), `sources/`, `importdata/`, `search_import/`, `enrichment/`
- front : `components/campaign/RefinePanel.tsx`, `app/search/`, `services/campaignRefineApi.ts`, `sourcesApi.ts`

Correspondance établie d’après les noms de dossiers du dépôt, le 07/12 : à confirmer module par module au moment de la reprise.
