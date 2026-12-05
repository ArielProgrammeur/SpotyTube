# Backend SpotyTube — API de contrôle

API FastAPI qui centralise l'authentification, les serveurs média du réseau local,
la médiathèque synchronisée et les sessions de lecture. La Phase 1 fournissait le
plan de contrôle ; la Phase 2 ajoute l'observation et l'arrêt réel des flux
MediaMTX, sans service de transcodage séparé.

## Portée

| Inclus | Exclu (phases suivantes) |
|---|---|
| Authentification JWT (déjà existante) | Service de transcodage FastAPI |
| Enregistrement et contrôle des serveurs | Supervision et métriques temps réel |
| Synchronisation du catalogue | Tests end-to-end mobile |
| Recherche et pagination des médias | Rate limiting et audit avancé |
| Sessions de lecture et pilotage MediaMTX | |

## Stack

- Python 3.12+ (testé avec 3.14), FastAPI, Pydantic 2
- SQLAlchemy 2, Alembic, SQLite en développement
- `httpx` pour interroger les serveurs média
- Argon2id et JWT HS256 pour l'authentification
- pytest et Ruff

## Installation

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt

cp .env.example .env
# Remplacer SECRET_KEY par une valeur aléatoire longue :
python -c "import secrets; print(secrets.token_urlsafe(64))"

alembic upgrade head
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

La documentation interactive est disponible sur `http://localhost:8000/docs`.
Pour un téléphone sur le même réseau, utiliser l'adresse LAN du PC, par exemple
`http://192.168.1.50:8000`.

## Variables d'environnement

| Variable | Défaut | Rôle |
|---|---|---|
| `PROJECT_NAME` | `SpotyTube API` | Titre affiché par OpenAPI |
| `API_V1_PREFIX` | `/api/v1` | Préfixe des routes |
| `DATABASE_URL` | `sqlite:///./spotytube.db` | Base SQLAlchemy |
| `DEBUG` | `true` | Mode debug FastAPI |
| `SECRET_KEY` | — (obligatoire) | Signature des JWT |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `10` | Durée de l'access token |
| `REFRESH_TOKEN_EXPIRE_DAYS` | `30` | Durée du refresh token |
| `SERVER_REQUEST_TIMEOUT_SECONDS` | `5` | Timeout des appels catalogue |
| `CATALOGUE_MAX_BYTES` | `2000000` | Taille maximale d'un catalogue |
| `ALLOW_LOOPBACK_SERVER_HOSTS` | `false` | Autorise `localhost`/loopback |
| `MEDIAMTX_API_ENABLED` | `true` | Active la supervision MediaMTX |
| `MEDIAMTX_API_URL` | `http://127.0.0.1:9997` | API de contrôle MediaMTX |
| `MEDIAMTX_API_TIMEOUT_SECONDS` | `2` | Timeout des appels MediaMTX |
| `MEDIAMTX_START_TIMEOUT_SECONDS` | `30` | Délai avant de marquer un flux en échec |
| `MEDIA_DEFAULT_PAGE_SIZE` | `20` | Taille de page par défaut |
| `MEDIA_MAX_PAGE_SIZE` | `100` | Taille de page maximale |

`ALLOW_LOOPBACK_SERVER_HOSTS` ne doit être activé que pour des tests locaux.
En fonctionnement normal, seuls les serveurs du LAN privé sont acceptés.
`MEDIAMTX_API_URL` doit rester sur `127.0.0.1` lorsque MediaMTX et l'API tournent
sur la même machine.

## Architecture

```text
backend/
├── app/
│   ├── main.py                  # Application FastAPI et gestionnaires d'erreurs
│   ├── models.py                # Agrégateur de modèles pour Alembic et les tests
│   ├── api/v1/router.py         # Enregistrement des routeurs
│   ├── core/
│   │   ├── config.py            # Paramètres et variables d'environnement
│   │   ├── database.py          # Base, moteur et dépendance get_db
│   │   ├── exceptions.py        # Erreurs métier -> {"detail": "..."}
│   │   └── time.py              # Horodatage UTC naïf partagé
│   ├── integrations/
│   │   ├── discovery/           # Client catalogue + validation SSRF
│   │   ├── mediamtx/            # API de contrôle : paths et lecteurs
│   │   └── protocols/           # Choix des modes et construction des URL
│   └── modules/
│       ├── auth/                # Inscription, connexion, refresh (existant)
│       ├── users/               # Modèle utilisateur
│       ├── servers/             # CRUD, santé, connexion, synchronisation
│       ├── media/               # Liste, recherche, catégories, détail
│       └── streaming/           # Sessions et pilotage MediaMTX
├── alembic/                     # Migrations (head : a1b2c3d4e5f6)
└── tests/                       # Tests API, client et sécurité réseau
```

Chaque module suit le même découpage : `models.py`, `schemas.py`, `services.py`
et `router.py`. Les routeurs ne contiennent pas de logique métier ; les services
sont testables sans HTTP.

## Modèle de données

### `servers`

- `id` : UUID interne.
- `user_id` : propriétaire, suppression en cascade.
- `name`, `host`, `port`, `protocol`, `catalog_path` : cible saisie par l'utilisateur.
- `protocols` : configuration renvoyée par le catalogue (`scheme`, `port`).
- `status` : `unknown`, `online`, `offline` ou `error`.
- `last_checked_at`, `last_error` : dernier résultat de contrôle.
- Contrainte : un utilisateur ne peut pas enregistrer deux fois la même cible
  (`user_id`, `host`, `port`, `catalog_path`).

### `media`

- `id` : UUID interne stable exposé par l'API.
- `server_id`, `external_id` : source et identifiant du catalogue.
- Contrainte : `(server_id, external_id)` unique, pour une synchronisation idempotente.
- Métadonnées : type, titre, durée, taille, bitrate, codecs, résolution, conteneur.
- `paths` : chemins par protocole (`http`, `hls`, `hls_vod`, `rtsp`, `webrtc`).
- `is_available` : passe à `false` quand un média disparaît du catalogue.

### `stream_sessions`

- `id` : UUID de session.
- `user_id`, `media_id` : propriétaire et média source.
- `status` : `created`, `starting`, `active`, `failed` ou `stopped`.
- `mode` : mode réellement choisi ; `preferred_mode` : demande du client.
- `stream_url` : URL calculée à partir de l'hôte et des ports du catalogue.
- `mediamtx_path` : chemin MediaMTX surveillé (`null` pour HTTP et HLS VOD).
- `started_at`, `ended_at`, `error_message`.

## API

Toutes les routes ci-dessous exigent `Authorization: Bearer <access_token>`.
Une ressource appartenant à un autre utilisateur renvoie `404` pour ne pas révéler
son existence.

### Serveurs

| Méthode | Route | Résultat |
|---|---|---|
| `GET` | `/api/v1/servers` | Serveurs de l'utilisateur |
| `POST` | `/api/v1/servers` | Crée un serveur (`201`) |
| `GET` | `/api/v1/servers/{id}` | Détail d'un serveur |
| `DELETE` | `/api/v1/servers/{id}` | Supprime serveur, médias et sessions (`204`) |
| `GET` | `/api/v1/servers/{id}/health` | Contrôle et persiste l'état |
| `POST` | `/api/v1/servers/{id}/connect` | Connexion logique validée |
| `POST` | `/api/v1/servers/{id}/sync` | Importe/rafraîchit le catalogue |

Sémantique importante :

- `POST /servers` ne fait qu'une validation syntaxique. La résolution DNS et la
  politique réseau sont appliquées lors du contrôle, de la connexion ou de la sync.
- `GET /servers/{id}/health` renvoie toujours `200` avec un état
  `online`/`offline`/`error`, pour que le mobile distingue un serveur injoignable
  d'une erreur de l'API.
- `POST /servers/{id}/connect` renvoie `502` si le serveur ne répond pas avec un
  catalogue valide.
- `POST /servers/{id}/sync` ajoute les nouveaux médias, met à jour les existants et
  marque `is_available = false` pour ceux qui ont disparu. Aucun média n'est
  supprimé, ce qui préserve les sessions et l'historique.

### Médias

| Méthode | Route | Résultat |
|---|---|---|
| `GET` | `/api/v1/media` | Liste paginée et filtrable |
| `GET` | `/api/v1/media/search?q=...` | Recherche titre/identifiant |
| `GET` | `/api/v1/media/categories` | Compteurs Tout/Vidéos/Audio |
| `GET` | `/api/v1/media/{id}` | Détail d'un média |

Paramètres de liste : `page`, `page_size` (max 100), `type` (`video`/`audio`),
`server_id`, `q` (recherche), `available_only` (défaut `true`).

### Sessions de lecture

| Méthode | Route | Résultat |
|---|---|---|
| `POST` | `/api/v1/streams` | Crée une session (`201`) |
| `GET` | `/api/v1/streams/{id}` | Détail, synchronisé avec MediaMTX |
| `GET` | `/api/v1/streams/{id}/status` | Statut compact, synchronisé avec MediaMTX |
| `DELETE` | `/api/v1/streams/{id}` | Arrête la session et coupe les lecteurs (idempotent) |

Priorité du mode `auto` : `hls_vod`, `hls`, `http`, `rtsp`, `webrtc`.
Un mode explicitement demandé mais absent du média renvoie `409`. Un média
indisponible renvoie aussi `409`.

Les modes `hls`, `rtsp` et `webrtc` sont servis par MediaMTX. La session est
créée en `starting` : c'est le premier lecteur (le mobile) qui déclenche le
`runOnDemand` existant. Les routes `GET` interrogent l'API MediaMTX et passent
la session à `active` dès qu'un lecteur du bon type est présent ; après
`MEDIAMTX_START_TIMEOUT_SECONDS`, une session restée sans lecteur passe à
`failed`. `http` et `hls_vod` sont servis par Nginx et sont `active`
immédiatement.

`DELETE` demande à MediaMTX de couper les lecteurs HLS, RTSP et WebRTC du
chemin. Un chemin MediaMTX est partagé par tous les lecteurs d'un même média :
arrêter une session coupe donc aussi les autres lecteurs de ce média. Si l'API
MediaMTX est momentanément indisponible, la session est tout de même marquée
`stopped` : la fermeture de la connexion par le mobile suffit à laisser
`runOnDemand` arrêter ffmpeg après son délai.

Le muxeur HLS conserve le chemin tant qu'il est utilisé. `hlsMuxerCloseAfter`
est réglé à `15s` dans `server/mediamtx.yml` (au lieu de 60 s par défaut), puis
`runOnDemandCloseAfter: 15s` laisse à ffmpeg le temps de s'arrêter : le lecteur
est coupé immédiatement, le processus ffmpeg disparaît environ 30 s plus tard.

Au démarrage du backend, les sessions `starting` ou `active` encore associées à
un chemin MediaMTX sont réconciliées : celles qui n'ont plus de lecteur sont
fermées, afin d'éviter des sessions fantômes après un redémarrage.

Exemple :

```json
POST /api/v1/streams
{"media_id": "3f1c...", "preferred_mode": "auto"}
```

```json
{
  "id": "8a2d...",
  "media_id": "3f1c...",
  "media_title": "Fable",
  "status": "active",
  "mode": "hls_vod",
  "preferred_mode": "auto",
  "stream_url": "http://192.168.1.50:8080/hls-vod/fable/index.m3u8",
  "error_message": null,
  "started_at": "2026-12-04T10:15:00",
  "ended_at": null,
  "created_at": "2026-12-04T10:15:00",
  "updated_at": "2026-12-04T10:15:00"
}
```

## Contrat du catalogue

Le backend interroge `http://<host>:<port><catalog_path>` (par défaut
`/catalog.json`). Le format attendu est celui produit par
`scripts/build_catalog.py` :

```json
{
  "version": 1,
  "generated": "2026-12-04T00:00:00+00:00",
  "protocols": {
    "http": {"scheme": "http", "port": 8080},
    "hls": {"scheme": "http", "port": 8888},
    "hls_vod": {"scheme": "http", "port": 8080},
    "rtsp": {"scheme": "rtsp", "port": 8554},
    "webrtc": {"scheme": "http", "port": 8889}
  },
  "items": [
    {
      "id": "fable",
      "type": "video",
      "title": "Fable",
      "duration": 42.67,
      "size_bytes": 3157465,
      "bitrate_kbps": 592,
      "audio_codec": "aac",
      "video_codec": "h264",
      "width": 576,
      "height": 1024,
      "thumbnail": "/thumbs/fable.jpg",
      "paths": {
        "http": "/videos/fable.mp4",
        "hls": "/fable/index.m3u8",
        "hls_vod": "/hls-vod/fable/index.m3u8",
        "rtsp": "/fable",
        "webrtc": "/webrtc-fable"
      }
    }
  ]
}
```

Règles validées à la réception :

- version entière positive, protocoles connus, présence de `http` ;
- identifiants uniques dans le catalogue ;
- type `video` ou `audio`, métadonnées numériques cohérentes ;
- chemins commençant par `/`, sans `..`, `://`, `?`, `#`, espace ni backslash ;
- au moins un chemin `http` par média.

Un catalogue invalide ou trop volumineux est refusé et l'erreur est persistée dans
`servers.last_error`.

## Sécurité

### Authentification et portée utilisateur

- Toutes les routes métier utilisent `get_current_user` (JWT).
- Chaque requête filtre sur `user_id` ou joint `servers.user_id`.
- Une ressource d'un autre utilisateur renvoie `404`.
- Le format d'erreur reste `{"detail": "..."}`, compatible avec l'authentification
  existante et le client mobile.

### Protection SSRF

L'utilisateur saisit un hôte, donc le backend applique une politique stricte avant
toute connexion :

- résolution DNS puis validation de **toutes** les adresses retournées ;
- adresses autorisées : RFC 1918 (`10/8`, `172.16/12`, `192.168/16`) et IPv6 ULA ;
- refus des adresses publiques, link-local, multicast, réservées et non spécifiées ;
- loopback (`127.0.0.1`, `::1`, `localhost`) uniquement si
  `ALLOW_LOOPBACK_SERVER_HOSTS=true` ;
- protocoles limités à `http`/`https` pour l'appel du catalogue ;
- chemins sans traversée (`..`), sans query string ni fragment ;
- redirections HTTP désactivées ;
- timeout de 5 s et réponse plafonnée à 2 Mo ;
- `trust_env=False` pour ignorer les proxies de l'environnement.

Limite connue : la résolution est faite avant la connexion, donc une attaque par
DNS rebinding reste théoriquement possible. Pour la corriger complètement, il
faudra résoudre puis se connecter à l'adresse validée (ou utiliser un proxy sortant
dédié) dans une phase ultérieure ; ce point n'est pas couvert par la Phase 2.

## Tests et qualité

```bash
cd backend
.venv/bin/pytest -q                 # 128 tests
.venv/bin/ruff check app tests alembic
.venv/bin/ruff format --check app tests alembic
```

Couverture fonctionnelle :

- validation SSRF : LAN privé, loopback opt-in, public, link-local, multicast ;
- client catalogue : JSON invalide, structure invalide, taille, timeout, redirection ;
- client MediaMTX : état d'un path, absence, lecteurs, kick, API indisponible ;
- serveurs : CRUD, doublons, santé, connexion, sync, cascade, ownership ;
- médias : pagination, filtres, recherche, catégories, détail, ownership ;
- sessions : création, modes, URL, statut, transitions MediaMTX, arrêt idempotent,
  ownership.

Migrations vérifiées sur une base temporaire :

```bash
DATABASE_URL=sqlite:////tmp/phase2.db alembic upgrade head
DATABASE_URL=sqlite:////tmp/phase2.db alembic downgrade -1
DATABASE_URL=sqlite:////tmp/phase2.db alembic upgrade head
```

## Limites et suite

- Le démarrage MediaMTX reste déclenché par le premier lecteur : l'API observe
  et arrête, elle ne lance pas ffmpeg à la place du client.
- HTTP et HLS VOD ne sont pas surveillés par MediaMTX ; leur session est
  logique et s'arrête uniquement via `DELETE`.
- Le mobile consomme déjà cette API (serveurs, médias, sessions) mais
  n'interroge pas encore `GET /streams/{id}` : une session MediaMTX reste donc
  `starting` en base tant qu'aucun client n'appelle cette route. La lecture
  fonctionne, seul l'état persistant est en retard.
- Il reste à ajouter des tests end-to-end côté application.
- Prochaines étapes : supervision (paths, lecteurs, débit), mesures de qualité,
  transcodage explicite si le `runOnDemand` actuel ne suffit plus.
