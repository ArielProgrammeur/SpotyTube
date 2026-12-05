
import { baseApi } from '@/core/api/baseApi';

import type {
  ApiServerHealthResponse,
  ApiServerResponse,
  ApiServerSyncResponse,
  CreateServerInput,
  MediaServer,
  ServerHealth,
  ServerSyncResult,
} from '@/features/servers/types/server.types';

export function normalizeServer(server: ApiServerResponse): MediaServer {
  return {
    id: server.id,
    name: server.name,
    host: server.host,
    port: server.port,
    protocol: server.protocol,
    catalogPath: server.catalog_path,
    protocols: server.protocols ?? {},
    status: server.status,
    lastCheckedAt: server.last_checked_at,
    lastError: server.last_error,
    createdAt: server.created_at,
    updatedAt: server.updated_at,
  };
}

export function normalizeServerHealth(
  health: ApiServerHealthResponse,
): ServerHealth {
  return {
    id: health.id,
    status: health.status,
    host: health.host,
    port: health.port,
    checkedAt: health.checked_at,
    latencyMs: health.latency_ms,
    error: health.error,
    protocols: health.protocols ?? {},
  };
}

export function normalizeServerSync(
  sync: ApiServerSyncResponse,
): ServerSyncResult {
  return {
    serverId: sync.server_id,
    added: sync.added,
    updated: sync.updated,
    markedUnavailable: sync.marked_unavailable,
    total: sync.total,
    syncedAt: sync.synced_at,
  };
}

export const serverApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listServers: builder.query<MediaServer[], void>({
      query: () => 'servers',
      transformResponse: (response: ApiServerResponse[]) =>
        response.map(normalizeServer),
      providesTags: ['Server'],
    }),

    createServer: builder.mutation<MediaServer, CreateServerInput>({
      query: (input) => ({
        url: 'servers',
        method: 'POST',
        body: {
          name: input.name,
          host: input.host,
          port: input.port,
          protocol: input.protocol ?? 'http',
          catalog_path: input.catalogPath ?? '/catalog.json',
        },
      }),
      transformResponse: (response: ApiServerResponse) =>
        normalizeServer(response),
      invalidatesTags: ['Server'],
    }),

    deleteServer: builder.mutation<void, string>({
      query: (serverId) => ({
        url: `servers/${serverId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Server', 'Media', 'Stream'],
    }),

    checkServerHealth: builder.mutation<ServerHealth, string>({
      query: (serverId) => ({
        url: `servers/${serverId}/health`,
        method: 'GET',
      }),
      transformResponse: (response: ApiServerHealthResponse) =>
        normalizeServerHealth(response),
      invalidatesTags: ['Server'],
    }),

    connectServer: builder.mutation<MediaServer, string>({
      query: (serverId) => ({
        url: `servers/${serverId}/connect`,
        method: 'POST',
      }),
      transformResponse: (response: ApiServerResponse) =>
        normalizeServer(response),
      invalidatesTags: ['Server'],
    }),

    syncServer: builder.mutation<ServerSyncResult, string>({
      query: (serverId) => ({
        url: `servers/${serverId}/sync`,
        method: 'POST',
      }),
      transformResponse: (response: ApiServerSyncResponse) =>
        normalizeServerSync(response),
      invalidatesTags: ['Server', 'Media'],
    }),
  }),
  overrideExisting: false,
});

export const {
  useListServersQuery,
  useCreateServerMutation,
  useDeleteServerMutation,
  useCheckServerHealthMutation,
  useConnectServerMutation,
  useSyncServerMutation,
} = serverApi;
