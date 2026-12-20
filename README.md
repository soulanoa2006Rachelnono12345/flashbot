# ⚡ FLASHBOT

Assistant personnel de veille médiatique et de création de contenu (TikTok / Instagram).
Chaque matin : **10 actualités** à exploiter, **5 tendances**, **5 accroches**, et un bouton
« Préparer ma vidéo » qui transforme une actu en script.

Application web mobile-first, installable sur l'écran d'accueil de l'iPhone (PWA), privée (mot de passe).

---

## 1. Architecture

```
GitHub Actions (5×/jour) ──► /api/cron ─┐
Bouton « Actualiser »   ──► /api/refresh ┤
                                         ▼
                         ┌────────── Pipeline (Next.js, serveur) ──────────┐
                         │ 1. Collecte RSS (22 sources)   + signaux tendances│
                         │ 2. Nettoyage, dédoublonnage, regroupement        │
                         │ 3. Score « intérêt créateur »                     │
                         │ 4. Claude : sélection, faits/déclarations/analyse│
                         │    tendances (+ recherche web), hooks             │
                         │ 5. Vérif. des liens : seules les URLs réellement │
                         │    collectées ou vues par l'IA sont gardées       │
                         └───────────────────────┬──────────────────────────┘
                                                 ▼
                                     PostgreSQL (Supabase)
                                                 ▼
                         Interface PWA : NEWS · TREND · HOOK (+ favoris, recherche, historique, statut)
```

| Brique | Choix | Pourquoi |
|---|---|---|
| Site + API | **Next.js 16** (App Router), hébergé sur **Vercel** | un seul projet front + back, déploiement gratuit |
| Base de données | **PostgreSQL** via **Supabase** (offre gratuite) | vos données vous appartiennent, export possible à tout moment |
| IA | **Claude** (API Anthropic), sorties structurées validées par Zod | résumés, sélection éditoriale, tendances, hooks, scripts |
| Automatisation | **GitHub Actions** (gratuit) | plusieurs collectes par jour (Vercel gratuit = 1/jour seulement) |
| Accès privé | mot de passe unique + session signée (cookie httpOnly, 30 jours) | simple pour un usage personnel, anti-force brute intégré |

> Choix vs. le cahier des charges : Supabase sert de base Postgres, mais l'authentification
> est faite par l'application (un seul utilisateur → un mot de passe suffit, pas de
> gestion de comptes). L'API publique de Supabase est entièrement bloquée (RLS activé sans
> règle) : seules les fonctions serveur de FLASHBOT accèdent aux données.

### Ce qui garantit la fiabilité

- Les **liens sources** viennent toujours des flux collectés, **jamais de l'IA**.
- Pour les tendances, tout lien proposé par l'IA qui n'a pas été réellement vu (signal ou résultat de recherche) est **supprimé** ; une tendance sans preuve traçable est marquée « fraîcheur non vérifiable ».
- Chaque actu sépare **faits rapportés**, **déclarations attribuées** et **analyse**, avec un statut *confirmé / en développement / non confirmé*.
- Sans clé IA, FLASHBOT reste utile : vraies actus classées par couverture médiatique, signalées « sans analyse IA ». Rien n'est inventé.

### Sources

**Actualités** (fichier `src/lib/sources.ts`, une ligne = une source) : Google News FR (une, France, monde, éco, tech), Reuters, AFP et CNN (via Google News, pas de flux public gratuit), Franceinfo, Le Monde, Les Échos, BFM Business, BFMTV, Le Figaro, France 24, 20 Minutes, Numerama, BBC (monde, business), The Guardian, Financial Times (titres), The Verge.

**Tendances** : Google Trends France (recherches du jour), Wikipédia FR (pages les plus vues), Reddit r/france et r/TikTokCringe, YouTube tendances FR (clé optionnelle), recherche web Claude (articles récents sur les tendances TikTok/Instagram).

**Ce qui n'existe pas** : TikTok et Instagram n'offrent **aucune API publique** des sons/hashtags tendance (l'API Research de TikTok est réservée aux chercheurs universitaires ; le Creative Center n'a pas d'API). FLASHBOT ne prétend donc jamais avoir leurs statistiques internes et propose des liens directs vers le Creative Center pour vérifier. X (Twitter) : API payante (≈ 200 $/mois), non intégrée.

---

## 2. Installation (≈ 20 minutes)

### Étape A — Base de données Supabase
1. Créez un compte sur **supabase.com** → *New project* (région Paris `eu-west-3`). Notez le mot de passe de la base.
2. *Project Settings → Database → Connection string* → onglet **Transaction pooler** (port **6543**). Copiez l'URL et remplacez `[YOUR-PASSWORD]`.
3. Créez les tables : *SQL Editor → New query*, collez le contenu de `db/schema.sql`, *Run*.
   (ou en local : `DATABASE_URL=... npm run db:migrate`)

### Étape B — Clé Claude (Anthropic)
1. **console.anthropic.com** → créez un compte → *Settings → Billing* : ajoutez un moyen de paiement / des crédits.
2. *Settings → Limits* : fixez une **limite de dépense mensuelle** (ex. 60 $) pour être tranquille.
3. *API Keys → Create Key* → copiez la clé `sk-ant-...` (affichée une seule fois).

### Étape C — Déploiement Vercel
1. Mettez ce dossier dans un dépôt GitHub **privé**.
2. **vercel.com** → *Add New → Project* → importez le dépôt (framework détecté : Next.js).
3. *Environment Variables* — ajoutez :

| Variable | Valeur |
|---|---|
| `DATABASE_URL` | l'URL du pooler Supabase (étape A) |
| `APP_PASSWORD` | votre mot de passe FLASHBOT (long !) |
| `AUTH_SECRET` | 48+ caractères aléatoires (`openssl rand -base64 48`, ou un générateur de mots de passe) |
| `CRON_SECRET` | autre chaîne aléatoire (`openssl rand -hex 32`) |
| `ANTHROPIC_API_KEY` | la clé de l'étape B |
| `YOUTUBE_API_KEY` | *optionnel* — Google Cloud Console → activer « YouTube Data API v3 » → Identifiants → Clé API (gratuit) |
| `ANTHROPIC_MODEL` | *optionnel* — défaut `claude-opus-5-5` ; `claude-sonnet-5-5` coûte environ 2× moins cher |
| `ENABLE_WEB_SEARCH` | *optionnel* — `false` pour désactiver la recherche web des tendances |

4. *Deploy*. Vérifiez dans *Settings → Functions* que la durée max autorise **300 s** (Fluid Compute, activé par défaut).

### Étape D — Actualisations automatiques
Dans le dépôt GitHub : *Settings → Secrets and variables → Actions → New repository secret* :
- `FLASHBOT_URL` = `https://votre-projet.vercel.app` (sans `/` final)
- `CRON_SECRET` = la même valeur que sur Vercel

Le fichier `.github/workflows/refresh.yml` lance alors :
- **≈ 6h15 et 17h15** (heure de Paris) : collecte complète (actus + tendances + hooks)
- **≈ 10h15, 13h15, 20h15** : actualités seulement

Test immédiat : onglet *Actions → FLASHBOT refresh → Run workflow*.

### Étape E — Sur l'iPhone
1. Ouvrez l'URL Vercel dans **Safari**, connectez-vous.
2. Bouton *Partager* → **Sur l'écran d'accueil**. FLASHBOT s'ouvre ensuite en plein écran comme une app.
3. Première fois : touchez ⟳ en haut à droite pour lancer la première collecte (1 à 3 minutes).

---

## 3. Coûts estimés

| Poste | Coût |
|---|---|
| Vercel, Supabase, GitHub Actions | 0 € (offres gratuites suffisantes) |
| Claude Opus 5.5 (défaut) | **≈ 1,5 à 2 $ / jour** avec le planning ci-dessus (≈ 0,2-0,3 $ par passe « actus », ≈ 0,5-0,6 $ par passe complète avec recherche web), + quelques centimes par « Préparer ma vidéo » ou « Générer 5 hooks » |
| Claude Sonnet 5.5 (`ANTHROPIC_MODEL=claude-sonnet-5-5`) | environ la moitié |

Ce sont des estimations : le coût réel dépend du volume d'articles. Suivez-le dans la console Anthropic (*Usage*). Pour réduire : passer à Sonnet, retirer des lignes `cron` dans le workflow, ou `ENABLE_WEB_SEARCH=false`.

---

## 4. Utilisation

- **NEWS** : 10 sujets classés par intérêt créateur, filtres par catégorie, historique par jour (chips de dates), fiche détaillée (faits / déclarations / analyse / angle / potentiel / sources), bouton **Préparer ma vidéo** (angle, résumé, 3 points, question, conclusion, hook, script 45-60 s, points à vérifier — l'IA peut relire jusqu'à 2 articles sources).
- **TREND** : 5 tendances avec plateforme, pourquoi ça marche, format, adaptation, preuves cliquables, badge de fraîcheur ; signaux bruts et liens Creative Center en bas.
- **HOOK** : 5 accroches liées aux actus du jour, 5 tons au choix, copie en un clic, *Générer 5 nouveaux hooks* (évite de répéter les précédents).
- ⭐ **Favoris** (actus, tendances, hooks — conservés même après le nettoyage), 🔍 **Recherche** dans l'historique, **Statut** (point coloré en haut : dernière synchro, erreurs par source, déconnexion).
- Conservation : 90 jours d'éditions, 14 jours d'articles bruts.

---

## 5. Développement

```bash
npm install
cp .env.example .env.local   # puis remplir
npm run db:migrate
npm run dev                  # http://localhost:3000
```

- Ajouter une source : une ligne dans `NEWS_SOURCES` (`src/lib/sources.ts`).
- Ajouter un signal de tendance : une fonction dans `src/lib/collect/signals.ts` + une entrée dans `runTrends` (`src/lib/pipeline.ts`).
- Prompts IA : `src/lib/ai.ts`.
- Test hors-ligne : `npm run build && npm run start:mock` lance l'app avec des flux RSS et des réponses IA **simulés** (marqués `[TEST]`, voir `tests/mock-fetch.mjs`), utile pour travailler l'interface sans réseau ni coût.

```
src/
  app/(app)/news|trend|hook|saved|search|status   pages
  app/api/…                                       refresh, cron, hooks, prepare, favorites, search, auth
  lib/collect/                                    RSS, regroupement, signaux tendances
  lib/ai.ts                                       appels Claude (sorties structurées)
  lib/pipeline.ts                                 orchestration d'une actualisation
  proxy.ts                                        protection de toutes les pages / API
db/schema.sql                                     schéma PostgreSQL
```
