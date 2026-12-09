# Offering

Faire l’offre : validation interne, lettre, signature, suivi jusqu’à l’embauche.

**État : à construire.** Propriétaire : un développeur à 100 % (voir `CODEOWNERS`).

## Ce que contient le module

| Dossier | Contenu | Lu par |
|---|---|---|
| `web/` | écrans, composants, hooks de l’étape | l’application (`apps/web`) |
| `domaine/` | types et règles de l’étape, sans React ni Node | `web/` et `api/` du module |
| `api/` | les routes de l’étape | `apps/api/routes.ts` |
| `contrat/` | ce que les autres modules ont le droit d’utiliser : `index.ts` (types, fonctions pures), `web.ts` (composants, réservé aux fronts) | les autres modules |

Écrans : `/offres/:offerId` (suivi, signature), `/offres-a-valider`.

API : `/api/offering` : squelette qui répond déjà `GET /api/offering/etat` (ce qui est simulé, ce qui reste à faire) et 501 sur toute autre route (`api/index.ts`).

## Aujourd’hui simulé dans le front

- les offres, la lettre et la signature sont fictives (`domaine/omega/`, `domaine/data/pipeline/offers.ts`)

## À construire

- faire valider l’offre en interne
- produire la lettre d’offre et la faire signer
- suivre l’offre jusqu’à l’embauche

Événement publié : « offre signée ». Les événements ne sont pas encore câblés : aujourd’hui les étapes se passent la main par l’état partagé du socle (`packages/socle/web/data/`). Voir `docs/ARCHITECTURE.md`.

## Reprise de recrutauto

Le dépôt actuel (DiametralGroup/recrutauto, branche `develop`) est découpé par fonction. Il se calera sur les étapes. Ce qui viendra se brancher ici :

- aucun équivalent repéré dans recrutauto (`job_offers/`, ce sont les annonces d’emploi, pas l’offre faite au candidat) : étape neuve

Correspondance établie d’après les noms de dossiers du dépôt, le 07/12 : à confirmer module par module au moment de la reprise.
