# Processing

Mener l’entretien : préparation, entretien en direct, compte rendu et décision.

**État : à construire.** Propriétaire : un développeur à 100 % (voir `CODEOWNERS`).

## Ce que contient le module

| Dossier | Contenu | Lu par |
|---|---|---|
| `web/` | écrans, composants, hooks de l’étape | l’application (`apps/web`) |
| `domaine/` | types et règles de l’étape, sans React ni Node | `web/` et `api/` du module |
| `api/` | les routes de l’étape | `apps/api/routes.ts` |
| `contrat/` | ce que les autres modules ont le droit d’utiliser : `index.ts` (types, fonctions pures), `web.ts` (composants, réservé aux fronts) | les autres modules |

Écrans : `/entretiens/:id` (préparation, en cours, compte rendu), `/mes-entretiens`.

API : `/api/processing` : squelette qui répond déjà `GET /api/processing/etat` (ce qui est simulé, ce qui reste à faire) et 501 sur toute autre route (`api/index.ts`).

## Aujourd’hui simulé dans le front

- l’entretien en direct est joué par un script (`domaine/beta/script.ts`, `web/lib/beta/useLiveEngine.ts`)
- le compte rendu est écrit d’avance

## À construire

- transcrire l’entretien réel
- rédiger le compte rendu et la décision

Événement publié : « entretien conclu » (lu par Offering). Les événements ne sont pas encore câblés : aujourd’hui les étapes se passent la main par l’état partagé du socle (`packages/socle/web/data/`). Voir `docs/ARCHITECTURE.md`.

## Reprise de recrutauto

Le dépôt actuel (DiametralGroup/recrutauto, branche `develop`) est découpé par fonction. Il se calera sur les étapes. Ce qui viendra se brancher ici :

- `back/src/features/interview/` (bot, transcription, issue de l’entretien)
- les consommateurs de transcription de `back/src/core/` (à rapatrier dans le module, c’est déjà une dette chez eux)
- front : `app/interviewer/`

Correspondance établie d’après les noms de dossiers du dépôt, le 07/12 : à confirmer module par module au moment de la reprise.
