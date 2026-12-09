# Farming

Garder le lien avec les candidats « pas maintenant » et les relancer au bon moment.

**État : à construire.** Propriétaire : un développeur à 100 % (voir `CODEOWNERS`).

## Ce que contient le module

| Dossier | Contenu | Lu par |
|---|---|---|
| `web/` | écrans, composants, hooks de l’étape | l’application (`apps/web`) |
| `domaine/` | types et règles de l’étape, sans React ni Node | `web/` et `api/` du module |
| `api/` | les routes de l’étape | `apps/api/routes.ts` |
| `contrat/` | ce que les autres modules ont le droit d’utiliser : `index.ts` (types, fonctions pures), `web.ts` (composants, réservé aux fronts) | les autres modules |

Écrans : `/a-reprendre`, `/a-reprendre/:relationId`.

API : `/api/farming` : squelette qui répond déjà `GET /api/farming/etat` (ce qui est simulé, ce qui reste à faire) et 501 sur toute autre route (`api/index.ts`).

## Aujourd’hui simulé dans le front

- les relations mises de côté et leurs relances vivent dans le localStorage (`domaine/setAside.ts`, `domaine/data/pipeline/relations.ts`)

## À construire

- garder les candidats « pas maintenant » et planifier les relances
- reprendre une relation quand le candidat redevient ouvert

Événement publié : « relation reprise » (lu par Hunting) ; écoute « réponse reçue ». Les événements ne sont pas encore câblés : aujourd’hui les étapes se passent la main par l’état partagé du socle (`packages/socle/web/data/`). Voir `docs/ARCHITECTURE.md`.

## Reprise de recrutauto

Le dépôt actuel (DiametralGroup/recrutauto, branche `develop`) est découpé par fonction. Il se calera sur les étapes. Ce qui viendra se brancher ici :

- `back/src/features/farming/`, `prospects/`
- l’étape `NOT_OPEN_FOLLOW_UP_IN_6_MONTHS` du parcours candidat
- front : `app/prospects/`

Correspondance établie d’après les noms de dossiers du dépôt, le 07/12 : à confirmer module par module au moment de la reprise.
