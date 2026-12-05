
import type { MediaServer } from '@/features/servers/types/server.types';

export function formatHostForUrl(host: string): string {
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

/**
 * Build an absolute URL for an asset (thumbnail, image) served by a LAN
 * server, using the HTTP protocol configuration discovered by the backend.
 */
export function buildServerAssetUrl(
  server: MediaServer | null | undefined,
  path: string | null | undefined,
): string | null {
  if (!server || !path) {
    return null;
  }

  const httpConfig = server.protocols.http;
  const scheme = httpConfig?.scheme ?? 'http';
  const port = httpConfig?.port ?? server.port;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  return `${scheme}://${formatHostForUrl(server.host)}:${port}${normalizedPath}`;
}
