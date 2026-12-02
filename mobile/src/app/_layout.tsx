
import { useEffect } from 'react';

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { Provider } from 'react-redux';

import {
  useFonts,
  Geist_400Regular,
  Geist_500Medium,
  Geist_600SemiBold,
  Geist_700Bold,
} from '@expo-google-fonts/geist';

import { store } from '../store';
import { useAppSelector } from '@/store/hooks';

import AuthSessionManager from '@/features/auth/components/AuthSessionManager';

import { colors } from '@/theme/colors';

// Maintient le splash natif visible jusqu'au chargement des polices.
void SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const isAuthenticated = useAppSelector(
    (state) => state.auth.isAuthenticated,
  );

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: {
          backgroundColor: colors.background.primary,
        },
      }}
    >
      <Stack.Screen name="index" />

      <Stack.Protected
        guard={!isAuthenticated}
        redirectTo="/(tabs)"
      >
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      <Stack.Protected
        guard={isAuthenticated}
        redirectTo="/(auth)/login"
      >
        <Stack.Screen name="(tabs)" />

        <Stack.Screen
          name="player/[mediaId]"
          options={{
            presentation: 'fullScreenModal',
            animation: 'slide_from_bottom',
          }}
        />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    Geist_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hide();
    }
  }, [fontsLoaded, fontError]);

  // On n'affiche aucun écran avant que les polices soient prêtes.
  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <Provider store={store}>
      <StatusBar style="light" />

      <AuthSessionManager>
        <RootNavigator />
      </AuthSessionManager>
    </Provider>
  );
}
