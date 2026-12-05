import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Compass,
  Server,
  SlidersHorizontal,
} from 'lucide-react-native';

import { colors } from '@/theme/colors';
import { fontFamilies } from '@/theme/typography';
import { spacing } from '@/theme/spacing';

type TabIconProps = {
  readonly size: number;
  readonly focused: boolean;
};

function DiscoverTabIcon({ size, focused }: TabIconProps) {
  return (
    <Compass
      color={focused ? colors.brand.accent : colors.text.muted}
      size={size}
    />
  );
}

function ServersTabIcon({ size, focused }: TabIconProps) {
  return (
    <Server
      color={focused ? colors.brand.accent : colors.text.muted}
      size={size}
    />
  );
}

function SettingsTabIcon({ size, focused }: TabIconProps) {
  return (
    <SlidersHorizontal
      color={focused ? colors.brand.accent : colors.text.muted}
      size={size}
    />
  );
}

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, spacing.xs);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: colors.brand.accent,
        tabBarInactiveTintColor: colors.text.muted,
        tabBarStyle: {
          height: 66 + bottomInset,
          paddingTop: spacing.xs,
          paddingBottom: bottomInset,
          backgroundColor: colors.background.secondary,
          borderTopColor: colors.background.border,
          borderTopWidth: 1,
          elevation: 0,
        },
        tabBarLabelStyle: {
          fontFamily: fontFamilies.medium,
          fontSize: 11,
          marginTop: spacing.xxs,
        },
        tabBarIconStyle: {
          marginTop: spacing.xxs,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Découvrir', tabBarIcon: DiscoverTabIcon }}
      />
      <Tabs.Screen
        name="servers"
        options={{ title: 'Serveurs', tabBarIcon: ServersTabIcon }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: 'Réglages', tabBarIcon: SettingsTabIcon }}
      />
    </Tabs>
  );
}
