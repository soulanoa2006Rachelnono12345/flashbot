# ⚡ FLASHBOT

Veille d'actualité personnelle et générateur d'accroches pour vidéos (TikTok / Instagram).
Trois onglets :

- **NEWS** : l'actualité des dernières 24 h, en 4 catégories : 🚨 Faits divers · 📈 Finances (avec les marchés en direct) · 🇫🇷 Politique française · 🌍 Politique internationale.
- **HOOK** : 5 accroches (choc, curiosité, controverse, chiffre, urgence) pour l'article de votre choix.
- **CRÉATION** : ajoutez vos rushs vidéo (+ une musique), écrivez une consigne de montage, appuyez sur **GENERATE** : la vidéo 9:16 est montée directement sur le téléphone.

Application web mobile-first, installable sur l'écran d'accueil de l'iPhone (PWA), privée (mot de passe). **Gratuite** : aucune clé payante n'est nécessaire.

---

## 1. Architecture

```
GitHub Actions (toutes les 15 min) ─► /api/cron ─┐
Vercel Cron (1×/jour, secours)     ─► /api/cron ─┤
App ouverte et fil > 15 min        ─► /api/refresh ┤
                                                   ▼
             ┌──────────────── Pipeline (serveur Next.js) ────────────────┐
             │ 1. Marchés : Yahoo Finance (21 indices/actions/matières)   │
             │    + CoinGecko (6 cryptos)                                 │
             │ 2. ~36 flux RSS → articles des dernières 24 h              │
             │ 3. Exclusions (Israël/Gaza/Palestine, sport, people…)      │
             │ 4. Regroupement : un sujet = tous les médias qui en parlent│
             │ 5. Classement dans les 4 catégories, contrôle qualité      │
             │    (≥ 2 médias, ou source majeure très récente)            │
             │ 6. Pas de répétition d'un jour à l'autre sans fait nouveau │
             └──────────────────────────┬─────────────────────────────────┘
                                        ▼
                            PostgreSQL (Supabase)
                                        ▼
                Interface PWA : NEWS · HOOK · CRÉATION (+ favoris, recherche, statut)
```

| Brique | Choix |
|---|---|
| Site + API | **Next.js 16** (App Router) sur **Vercel** (gratuit) |
| Base de données | **PostgreSQL** via **Supabase** (gratuit). RLS activé sans règle : seul le serveur FLASHBOT lit les données |
| Automatisation | **GitHub Actions** toutes les 15 min (gratuit pour un dépôt public) + cron Vercel quotidien + actualisation à l'ouverture |
| Accès privé | mot de passe unique + session signée (cookie httpOnly) |
| Accroches | moteur de modèles gratuit (5 angles). Claude seulement si `ANTHROPIC_API_KEY` est renseignée (optionnel) |

### Règles de fiabilité

- **Rien n'est inventé** : chaque sujet vient d'articles réellement collectés, et chaque lien pointe vers l'article original.
- Chaque sujet affiche son heure de publication, sa dernière mise à jour, sa fraîcheur (*Nouveau / Récent / Aujourd'hui / Plus ancien*) et son statut : **✓ N médias** (recoupé) ou **◐ Source unique** (en développement).
- Les sujets « ⚡ À la une maintenant » : moins de 3 h et repris massivement ou par plusieurs médias avec un vocabulaire d'urgence.
- Les cours de bourse sont affichés avec leur heure ; une région est marquée « marché fermé » quand ses cours ont plus de 25 min (aucun faux « temps réel »). Les cours Yahoo peuvent avoir quelques minutes de retard.
- Les accroches n'utilisent que des chiffres présents dans le titre ou dans les cours réellement collectés.

### Sources

**Actualités** (`src/lib/sources.ts`, une ligne = une source) : Google News FR (à la une, faits divers, justice, économie, marchés, crypto, acteurs clés, politique, monde), AFP et Reuters (via Google News), Franceinfo (une, faits divers, politique, monde), Le Monde (une, politique, international), Le Figaro (une, politique), BFMTV, BFM Business, 20 Minutes, Les Échos, France 24, BBC (monde, business), The Guardian, Financial Times, CoinDesk, Cointelegraph FR.

**Marchés** : Yahoo Finance (CAC 40, Euro Stoxx 50, DAX, S&P 500, Nasdaq, Dow Jones, Nikkei, Hang Seng, Nvidia, Tesla, Apple, Microsoft, Alphabet, Amazon, Meta, LVMH, TotalEnergies, Airbus, Brent, or, EUR/USD) et CoinGecko (Bitcoin, Ethereum, Solana, XRP, BNB, Dogecoin). Aucune clé nécessaire.

Les sources en panne sont listées sur la page **Statut** (point coloré en haut à droite), sans bloquer les autres.

---

## 2. Installation

### A — Base de données Supabase
1. **supabase.com** → *New project*. Notez le mot de passe de la base.
2. *Connect* → **Transaction pooler** (port **6543**) → copiez l'URL et remplacez `[YOUR-PASSWORD]`.
3. Les tables se créent et se mettent à jour automatiquement à la première collecte (`db/schema.sql` pour référence).

### B — Déploiement Vercel
1. **vercel.com** → *Add New → Project* → importez le dépôt.
2. *Environment Variables* :

| Variable | Valeur |
|---|---|
| `DATABASE_URL` | l'URL du pooler Supabase |
| `APP_PASSWORD` | votre mot de passe FLASHBOT |
| `AUTH_SECRET` | 48+ caractères aléatoires |
| `CRON_SECRET` | autre chaîne aléatoire |
| `ANTHROPIC_API_KEY` | *optionnel, payant* : accroches rédigées par Claude et « Préparer ma vidéo » |

3. *Deploy*.

### C — Actualisation toutes les 15 minutes
Dans le dépôt GitHub : *Settings → Secrets and variables → Actions → New repository secret* :
- `FLASHBOT_URL` = `https://votre-projet.vercel.app` (sans `/` final)
- `CRON_SECRET` = la même valeur que sur Vercel

Test : onglet *Actions → FLASHBOT refresh → Run workflow*.
Sans ces deux secrets, le fil se met quand même à jour une fois par jour (cron Vercel) et à chaque ouverture de l'app si les données ont plus de 15 minutes.

### D — Sur l'iPhone
Safari → l'URL Vercel → *Partager* → **Sur l'écran d'accueil**.

---

## 3. Utilisation

- **NEWS** : 4 onglets de catégories (avec compteur et point rouge si urgent), jusqu'à 8 sujets chacun, bloc marchés dans *Finances*. Fiche détaillée : chronologie, sources, cours liés, bouton **⚡ Hooks**.
- **HOOK** : depuis une actu (bouton ⚡ Hooks), ou en choisissant dans vos ⭐ favoris ou les actus du jour. 5 accroches d'angles différents, bouton copier sur chacune, **Régénérer les 5**, **Copier les 5**.
- ⭐ Favoris (conservés même après nettoyage), 🔍 Recherche, Statut (dernière collecte, sources en erreur).
- Conservation : articles bruts 14 jours, cours 3 jours, collectes 10 jours (sauf celles liées à un favori).

- **CRÉATION** : bouton **+** (vidéos de la pellicule, et un fichier audio pour la musique), champ « Consigne de montage », plan de montage affiché avant rendu (ce qui est compris ✓, ce qui ne l'est pas ?), bouton jaune **GENERATE**, puis « Enregistrer » (menu de partage iPhone → Photos, TikTok, Instagram) ou « Télécharger ». Accessible aussi depuis une actu (🎬 Créer la vidéo) ou une accroche (🎬 Monter), qui est alors pré-remplie.
  - Consignes comprises : passages à garder (« rush 2 de 0:03 à 0:10 », « coupe les 2 premières secondes »), ordre, rushs retirés, durée visée, rythme dynamique, vitesse (accéléré/ralenti), accroche, sous-titres (texte écrit), texte de fin, fondus, zoom lent, filtres (noir et blanc, vintage, couleurs vives, teinte chaude/froide), musique douce/forte, son d'origine coupé, barre de progression, format carré ou horizontal.
  - Le montage se fait dans le navigateur (canvas + MediaRecorder), en temps réel : les rushs ne quittent jamais le téléphone et rien n'est payant. Pas de transcription automatique de la voix.
  - Code : `src/lib/edit-plan.ts` (lecture des consignes), `src/lib/render-video.ts` (rendu), `src/components/create-studio.tsx` (interface).

---

## 4. Développement

```bash
npm install
cp .env.example .env.local   # puis remplir
npm run dev                  # http://localhost:3000
```

- Ajouter une source : une ligne dans `NEWS_SOURCES` (`src/lib/sources.ts`).
- Mots-clés des catégories / exclusions : `CATEGORY_RULES`, `EXCLUDED_TOPICS`, `OFF_TOPIC` (même fichier).
- Test hors ligne : `npm run build && npm run start:mock` (flux et cours simulés, voir `tests/mock-fetch.mjs`).
- Diagnostic sur les vraies sources : pousser sur la branche `diag-run` → rapport dans la branche `diag-report`.

```
src/
  app/(app)/news|hook|create|saved|search|status   pages
  app/api/…                                 cron, refresh, hooks, favorites, search, status, health, auth
  lib/collect/                              RSS, regroupement, classement, marchés
  lib/hooks-local.ts                        accroches gratuites (5 angles)
  lib/pipeline.ts                           orchestration d'une actualisation
  proxy.ts                                  protection de toutes les pages / API
```
