# Speedway — POC de la refonte

POC front (Vite + React 18 + TypeScript + React Router 6) de la refonte de Speedway, l’outil de
recrutement interne de Diametral. Interface en français. Aucune donnée réelle : tout ce qui viendrait
d’un serveur (LLM, LinkedIn, Outlook, Teams, DocuSign) est **simulé** dans le navigateur.

## Lancer

```bash
npm install
npm run dev        # http://localhost:5173
```

Données de démo dans le `localStorage`. **`/reinitialiser`** remet toute la démo à zéro (à faire avant
une présentation : les horaires sont relatifs au moment de l’initialisation).

### En ligne sur Vercel (projet `speedway-poc`)

```bash
vercel deploy      # aperçu, protégé par la connexion Vercel (pas de --prod : l’adresse publique resterait ouverte)
```

Le build (`vercel.json` → `scripts/vercel/build.mjs`) génère la base fictive sur place, construit le
front et regroupe les routes `/api` de `vite.config.ts` en une fonction (`apps/api/vercel.ts`). La clé
Groq est la variable d’environnement `GROQ_API_KEY` du projet Vercel (Preview) ; sans elle, l’assistant
passe sur sa simulation. `.vercelignore` n’envoie ni `.env` ni `data/`. Pour essayer la sortie en local :
`node scripts/vercel/build.mjs && node scripts/vercel/serve.mjs` (http://localhost:4178).

**Mot de passe du POC.** Avec `POC_MOT_DE_PASSE` (dans `.env` ou les variables du projet Vercel),
l’appli s’ouvre sur la page de connexion des maquettes (« Bon retour. ») et toutes les routes `/api`
répondent 401 sans lui : Groq, Whisper et LiveKit ne servent plus aux visiteurs de passage. Un cookie
HttpOnly garde l’accès 30 jours si « Rester connecté sur cet appareil » est cochée, sinon jusqu’à la
fermeture du navigateur ; changer le mot de passe ferme toutes les sessions. L’e-mail est demandé
comme sur la maquette mais n’est ni envoyé ni vérifié (pas encore de comptes). Microsoft 365, le mot
de passe oublié et la demande d’accès ne sont pas branchés : leurs boutons le disent. Pas de blocage
après n essais (les instances Vercel ne partagent pas de mémoire) : 800 ms d’attente par essai. Seule la page visio du candidat
(`/visio/<salle>`) reste ouverte, et le candidat ne peut entrer que dans une salle ouverte par le
recruteur. Sans la variable, la porte est ouverte (travail en local). Le code des écrans reste
public : il ne contient que des données fictives. Code : `packages/socle/api/acces.ts`.

## Écrans

Les écrans de la refonte Speedway (maquette « Speedway — Refonte UX », décembre 2026) remplacent
l’accueil, la création de campagne et l’écran d’avant lancement de la passation précédente.

| Palier | Écran | Route |
|---|---|---|
| Speedway | 00 Accueil · ma journée | `/accueil` (la racine y mène) |
| Speedway | 00b Campagnes · toutes les campagnes de l’équipe | `/campagnes` (filtres dans l’URL : `?etat`, `?responsable`, `?tri`, `?q`) |
| Speedway | 01·0 Nouvelle campagne : écrire, dicter, fiche de poste, réutiliser, réunion | `/campagnes/nouvelle` |
| Speedway | 01 Le besoin challengé (conversation + fiche du besoin) | `/campagnes/:id/cadrage` |
| Speedway | 01 Version vocale | `/campagnes/:id/cadrage/vocal` |
| Speedway | 01b Le besoin qualifié · avant lancement | `/campagnes/:id/lancement` |
| Speedway | 01c Réunion de cadrage · préparer | `/campagnes/nouvelle/reunion` |
| Speedway | 01d Réunion de cadrage · pendant l’enregistrement | `/campagnes/:id/reunion` |
| Speedway | 01e Réunion de cadrage · après, fiche pré-remplie | `/campagnes/:id/reunion/fiche` |
| Alpha | 03 Candidats · 03c Retirés | `/campagnes/:id/candidats`, `…/candidats/retires` |
| Alpha | 03b Affiner avec l’assistant | panneau `?affiner=1` sur les onglets de campagne |
| Alpha | 04 Dossier candidat : profil + message d’approche ou parcours | `/campagnes/:id/candidats/:candidatId` |
| Alpha | 04b Envoyer à tous | depuis 03 |
| Alpha | 05 Messages (porte 1) | `/campagnes/:id/messages/:candidatId?` |
| Alpha | 06 Paramètres | `/campagnes/:id/parametres` |
| Beta | 07 Proposer des créneaux | `/campagnes/:id/creneaux/:candidatId` |
| Beta | 08 Préparation · 08b Entretien en cours | `/entretiens/:id`, `/entretiens/:id/en-cours` |
| Beta | 09 Compte rendu et décision | `/entretiens/:id/compte-rendu` |
| Beta | 09b Décision de l’intervieweur (vue Marc) | `/mes-entretiens/:id?` |
| Beta | 10 À reprendre (mises de côté, relances) | `/a-reprendre/:id?` |
| Omega | 11 Rédiger l’offre | `/offres/:id` |
| Omega | 12 Validation interne (vue Marc) | `/offres-a-valider/:id?` |
| Omega | 13 Suivi de l’offre · 14 Signature DocuSign | `/offres/:id/suivi`, `/offres/:id/signature` |
| Transverse | 15 Base de profils (⌘K) | `/profils`, `/profils/:id` |
| Transverse | 16 Mon compte · 20 Profil entreprise | `/compte`, `/entreprise` |
| Transverse | 17 Rendez-vous | `/rendez-vous` |
| Transverse | 18 Aide et support | panneau depuis la barre latérale |
| Transverse | 19 Monitoring | `/monitoring` |

Référence visuelle : maquettes du dossier de passation design et, pour Speedway, le fichier
« Speedway — Refonte UX » découpé dans `.reference/speedway/` (`dc/` les planches, `shots/` leurs
captures). Rien de tout cela n’est versionné.

## Parcours de démo

- **Mission migration cloud** (Speedway) : la campagne de 01, en cours de cadrage. « Valider les
  3 profils cibles » mène à 01b, puis « Lancer la recherche » aux candidats de la base.
- **Nouvelle campagne** (01·0) : l’assistant rejoue la conversation de la maquette à partir de
  « Je cherche un PO pour une mission de migration cloud chez un client, une banque. », puis qualifie
  les critères de recherche (contrat, lieu, séniorité…) ; « Parler à l’assistant » fait la même
  conversation à l’oral (Chrome ou Edge, micro autorisé) ; les quatre
  exemples de l’arrivée, une fiche de poste collée ou une campagne réutilisée ouvrent chacun leur
  conversation.
- **Réunion de cadrage** : 01·0 → « Partir d’une réunion de cadrage » → la réunion avec la Caisse
  Rhodanienne → « Démarrer maintenant » (01d, « Accélérer la démo » fait défiler la réunion) →
  « Terminer et préparer la fiche » (01e) → « Affiner les profils avec l’assistant » ou « Lancer la
  recherche ».
- **Réunion en direct (test)** : 01c → « Réunion en direct (test) » → nom de la réunion, client, les
  personnes présentes, consentement → « Démarrer l’enregistrement » (01d, micro de l’ordinateur,
  Chrome ou Edge) → touchez la tuile de qui parle → « Terminer et préparer la fiche » (01e) →
  « Continuer le cadrage avec l’assistant » (01, le compte rendu de la réunion en premier message).
- **Responsable data** : la campagne des maquettes. Sarah Morel a son entretien 1 dans ~25 min
  (préparer → démarrer → terminer → compte rendu), Yanis attend la décision de Marc, Karim n’a pas
  choisi son créneau, Inès Benali vient de répondre (→ proposer des créneaux), Hugo est mis de côté.
- **Directeur·rice financier** : Inès Okafor en entretien 2, Élise Moreau en signature (1 / 2).
- **Contrôleur·se de gestion** : une offre en rédaction (Agathe) et une en validation (Bastien).
- **Vue Marc Dupuis** (intervieweur et valideur) : menu ⚙ en bas de la barre latérale →
  « Voir comme Marc Dupuis · démo » ; un bandeau permet de revenir.
- Déclencheurs de démo : `#erreur` dans un message de création (erreur de lecture), `#echec` dans un
  message d’approche (refus LinkedIn), boutons « Démo : … » sur les écrans qui attendent un tiers
  (réponse d’un candidat, choix d’un créneau, signature…).

## Structure

Speedway est découpé par étape du recrutement : une étape = un module = un propriétaire
(`docs/ARCHITECTURE.md`).

```
apps/web/            la coquille : routes, accueil, liste des projets, Compte, Entreprise, Monitoring
apps/api/            routes.ts (toutes les routes /api, montées par Vite et par Vercel), vercel.ts
packages/socle/      ce qui sert à toutes les étapes : web/ (coque, état partagé), domaine/ (types,
                     équipe, dates), api/ (client Groq, squelette d’étape), styles/ (tokens.css)
modules/<étape>/     scoping, sourcing, scoring, hunting, farming, scheduling, processing, offering :
                     web/ (écrans), domaine/ (règles), api/ (routes), contrat/ (ce que les autres
                     peuvent utiliser), README.md (état, simulé, à construire, reprise de recrutauto)
scripts/base/        générateur de la base fictive (npm run base)
scripts/frontieres.mjs  contrôle des imports entre modules (npm run frontieres, lancé par le build)
docs/ARCHITECTURE.md    découpage, règles d’import, événements, équipe, reprise de recrutauto
docs/CONVENTIONS.md     règles de design et de code du projet
CODEOWNERS              qui relit quoi (identifiants à compléter)
```

Routes `/api` : `scoping` (assistant, Groq), `reunion` (notes d’une réunion en direct), `voix`
(Whisper), `base` (base fictive en lecture, conseils sur les filtres), et une par étape à construire
(`scoring`, `hunting`, `farming`, `scheduling`, `processing`, `offering`), qui répond déjà
`GET /api/<étape>/etat`.

## Base fictive (SQLite)

`npm run base` génère `data/speedway.db` (Node 24, `node:sqlite`, ≈ 3 s) : 200 000 lignes fictives,
dont 36 000 profils et leurs 95 000 expériences, 480 campagnes de l’équipe avec leurs candidats,
messages, entretiens et offres, les réunions de cadrage, 460 entreprises clientes et 360 consultants
de Diametral. Les dates sont relatives au jour de génération ; même graine, même base.
`npm run dev` la régénère une fois par jour, ou quand la génération change (`VERSION` dans
`scripts/base/generer.ts`). Elle n’est jamais commitée.

```bash
npm run base                         # régénère data/speedway.db
npm run base -- --lignes 400000      # plus gros, au prorata
npm run base -- --graine autre       # un autre jeu, tout aussi cohérent
```

Le serveur de dev la sert en lecture seule sur `/api/base` (`modules/sourcing/api/base.ts`, `modules/sourcing/api/base/`) :

| Route | Écrans |
|---|---|
| `GET /etat` | disponibilité de la base, nombre de lignes par table |
| `GET /facettes`, `POST /profils`, `GET /profils/:id` | 15 Base de profils, profil complet |
| `GET /statistiques` | 00 Accueil (recrutements du trimestre), 19 Monitoring |
| `POST /compter` | profils de la base pour chaque profil cible : 01, 01b, 01e |
| `POST /filtres` | ce que retire chaque filtre d’une campagne lancée (sans lui, élargi) : 03b « Affiner la recherche » |
| `GET /campagnes`, `GET /campagnes/:id` | 00b Campagnes ; ouvrir une campagne de la base l’importe avec ses candidats ; `masquees=` écarte les campagnes supprimées sur ce poste (« Supprimer… », gardées dans `recrutauto-poc:campagnes-supprimees:v1`, oubliées par `/reinitialiser`) |
| `GET /consultants` | 01e « D’abord chez Diametral » |
| `GET /clients?nom=` | 01c fiche du client de la réunion |

Sans base, ces écrans reviennent aux données de démonstration (comptes estimés, consultants et
client des maquettes).

Les comptes de 01, 01b et 01e passent par la même requête pour un même profil cible
(`modules/scoping/domaine/scoping/need/domains/migration.ts`, `packages/socle/domaine/data/seedSpeedway.ts`, `modules/scoping/domaine/reunion/need.ts`) :
modifier l’une, c’est modifier les trois.

## Assistant de cadrage branché sur Groq

Dans Speedway (01, 01 vocal), l’assistant qui challenge le besoin est un moteur local et
déterministe (`modules/scoping/domaine/scoping/need/`) : il connaît huit domaines (migration cloud, équipe data à
reprendre, DAF, contrôle de gestion, développement, produit, commercial, RH ; `catalogue.ts`) et compte ses
profils cibles dans la base. Pour une mission hors de ce catalogue, il demande à Groq le seul challenge
(`POST /api/scoping`, `{ mode: "need" }`), une réponse JSON vérifiée côté serveur puis côté
navigateur ; au moindre échec ou après 9 s, il joue son challenge local. Sans clé Groq, tout reste local.

### La conversation : lire, puis dire (`need/converse.ts`)

Le moteur décide **quoi** faire (ordre des questions, fiche, profils, critères) ; un modèle de langage
s’occupe de **comprendre** et de **parler**, à l’écrit comme à l’oral :

1. **Lire** (`{ mode: "read" }`, pendant « Je lis votre message ») : quelle réponse proposée le message
   veut dire (« bof, pas vraiment claire » → « Non, elle est à construire » ; une réponse qui décrit une
   autre mission fait changer de piste), les critères qu’il donne, copiés mot pour mot (« CDI non,
   freelance » → freelance), ce qui est laissé ouvert ou inconnu, la question posée à l’assistant.
   Au premier message, il dit aussi le **domaine** (un brief RH bavard n’est plus pris pour un poste de
   DAF) et si c’est une fiche de poste recopiée ou un récit ; plus tard, « non, c’est un poste RH »
   fait repartir sur la bonne piste (« Pardon, mauvaise piste de ma part : je reprends »). Il relève la
   **date de démarrage** et le **budget** dits en passant (lignes « Démarrage », « Budget »). Une
   objection n’est jamais lue comme « Je ne sais pas » ; « ok » seul ne laisse rien ouvert.
   Vérifié côté serveur (valeurs retrouvées dans le message et plausibles pour leur champ, réponses
   parmi celles proposées) puis gardé sur le message (`reading`) : le moteur le relit à chaque tour, et
   les critères dits **avant** la qualification sont repris dans la grille (pas la ville du client).
2. **Dire** (`{ mode: "say" }`, pendant que la fiche se remplit) : la réponse du moteur réécrite comme
   un·e chargé·e de recrutement — réagir à ce qui vient d’être dit, répondre à un « pourquoi ? » ou à
   une objection (« pourquoi 4 profils ? » : le profil demandé est dans la liste, on décoche les autres),
   puis poser la question du moteur, une seule. Une réponse déjà donnée est **proposée**, pas redemandée
   (« Flutter » avant « native ou multiplateforme ? » : « je pencherais pour Flutter, un clic suffit »).
   Pour la carte de challenge écrite, seule la phrase d’ouverture est écrite, le texte du moteur suit ; à
   l’oral, tout le challenge est dit en trois phrases. Rejetée si elle perd un chiffre ou un nombre de
   profils, change de question ou en pose deux, invente une validation, déduit un genre, liste ou
   récapitule ; une formule d’ouverture (« D’accord, … ») est simplement retirée. La raison du rejet est
   journalisée (`[scoping] réponse … ÉCARTÉE (raison)`), et la réponse du moteur est alors jouée. La
   réponse du moteur reste sur le message (`canon`) : c’est elle que le moteur relit.

Modèles : `GROQ_MODEL` (gpt-oss-120b) d’abord, puis `GROQ_SPARE_MODEL` (qwen3.8-27b), puis
`GROQ_EXTRACT_MODEL` (gpt-oss-20b, pour lire seulement). Chaque modèle a son quota par minute sur Groq :
un refus (429) ou un JSON mal formé passe au suivant sans attendre ; si tous refusent, ou après 5 s
(lire) et 8 s (dire), le moteur lit et parle seul. Un clic sur une réponse proposée n’a pas besoin
d’être lu. Un modèle refusé reste de côté jusqu’à l’heure donnée par Groq (`retry-after`) : les
messages suivants vont droit au modèle qui répond. Le journal du serveur donne les jetons de chaque
appel et ce qui reste dans la minute.

⚠️ Offre gratuite de Groq, par modèle : 8 000 jetons par minute, 200 000 par jour, 1 000 requêtes par
jour. Un échange en prend ~3 500 (lire + dire), un brief complet 30 000 à 36 000 : le modèle principal
tient environ six briefs par jour, puis la relève prend le relais. Avant une démonstration :

```bash
npm run quota    # chaque modèle : prêt, ou au repos et pour combien de temps
```

Groq ne dit pas combien de jetons du jour il reste : éviter les longues séries de tests dans les 24 h
qui précèdent la démo.

### Qualification des critères (option B)

Une fois la mission comprise et les profils cibles classés, le même moteur qualifie les **11 critères
de recherche** (`packages/socle/domaine/data/fields.ts`), à l’écrit comme à l’oral (`modules/scoping/domaine/scoping/need/criteria.ts`) :

- l’**ordre est décidé dans le code** : contrat, lieu, séniorité, compétences, langues, diplôme
  (seulement si le métier l’exige : expert-comptable, DSCG, avocat… ; sinon « Pas d’exigence » déduit),
  puis les entreprises à viser ou à éviter (Diametral et Amaris Group exclues d’office), puis le type
  d’entreprise ;
- ce que le besoin dit déjà est **déduit** et soumis à confirmation, trois à la fois au plus ;
- chaque message est lu pour **tous** les champs (« 6 mois à Lyon, anglais courant » en remplit trois) ;
  la valeur est gardée telle que dite (REC-212) ;
- « Je ne sais pas » → **à vérifier** avec le client ; « peu importe » est une réponse ; jamais plus de
  deux fois la même question, 8 échanges au plus, puis « Vous pouvez valider… ».

L’état vit dans `need.criteria` (événement `need.patch`), s’affiche dans la fiche (« Critères de
recherche », `CriteriaSection.tsx`) et passe aux écrans d’après par `fieldsFromNeed`. Un besoin repris
ou issu d’une réunion est d’abord confirmé, puis qualifié de la même façon. Conception :
`docs/conception-qualification-vocal.md`.

### Fin du cadrage : vos points, vos questions

Avant « Vous pouvez valider… », l’assistant demande : **« Avez-vous d’autres questions, ou un point que
nous n’avons pas abordé ? »** (`criteria.ts`, `planClosing`).

- « Non, c’est tout » → le besoin peut être validé.
- « Oui, un point » → « Quel point voulez-vous aborder ? ». Le point est écrit dans la fiche, tel que
  dit, sous **« Vos points »**, puis l’assistant propose de le **garder pour les prochains cadrages**,
  formulé en question (« Le permis B est-il nécessaire ? », écrite par Groq en lisant le message, ou
  par le moteur seul : « Faut-il le permis B ? »). « Oui, l’ajouter » / « Non, juste cette fois ».
- Un critère dit à ce moment (« ah, et anglais courant ») va dans les critères, pas dans les questions.
- Trois points au plus, puis le besoin peut être validé.

Les questions gardées sont propres à chaque recruteur (`modules/scoping/domaine/data/myQuestions.ts`, localStorage
`recrutauto-poc:questions-cadrage:v1:<recruteur>`) : aux cadrages suivants, l’assistant les pose une à
une avant « autre chose ? », la réponse va sous « Vos points », et **« Ne plus la poser »** la retire.
Chacun se construit ainsi son propre entretien de cadrage.

### Version vocale : Whisper sur Groq

L’écran vocal (`CadrageVocal.tsx`) envoie chaque réponse dite à la **même conversation** que l’écrit.
Avec une clé Groq, il écoute par **Whisper** (`whisper-large-v3`) :

- le micro est capté dans la page (`packages/socle/domaine/voix/whisper.ts`, worklet 16 kHz) ; une détection de fin
  de parole (`packages/socle/domaine/voix/vad.ts` : énergie + voisement, 1,2 s de silence, 300 ms gardées avant) coupe
  les tours ; chaque tour part en WAV sur `POST /api/voix/transcrire` (`modules/scoping/api/voix.ts`), avec le
  vocabulaire de la campagne en amorce ; l’audio n’est **ni écrit ni journalisé** ;
- pendant que l’assistant parle, seule une voix nettement au-dessus de la sienne coupe la parole ; si
  le texte n’est que l’écho de l’assistant, il reprend et le seuil monte ;
- « Vous pouvez répéter ? » fait redire la dernière question sans rien envoyer ; une transcription trop
  incertaine fait demander de répéter ;
- sans clé, quota atteint ou navigateur sans capture : la reconnaissance du navigateur prend le relais ;
  dans un navigateur intégré (micro bloqué), l’écran propose Chrome ou Edge, ou l’écrit.

Mesuré le 05/12 sur des voix synthétiques : un tour part ~0,8-1,1 s après la fin de la phrase,
la transcription prend ~250 ms. `GROQ_WHISPER_MODEL` change le modèle. Chaque modèle Whisper a son
propre quota gratuit : quand le principal répond « quota atteint », il se repose le temps que Groq
demande et la phrase part sur la relève (`whisper-large-v3-turbo`, `GROQ_WHISPER_SPARE_MODEL`). Si les
deux se reposent, le cadrage vocal écoute avec la reconnaissance du navigateur. `npm run quota` dit
aussi si les deux Whisper sont prêts.

### Affiner la recherche : parler de ses filtres (03b)

Dans le panneau « Affiner la recherche » d’une campagne lancée, une question sur les filtres
(« je n’ai pas assez de résultats », « quel filtre est le plus restrictif ? ») est lue comme une
demande de conseil (`modules/sourcing/domaine/refineAdvice.ts`), une demande de changement (« ajoute Snowflake ») suit
le chemin habituel. Les filtres sont comptés dans la base (`POST /api/base/filtres`,
`modules/sourcing/api/base/filters.ts`) : poste, expérience, ville (sa zone) ou région, compétences, langues
avec niveau, secteur, freelance ; ce que la base ne connaît pas est cité sans filtrer, et deux
filtres enlevés ensemble sont comptés aussi. Groq répond à partir de ces chiffres et de ce que dit
la campagne (mission, client, profils cibles et plan B, critères, budget) : `modules/sourcing/api/conseil.ts`,
mode `filtres` de `/api/scoping`. Il argumente comme un recruteur senior : la réponse chiffrée, ce
que le filtre protège dans cette mission, puis son avis (garder, ouvrir, ou ouvrir autre chose). Il
termine par `[[propose:CLÉ]]` et `[[graphique]]`, que le serveur retire du texte. Une réponse qui
cite un chiffre absent lui est renvoyée une fois ; au second écart, ou au quota gratuit, la réponse
est écrite à partir des chiffres seuls. « Tu peux me sortir un graphique ? » dessine sous la réponse
ce que chaque filtre retire (`FiltersChart`). L’élargissement proposé (« Préparer cette modification »)
passe par l’aperçu et « Mettre à jour la recherche », comme toute modification.

### Réunion de cadrage en direct (test)

En 01c, « Réunion en direct (test) » enregistre une vraie réunion avec le micro de l’ordinateur
(Chrome ou Edge ; le volet navigateur de Claude garde le micro fermé) :

- **avant** (`LiveForm.tsx`) : le nom de la réunion, le client, les personnes présentes (nom, rôle,
  côté client ou non) et la case de consentement, sans laquelle rien ne démarre. Les noms servent
  d’amorce à Whisper et nomment qui parle ;
- **pendant** (`ReunionDirect.tsx`) : chaque phrase est coupée par la même détection de fin de parole
  que le vocal, avec 1,5 s de silence (une réunion n’est pas un dialogue), puis écrite par Whisper.
  Whisper ne distingue pas les voix : le recruteur **touche la tuile de qui parle** et les phrases
  suivantes portent son nom (« Participant » sinon). Toutes les 4 phrases ou 45 s,
  `POST /api/reunion/notes` (`modules/scoping/api/reunion.ts`) lit les nouvelles phrases : rubriques de la fiche,
  sujets du guide abordés, points à clarifier. Une valeur n’est gardée que si ses mots ont été dits
  (`saidIn`, `modules/scoping/domaine/reunion/liveNotes.ts`). L’audio n’est jamais conservé, seule la transcription ;
- **après** (01e) : la fiche, la transcription, et « Continuer le cadrage avec l’assistant », qui
  ouvre 01 avec le compte rendu de la réunion comme premier message (`briefOf`).

Offre gratuite de Groq : si les deux modèles sont au repos, la transcription continue, la fiche
attend le temps donné par Groq (message dans la page), et 01e propose « Compléter la fiche » (ou
« Remplir la fiche à partir de la transcription ») pour lire ce qui ne l’a pas été. Whisper : 20
requêtes par minute, une par phrase.

Test sans fenêtre du 06/12 : faux micro joué par un WAV de 8 phrases (voix SAPI), 8 phrases sur 8
transcrites et attribuées à la bonne personne, fiche et guide remplis, puis 01e et 01.

L’ancien chat de création appelait Groq via le serveur de dev Vite (`modules/scoping/api/scoping.ts`, route
`POST /api/scoping`) : la clé reste dans `.env` et n’arrive jamais au navigateur.

```bash
cp .env.example .env   # puis renseigner GROQ_API_KEY (et GROQ_MODEL si besoin)
npm run dev
```

Le serveur renvoie en SSE les événements du protocole (`modules/scoping/domaine/scoping/protocol.ts`) :
`title` → `field.extracting` → `field.understood` → `text.delta` → `done | error`. Il ne garde que les
valeurs copiées **mot pour mot** du message (REC-212) : une valeur reformulée par le modèle est écartée.
Sans clé, ou si Groq ne répond pas, le chat repasse sur la simulation locale (`mockTransport`).
`#erreur` et les questions posées depuis l’écran 02 restent simulés. Les autres textes de l’assistant
(brouillons, lecture des réponses, comptes rendus, lettre d’offre) sont encore simulés.

## Visio Speedway (entretien, 08b)

L’entretien a lieu dans une salle vidéo de Speedway (LiveKit), plus dans Teams. Le recruteur
copie le lien du candidat depuis l’écran d’entretien ; le candidat rejoint depuis son navigateur,
sans compte, et répond lui-même à la demande d’enregistrement. Chaque participant est transcrit sur
sa propre piste (Whisper), puis Groq écrit le compte rendu depuis la transcription.

Pour l’activer, dans `.env` (et dans les variables du projet Vercel) :

```
LIVEKIT_URL=wss://<projet>.livekit.cloud
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=
```

Sans ces clés, l’écran reste la démo jouée. Seul le recruteur connecté ouvre une salle (elle reste
ouverte 15 min à vide) ; le candidat arrivé en avance attend, et sa page se met à jour seule.
Détails : `modules/processing/README.md`.

**Agenda Outlook du recruteur** (07, Créneaux) : « Connecter mon agenda Outlook » lit les vraies
disponibilités, et l’entretien choisi est créé dans l’agenda avec le lien de la visio. Il faut
`VITE_MS_CLIENT_ID` (application déclarée dans Entra ID) ; détails : `modules/scheduling/README.md`.

## Règles produit respectées

Accent brique réservé à ce que produit l’assistant · statuts écrits en toutes lettres · saisie stockée
telle quelle (REC-212) · aucun filtre, tri ni statistique sur l’école · seuls les A Players (≥ 95 %)
sont visibles · formulations neutres (pas de genre déduit d’un prénom). Questions ouvertes signalées
en `TODO(Qn)` dans le code.
