
export type ServerStatus = 'unknown' | 'online' | 'offline' | 'error';

export type ServerProtocol = 'http';

export interface ServerProtocolConfig {
  scheme: string;
  port: number;
}


export interface ApiServerResponse {
  id: string;
  name: string;
  host: string;
  port: number;
  protocol: ServerProtocol;
  catalog_path: string;
  protocols: Record<string, ServerProtocolConfig>;
  status: ServerStatus;
  last_checked_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}


export interface MediaServer {
  id: string;
  name: string;
  host: string;
  port: number;
  protocol: ServerProtocol;
  catalogPath: string;
  protocols: Record<string, ServerProtocolConfig>;
  status: ServerStatus;
  lastCheckedAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateServerInput {
  name: string;
  host: string;
  port: number;
  protocol?: ServerProtocol;
  catalogPath?: string;
}

export interface ApiServerHealthResponse {
  id: string;
  status: ServerStatus;
  host: string;
  port: number;
  checked_at: string;
  latency_ms: number | null;
  error: string | null;
  protocols: Record<string, ServerProtocolConfig>;
}

export interface ServerHealth {
  id: string;
  status: ServerStatus;
  host: string;
  port: number;
  checkedAt: string;
  latencyMs: number | null;
  error: string | null;
  protocols: Record<string, ServerProtocolConfig>;
}

export interface ApiServerSyncResponse {
  server_id: string;
  added: number;
  updated: number;
  marked_unavailable: number;
  total: number;
  synced_at: string;
}

export interface ServerSyncResult {
  serverId: string;
  added: number;
  updated: number;
  markedUnavailable: number;
  total: number;
  syncedAt: string;
}
