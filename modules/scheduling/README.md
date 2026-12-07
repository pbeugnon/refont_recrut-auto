# Scheduling

Proposer des créneaux au candidat et poser le rendez-vous dans les agendas.

**État : à construire.** Propriétaire : un développeur à 100 % (voir `CODEOWNERS`).

## Ce que contient le module

| Dossier | Contenu | Lu par |
|---|---|---|
| `web/` | écrans, composants, hooks de l’étape | l’application (`apps/web`) |
| `domaine/` | types et règles de l’étape, sans React ni Node | `web/` et `api/` du module |
| `api/` | les routes de l’étape | `apps/api/routes.ts` |
| `contrat/` | ce que les autres modules ont le droit d’utiliser : `index.ts` (types, fonctions pures), `web.ts` (composants, réservé aux fronts) | les autres modules |

Écrans : `/campagnes/:id/creneaux/:candidateId`, `/rendez-vous`.

API : `/api/scheduling` : squelette qui répond déjà `GET /api/scheduling/etat` (ce qui est simulé, ce qui reste à faire) et 501 sur toute autre route (`api/index.ts`).

## Aujourd’hui simulé dans le front

- les créneaux sont générés dans le navigateur (`domaine/beta/slots.ts`) avec le message qui les propose (`domaine/beta/message.ts`)
- l’agenda est fictif

## À construire

- lire et écrire les agendas réels (Google, Outlook, CalDAV)
- laisser le candidat réserver un créneau

Événement publié : « entretien planifié » (lu par Processing) ; écoute « réponse reçue ». Les événements ne sont pas encore câblés : aujourd’hui les étapes se passent la main par l’état partagé du socle (`packages/socle/web/data/`). Voir `docs/ARCHITECTURE.md`.

## Reprise de recrutauto

Le dépôt actuel (DiametralGroup/recrutauto, branche `develop`) est découpé par fonction. Il se calera sur les étapes. Ce qui viendra se brancher ici :

- `back/src/features/booking/` (agendas, disponibilités, CalDAV, OAuth)
- les étapes `ITW_TO_SCHEDULE` → `APPOINTMENT_SCHEDULED`, `ITW2_*`
- front : `app/booking/`, `app/availabilities/`

Correspondance établie d’après les noms de dossiers du dépôt, le 07/12 : à confirmer module par module au moment de la reprise.
