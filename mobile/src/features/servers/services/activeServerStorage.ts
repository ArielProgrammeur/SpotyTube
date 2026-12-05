
import AsyncStorage from '@react-native-async-storage/async-storage';

const ACTIVE_SERVER_KEY = 'spotytube.active_server';


export const activeServerStorage = {
  async getActiveId(): Promise<string | null> {
    return AsyncStorage.getItem(ACTIVE_SERVER_KEY);
  },

  async setActiveId(id: string | null): Promise<void> {
    if (id === null) {
      await AsyncStorage.removeItem(ACTIVE_SERVER_KEY);
      return;
    }

    await AsyncStorage.setItem(ACTIVE_SERVER_KEY, id);
  },
};
