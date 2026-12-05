# Application mobile SpotyTube / StreamLAN

Client Expo / React Native de la plateforme de streaming sur réseau local.
L'application s'authentifie auprès de l'API FastAPI, enregistre les serveurs
médias dans le backend, synchronise leur catalogue, puis lit les vidéos et les
audios via les sessions de lecture de l'API.

## Prérequis

- Node.js et pnpm
- Le backend FastAPI démarré sur le réseau local (`uvicorn ... --host 0.0.0.0`)
- Un téléphone Android sur le même Wi-Fi que le PC, ou un émulateur

## Configuration

```bash
cd mobile
pnpm install
cp .env.example .env.local
```

Renseigner l'adresse du PC dans `.env.local` :

```dotenv
EXPO_PUBLIC_API_URL=http://192.168.1.10:8000/api/v1
```

Le mobile ne devine jamais l'adresse du backend : elle doit être joignable
depuis le téléphone. Les builds Android de développement autorisent le trafic
HTTP en clair.

`EXPO_PUBLIC_*` est intégré au bundle au démarrage de Metro : après toute
modification de `.env.local`, redémarrer Metro avec `--clear`, sinon le
téléphone continue d'utiliser l'ancienne adresse.

## Démarrage

```bash
npx expo start          # serveur de développement
pnpm run android        # build et lancement Android
pnpm run typecheck      # vérification TypeScript
pnpm run lint           # ESLint / Expo
```

## Parcours utilisateur

1. **Connexion / inscription** : routes `auth/*`, jetons stockés dans
   `expo-secure-store`. Le `baseApi` injecte le jeton Bearer et rafraîchit la
   session sur `401`.
2. **Serveurs** (`src/app/(tabs)/servers.tsx`) : création via `POST /servers`,
   puis `POST /servers/{id}/connect` et `POST /servers/{id}/sync`. Le serveur
   ajouté devient actif ; en cas d'échec, il est supprimé pour éviter un
   orphelin. Suppression via `DELETE /servers/{id}`.
3. **Bibliothèque** (`src/app/(tabs)/index.tsx`) : `GET /media` filtré par le
   serveur actif, avec recherche `q`, filtre `type` et miniatures construites
   depuis les ports/protocoles renvoyés par le backend.
4. **Lecteur** (`src/app/player/[mediaId].tsx`) : `GET /media/{id}`, création
   d'une session `POST /streams`, lecture du `stream_url` renvoyé, puis
   `DELETE /streams/{id}` à la sortie de l'écran. Le mode `auto` laisse le
   backend choisir (`hls_vod` → `hls` → `http` → `rtsp` → `webrtc`) ; le
   sélecteur de protocole permet de forcer un mode disponible.

## Architecture

```text
src/
|- app/                     écrans expo-router
|  |- (auth)/               connexion, inscription, mot de passe
|  |- (tabs)/               bibliothèque, serveurs, réglages
|  '- player/[mediaId].tsx  lecteur vidéo / audio
|- core/
|  |- api/baseApi.ts        base RTK Query, JWT, refresh, tags
|  '- storage/              jetons sécurisés
|- features/
|  |- auth/                 session et formulaires
|  |- servers/              types, API, stockage du serveur actif
|  |- media/                types et API de la médiathèque
|  |- streams/              types et API des sessions de lecture
|  '- player/components/    lecteurs WebRTC et RTSP natif
|- components/              composants partagés (dont CarteMedia)
'- theme/                   couleurs, espacements, rayons, typographie
```

### Contrat de données

Les réponses brutes du backend sont typées en `Api*` (snake_case) puis
normalisées en objets camelCase pour les écrans. Exemple : `server_id` devient
`serverId`, `stream_url` devient `streamUrl`.

### État local vs état serveur

- Le backend possède les serveurs, les médias et les sessions.
- Seul l'identifiant du **serveur actif** est conservé dans `AsyncStorage`
  (`src/features/servers/services/activeServerStorage.ts`), car c'est une
  préférence propre à l'appareil.

### Plan de contrôle vs plan média

Les routes `/api/v1` protégées par JWT servent de plan de contrôle : elles
décident quel média et quel mode sont autorisés, puis renvoient un `stream_url`.
La miniature et le flux sont ensuite lus **directement sur le serveur LAN**
(Nginx ou MediaMTX), ce qui évite de faire transiter la vidéo par FastAPI.

### Compatibilité React Compiler

`app.json` active `experiments.reactCompiler`. react-hook-form 7.x n'étant pas
encore compatible avec le compilateur, les écrans `register`, `login` et
`forgot-password` portent la directive `"use no memo"`. Ne pas la retirer avant
le passage à react-hook-form v8 (décision D13).

## Vérifications

```bash
pnpm run typecheck
pnpm run lint
npx expo-doctor
```

Il n'existe pas encore de tests automatisés côté mobile ; la validation repose
sur TypeScript, ESLint et `expo-doctor` (20/20 au dernier passage).

## Limites connues

- Le backend pilote désormais MediaMTX (statut réel et arrêt des lecteurs),
  mais le mobile n'interroge pas encore `GET /streams/{id}` : une session
  MediaMTX reste `starting` en base tant qu'aucun client ne demande son statut.
  La lecture et l'arrêt fonctionnent ; seul l'affichage persistant est en
  retard.
- Les miniatures dépendent du serveur LAN et ne sont pas mises en cache hors
  ligne.
- Aucun test end-to-end mobile pour l'instant.
