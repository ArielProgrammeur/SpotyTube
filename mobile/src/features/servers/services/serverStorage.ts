
import AsyncStorage from '@react-native-async-storage/async-storage';

import type {
  MediaServer,
  NewMediaServer,
} from '@/features/servers/types/server.types';

const SERVERS_STORAGE_KEY = 'spotytube.saved_servers';
const ACTIVE_SERVER_KEY = 'spotytube.active_server';

function isMediaServer(value: unknown): value is MediaServer {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const server = value as Record<string, unknown>;

  return (
    typeof server.id === 'string' &&
    typeof server.name === 'string' &&
    typeof server.host === 'string' &&
    typeof server.cataloguePort === 'number' &&
    typeof server.createdAt === 'string'
  );
}

async function getAll(): Promise<MediaServer[]> {
  const raw = await AsyncStorage.getItem(SERVERS_STORAGE_KEY);

  if (!raw) {
    return [];
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Le stockage des serveurs est invalide.');
  }

  if (!Array.isArray(parsed) || !parsed.every(isMediaServer)) {
    throw new Error('Le format des serveurs enregistrés est invalide.');
  }

  return parsed;
}

export const serverStorage = {
  async getAll(): Promise<MediaServer[]> {
    return getAll();
  },

  async save(server: NewMediaServer): Promise<MediaServer> {
    const servers = await getAll();

    const host = server.host.trim();
    const name = server.name.trim() || host;
    const id = `${host.toLowerCase()}:${server.cataloguePort}`;

    const existing = servers.find((item) => item.id === id);

    const newServer: MediaServer = {
      id,
      name,
      host,
      cataloguePort: server.cataloguePort,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };

    const updatedServers = [
      newServer,
      ...servers.filter((item) => item.id !== id),
    ];

    await AsyncStorage.setItem(
      SERVERS_STORAGE_KEY,
      JSON.stringify(updatedServers),
    );

    return newServer;
  },

  async remove(id: string): Promise<void> {
    const servers = await getAll();
    const updatedServers = servers.filter(
      (server) => server.id !== id,
    );

    await AsyncStorage.setItem(
      SERVERS_STORAGE_KEY,
      JSON.stringify(updatedServers),
    );

    const activeId = await this.getActiveId();

    if (activeId === id) {
      await this.setActiveId(null);
    }
  },

  async getActiveId(): Promise<string | null> {
    return AsyncStorage.getItem(ACTIVE_SERVER_KEY);
  },

  async setActiveId(id: string | null): Promise<void> {
    if (id === null) {
      await AsyncStorage.removeItem(ACTIVE_SERVER_KEY);
      return;
    }

    const servers = await getAll();
    const serverExists = servers.some((server) => server.id === id);

    if (!serverExists) {
      throw new Error('Le serveur sélectionné est introuvable.');
    }

    await AsyncStorage.setItem(ACTIVE_SERVER_KEY, id);
  },
};
