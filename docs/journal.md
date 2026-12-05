# Journal de bord

## Jour 1 : réseau et HTTP
- Serveur de test Python, accès depuis le téléphone, codes 200 et 404.
- Constat : l'adresse IP est dynamique (DHCP) et change selon le réseau Wi-Fi.

## Jour 2 : MediaMTX et protocoles
- Vidéo de test `fable.mp4` : H.264 (High), AAC, 576x1024, 30 images/s, 42,67 s, 592 kb/s.
- Publication en boucle avec ffmpeg, lecture RTSP, HLS et WebRTC.
- Démarrage (localhost, médiane) : RTSP 2,02 s ; HLS à chaud 0,26 s, à froid 5,59 s.
- Les images I de la vidéo sont espacées de 1,5 à 4,0 s, ce qui explique la dispersion du démarrage RTSP.
- WebRTC refuse le flux copié (B-frames, audio AAC) : décision D2.
- Transport RTSP : UDP par défaut, TCP quand on le force.

## Jour 3 : Nginx et HTTP Range
- Réponses vérifiées : 200 (fichier entier), 206 avec Content-Range, 416 hors limites.
- Index `moov` placé avant `mdat` : le fichier est déjà optimisé pour le streaming.
- Démarrage HTTP : médiane 0,13 s (10 essais).
- 15 tests de fumée au vert, accès depuis le téléphone confirmé.
- Compose validé par `down` puis `up -d` : décision D3.

## Jour 4 : le catalogue
- Générateur `scripts/build_catalog.py` : durée, codecs, résolution et miniature via ffprobe et ffmpeg.
- Le catalogue contient ports et chemins, jamais d'adresse IP (décision D5).
- `publier.sh` lit le catalogue : un média = un id = un nom de flux (`fable`, `fable_webrtc`).
- Tests : l'id devient un paramètre ; un 16e test vérifie la présence du média dans le catalogue.
- Git : branche `feat/catalogue`, clé SSH déjà configurée (une clé suffit pour tous les dépôts).

## Jour 5 : backend Phase 1
- Modules `servers`, `media` et `streaming` ajoutés dans FastAPI, avec migration `fc4d0b1c583e` après `f90a959157f8`.
- Serveurs : CRUD, contrôle de santé, connexion logique et synchronisation du catalogue.
- Médias : liste paginée, filtres type/serveur, recherche, catégories et détail.
- Sessions : création avec choix de mode (`hls_vod` prioritaire en auto), statut et arrêt idempotent.
- Sécurité : routes JWT uniquement, ressources filtrées par utilisateur, `404` pour les ressources d'autrui.
- SSRF : LAN privé RFC 1918/ULA, loopback sur opt-in, redirections bloquées, timeout et taille plafonnée (décision D7).
- Le mobile n'a pas été modifié : l'intégration viendra après validation du backend.
- Vérifications : 108 tests au vert, Ruff propre, `alembic upgrade`/`downgrade`/`upgrade` validés sur une base temporaire.
- Migration : les anciennes migrations ont seulement reçu un tri d'imports pour rester compatibles avec Ruff.
- Suite : brancher le mobile sur l'API, puis Phase 2 (pilotage MediaMTX, transcodage, supervision).

## Jour 6 : mobile connecté à l'API
- Ajout des tranches RTK Query `serverApi`, `mediaApi` et `streamApi` dans `mobile/src/features/`, avec types `Api*` en snake_case et normalisation camelCase.
- L'écran Serveurs utilise désormais le CRUD backend, puis `connect` et `sync` : ajouter un serveur le rend actif et importe son catalogue ; une erreur d'ajout supprime le serveur créé pour ne pas laisser d'orphelin.
- L'écran Bibliothèque liste `/api/v1/media` pour le serveur actif, avec recherche, filtre vidéo/audio et miniatures construites depuis les protocoles du serveur.
- Le lecteur charge `/api/v1/media/{id}`, crée une session `/api/v1/streams`, lit le `stream_url` renvoyé et arrête la session en quittant l'écran.
- Seul l'identifiant du serveur actif reste dans `AsyncStorage` (décision D12) ; `services/api.ts`, `types/catalogue.ts` et `serverStorage.ts` sont supprimés.
- Vérifications : `npx tsc --noEmit` et `npm run lint` propres ; aucune référence restante aux anciens services directs.
- Suite : Phase 2 (pilotage MediaMTX, transcodage, supervision) et tests d'intégration mobile.

## Jour 7 : validation de bout en bout et correctif React Compiler
- Parcours réel sur Android : inscription, ajout du serveur `192.168.100.126:8080`, connexion, synchronisation de 12 médias, lecture audio HTTP et vidéo HLS VOD, suppression du serveur avec nettoyage en cascade.
- Bug : le bouton « Créer mon compte » ne déclenchait plus rien ; la validation échouait sans afficher d'erreur et aucun compte n'était créé.
- Cause : `experiments.reactCompiler: true` (Expo SDK 58) combiné à react-hook-form 7.92, non compatible avec le compilateur.
- Correctif : directive `"use no memo"` sur `register`, `login` et `forgot-password`, plus callback `onInvalid` affichant la première erreur (décision D13).
- Vérification : nouvelle inscription réelle, logs Metro `[INSCRIPTION]` puis requête API, compte présent en base.
- Protocoles vérifiés côté serveurs : HTTP `206`, HLS VOD `200` playlist et segment, HLS LIVE playlist et segment, RTSP `ffprobe` H264/AAC, WebRTC peer connection établie (H264/Opus).
- Point d'attention : MediaMTX signale une durée de segment HLS différente de celle demandée (2 s contre 4–6 s réels) ; sans impact Android, à corriger pour iOS.
- Vérifications : `npm run typecheck`, `npm run lint`, `pytest -q` (108 tests au vert).
- Suite : Phase 2 (pilotage MediaMTX, transcodage, supervision) et tests d'intégration mobile.

## Jour 8 : pilotage réel MediaMTX et nettoyage des alertes
- Ajout du client MediaMTX `/v3` : état d'un chemin, lecteurs typés, kick HLS/RTSP/WebRTC, timeout et erreurs traduites en `502`.
- Les sessions MediaMTX passent réellement de `starting` à `active` quand le lecteur attendu apparaît, puis à `failed` après `MEDIAMTX_START_TIMEOUT_SECONDS` ; `DELETE` marque `stopped` et coupe les lecteurs.
- Réconciliation des sessions `starting`/`active` au démarrage du backend pour éviter les sessions fantômes après un redémarrage.
- Migration `a1b2c3d4e5f6` : ajout de `stream_sessions.mediamtx_path` ; `upgrade`/`downgrade`/`upgrade` validés sur une base temporaire, puis appliqués à la base locale.
- `server/mediamtx.yml` : API activée sur `127.0.0.1:9997`, RTMP/SRT/MoQ désactivés, `hlsMuxerCloseAfter: 15s` pour accélérer l'arrêt de ffmpeg.
- E2E réel sur MediaMTX v1.21.4 : HLS `starting` → `active` (`hlsSession`) → `DELETE` → `stopped` sans lecteur ; RTSP `starting` → `active` (`rtspSession`) → `DELETE` → `stopped` sans lecteur.
- Mobile : dépendance accidentelle `client@0.0.1` retirée (elle tirait `ws@0.4.31`), Expo aligné (`expo` 58.1.1, `expo-router` 58.0.34, `@expo/ui` 58.1.0), `expo-doctor` 20/20, `pnpm run typecheck` et `pnpm run lint` propres.
- Backend : 128 tests au vert, `ruff check` et `ruff format --check` propres ; `httpx2` ajouté aux dépendances de test pour supprimer l'avertissement de `starlette.testclient`.
- Point d'attention : le muxeur HLS reste 15 s après le dernier lecteur, puis `runOnDemandCloseAfter` laisse 15 s à ffmpeg ; l'arrêt complet du processus prend donc environ 30 s. Le lecteur, lui, est coupé immédiatement.
- Reste : supervision (débit, nombre de lecteurs), mesures comparatives, transcodage explicite si nécessaire, et polling du statut côté mobile.
