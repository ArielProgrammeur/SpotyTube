
import {
  CATALOGUE_PATH,
  SERVER_REQUEST_TIMEOUT_MS,
} from '@/config/serveur';

import type { MediaServer } from '@/features/servers/types/server.types';
import type {
  Catalogue,
  Media,
  Protocole,
  ProtocolConfig,
} from '@/types/catalogue';

type ServerConnection = Pick<
  MediaServer,
  'host' | 'cataloguePort'
>;

const PROTOCOLS: readonly Protocole[] = [
  'http',
  'hls',
  'hls_vod',
  'rtsp',
  'webrtc',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

function isValidNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function validateProtocolConfig(
  value: unknown,
  protocol: Protocole,
): ProtocolConfig {
  if (!isRecord(value)) {
    throw new Error(
      `Configuration invalide pour le protocole ${protocol}.`,
    );
  }

  const { scheme, port } = value;

  if (
    typeof scheme !== 'string' ||
    scheme.trim().length === 0 ||
    !isValidNumber(port) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    throw new Error(
      `Paramètres invalides pour le protocole ${protocol}.`,
    );
  }

  return { scheme, port };
}

function validateMedia(value: unknown, index: number): Media {
  if (!isRecord(value)) {
    throw new Error(`Média invalide à la position ${index}.`);
  }

  const {
    id,
    type,
    title,
    duration,
    size_bytes,
    bitrate_kbps,
    audio_codec,
    video_codec,
    width,
    height,
    thumbnail,
    paths: rawPaths,
  } = value;

  if (
    typeof id !== 'string' ||
    id.length === 0 ||
    (type !== 'video' && type !== 'audio') ||
    typeof title !== 'string' ||
    !isValidNumber(duration) ||
    duration < 0 ||
    !isValidNumber(size_bytes) ||
    size_bytes < 0 ||
    !isValidNumber(bitrate_kbps) ||
    bitrate_kbps < 0
  ) {
    throw new Error(`Informations invalides pour le média ${index}.`);
  }

  if (
    audio_codec !== undefined &&
    audio_codec !== null &&
    typeof audio_codec !== 'string'
  ) {
    throw new Error(`Codec audio invalide pour ${id}.`);
  }

  if (video_codec !== undefined && typeof video_codec !== 'string') {
    throw new Error(`Codec vidéo invalide pour ${id}.`);
  }

  if (
    width !== undefined &&
    (!isValidNumber(width) || width <= 0)
  ) {
    throw new Error(`Largeur invalide pour ${id}.`);
  }

  if (
    height !== undefined &&
    (!isValidNumber(height) || height <= 0)
  ) {
    throw new Error(`Hauteur invalide pour ${id}.`);
  }

  if (
    thumbnail !== undefined &&
    thumbnail !== null &&
    typeof thumbnail !== 'string'
  ) {
    throw new Error(`Miniature invalide pour ${id}.`);
  }

  if (!isRecord(rawPaths)) {
    throw new Error(`Chemins invalides pour le média ${id}.`);
  }

  const paths: Partial<Record<Protocole, string>> = {};

  for (const protocol of PROTOCOLS) {
    const path = rawPaths[protocol];

    if (path !== undefined) {
      if (typeof path !== 'string' || !path.startsWith('/')) {
        throw new Error(
          `Chemin ${protocol} invalide pour le média ${id}.`,
        );
      }

      paths[protocol] = path;
    }
  }

  const media: Media = {
    id,
    type,
    title,
    duration,
    size_bytes,
    bitrate_kbps,
    audio_codec:
      typeof audio_codec === 'string' ? audio_codec : null,
    paths,
  };

  if (typeof video_codec === 'string') {
    media.video_codec = video_codec;
  }

  if (isValidNumber(width)) {
    media.width = width;
  }

  if (isValidNumber(height)) {
    media.height = height;
  }

  if (typeof thumbnail === 'string' || thumbnail === null) {
    media.thumbnail = thumbnail;
  }

  return media;
}

function validateCatalogue(value: unknown): Catalogue {
  if (!isRecord(value)) {
    throw new Error('Le catalogue reçu est invalide.');
  }

  const { version, generated, protocols: rawProtocols, items } = value;

  if (
    !isValidNumber(version) ||
    typeof generated !== 'string' ||
    !isRecord(rawProtocols) ||
    !Array.isArray(items)
  ) {
    throw new Error('La structure du catalogue est invalide.');
  }

  const protocols: Partial<Record<Protocole, ProtocolConfig>> = {};

  for (const protocol of PROTOCOLS) {
    const config = rawProtocols[protocol];

    if (config !== undefined) {
      protocols[protocol] = validateProtocolConfig(
        config,
        protocol,
      );
    }
  }

  if (!protocols.http) {
    throw new Error('Le protocole HTTP est absent du catalogue.');
  }

  return {
    version,
    generated,
    protocols,
    items: items.map((item, index) => validateMedia(item, index)),
  };
}

function formatHost(host: string): string {
  const normalizedHost = host.trim();

  if (
    normalizedHost.startsWith('[') &&
    normalizedHost.endsWith(']')
  ) {
    return normalizedHost;
  }

  if (normalizedHost.includes(':')) {
    return `[${normalizedHost}]`;
  }

  return normalizedHost;
}

function buildMediaUrl(
  server: ServerConnection,
  catalogue: Catalogue,
  protocol: Protocole,
  path: string | undefined,
): string | null {
  if (!path) {
    return null;
  }

  const config = catalogue.protocols[protocol];

  if (!config) {
    return null;
  }

  const normalizedPath = path.startsWith('/')
    ? path
    : `/${path}`;

  return `${config.scheme}://${formatHost(server.host)}:${config.port}${normalizedPath}`;
}

export async function loadCatalogue(
  server: ServerConnection,
): Promise<Catalogue> {
  const controller = new AbortController();

  const timeoutId = setTimeout(
    () => controller.abort(),
    SERVER_REQUEST_TIMEOUT_MS,
  );

  const host = formatHost(server.host);

  const url = `http://${host}:${server.cataloguePort}${CATALOGUE_PATH}`;

  try {
    const response = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(
        `Le serveur a répondu avec le statut HTTP ${response.status}.`,
      );
    }

    const data: unknown = await response.json();

    return validateCatalogue(data);
  } catch (error: unknown) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error(
        'Le délai de connexion au serveur a expiré.',
      );
    }

    if (error instanceof Error) {
      throw error;
    }

    throw new Error(
      'Impossible de récupérer le catalogue du serveur.',
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

export function urlMedia(
  server: ServerConnection,
  catalogue: Catalogue,
  protocol: Protocole,
  media: Media,
): string | null {
  return buildMediaUrl(
    server,
    catalogue,
    protocol,
    media.paths[protocol],
  );
}

export function urlMediaAsset(
  server: ServerConnection,
  catalogue: Catalogue,
  path: string,
): string | null {
  return buildMediaUrl(
    server,
    catalogue,
    'http',
    path,
  );
}
