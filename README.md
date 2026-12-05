# Streaming multimédia sur réseau local

Conception et développement d'une application mobile de diffusion de contenus
multimédias (vidéo et audio) en streaming sur un réseau local.
Cours : protocoles multimédias et qualité.

## Objectifs

- Un serveur de diffusion multi-protocoles (HTTP, HLS, RTSP, WebRTC).
- Un client mobile (Expo / React Native) qui lit les vidéos et les fichiers audio.
- Une étude comparative des protocoles : temps de démarrage, latence, robustesse.

## Architecture

    Téléphone (app Expo)  --Wi-Fi-->  PC Ubuntu
                                      |- FastAPI  : auth, serveurs, médias, sessions (8000)
                                      |- Nginx    : HTTP Range, catalogue   (8080)
                                      |- MediaMTX : RTSP 8554, HLS 8888, WebRTC 8889
                                      |             API de contrôle locale 127.0.0.1:9997
                                      '- ffmpeg   : publie les fichiers en flux (runOnDemand)

Chaque vidéo est disponible en plusieurs protocoles à partir du même fichier source.

## Prérequis

Ubuntu, Docker avec Compose, ffmpeg, Python 3 (Node.js pour l'application).

## Démarrage rapide

    docker compose up -d        # lance MediaMTX et Nginx
    ./scripts/publier.sh        # publie les flux
    ./scripts/test_serveur.sh   # vérifie le serveur (15 tests attendus au vert)

Les médias ne sont pas versionnés : place les vidéos dans `media/videos/` et les
fichiers audio dans `media/audio/`.

### Backend (Phases 1 et 2)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env          # renseigner SECRET_KEY
alembic upgrade head
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Le backend observe et arrête les flux via l'API MediaMTX locale. Il ne lance
jamais ffmpeg : les commandes `runOnDemand` de `server/mediamtx.yml` restent la
source de vérité. Documentation complète : `backend/README.md`.

### Application mobile

```bash
cd mobile
pnpm install
cp .env.example .env.local
# adapter EXPO_PUBLIC_API_URL=http://<IP_DU_PC>:8000/api/v1
npx expo start
```

Le mobile s'authentifie via l'API, enregistre les serveurs dans le backend, puis
synchronise et lit la bibliothèque du serveur actif. Seul l'identifiant du serveur
actif est conservé localement. Détails : `mobile/README.md`.

## Structure du dépôt

| Dossier ou fichier | Contenu |
|---|---|
| `docker-compose.yml` | MediaMTX et Nginx |
| `server/` | `mediamtx.yml`, `nginx.conf` |
| `scripts/` | publication des flux, mesures, tests |
| `media/` | sources audio et vidéo (non versionnées) |
| `backend/` | API FastAPI : auth, serveurs, médias, sessions |
| `mobile/` | application mobile Expo / React Native |
| `docs/` | mesures, décisions, journal |

## Ports

| Service | Port | Transport |
|---|---|---|
| API FastAPI | 8000 | TCP |
| HTTP (Nginx) | 8080 | TCP |
| RTSP | 8554 | TCP, ou UDP pour les paquets RTP |
| HLS | 8888 | TCP |
| WebRTC | 8889 puis 8189 | TCP puis UDP |
| API MediaMTX | 9997 | TCP, écoute sur `127.0.0.1` uniquement |

## Documentation

- `backend/README.md` : installation, API et sécurité du backend
- `mobile/README.md` : configuration Expo, parcours et architecture mobile
- `docs/mesures.md` : résultats des mesures
- `docs/decisions.md` : pourquoi chaque choix a été fait
- `docs/journal.md` : journal de bord

## Conventions

Commits : `type(zone): description` (types : feat, fix, docs, test, refactor, chore).
Branches : `main` reste fonctionnelle ; une branche courte par tâche ; un tag par jalon.

## Avancement

- [x] Jour 1 : réseau local, IP, ports, HTTP
- [x] Jour 2 : MediaMTX, publication et lecture RTSP, HLS, WebRTC
- [x] Jour 3 : Nginx, HTTP Range, tests de fumée, accès depuis le téléphone
- [x] Jour 4 : catalogue généré (build_catalog.py), flux publiés sous l'id
- [x] Phase 1 backend : auth, serveurs, médias, sessions de lecture (108 tests)
- [x] Mobile connecté à l'API : serveurs, bibliothèque et sessions de lecture
- [x] Phase 2 backend : pilotage MediaMTX (statut réel, arrêt des lecteurs, 128 tests)
- [x] Nettoyage mobile : dépendances alignées, typecheck, lint et expo-doctor propres
- [ ] Supervision détaillée, mesures de qualité, déploiement, rapport
