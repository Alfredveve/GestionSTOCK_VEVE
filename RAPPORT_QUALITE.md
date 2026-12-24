# Rapport de qualité et de sécurité — GestionSTOCK (PGStock)

**Date :** 19/12/2026 (rapport initial), vérification complémentaire du 22/12/2026 (section 7)
**Périmètre :** frontend React/Vite (`http://localhost:5173/`), backend Django (`http://localhost:8000/`), code du dépôt (branche `qualite-securite-stock`, commit `da0147a`).
**Version :** version 4. La version 2 établissait les corrections du 19/12. La version 3 ajoutait la vérification du 22/12 (section 7). La version 4 ajoute les scans HawkScan du 22/12 et le correctif CSP qui en découle.

---

## 1. Synthèse

| Domaine | Avant corrections | Après corrections |
|---|---|---|
| Tests backend (Django) | 104 / 104 | **116 / 116** (tests de sécurité et d'authentification par cookies ajoutés) |
| Tests frontend (Vitest) | 85 / 85 | **88 / 88** |
| TypeScript (`tsc -b`) | OK | OK |
| ESLint | OK | OK (non revérifié le 22/12 : voir section 7) |
| `manage.py check` | OK | OK |
| `check --deploy` (valeurs de production) | 7 avertissements | **1 avertissement** (voir 4.1) |
| Configuration par défaut | `DEBUG=True`, CORS ouvert, clé en dur | `DEBUG=False`, secrets depuis l'environnement |
| Authentification | JWT 24 h, sans rotation, Basic Auth active, login non limité, jetons dans `localStorage` | JWT 15 min, rotation + liste noire, Basic Auth retirée, login limité, jetons en cookies httpOnly avec protection CSRF |
| Accessibilité (formulaires) | `autocomplete` manquant | Ajouté sur tous les champs mot de passe, identifiant et email |
| Scan DAST HawkScan (`localhost:5173`) | Non réalisé | Scan initial : 0 High, **7 Medium**, 16 Low. Après correctifs (rescan) : **0 High, 0 Medium**, 9 Low résiduels (section 6). Rescan du 22/12 : **0 High, 0 Medium**, 9 Low (section 7) |

**Conclusion :** les anomalies de sécurité identifiées dans la configuration et l'authentification sont corrigées, et les tests le vérifient. Restent un découpage par étapes des fichiers volumineux et un audit de dépendances npm impossible depuis cet environnement (section 4).

---

## 2. Corrections apportées

### 2.1 Sécurité — configuration Django (`PGStock/PGStock/settings.py`)

| Anomalie | Correction |
|---|---|
| `DEBUG=True` par défaut | `DEBUG=False` par défaut ; le développement s'active avec `DEBUG=True` dans `.env` |
| `SECRET_KEY` par défaut en dur | Lue depuis l'environnement ; en production, absence de clé = démarrage refusé (`ImproperlyConfigured`) |
| `ALLOWED_HOSTS = []` | Lu depuis l'environnement, défaut `localhost,127.0.0.1,[::1]` |
| `CORS_ALLOW_ALL_ORIGINS = True` (rendait la liste d'origines inopérante) | `False` ; liste d'origines configurable (`CORS_ALLOWED_ORIGINS`) |
| Cookies et HTTPS non sécurisés hors dev | En production (`DEBUG=False`) : redirection SSL, cookies de session et CSRF sécurisés, HSTS 1 an avec sous-domaines |
| `SECURE_BROWSER_XSS_FILTER` (obsolète) | Retiré |
| `BasicAuthentication` active (identifiant et mot de passe envoyés à chaque requête) | Retirée |

### 2.2 Sécurité — authentification JWT

| Anomalie | Correction |
|---|---|
| Jeton d'accès valable 24 h | 15 min (configurable : `JWT_ACCESS_MINUTES`) |
| Refresh token non renouvelé, ancien valide indéfiniment | Rotation activée et ancien token invalidé (`token_blacklist`, migration appliquée) |
| Endpoint de connexion (`/api/v1/auth/token/`) sans limitation | Limité à 10 requêtes/minute par IP (scope `login`, configurable) |

### 2.3 Sécurité — secrets et configuration

- `PGStock/.env.example` : l'email réel et la clé Django de l'exemple sont remplacés par des valeurs de substitution, avec la commande de génération de clé.
- `PGStock/.env` local créé (ignoré par git) avec `DEBUG=True` et une clé générée, pour que le développement local fonctionne sans changement.

### 2.4 Qualité

- `requirements.txt` : toutes les dépendances sont épinglées sur les versions installées et testées (`djangorestframework==3.18.3`, `django-cors-headers==4.9.0`, `djangorestframework-simplejwt==5.5.1`, `django-filter==26.2`, `reportlab==5.1.3`).
- Test `PaymentServiceTest` : la trace d'erreur attendue n'est plus affichée pendant les tests.
- Frontend : client API qui enregistre le nouveau refresh token après rotation (sans cela, la session se coupait au bout de 15 min).
- Accessibilité et gestionnaires de mots de passe : `autoComplete` sur les champs de connexion, d'inscription et de réinitialisation.

### 2.5 Contrôle d'accès et en-têtes de sécurité (constats du scan HawkScan)

| Constat | Correction |
|---|---|
| **Liste de tous les comptes (emails, statuts) accessible à tout utilisateur connecté** (`/api/v1/users/`) | `UserViewSet.get_queryset` : administrateurs (staff/superuser) voient tous les comptes ; un utilisateur simple ne voit que le sien |
| Pas de Content-Security-Policy (API) | Middleware `core.middleware.SecurityHeadersMiddleware` : CSP `default-src 'none'; frame-ancestors 'none'` sur les réponses de l'API |
| Pas d'anti-clickjacking, de CSP ni de `X-Content-Type-Options` sur le frontend | En-têtes `X-Frame-Options: DENY`, CSP, `nosniff`, `Referrer-Policy` dans `vite.config.ts` (serveur de développement et prévisualisation) |

### 2.6 Tests de non-régression ajoutés (`PGStock/inventory/tests_auth.py`)

- `test_login_is_throttled_against_brute_force` : la 3e tentative est refusée (429).
- `test_refresh_token_is_rotated_and_old_one_rejected` : un refresh token rejoué est refusé après rotation.
- `test_basic_auth_is_not_accepted` : l'authentification Basic est refusée (401).
- `test_regular_user_cannot_list_other_accounts` et `test_admin_still_lists_all_accounts` : contrôle d'accès sur la liste des comptes.
- `test_api_responses_carry_security_headers` : présence de la CSP sur l'API.

---

## 3. Vérifications

- **Backend :** `manage.py test` → 116 tests OK. `manage.py check` → aucun problème.
- **Déploiement :** `manage.py check --deploy` avec `DEBUG=False`, une clé longue, `ALLOWED_HOSTS` et CORS de production → 1 avertissement (W021, voir 4.1).
- **Frontend :** `tsc -b` OK, ESLint OK, `vitest run` → 88 tests OK.
- **Serveur :** le backend Django, arrêté pendant les manipulations, a été relancé sur le port 8000 ; il répond 401 sans jeton, comportement attendu.

---

## 4. Points restants décidés

### 4.1 Avertissement W021 (preload HSTS)

Laissé désactivé volontairement : l'inscription d'un domaine à la liste de préchargement des navigateurs est difficile à annuler. À activer (`SECURE_HSTS_PRELOAD`) seulement après avoir vérifié que tous les sous-domaines sont en HTTPS.

### 4.2 Jetons JWT — stockage (résolu)

Les jetons ne sont plus stockés dans `localStorage`. Ils sont désormais en cookies `httpOnly` (`PGStock/inventory/jwt_cookies.py`) : `access_token` sur tout le site, `refresh_token` limité à `/api/v1/auth/`. Le JavaScript ne peut plus les lire, ce qui écarte le vol de jeton par XSS. Une protection CSRF est en place : les requêtes qui modifient des données avec cookie doivent présenter le jeton `X-CSRFToken`, et des tests le vérifient (changement de mot de passe, rafraîchissement, déconnexion). Le frontend envoie les cookies avec `withCredentials` (`frontend/src/services/api.ts`). Le seul usage restant de `localStorage` concerne le thème de l'interface.

### 4.3 Taille des fichiers

`StockMovementsPage.tsx` (`frontend/src/pages/inventory/`) était de 1 157 lignes ; le 22/12 il en fait 257. L'onglet « Mouvements » est extrait dans `stock-movements/MovementFormTab.tsx`, en plus de `StockStatusTab.tsx` et `helpers.tsx`. Le backend est découpé en paquets `inventory/models/` et `inventory/views/`, désormais commités. Les plus gros fichiers restants (mesurés le 22/12) sont `frontend/src/pages/sales/QuotesPage.tsx` (840 lignes), `frontend/src/pages/purchases/PurchasesPage.tsx` (812) et `PGStock/inventory/serializers.py` (671). C'est un signal de dette technique, pas un défaut fonctionnel ; le découpage restant doit se faire par étapes, couvert par les tests existants.

### 4.4 Dépendances npm

`npm audit` s'exécute désormais : **0 vulnérabilité** (10 modérées au départ). `typescript-eslint` est passé à 8.76.0 (sans rupture). Pour `vite-plugin-pwa`, la version 2.x a été testée mais écartée : elle exige Node ≥ 20.19 et tire toujours la même `glob` vulnérable. La vulnérabilité est corrigée par une directive `overrides` qui force `glob` vers `^14.0.9` (dépendance transitive de build, via `workbox-build`). Le build et le service worker ont été vérifiés. `glob` 14 exige Node 18, 20 ou ≥ 22.

### 4.5 Couverture de code

Non mesurée. `@vitest/coverage-v8` et `.coveragerc` sont présents ; un seuil minimal reste à fixer après mesure.

### 4.6 Dépôt git

Au 24/12, les modifications de sécurité et de qualité sont commitées sur `qualite-securite-stock` (derniers commits `57018b9`, `1aefc50`, `939f411`, `0801e5b`). Le dépôt ne contient plus de modification suivie non commitée ; restent non suivis `.agents/`, `.claude/skills/` et `skills-lock.json`, hors application.

---

## 5. Compte de scan et application StackHawk

- Application créée sur StackHawk : `GestionSTOCK_VEVE` (environnement `Development`).
- Compte de test local `hawkscan` (non administrateur) dans la base de développement. Son mot de passe est généré à chaque scan et transmis par variable d'environnement ; il n'est écrit dans aucun fichier.
- Fichier `stackhawk.yml` à la racine : authentification JWT (`auth/token/`, jeton extrait de `$.access`, en-tête `Authorization: Bearer`), `testPath` sur `/api/v1/users/me/`. Aucun secret en clair.

---

## 6. Résultat du scan HawkScan

Cible : `http://localhost:5173` (frontend, API via le proxy `/api`), authentification JWT en tant que `hawkscan`. Application StackHawk `GestionSTOCK_VEVE`, environnement `Development`.

| Scan | Constats | Détail |
|---|---|---|
| Scan complet initial (`b2c85ec6…`) | **0 High, 7 Medium, 16 Low** | Anti-clickjacking (Medium), CSP absente (Medium), `X-Content-Type-Options` absent (Low), version du serveur dans `Server` (Low), adresse email exposée (Low) |
| Rescan après correctifs (`c21f64dd…`) | **0 High, 0 Medium, 9 Low** | Voir ci-dessous |
| Scan du 22/12 (`b4c63ec4…`) | 0 High, **3 Medium**, 9 Low | `style-src unsafe-inline` (Medium) sur `/`, `robots.txt`, `sitemap.xml` |
| Rescan du 22/12 après correctif des styles (`73755253…`) | 0 High, **3 Medium**, 9 Low | `style-src` corrigé ; `script-src unsafe-eval` (Medium) apparaît sur les mêmes chemins |
| Rescan du 22/12 après retrait d'`unsafe-eval` (`c4fdd002…`) | **0 High, 0 Medium, 9 Low** | Mêmes 9 Low qu'au 19/12 ; détail en section 7 |

Les 7 constats Medium sont corrigés. Il reste deux familles Low, documentées ici sans être marquées comme acceptées dans la plateforme (ce choix appartient à un responsable) :

1. **Adresse email exposée** (2 chemins) : `/api/v1/users/me/` renvoie l'email du compte connecté, c'est son propre profil. `/api/v1/users/` ne renvoie plus que ce compte pour un non-administrateur. Un profil affichant son email est un usage normal.
2. **En-tête `Server` avec la version** (7 chemins) : le serveur de développement Python (`runserver`) annonce sa version. C'est un réglage de déploiement : en production, le serveur WSGI ou le reverse proxy doit masquer cet en-tête.

**Points d'attention liés au scan :**
- Le `testPath` de l'authentification a dû être réglé sur `type: HEADER` avec `success: '.*200.*'` (exemple officiel) : la correspondance sur le corps ne fonctionnait pas.
- Le mot de passe du compte `hawkscan` est régénéré à chaque scan et transmis par variable d'environnement ; il n'est écrit dans aucun fichier.

**Fichiers ajoutés :** `stackhawk.yml` (à la racine, aucun secret en clair).

---

## 7. Vérification du 22/12/2026

Commit vérifié : `da0147a`, branche `qualite-securite-stock`.

| Vérification | Résultat |
|---|---|
| `manage.py check` | Aucun problème |
| `manage.py test` | **116 / 116 OK** |
| `tsc -b` | Aucune erreur |
| `vitest run` | **88 / 88 OK** (22 fichiers) |
| ESLint (`npx eslint .`) | **0 problème** (relancé le 24/12) |
| `vite build` | **OK** (relancé le 24/12, PWA générée) |

**Complément du 24/12/2026 :**
- `manage.py test` a d'abord échoué (90 erreurs) : `whitenoise` absent de l'environnement virtuel. Après `pip install -r requirements.txt` (qui ajoute `whitenoise` et `gunicorn`), la suite passe : **116 / 116 OK**.
- `vitest run` : un échec isolé au premier passage, non reproduit sur trois relances (88 / 88 OK à chaque fois). Probablement un délai de test sous charge (ESLint tournait en parallèle). À surveiller.

**Test de fumée navigateur (sans authentification) :**
- Backend `http://127.0.0.1:8000` : répond `401` sans jeton sur `/api/v1/users/me/`, comportement attendu.
- Frontend `http://localhost:5173` : la page de connexion « GestionStock » s'affiche, sans erreur de rendu. Les trois erreurs console (`401` sur `/users/me/` et `/auth/token/refresh/`) sont celles attendues sans session.
- Le formulaire arrive pré-rempli (identifiant et mot de passe `veve`). Aucune valeur de ce type n'est codée en dur dans `frontend/src` ; l'origine la plus probable est l'auto-remplissage du navigateur de test. À confirmer.
- La connexion et les écrans métier n'ont **pas** été testés : aucun identifiant de test n'était disponible. Le mot de passe du compte `hawkscan` est généré à chaque scan et n'est écrit nulle part.

**Serveurs :** le backend Django a été lancé sur le port 8000 pour ce test. Le port 5173 était déjà occupé par un serveur Vite du même projet, démarré avant la session ; il a été réutilisé et non arrêté.

### 7.1 Scans HawkScan du 22/12

Cible `http://localhost:5173`, authentification JWT en tant que `hawkscan`, commit `da0147a` (les correctifs CSP ci-dessous sont commités depuis `1aefc50`).

| Étape | Scan | High | Medium | Low | Constat Medium |
|---|---|---|---|---|---|
| Scan complet | `b4c63ec4…` | 0 | 3 | 9 | `style-src unsafe-inline` |
| Rescan après correctif des styles | `73755253…` | 0 | 3 | 9 | `script-src unsafe-eval` |
| Rescan après retrait d'`unsafe-eval` | `c4fdd002…` | **0** | **0** | 9 | — |

Les 9 Low sont ceux de la section 6 : en-tête `Server` avec la version (7 chemins) et adresse email sur `/api/v1/users/me/` et `/api/v1/users/` (2 chemins). Ils restent documentés et non acceptés dans la plateforme.

Limite de couverture : le spider n'a trouvé qu'une quinzaine d'URL, dont peu d'API. Sans spec OpenAPI branché dans `stackhawk.yml`, les routes authentifiées de l'API ne sont pas couvertes. Un résultat propre ne vaut donc pas « API sécurisée ».

### 7.2 Correctif CSP (`frontend/vite.config.ts`)

- **`style-src`** : `'unsafe-inline'` retiré.
  - En développement, Vite applique un nonce (`'nonce-…'`) généré au démarrage du serveur : valeur par processus, pas par requête.
  - Sonner (toasts) injecte deux blocs de style sans nonce. Ils sont autorisés par leur hash `sha256`, relevés dans la console du navigateur. Ces hashes doivent être mis à jour si Sonner change.
  - Framer Motion applique ses règles par CSSOM (`insertRule`), que la CSP ne bloque pas : aucune exception n'est nécessaire.
- **`script-src`** : `'unsafe-eval'` retiré, en développement comme en prévisualisation.
- Le nonce n'est injecté que par le serveur de développement. Le build de production n'en contient aucun.

**Vérifications :**
- Page de connexion sans violation de politique, en développement (port 5173) et en prévisualisation d'un build de production (port 4173).
- `tsc -b` OK après les deux changements. Vitest 88 / 88 OK après le correctif des styles.

**Limites :**
- Les pages authentifiées (tableaux de bord, ventes, achats) n'ont pas été testées dans le navigateur : aucun identifiant de test n'était disponible. Une dépendance qui utilise `eval` sur ces pages ne serait pas détectée.
- Le `Worker` bloqué par `@vite/client` (`worker-src 'self'`) est un problème de développement qui existait avant ces correctifs. Il se déclenche au redémarrage du serveur de développement. Non corrigé.
- ESLint relancé le 24/12 : aucun problème.

**Rapport :** version 4. Les scans HawkScan du 22/12 sont ajoutés aux sections 1, 6 et 7. Les autres chiffres des sections 1 à 5 n'ont pas changé.
