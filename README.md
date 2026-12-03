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

## Écrans

| Palier | Écran | Route |
|---|---|---|
| Alpha | 00 Campagnes (accueil) | `/campagnes` |
| Alpha | 01 Création de campagne (chat + portrait) | `/campagnes/:id/cadrage` |
| Alpha | 02 Avant le lancement | `/campagnes/:id/lancement` |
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

Référence visuelle : maquettes du dossier de passation design (non versionnées ici).

## Parcours de démo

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

```
src/
  data/            stores (campagnes, pipeline après la porte 1, session, préférences), seeds, types
  data/pipeline/   tranches : créneaux et entretiens, mises de côté, offres
  lib/             simulations (faux LLM, recherche, réponses), brouillons, dates, logique par zone
  components/      coque, barre latérale, chat, portrait, profil, parcours, composants par zone
  pages/           00 → 06 ; beta/, omega/, transverse/
  styles/          tokens.css (système de design) + une feuille par zone
docs/CONVENTIONS.md  règles de design et de code du projet
```

## Assistant de cadrage branché sur Groq

Le chat de création (01) appelle Groq via le serveur de dev Vite (`server/scoping.ts`, route
`POST /api/scoping`) : la clé reste dans `.env` et n’arrive jamais au navigateur.

```bash
cp .env.example .env   # puis renseigner GROQ_API_KEY (et GROQ_MODEL si besoin)
npm run dev
```

Le serveur renvoie en SSE les événements du protocole (`src/lib/scoping/protocol.ts`) :
`title` → `field.extracting` → `field.understood` → `text.delta` → `done | error`. Il ne garde que les
valeurs copiées **mot pour mot** du message (REC-212) : une valeur reformulée par le modèle est écartée.
Sans clé, ou si Groq ne répond pas, le chat repasse sur la simulation locale (`mockTransport`).
`#erreur` et les questions posées depuis l’écran 02 restent simulés. Les autres textes de l’assistant
(brouillons, lecture des réponses, comptes rendus, lettre d’offre) sont encore simulés.

## Règles produit respectées

Accent brique réservé à ce que produit l’assistant · statuts écrits en toutes lettres · saisie stockée
telle quelle (REC-212) · aucun filtre, tri ni statistique sur l’école · seuls les A Players (≥ 95 %)
sont visibles · formulations neutres (pas de genre déduit d’un prénom). Questions ouvertes signalées
en `TODO(Qn)` dans le code.
