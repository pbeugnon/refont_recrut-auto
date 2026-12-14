# Scheduling

Proposer des créneaux au candidat et poser le rendez-vous dans les agendas.

**État : agenda Outlook du recruteur réel (14/12), le reste à construire.** Propriétaire : un développeur à 100 % (voir `CODEOWNERS`).

## Ce que contient le module

| Dossier | Contenu | Lu par |
|---|---|---|
| `web/` | écrans, composants, hooks de l’étape | l’application (`apps/web`) |
| `domaine/` | types et règles de l’étape, sans React ni Node | `web/` et `api/` du module |
| `api/` | les routes de l’étape | `apps/api/routes.ts` |
| `contrat/` | ce que les autres modules ont le droit d’utiliser : `index.ts` (types, fonctions pures), `web.ts` (composants, réservé aux fronts) | les autres modules |

Écrans : `/campagnes/:id/creneaux/:candidateId`, `/rendez-vous`.

API : `/api/scheduling` : squelette qui répond déjà `GET /api/scheduling/etat` (ce qui est simulé, ce qui reste à faire) et 501 sur toute autre route (`api/index.ts`).

## Agenda Outlook du recruteur (07)

- **Connexion** : « Connecter mon agenda Outlook » dans la barre de 07 ouvre la connexion Microsoft dans une fenêtre (OAuth 2.0 avec PKCE, application de type SPA, sans secret ; `web/lib/outlook/auth.ts`). Droits demandés : `User.Read`, `Calendars.ReadWrite`, `offline_access`. Les jetons restent dans le `sessionStorage` de l’onglet, jamais sur notre serveur.
- **Créneaux** : l’agenda est lu sur trois semaines (`/me/calendarView`, `web/lib/outlook/graph.ts`). Les heures proposées (`OUTLOOK_HOURS` : 9 h, 10 h, 11 h, 14 h, 15 h, 16 h 30, 17 h 30) sont gardées si rien d’occupé ne les chevauche ; « disponible » et « annulé » ne bloquent pas, « provisoire » bloque.
- **Rendez-vous** : quand le candidat choisit, l’entretien est créé dans l’agenda (`/me/events`), avec le lien de la visio Speedway du candidat et celui de l’écran d’entretien.
- **Dans le POC, aucun invité n’est ajouté** : les candidats sont fictifs, Outlook leur enverrait un vrai e-mail. Les agendas des autres membres (fictifs) ne sont pas lus.
- **Réglage** : `VITE_MS_CLIENT_ID` (identifiant de l’application déclarée dans Entra ID, pas un secret) et, au besoin, `VITE_MS_TENANT` (`common` par défaut). URI de redirection à déclarer, plateforme « Application monopage (SPA) » : `<origine>/outlook-retour.html` (`public/outlook-retour.html`). Sans `VITE_MS_CLIENT_ID`, l’agenda reste simulé.

Pas encore fait : bloquer dans Outlook les créneaux proposés en attendant la réponse (ils sont réservés dans Speedway seulement), inviter le vrai candidat.

## Aujourd’hui simulé dans le front

- les créneaux sont générés dans le navigateur (`domaine/beta/slots.ts`) avec le message qui les propose (`domaine/beta/message.ts`)
- sans Outlook connecté, l’agenda est fictif

## À construire

- les autres agendas (Google, CalDAV) et ceux des intervieweurs
- laisser le candidat réserver un créneau

Événement publié : « entretien planifié » (lu par Processing) ; écoute « réponse reçue ». Les événements ne sont pas encore câblés : aujourd’hui les étapes se passent la main par l’état partagé du socle (`packages/socle/web/data/`). Voir `docs/ARCHITECTURE.md`.

## Reprise de recrutauto

Le dépôt actuel (DiametralGroup/recrutauto, branche `develop`) est découpé par fonction. Il se calera sur les étapes. Ce qui viendra se brancher ici :

- `back/src/features/booking/` (agendas, disponibilités, CalDAV, OAuth)
- les étapes `ITW_TO_SCHEDULE` → `APPOINTMENT_SCHEDULED`, `ITW2_*`
- front : `app/booking/`, `app/availabilities/`

Correspondance établie d’après les noms de dossiers du dépôt, le 07/12 : à confirmer module par module au moment de la reprise.
