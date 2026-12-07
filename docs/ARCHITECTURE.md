# Architecture de Speedway

Speedway est découpé **par étape du recrutement, pas par fonction technique**. Une étape = un
module = un propriétaire à 100 %. Chaque module porte son front, son back et son contrat, si bien
qu’on sait toujours ce que le front importe et ce que le back doit fournir.

Les huit étapes : **Scoping** (cadrer le besoin) → **Sourcing** (trouver les profils) → **Scoring**
(garder les A Players) → **Hunting** (les approcher) → **Farming** (garder le lien) → **Scheduling**
(poser le rendez-vous) → **Processing** (mener l’entretien) → **Offering** (faire l’offre).

Aujourd’hui, Scoping et Sourcing sont construits. Les six autres étapes sont simulées dans le front, et
leur api répond déjà son état (`GET /api/<étape>/etat`). Chaque `modules/<étape>/README.md` dit ce qui
est simulé et ce qui reste à construire.

## Arborescence

```
apps/
  web/              la coquille : routes (App.tsx), accueil, liste des projets, Compte, Entreprise, Monitoring
  api/              routes.ts (la liste unique des routes /api) et vercel.ts (la fonction Vercel)
packages/socle/
  web/              coque, barre latérale, composants partagés, état partagé (store, pipeline, session)
  domaine/          types communs, équipe, dates, textes, identifiants ; ni React ni Node
  api/              client Groq (relève et repos des modèles), squelette d’une étape à construire
  styles/           tokens.css (système de design) et feuilles communes
modules/<étape>/
  web/              écrans, composants et hooks de l’étape
  domaine/          types et règles de l’étape ; ni React ni Node
  api/              les routes de l’étape (Node)
  contrat/          index.ts : ce que les autres modules (et leurs api) peuvent utiliser
                    web.ts : les composants que les autres fronts peuvent monter
  README.md         rôle, état, simulé / à construire, reprise de recrutauto
scripts/frontieres.mjs   le contrôle des imports (npm run frontieres)
```

## Qui peut importer qui

| Depuis | Peut importer |
|---|---|
| `packages/socle` | le socle seulement ; `socle/domaine` n’importe que `socle/domaine` |
| `modules/<x>/domaine` | son domaine, `socle/domaine`, le contrat (`index.ts`) d’un autre module |
| `modules/<x>/web` | son web et son domaine, le socle, le contrat et le `contrat/web.ts` d’un autre module |
| `modules/<x>/api` | son api et son domaine, `socle/domaine`, `socle/api`, le contrat (`index.ts`) d’un autre module |
| `apps/web` | le socle, `modules/*/web`, `modules/*/contrat` |
| `apps/api` | le socle (hors `socle/web`), `modules/*/api` |
| personne | `apps/` |

`npm run frontieres` (lancé par `npm run build`, donc à chaque déploiement) refuse tout nouvel import
qui sort de ce tableau. Les franchissements qui existaient au moment où la règle a été posée sont des
**dettes** (`scripts/frontieres.dettes.json`) : signalées, pas refusées. La liste ne fait que
rétrécir. Quand une dette est payée, le lead lance `npm run frontieres -- --maj`. Une nouvelle
dette ne s’ajoute jamais : soit on ajoute un nom au contrat, soit on déplace le code.

Dettes au 07/12 (21) : le socle assemble encore les données des modules (`socle/domaine/data/types.ts`
et `seed.ts`, `socle/web/data/store.tsx` et `pipeline/`, `CampaignLayout`) pour 18 d’entre elles. Hunting et
Processing lisent l’utilisateur courant dans `socle/web` (1 chacun). Scoping lit un modèle de
`apps/web` (1).

Les deux typecheck sont séparés : `tsconfig.json` (front, sans les types de Node) et
`tsconfig.api.json` (back, avec). Un import de `node:` dans le front ne compile donc pas.

## Front et back

- **Le front** d’une étape vit dans `modules/<étape>/web` et parle à son back en HTTP (`/api/<étape>/…`),
  jamais en important `api/`.
- **Le back** d’une étape vit dans `modules/<étape>/api`. Ses routes sont la spécification de ce
  qu’un back de production doit fournir pour l’étape.
- **Le domaine** (`modules/<étape>/domaine`) est partagé entre les deux : types et règles pures. Ce
  sont eux qu’un back dans une autre langue doit reproduire.
- **Les routes** sont listées une seule fois, dans `apps/api/routes.ts` : le serveur Vite (dev,
  preview) et la fonction Vercel montent la même liste. `/api/<route>/<reste>` arrive au handler
  comme `/<reste>`. Les clés (Groq) viennent de l’environnement serveur, jamais du navigateur.

## Les étapes se passent la main (cible)

Une étape n’appelle pas l’écran ni le back d’une autre : elle publie un événement, et les étapes
concernées l’écoutent.

| Événement | Publié par | Écouté par |
|---|---|---|
| besoin validé | Scoping | Sourcing |
| profils sourcés | Sourcing | Scoring |
| A Player retenu | Scoring | Hunting |
| candidat approché | Hunting | Farming, Scheduling |
| réponse reçue | Hunting | Farming, Scheduling |
| relation reprise | Farming | Hunting |
| entretien planifié | Scheduling | Processing |
| entretien conclu | Processing | Offering |
| offre signée | Offering | le socle (suivi du projet) |

Ces événements ne sont **pas encore câblés** : aujourd’hui les étapes se passent la main par l’état
partagé du socle (`packages/socle/web/data/`). Les câbler, c’est payer la plus grosse part des dettes.

## Équipe

- **Un propriétaire par étape**, à 100 % : son `modules/<étape>/`, son contrat, ses routes.
- **Le propriétaire du socle** : `packages/socle/`, `apps/web`, `apps/api` (la coquille, l’état partagé,
  le design, la liste des routes).
- **Le lead** : la livraison technique et le respect des standards. Il possède la configuration
  racine, ce document, `scripts/frontieres*`, et relit tout changement de contrat.

`CODEOWNERS` reprend ce partage, avec un identifiant GitHub à mettre en face de chaque rôle.

## Reprise de recrutauto

Le dépôt actuel (DiametralGroup/recrutauto, branche `develop`) est découpé **par fonction** : 51
modules dans `back/src/features/` (FastAPI), un front rangé par route. Décision du 07/12 : c’est
recrutauto qui se recale sur les étapes. Son code se branchera ensuite dans les modules d’étape.

| Étape | Modules recrutauto à y rattacher |
|---|---|
| Scoping | `campaign_assist`, la partie réunion de `interview` |
| Sourcing | `search`, `sources`, `importdata`, `search_import`, `enrichment` |
| Scoring | `verdict`, `campaign/matching_services` |
| Hunting | `outreach`, `outbound_messages`, `messages`, `conversation`, `analysis`, `worker`, `internal_n8n`, l’extension `plugin/` |
| Farming | `farming`, `prospects` |
| Scheduling | `booking` |
| Processing | `interview` (transcription, issue de l’entretien) |
| Offering | rien de repéré (`job_offers`, ce sont les annonces) : étape neuve |
| Socle | `auth`, `organization`, `subscription`, `stripe`, `billing_grants`, `notifications`, `settings`, `webhooks`, `integrations`, `permissions`, `custom_roles`, `team`, `project`, `activity`, `metrics` |

Les mécanismes correspondent déjà :
- **le contrat :** leur façade `features/<x>/api.py` joue le rôle de notre `contrat/` ;
- **les dettes :** leurs listes `ignore_imports` d’import-linter, qui ne peuvent que rétrécir, jouent le rôle de nos dettes ;
- **la propriété des tables :** leur `# owner: <module>` sur chaque table donne la propriété par étape une fois la base partagée.

Le recalage consiste à regrouper leurs modules par étape (par exemple
`back/src/etapes/<étape>/<module>/`), avec une façade par étape et un contrat import-linter par étape.

Cette correspondance a été établie d’après les noms de dossiers : chaque propriétaire la confirme
pour son étape au moment de la reprise.
