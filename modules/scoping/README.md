# Scoping

Cadrer le besoin avec le client : la mission, les profils cibles, les critères de recherche, à l’écrit, à la voix ou en réunion.

**État : construit.** Propriétaire : un développeur à 100 % (voir `CODEOWNERS`).

## Ce que contient le module

| Dossier | Contenu | Lu par |
|---|---|---|
| `web/` | écrans, composants, hooks de l’étape | l’application (`apps/web`) |
| `domaine/` | types et règles de l’étape, sans React ni Node | `web/` et `api/` du module |
| `api/` | les routes de l’étape | `apps/api/routes.ts` |
| `contrat/` | ce que les autres modules ont le droit d’utiliser : `index.ts` (types, fonctions pures), `web.ts` (composants, réservé aux fronts) | les autres modules |

Écrans : 01·0 `/campagnes/nouvelle`, 01 `…/cadrage` (et `…/cadrage/vocal`), 01b `…/lancement`, 01c `/campagnes/nouvelle/reunion`, 01d `…/reunion`, 01e `…/reunion/fiche`.

API : `/api/scoping` (assistant Groq), `/api/reunion` (notes d’une réunion en direct), `/api/voix` (Whisper ; l’audio n’est jamais gardé)

## Qualifier comme dans *The Mom Test* (Rob Fitzpatrick)

Un fait passé et un engagement valent plus qu’une qualité ou un souhait.

- **Cadrage écrit ou oral** (`domaine/scoping/need/converse.ts`, `engine.ts`) :
  - une qualité dite sans exemple (« autonome », « bon relationnel ») n’est jamais un critère ; la lecture la relève (`vague`), la fiche l’affiche « à éclaircir » avec une question concrète à poser au client ;
  - un souhait garde ses mots (« idéalement qui connaît Snowflake », « pas bloquant ») ;
  - une réponse de l’assistant qui reprend une qualité floue comme exigence est écartée : le planificateur parle seul ;
  - à la fin de la mission, ce qui n’a pas été dit sur l’argent, la date et la décision s’ajoute à la fiche en questions pour le client : budget validé et par qui, date ferme, qui choisit et quel temps cette personne donne aux entretiens.
- **Réunion avec le client** (`domaine/reunion/liveNotes.ts`) :
  - un fait passé va dans « Ce qui s’est passé » (la personne précédente partie au bout de trois mois…) ;
  - un budget ou un démarrage dit avec doute est noté avec les mots du doute, et part aussi dans « à éclaircir » (qui valide, et quand) ;
  - une qualité sans exemple ou un souhait ne va jamais dans « Non négociable ».

## Qualifier la mission avant les critères

Une fois les profils rangés, l’assistant ne passe plus tout de suite au contrat et au lieu : il pose
d’abord des questions sur **la mission elle-même** (`domaine/scoping/need/probe.ts`), six au plus,
le recruteur pouvant « Passer aux critères » à tout moment.

- Les questions sont celles de **cette** mission : Groq les écrit à partir de ce que le recruteur a
  dit (mode `probe` de `api/scoping.ts`, raisonnement « medium ») et les réécrit après chaque
  réponse, en parallèle de la lecture du message : il creuse ce qu’une réponse ouvre (« ça se passe
  mal avec le CSE ») et ne redemande pas ce qu’elle a établi (il liste d’abord ses « acquis »). Pour
  ces relances, il ne reçoit que les thèmes restants, jamais les formulations prévues : sinon il les
  recopie en les retouchant (« le nombre exact » après « une centaine »).
- Le code vérifie chaque question : une seule, courte, des faits et pas d’opinion, jamais le contrat,
  le lieu, le salaire ni la séniorité, sans genre ; une réponse proposée qui contient un chiffre est
  retirée (c’est une supposition du modèle). Le modèle peut arrêter, pas avant la troisième question.
- Sans Groq, ou si ses questions sont écartées, le planificateur pose les siennes, construites à
  partir des tâches listées par le recruteur (« Référencement : … ») : déclencheur, une question par
  tâche selon sa nature (existant, validation, équipe, déjà livré), répartition du temps, réussite à
  six mois, rattachement.
- Chaque réponse va dans la fiche (« mission:<clé> ») ; « Je ne sais pas » ou « Passer aux critères »
  y laisse la question, à poser au client.
- Coût : environ 2 000 à 2 500 jetons par question écrite. Avec la lecture et la reformulation, un
  échange approche les 8 000 jetons par minute de l’offre gratuite de Groq. Le modèle se change
  sans toucher au reste (Claude envisagé si les questions restent trop génériques).

## Aujourd’hui simulé dans le front

- le moteur de cadrage est local (`domaine/scoping/need/`) : Groq lit et reformule, le moteur décide l’ordre et la fiche

## À construire

- enregistrer le besoin côté serveur (aujourd’hui : localStorage)

Événement publié : « besoin validé » (lu par Sourcing). Les événements ne sont pas encore câblés : aujourd’hui les étapes se passent la main par l’état partagé du socle (`packages/socle/web/data/`). Voir `docs/ARCHITECTURE.md`.

## Reprise de recrutauto

Le dépôt actuel (DiametralGroup/recrutauto, branche `develop`) est découpé par fonction. Il se calera sur les étapes. Ce qui viendra se brancher ici :

- `back/src/features/campaign_assist/` (brief, extraction des champs, readiness, affinage)
- la partie « réunion » de `back/src/features/interview/` (bot de réunion, transcription en direct)
- front : `front/src/app/projects/new/`, `components/campaign/FramingPanel.tsx`, `AssistantColumn.tsx`

Correspondance établie d’après les noms de dossiers du dépôt, le 07/12 : à confirmer module par module au moment de la reprise.
