# Plan d'achèvement et mise en production — GestionSTOCK (PGStock)

**Fenêtre :** 23/12/2026 → 24/12/2026
**Branche :** `qualite-securite-stock` (modifications non committées, à relire puis committer)

---

## 1. État au 23/12/2026

| Domaine | État | Preuve |
|---|---|---|
| Tests backend (Django) | ✅ 116 / 116 | `manage.py test` |
| Tests frontend (Vitest) | ✅ 88 / 88 | `npx vitest run` |
| TypeScript | ✅ | `npx tsc -b` |
| ESLint | ✅ 0 problème | `npx eslint .` (non relancé jusqu'ici) |
| Build frontend | ✅ | `npm run build` (PWA, 8 entrées) |
| Django non-DEBUG : statiques admin | ✅ 200 | WhiteNoise, `runserver` `DEBUG=False` |
| Django non-DEBUG : API sans jeton | ✅ 401 + CSP | smoke test |
| Serveur WSGI de production | ✅ ajouté | `gunicorn==23.0.0` (`requirements.txt`) |
| Journalisation vers stdout | ✅ ajoutée | bloc `LOGGING` (`settings.py`) |
| Image backend | ✅ écrite, ⚠️ **non construite** | `PGStock/Dockerfile` — Docker Desktop arrêté sur cette machine |
| Image frontend + nginx | ✅ écrite, ⚠️ **non testée** | `frontend/Dockerfile`, `frontend/nginx.conf` |
| Orchestration | ✅ `docker compose config` valide | `docker-compose.yml` |
| CSP de production | ✅ portée dans nginx | reprend `vite.config.ts` (preview) + hashes Sonner |
| Modèle d'environnement | ✅ | `deploy/production.env.example` |
| Dépôt git | ❌ 66 fichiers modifiés non committés | `git status` |
| Domaine, TLS, SMTP, hébergement | ❌ à fournir | décision humaine |
| Sauvegardes | ❌ non configurées | — |

Le rapport de qualité (`RAPPORT_QUALITE.md`, §4.6) indique que tout est commité : c'est **faux**, à corriger lors du commit.

---

## 2. Choix techniques retenus (par défaut)

- **Cible :** un serveur Linux avec Docker et Docker Compose. Raison : WeasyPrint a besoin de bibliothèques système (Pango) qui sont fournies par l'image, pas par l'hôte.
- **Trois conteneurs :** `db` (PostgreSQL 16), `web` (Django + Gunicorn, 3 workers), `nginx` (SPA React + relais `/api/`, `/admin/`, `/static/`, `/media/`).
- **TLS :** terminé **en amont** du conteneur `nginx` (proxy de l'hébergeur, Caddy, ou load balancer). Django est configuré avec `SECURE_PROXY_SSL_HEADER=1`.
- **Migrations :** lancées au démarrage du conteneur `web` (une seule instance). À passer en tâche séparée si le nombre d'instances augmente.
- **Statiques Django :** WhiteNoise, sans manifest (`CompressedStaticFilesStorage`) pour ne pas casser les tests si `collectstatic` n'a pas été lancé. Compromis : pas de cache-busting sur l'admin.

---

## 3. Plan de la journée

### Matin 23/12 — Consolider le code (fait)
1. ✅ Dépendances de production épinglées : `whitenoise==6.9.0`, `gunicorn==23.0.0`.
2. ✅ Middleware WhiteNoise et `STORAGES` dans `settings.py`.
3. ✅ Journalisation vers stdout (`LOG_LEVEL` configurable).
4. ✅ Tests, `tsc`, ESLint, build frontend verts.

### Après-midi 23/12 — Packaging (fait sauf build Docker)
5. ✅ `PGStock/Dockerfile` : Python 3.12-slim, bibliothèques WeasyPrint, utilisateur non-root (uid 10001), `collectstatic` au build.
6. ✅ `frontend/Dockerfile` (build Node 22 puis nginx 1.27) et `frontend/nginx.conf`.
7. ✅ `docker-compose.yml`, `.dockerignore` (racine et frontend) : aucun secret, base locale ni `node_modules` dans les images.
8. ✅ `deploy/production.env.example`.

### Matin 24/12 — Vérifier (à faire)
9. **Démarrer Docker Desktop**, puis :
   ```bash
   docker build -f PGStock/Dockerfile -t pgstock-web .
   docker build -t pgstock-nginx frontend
   ```
   Critère : les deux builds réussissent. Si WeasyPrint échoue à l'import, ajouter le paquet manquant dans l'apt de `PGStock/Dockerfile`.
10. **Test de la stack complète en local** :
    ```bash
    cp deploy/production.env.example .env   # remplir avec des valeurs de test
    docker compose up -d --build
    docker compose ps                          # db healthy, web et nginx up
    curl -I http://localhost:8080/             # 200, en-têtes CSP et X-Frame-Options
    curl -I http://localhost:8080/admin/login/ # 200 avec les statiques
    curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8080/api/v1/users/me/   # 401
    ```
    Critères : la page de connexion s'affiche ; connexion avec un compte de test ; un export PDF fonctionne (WeasyPrint dans l'image) ; un fichier `media` s'affiche via `/media/`.
11. **Scan HawkScan** sur `http://localhost:8080` (au lieu du port 5173). Critère : 0 High, 0 Medium.
12. **Pages authentifiées** : parcourir au moins tableau de bord, ventes, achats, finances, export PDF dans le navigateur. Critère : aucune erreur console liée à la CSP.
13. Relancer `docker compose down` puis `up` : les données (`pgdata`, `media_data`) doivent persister.

### Après-midi 24/12 — Committer, livrer, décider
14. Relire le diff, retirer les fichiers non voulus (`.agents/`, `.claude/skills/`, PNG de la racine), puis committer par thème :
    - sécurité et authentification (déjà dans `da0147a` / `e073355`)
    - packaging et déploiement (ce plan, Dockerfiles, compose, nginx)
    - corrections du rapport (§4.6)
15. Corriger `RAPPORT_QUALITE.md` §4.6 (la phrase « plus de modification non commitée »).
16. Ouvrir la PR vers `main`. Ne pas fusionner sans relecture.
17. **Décisions à prendre par le responsable :**
    - nom de domaine et hébergeur ;
    - fournisseur SMTP (sans lui, la réinitialisation de mot de passe ne fonctionne pas) ;
    - politique de sauvegarde (voir §5).

---

## 4. Runbook de mise en production

```bash
# 1. Préparer
cp deploy/production.env.example .env
# Remplir : SECRET_KEY (python -c "import secrets; print(secrets.token_urlsafe(64))"),
# ALLOWED_HOSTS, CORS/CSRF (https://domaine), mots de passe base et SMTP.

# 2. Lancer
docker compose up -d --build

# 3. Créer le premier administrateur (une seule fois)
docker compose exec web python manage.py createsuperuser

# 4. Vérifier
docker compose ps
docker compose logs --tail=100 web
```

**Mises à jour :** `git pull`, puis `docker compose up -d --build`. Les migrations s'appliquent au démarrage de `web`.

**Retour arrière :** revenir au commit précédent, `docker compose up -d --build`. Si une migration a été appliquée et n'est pas réversible, restaurer la sauvegarde de la base (§5) avant de relancer.

---

## 5. Sauvegardes (obligatoire avant la mise en ligne)

- **Base :** `docker compose exec db pg_dump -U <DB_USER> <DB_NAME> | gzip > backup_$(date +%F).sql.gz`, planifié chaque nuit (cron de l'hôte), rétention 30 jours, copie hors serveur.
- **Fichiers :** volume `media_data`, même politique.
- **Test de restauration :** restaurer une sauvegarde sur une base vide et lancer les tests de fumée une fois avant la mise en production. Sans ce test, la sauvegarde n'existe pas.

---

## 6. Risques connus et limites

| Risque | Détail | Action |
|---|---|---|
| Image et nginx non construits | Docker Desktop n'était pas démarré | Étape 9 |
| Fichiers `media` publics | `/media/` est servi sans authentification ; des noms de fichiers devinables exposent des données | Décider : garder public (images produits) ou protéger par l'API |
| Un seul hôte, une seule instance web | Pas de haute disponibilité | Acceptable pour une petite entreprise ; à documenter |
| Migrations au démarrage | Plusieurs réplicas web lanceraient les migrations en parallèle | Une seule instance `web` tant que ce n'est pas séparé |
| En-tête `Server` | nginx et Gunicorn annoncent leur version | `server_tokens off;` dans nginx (à ajouter si souhaité) |
| Pas de HSTS preload | Volontairement désactivé (rapport §4.1) | Inchangé |
| Pas de rate limit au niveau nginx | Seul Django limite le login | Ajouter `limit_req` si le trafic le justifie |

---

## 7. Critères de « terminé »

- [ ] `docker compose up -d --build` réussit sur une machine propre.
- [ ] Connexion, tableau de bord, ventes, achats, finances et export PDF fonctionnels sur `http://localhost:8080`.
- [ ] HawkScan : 0 High, 0 Medium sur la stack Docker.
- [ ] Sauvegarde de base planifiée, et une restauration testée.
- [ ] SMTP réel configuré et un e-mail de réinitialisation reçu.
- [ ] TLS en place devant le conteneur nginx ; `SECURE_SSL_REDIRECT` actif sans boucle de redirection.
- [ ] Dépôt committé, PR ouverte, rapport §4.6 corrigé.
