# Processing

Mener l’entretien : préparation, entretien en direct, compte rendu et décision.

**État : visio Speedway et compte rendu réels (14/12) ; décision et événement à construire.** Propriétaire : un développeur à 100 % (voir `CODEOWNERS`).

## Ce que contient le module

| Dossier | Contenu | Lu par |
|---|---|---|
| `web/` | écrans, composants, hooks de l’étape | l’application (`apps/web`) |
| `domaine/` | types et règles de l’étape, sans React ni Node | `web/` et `api/` du module |
| `api/` | les routes de l’étape | `apps/api/routes.ts` |
| `contrat/` | ce que les autres modules ont le droit d’utiliser : `index.ts` (types, fonctions pures), `web.ts` (composants, réservé aux fronts) | les autres modules |

Écrans : `/entretiens/:id` (préparation, en cours, compte rendu), `/mes-entretiens`, et `/visio/:salle`, la page du candidat (sans compte).

API : `/api/processing` (`api/index.ts`)

- `GET /visio/etat` → `{ visio }` : le serveur a-t-il les clés LiveKit ;
- `POST /visio/jeton { salle, nom, role }` → `{ url, jeton }` : jeton d’accès LiveKit (JWT HS256 signé avec `LIVEKIT_API_SECRET`, 3 h, une salle) ;
- `POST /compte-rendu { candidat, poste, questions, transcript, notes }` → `{ report, covered }` : le compte rendu écrit par Groq depuis la transcription ; chaque rubrique renvoie au passage `mm:ss` qui l’appuie ;
- `GET /etat` : ce qui est construit, ce qui reste simulé.

## Visio Speedway (08b)

- **Salle** : une salle LiveKit par entretien. Son nom (`spw-<entretien>-<16 caractères au hasard>`, `domaine/visio/salle.ts`) est la seule clé du lien du candidat : jamais son nom.
- **Le candidat** ouvre `/visio/<salle>`, donne son nom, rejoint depuis son navigateur. La demande d’accord s’affiche **dans sa page** ; il accepte ou refuse lui-même (message sur le canal de données de la salle). Rien n’est transcrit avant.
- **Transcription** : un écouteur Whisper par participant, sur sa propre piste audio (`web/lib/visio/useTranscription.ts` → `/api/voix`). Chaque phrase sait donc qui l’a dite. Le son n’est pas conservé, LiveKit n’enregistre rien.
- **Fin** : « Terminer l’entretien » envoie la transcription à `/compte-rendu` ; sans réponse de Groq, le compte rendu est écrit depuis la trame cochée et les notes.
- **Sans clés LiveKit** (`LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` absents), l’écran reste la démo jouée par le script.
- `livekit-client` n’est chargé qu’à l’ouverture d’une salle (morceau à part du build).

Qui ouvre la salle : avec le mot de passe du POC (`POC_MOT_DE_PASSE`), le jeton « recruteur » demande la connexion, et c’est lui qui crée la salle sur LiveKit (`CreateRoom`, 15 min à vide, 6 personnes au plus). Le jeton « candidat » n’est donné que pour une salle ouverte (`ListRooms`) ; sinon 409 « fermee », et la page du candidat réessaie toutes les 10 s. Personne ne peut lancer un appel à soi sur notre compte LiveKit. Reste une limite : tous les recruteurs partagent un mot de passe, sans compte nominatif. La trame se coche à la main pendant un vrai entretien ; le compte rendu retrouve ensuite les sujets abordés.

### Les deux sas (maquettes 47 et 48)

- **Sas du recruteur** (`/entretiens/:id/sas`, `pages/SasRecruteur.tsx`) : « Démarrer l’entretien » y mène. Aperçu de la caméra, niveau du micro, choix caméra / micro / haut-parleur, son de test (« Entendu ? Oui / Non »), mesure de la connexion (aller-retour au serveur) ; qui est déjà en salle d’attente ; « À garder en tête » (réserves des comptes rendus précédents, sinon les premières questions de la trame) ; « Faire entrer {prénom} dès mon arrivée ». La page rejoint la salle LiveKit sans caméra ni micro : c’est ce qui l’ouvre. Les appareils choisis servent ensuite à l’entretien.
- **Salle d’attente du candidat** (`/visio/:salle`, `pages/VisioCandidat.tsx`) : son prénom, le poste, l’entreprise (secteur, lieu, contrat, présentation courte du Profil entreprise), qui mène l’entretien, l’heure prévue, son image et son son. Ces contenus voyagent dans le lien, après « # » (`domaine/visio/salle.ts`, `readSalleInfo`) : jamais envoyés à un serveur, rien à stocker. La page rejoint la salle sans caméra ni micro et dit au recruteur où en est son test (message « pret ») ; au message « entrer », caméra et micro s’allument et l’entretien s’ouvre. Un ancien lien sans « # » demande le nom et montre une salle d’attente simple.
- Rien n’est enregistré dans les sas ; l’accord d’enregistrement se demande une fois le candidat entré.

## Aujourd’hui simulé dans le front

- sans clés LiveKit, l’entretien en direct est joué par un script (`domaine/beta/script.ts`, `web/lib/beta/useLiveEngine.ts`) et son compte rendu est écrit d’avance

## À construire

- enregistrer la décision côté serveur
- l’invitation Outlook avec le lien de la salle (étape Scheduling)

Événement publié : « entretien conclu » (lu par Offering). Les événements ne sont pas encore câblés : aujourd’hui les étapes se passent la main par l’état partagé du socle (`packages/socle/web/data/`). Voir `docs/ARCHITECTURE.md`.

## Reprise de recrutauto

Le dépôt actuel (DiametralGroup/recrutauto, branche `develop`) est découpé par fonction. Il se calera sur les étapes. Ce qui viendra se brancher ici :

- `back/src/features/interview/` (bot, transcription, issue de l’entretien)
- les consommateurs de transcription de `back/src/core/` (à rapatrier dans le module, c’est déjà une dette chez eux)
- front : `app/interviewer/`

Correspondance établie d’après les noms de dossiers du dépôt, le 07/12 : à confirmer module par module au moment de la reprise.
