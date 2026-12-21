# Rapport de qualité et de sécurité — GestionSTOCK (PGStock)

**Date :** 19/12/2026
**Périmètre :** frontend React/Vite (`http://localhost:5173/`), backend Django (`http://localhost:8000/`), code du dépôt (branche `main`, base de commit `cdabd95`).
**Version :** rapport mis à jour après corrections (version 2). La version 1, établie avant corrections, est remplacée.

---

## 1. Synthèse

| Domaine | Avant corrections | Après corrections |
|---|---|---|
| Tests backend (Django) | 104 / 104 | **116 / 116** (tests de sécurité et d'authentification par cookies ajoutés) |
| Tests frontend (Vitest) | 85 / 85 | **88 / 88** |
| TypeScript (`tsc -b`) | OK | OK |
| ESLint | OK | OK |
| `manage.py check` | OK | OK |
| `check --deploy` (valeurs de production) | 7 avertissements | **1 avertissement** (voir 4.1) |
| Configuration par défaut | `DEBUG=True`, CORS ouvert, clé en dur | `DEBUG=False`, secrets depuis l'environnement |
| Authentification | JWT 24 h, sans rotation, Basic Auth active, login non limité, jetons dans `localStorage` | JWT 15 min, rotation + liste noire, Basic Auth retirée, login limité, jetons en cookies httpOnly avec protection CSRF |
| Accessibilité (formulaires) | `autocomplete` manquant | Ajouté sur tous les champs mot de passe, identifiant et email |
| Scan DAST HawkScan (`localhost:5173`) | Non réalisé | Scan initial : 0 High, **7 Medium**, 16 Low. Après correctifs (rescan) : **0 High, 0 Medium**, 9 Low résiduels (section 6) |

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

`StockMovementsPage.tsx` est passé de 1 157 à 601 lignes : l'onglet « Mouvements » (formulaire, mutation, points de vente) est extrait dans `stock-movements/MovementFormTab.tsx`, en plus de `StockStatusTab.tsx` et `helpers.tsx`. Le découpage n'est pas terminé pour autant : l'onglet « Historique » reste dans la page. Le backend a déjà été découpé : `models.py` (1 520 lignes) et `api.py` (1 266 lignes) sont remplacés par les paquets `inventory/models/` et `inventory/views/`, non encore commités. C'est un signal de dette technique, pas un défaut fonctionnel. Le découpage restant doit se faire par étapes, couvert par les tests existants.

### 4.4 Dépendances npm

`npm audit` s'exécute désormais : **0 vulnérabilité** (10 modérées au départ). `typescript-eslint` est passé à 8.76.0 (sans rupture). Pour `vite-plugin-pwa`, la version 2.x a été testée mais écartée : elle exige Node ≥ 20.19 et tire toujours la même `glob` vulnérable. La vulnérabilité est corrigée par une directive `overrides` qui force `glob` vers `^14.0.9` (dépendance transitive de build, via `workbox-build`). Le build et le service worker ont été vérifiés. `glob` 14 exige Node 18, 20 ou ≥ 22.

### 4.5 Couverture de code

Non mesurée. `@vitest/coverage-v8` et `.coveragerc` sont présents ; un seuil minimal reste à fixer après mesure.

### 4.6 Dépôt git

`frontend/package.json` (clé `allowScripts`) et `frontend/package-lock.json` ont des modifications non commitées, que je n'ai pas touchées. Les modifications de ce rapport et du code ne sont pas commitées.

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

Les 7 constats Medium sont corrigés. Il reste deux familles Low, documentées ici sans être marquées comme acceptées dans la plateforme (ce choix appartient à un responsable) :

1. **Adresse email exposée** (2 chemins) : `/api/v1/users/me/` renvoie l'email du compte connecté, c'est son propre profil. `/api/v1/users/` ne renvoie plus que ce compte pour un non-administrateur. Un profil affichant son email est un usage normal.
2. **En-tête `Server` avec la version** (7 chemins) : le serveur de développement Python (`runserver`) annonce sa version. C'est un réglage de déploiement : en production, le serveur WSGI ou le reverse proxy doit masquer cet en-tête.

**Points d'attention liés au scan :**
- Le `testPath` de l'authentification a dû être réglé sur `type: HEADER` avec `success: '.*200.*'` (exemple officiel) : la correspondance sur le corps ne fonctionnait pas.
- Le mot de passe du compte `hawkscan` est régénéré à chaque scan et transmis par variable d'environnement ; il n'est écrit dans aucun fichier.

**Fichiers ajoutés :** `stackhawk.yml` (à la racine, aucun secret en clair).
