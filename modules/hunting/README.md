# Hunting

Approcher les A Players : rédiger, envoyer, suivre les messages et lire les réponses.

**État : à construire.** Propriétaire : un développeur à 100 % (voir `CODEOWNERS`).

## Ce que contient le module

| Dossier | Contenu | Lu par |
|---|---|---|
| `web/` | écrans, composants, hooks de l’étape | l’application (`apps/web`) |
| `domaine/` | types et règles de l’étape, sans React ni Node | `web/` et `api/` du module |
| `api/` | les routes de l’étape | `apps/api/routes.ts` |
| `contrat/` | ce que les autres modules ont le droit d’utiliser : `index.ts` (types, fonctions pures), `web.ts` (composants, réservé aux fronts) | les autres modules |

Écrans : `/campagnes/:id/approche/:candidateId`, `/campagnes/:id/messages`.

API : `/api/hunting` : squelette qui répond déjà `GET /api/hunting/etat` (ce qui est simulé, ce qui reste à faire) et 501 sur toute autre route (`api/index.ts`).

## Aujourd’hui simulé dans le front

- les messages d’approche sont rédigés dans le navigateur (`web/lib/drafts.ts`)
- l’envoi groupé n’envoie rien
- les réponses sont simulées (`web/lib/ReplySimulator.tsx`, `domaine/replies.ts`)

## À construire

- envoyer les approches (LinkedIn, e-mail) et suivre leur état
- recevoir les réponses et les classer (intéressé, pas maintenant, pas intéressé)

Événement publié : « candidat approché », « réponse reçue » (lus par Farming et Scheduling). Les événements ne sont pas encore câblés : aujourd’hui les étapes se passent la main par l’état partagé du socle (`packages/socle/web/data/`). Voir `docs/ARCHITECTURE.md`.

## Reprise de recrutauto

Le dépôt actuel (DiametralGroup/recrutauto, branche `develop`) est découpé par fonction. Il se calera sur les étapes. Ce qui viendra se brancher ici :

- `back/src/features/outreach/`, `outbound_messages/`, `messages/`, `conversation/`, `analysis/` (classement des réponses)
- l’exécution : `worker/`, l’extension `plugin/`, les workflows n8n (`internal_n8n/`)
- front : `app/messages/`, `components/campaign/workflow/`, `services/outreachApi.ts`, `messagesApi.ts`

Correspondance établie d’après les noms de dossiers du dépôt, le 07/12 : à confirmer module par module au moment de la reprise.
