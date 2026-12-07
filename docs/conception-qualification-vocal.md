# Conception · qualification B et vocal niveau 2 (05/12, non commité)

Objectif : l'écrit et le vocal mènent le recueil **avec le même moteur**. Le vocal n'est qu'une autre
entrée/sortie de `useScopingChat.send(text)` ; tout ce qui décide (ordre, extraction, relances) vit
dans le moteur.

## 1. Moteur de qualification (option B)

### Deux couches, un seul fil
1. **Couche mission** (existante, `modules/scoping/domaine/scoping/need/engine.ts`) : question mission → challenge +
   profils cibles → question qui départage → dernier point. Inchangée.
2. **Couche critères** (nouvelle, `src/lib/scoping/qualify/`) : prend le relais après l'étape `final`
   (et dès le 1er message pour ce qui est déjà dit). Tient les 11 champs de `packages/socle/domaine/data/fields.ts`.

### Grille (`qualify/grid.ts`)
```ts
type CriterionState = "vide" | "dit" | "deduit" | "aVerifier" | "peuImporte";
interface Criterion { key: FieldKey; state: CriterionState; value?: string /* verbatim REC-212 */;
  weight: "indispensable" | "apprecie"; askedAt?: number; source?: "recruteur" | "deduction" | "mission" }
```
- Stockée dans `Need.criteria` (nouveau champ, migration douce : absent = grille vide).
- Nouvel événement du protocole : `need.criterion` (même rythme que `need.line`).
- `fieldsFromNeed` lit d'abord `need.criteria` (états `dit`/`deduit`), puis retombe sur la logique actuelle.

### Ordre et adaptation (`qualify/planner.ts`, pur, testable)
- Ordre de base : contrat → localisation → séniorité (fourchette proposée, à confirmer) → compétences
  (triées, indispensable/apprécié) → langues → diplôme **seulement si le métier l'exige**
  (expert-comptable, DSCG, médecin, avocat… : niveau ou titre, jamais une école ; sinon « pas d'exigence »
  posé en `deduit`).
- Facultatifs ensuite, regroupés : secteurs (déduits du client), entreprises exclues (pré-remplies
  Diametral, Amaris Group + le client), entreprises actuelles, types + progression en une question.
- Règles :
  - extraire de **chaque** message (plusieurs champs d'un coup) ; ne jamais reposer un champ `dit` ;
  - déduire plutôt que demander, puis faire confirmer (une confirmation peut couvrir 2-3 déductions) ;
  - « je ne sais pas » → `aVerifier` (part dans « À clarifier avec le client ») ;
  - compte base après chaque réponse (`/api/base/compter`) : < 20 profils → proposer d'assouplir le
    dernier critère durci ; > 500 → poser la question la plus discriminante restante ;
  - 6 à 8 échanges au plus pour la couche critères, puis proposition de valider dès que les 6 requis
    sont `dit`/`deduit`/`aVerifier`.
- Sortie : un `Plan` (types.ts) avec `stage: "criteria"`, `topic: "criteria.<key>"`, choix en un clic
  (3 max + « Peu importe » pour les facultatifs).

### Extraction et formulation
- Local d'abord (`qualify/extractLocal.ts`) : regex contrat (CDI, freelance, mission N mois),
  villes/remote, années, langues, « peu importe ».
- Groq (`/api/scoping` mode `"qualify"`, gpt-oss-120b, JSON) : `{ updates: [{key, value, state}], question }`.
  Validation stricte : `value` doit être une **sous-chaîne** du message (REC-212) sinon écartée ;
  `key` ∈ FIELDS ; question ≤ 220 car., une seule. Attente 6 s puis plan local.
- Le planner choisit **quoi** demander ; Groq ne fait que **dire** la question. Jamais l'inverse.

## 2. Vocal niveau 2 (même moteur)

- **Transcription** : route Vite `/api/voix/transcrire` (server/voix.ts) → POST Groq
  `audio/transcriptions`, `whisper-large-v3` (turbo s'est trompé sur « data »), `language=fr`,
  `response_format=verbose_json`, `prompt` = lexique de la campagne (client, techno, intitulés).
  Clé côté serveur ; l'audio n'est **ni écrit ni journalisé** (cohérent avec l'écran).
  Rejeter si `no_speech_prob > 0,6` ou `avg_logprob < −1` → « Je n'ai pas bien entendu ».
- **Écoute** (`src/components/voice/recorder.ts`) : getUserMedia (echoCancellation, noiseSuppression),
  AudioWorklet → PCM 16 kHz mono, VAD énergie adaptative, pré-roll 300 ms, fin de tour 900 ms de
  silence (1 800 ms si la phrase finit par « et », « euh »), plafond 30 s, encodage WAV.
- **Écho / coupure** : pendant la synthèse, seuil VAD relevé ; une prise de parole franche coupe la voix
  (barge-in) ; filtre texte `withoutEcho` existant appliqué à la sortie Whisper.
- **Repli** : pas de clé (503) ou pas de getUserMedia → Web Speech actuel ; navigateur intégré
  (micro refusé) → message clair « Ouvrez Speedway dans Chrome ou Edge pour parler ».
- **Hors script** : « répétez » / « pardon » → relit la dernière question localement ; question du
  recruteur (« pourquoi ? », « c'est quoi un PO data ? ») → réponse courte de Groq puis retour à la
  question en cours (le topic ne change pas).
- **Voix** : `frenchVoice` (Natural/Online d'abord) ; phrases courtes, gras retiré, nombres lus.

## 3. Découpage (fichiers disjoints)
| Lot | Fichiers |
|---|---|
| A · grille + planner | `src/lib/scoping/qualify/*`, `modules/scoping/domaine/data/need.ts` (criteria, fieldsFromNeed), protocol.ts |
| B · Groq qualify | `modules/scoping/api/scoping.ts` (mode qualify), `groqTransport.ts` |
| C · affichage | `NeedSheet.tsx` (section « Critères de recherche »), 01b `QualifiedNeed.tsx` |
| D · vocal | `modules/scoping/api/voix.ts`, `vite.config.ts`, `components/voice/recorder.ts`, `CadrageVocal.tsx` |

## 4. Tests
- Écrit : démo migration (plan-5) inchangée jusqu'au `final`, puis critères ; 2 autres domaines ;
  fiche de poste collée (plusieurs champs extraits d'un coup, aucune question redondante).
- Vocal : WAV SAPI (Hortense/Paul) injectés en Chromium headless
  (`--use-file-for-fake-audio-capture`), multi-tours, silence, écho, question hors script, Groq coupé.
- Le fondateur vérifie au vrai micro dans Chrome/Edge (le panneau Claude refuse le micro).
