# Décisions d'architecture

Chaque décision : contexte, choix, raison, preuve.

## D1. MediaMTX pour les protocoles temps réel, Nginx pour HTTP
- Contexte : le cours porte sur les protocoles multimédias, il faut en comparer plusieurs.
- Choix : MediaMTX (RTSP, HLS, WebRTC, RTMP) et Nginx (HTTP progressif, référence).
- Raison : un seul contenu disponible dans plusieurs protocoles, donc une comparaison équitable.
- Limite : un fichier publié par ffmpeg se comporte comme un direct en boucle (pas d'avance rapide en RTSP).

## D2. WebRTC : un second flux transcodé
- Constat : la lecture WebRTC de la vidéo copiée échoue (journal MediaMTX : B-frames refusées, audio AAC ignoré).
- Choix : flux séparé `*_webrtc`, recompressé sans B-frames avec audio Opus.
- Raison : WebRTC vise une latence sous la seconde, donc impose ces contraintes de codec.
- Preuve : lecture avec image et son sur le flux transcodé.

## D3. Déploiement par Docker Compose
- Constat : un conteneur lancé avec `docker run` n'utilisait pas `server/mediamtx.yml`.
- Choix : tout est décrit dans `docker-compose.yml`, conteneurs nommés.
- Raison : démarrage reproductible en une commande.
- Preuve : `docker compose down` puis `up -d`, puis 15 tests au vert.

## D4. Mesurer avec la médiane, séparer démarrage à froid et à chaud
- Constat : un démarrage HLS à froid (5,59 s) tire la moyenne vers le haut (0,81 s contre 0,26 s pour la médiane).
- Choix : rapporter médiane, min et max, et traiter le démarrage à froid à part.

## D5. Le catalogue ne contient jamais d'adresse IP
- Constat : l'IP du PC a changé trois fois en quelques jours.
- Choix : l'adresse du serveur est saisie dans l'application ; le catalogue ne contient que ports et chemins.

## D6. Le backend FastAPI devient le plan de contrôle
- Constat : le mobile stockait les serveurs dans `AsyncStorage` et lisait Nginx et MediaMTX directement, sans données partagées ni contrôle d'accès.
- Choix : l'API centralise les serveurs, la médiathèque synchronisée et les sessions de lecture ; le mobile consomme ces routes depuis le Jour 6.
- Raison : authentification unique, données réellement rattachées à l'utilisateur, contrat stable pour préparer le transcodage et la supervision.
- Preuve : routes `/api/v1/servers`, `/api/v1/media`, `/api/v1/streams` ; 108 tests au vert.

## D7. SSRF : LAN privé uniquement, loopback sur opt-in
- Contexte : l'hôte du serveur est saisi par l'utilisateur et le backend ouvre une connexion sortante (PDF §15.1).
- Choix : n'accepter que les adresses RFC 1918 et IPv6 ULA ; refuser public, link-local, multicast, réservé et non spécifié ; autoriser le loopback seulement avec `ALLOW_LOOPBACK_SERVER_HOSTS=true` ; valider toutes les adresses DNS, bloquer les redirections, limiter à 5 s et 2 Mo.
- Raison : un serveur média légitime est sur le LAN, donc bloquer Internet ne gêne pas l'usage réel tout en fermant la faille SSRF.
- Limite : la résolution précède la connexion, donc le DNS rebinding reste un risque résiduel, non couvert par la Phase 2 ; il faudra se connecter à l'adresse validée dans une phase ultérieure.

## D8. Identité média : UUID interne et `external_id` par serveur
- Contexte : l'identifiant du catalogue est stable mais peut entrer en collision entre deux serveurs.
- Choix : clé primaire UUID exposée par l'API, plus `external_id` unique par serveur (`server_id`, `external_id`).
- Raison : URL stables et sûres côté mobile, synchronisations idempotentes, plusieurs serveurs possibles.
- Preuve : tests d'ajout, de mise à jour et de passage en indisponible lors d'une resynchronisation.

## D9. Sessions de lecture logiques, sans pilotage MediaMTX en Phase 1
- Contexte : le cadrage prévoit un démarrage/arrêt de flux, mais la Phase 1 doit d'abord valider les contrats.
- Choix : persister une session avec son mode, son URL calculée et ses horodatages ; `DELETE` est idempotent ; aucun appel à MediaMTX.
- Raison : valider le parcours mobile et la portée utilisateur avant d'introduire l'état réel du serveur.
- Limite : le statut `active` ne reflète pas encore l'état du flux ; le pilotage réel arrive en Phase 2.

## D10. Conserver `{"detail": ...}` et masquer les ressources des autres utilisateurs
- Contexte : l'authentification et le mobile utilisent déjà ce format d'erreur.
- Choix : conserver `{"detail": ...}` ; erreurs métier en `404`, `409` ou `502` ; une ressource appartenant à un autre utilisateur renvoie `404`.
- Raison : compatibilité mobile et pas de fuite sur l'existence d'une ressource.
- Preuve : tests d'ownership sur les serveurs, les médias et les sessions.

## D11. Le mobile consomme l'API via RTK Query, pas les services directs
- Contexte : l'application lisait `catalog.json` sur Nginx et construisait elle-même les URLs MediaMTX, sans contrôle d'accès ni identifiants stables.
- Choix : trois tranches `serverApi`, `mediaApi` et `streamApi` injectées dans le `baseApi` existant ; réponses brutes `Api*` en snake_case puis normalisation en objets camelCase pour les écrans.
- Raison : réutiliser l'injection JWT et le rafraîchissement déjà en place, invalider les bons caches (`Server`, `Media`, `Stream`) et garder les écrans indépendants du format de transport.
- Preuve : `npx tsc --noEmit` et `npm run lint` propres ; les écrans Serveurs, Bibliothèque et Lecteur n'importent plus `services/api.ts`.

## D12. Le serveur actif reste une préférence locale
- Contexte : l'API rattache les serveurs à l'utilisateur, mais deux appareils du même compte peuvent vouloir afficher une bibliothèque différente.
- Choix : le CRUD et la synchronisation passent par l'API ; seul l'identifiant du serveur actif est conservé dans `AsyncStorage`.
- Raison : éviter de mélanger un état d'interface propre à l'appareil avec des données métier partagées.
- Limite : si le serveur actif est supprimé depuis un autre appareil, le mobile le détecte à la prochaine liste et efface sa préférence.

## D13. React Compiler exclu des écrans react-hook-form
- Contexte : `app.json` active `experiments.reactCompiler` depuis le SDK Expo 58 ; l'appui sur « Créer mon compte » ne produisait plus aucune réaction et aucun compte n'était créé.
- Constat : react-hook-form 7.92 n'est pas encore compatible avec le React Compiler ; la FAQ RHF recommande d'exclure les composants concernés. Le formulaire validait en silence, sans exécuter le callback ni réafficher les erreurs.
- Choix : garder le compilateur pour le reste de l'application et ajouter la directive `"use no memo"` aux écrans `register`, `login` et `forgot-password` ; afficher la première erreur de validation via le second argument de `handleSubmit`.
- Raison : correctif local et réversible, sans désactiver l'optimisation globale, avec un retour visuel garanti quand le formulaire est invalide.
- Preuve : inscription réelle réussie après correctif (compte `test@gmail.com`) et logs Metro montrant le clic puis l'appel API ; à revoir lors du passage à react-hook-form v8.

## D14. MediaMTX piloté par son API v3, sans transcodage FastAPI
- Contexte : en Phase 1, une session `starting` ne reflétait pas l'état réel du flux et `DELETE` ne coupait aucun lecteur.
- Choix : le backend interroge `/v3/paths/get/{path}` pour observer les lecteurs, puis `POST /v3/{hls,rtsp,webrtc}/sessions/kick/{id}` pour arrêter une session. Il ne lance jamais ffmpeg ; `runOnDemand` reste la seule source de vérité pour démarrer et arrêter les flux.
- Raison : une seule responsabilité par composant, pas de duplication du cycle de vie, et le mobile peut continuer à lire directement MediaMTX sans faire transiter la vidéo par FastAPI.
- Sécurité : l'API MediaMTX écoute uniquement sur `127.0.0.1:9997` ; elle n'est pas exposée au LAN et n'ajoute pas d'authentification à un service qui reste local.
- Protocoles : RTMP, SRT et MoQ sont désactivés car l'application n'utilise que HTTP, HLS, RTSP et WebRTC ; cela supprime des ports et la génération de certificats inutiles.
- Limite : un chemin MediaMTX est partagé par tous les lecteurs d'un même média ; arrêter une session coupe donc aussi les autres lecteurs de ce média. Le muxeur HLS garde le chemin environ 60 s par défaut, ce qui retarde l'arrêt de ffmpeg ; `hlsMuxerCloseAfter: 15s` réduit ce délai, et ffmpeg s'arrête ensuite après `runOnDemandCloseAfter: 15s`.
- Preuve : E2E réel HLS et RTSP `starting` → `active` → `DELETE` → `stopped` avec lecteurs coupés ; 128 tests backend au vert.
