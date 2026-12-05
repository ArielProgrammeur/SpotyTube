
import { useState } from 'react';

import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import {
  CheckCircle2,
  Info,
  LockKeyhole,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  UserRound,
} from 'lucide-react-native';

import AppLogo from '@/components/branding/AppLogo';

import { colors } from '@/theme/colors';
import { fontFamilies } from '@/theme/typography';
import { spacing } from '@/theme/spacing';
import { radius } from '@/theme/radius';

import { baseApi } from '@/core/api/baseApi';
import { tokenStorage } from '@/core/storage/tokenStorage';

import { useLogoutMutation } from '@/features/auth/services/authApi';
import { clearAuth } from '@/features/auth/slices/authSlice';

import {
  useAppDispatch,
  useAppSelector,
} from '@/store/hooks';

export default function SettingsScreen() {
  const router = useRouter();
  const dispatch = useAppDispatch();

  const user = useAppSelector((state) => state.auth.user);

  const [logout, { isLoading }] = useLogoutMutation();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const busy = isLoading || isSigningOut;
  const accountVerified = user?.isVerified === true;

  const performLogout = async (): Promise<void> => {
    setIsSigningOut(true);

    let refreshToken: string | null = null;
    let remoteSessionRevoked = false;

    try {
      // 1. Retrieve the refresh token.
      refreshToken = await tokenStorage.getRefreshToken();

      // 2. Revoke the backend session when possible.
      if (refreshToken) {
        try {
          await logout(refreshToken).unwrap();
          remoteSessionRevoked = true;
        } catch {
          // Local logout must remain possible without network access.
        }
      }

      // 3. Clear locally stored tokens.
      await tokenStorage.clearTokens().catch(() => undefined);

      // 4. Reset Redux authentication state.
      dispatch(clearAuth());

      // 5. Clear cached user-specific API data.
      dispatch(baseApi.util.resetApiState());

      // 6. Return to the login screen.
      router.replace('/(auth)/login');

      if (refreshToken && !remoteSessionRevoked) {
        Alert.alert(
          'Déconnexion locale effectuée',
          "Votre session a été supprimée de cet appareil, mais le serveur n'a pas confirmé sa révocation. Reconnectez-vous au réseau pour vérifier la situation.",
        );
      }
    } finally {
      setIsSigningOut(false);
    }
  };

  const confirmLogout = (): void => {
    Alert.alert(
      'Déconnexion',
      'Voulez-vous vraiment vous déconnecter de SpotyTube ?',
      [
        {
          text: 'Annuler',
          style: 'cancel',
        },
        {
          text: 'Se déconnecter',
          style: 'destructive',
          onPress: () => {
            void performLogout();
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={['top']}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Brand identity */}
        <View style={styles.brandHeader}>
          <AppLogo variant="wordmark" width={176} />

          <View style={styles.versionBadge}>
            <Text style={styles.versionBadgeText}>
              V1.0.0
            </Text>
          </View>
        </View>

        {/* Screen heading */}
        <View style={styles.header}>
          <Text style={styles.eyebrow}>
            CONFIGURATION
          </Text>

          <Text style={styles.title}>
            Votre espace.
          </Text>

          <Text style={styles.description}>
            Gérez votre compte et consultez les informations
            de votre application SpotyTube.
          </Text>
        </View>

        {/* Account */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>
            MON COMPTE
          </Text>

          <View style={styles.profileCard}>
            <View style={styles.avatar}>
              <UserRound
                size={25}
                color={colors.brand.accent}
              />
            </View>

            <View style={styles.profileInfo}>
              <Text
                style={styles.username}
                numberOfLines={1}
              >
                {user?.username ?? 'Utilisateur'}
              </Text>

              <Text
                style={styles.email}
                numberOfLines={2}
              >
                {user?.email ?? 'Adresse e-mail non disponible'}
              </Text>

              <View
                style={[
                  styles.accountStatus,
                  accountVerified
                    ? styles.verifiedStatus
                    : styles.unverifiedStatus,
                ]}
              >
                {accountVerified ? (
                  <ShieldCheck
                    size={13}
                    color={colors.brand.accent}
                  />
                ) : (
                  <ShieldAlert
                    size={13}
                    color={colors.text.secondary}
                  />
                )}

                <Text
                  style={[
                    styles.accountStatusText,
                    accountVerified
                      ? styles.verifiedText
                      : styles.unverifiedText,
                  ]}
                >
                  {accountVerified
                    ? 'Compte vérifié'
                    : 'Compte non vérifié'}
                </Text>
              </View>
            </View>

            <View style={styles.accountIcon}>
              <CheckCircle2
                size={19}
                color={
                  accountVerified
                    ? colors.brand.accent
                    : colors.text.muted
                }
              />
            </View>
          </View>
        </View>

        {/* Preferences */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>
            PRÉFÉRENCES
          </Text>

          {/* Session information */}
          <View style={styles.optionCard}>
            <View style={styles.optionIcon}>
              <LockKeyhole
                size={21}
                color={colors.brand.accent}
              />
            </View>

            <View style={styles.optionInfo}>
              <Text style={styles.optionTitle}>
                Sécurité et session
              </Text>

              <Text style={styles.optionDescription}>
                Votre session SpotyTube est active sur cet appareil.
              </Text>
            </View>

            <View style={styles.statusBadge}>
              <View style={styles.statusIndicator} />

              <Text style={styles.statusBadgeText}>
                ACTIVE
              </Text>
            </View>
          </View>

          {/* Playback information */}
          <View style={styles.optionCard}>
            <View style={styles.optionIcon}>
              <Info
                size={21}
                color={colors.text.secondary}
              />
            </View>

            <View style={styles.optionInfo}>
              <Text style={styles.optionTitle}>
                Transcodage et lecture
              </Text>

              <Text style={styles.optionDescription}>
                Les préférences avancées de lecture ne sont
                pas encore configurables depuis cette page.
              </Text>

              <Text style={styles.comingSoon}>
                BIENTÔT DISPONIBLE
              </Text>
            </View>
          </View>
        </View>

        {/* Application information */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>
            APPLICATION
          </Text>

          <View style={styles.appInfoCard}>
            <View style={styles.appInfoIcon}>
              <AppLogo
                variant="symbol"
                width={42}
              />
            </View>

            <View style={styles.appInfoContent}>
              <Text style={styles.appName}>
                SpotyTube
              </Text>

              <Text style={styles.appDescription}>
                Private Media Streaming
              </Text>
            </View>

            <Text style={styles.appVersion}>
              1.0.0
            </Text>
          </View>
        </View>

        {/* Logout */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>
            SESSION
          </Text>

          <Pressable
            style={({ pressed }) => [
              styles.logoutButton,
              pressed && !busy && styles.logoutPressed,
              busy && styles.disabled,
            ]}
            onPress={confirmLogout}
            disabled={busy}
            android_ripple={{
              color: 'rgba(255,255,255,0.08)',
            }}
            accessibilityRole="button"
            accessibilityLabel="Se déconnecter de SpotyTube"
            accessibilityState={{
              disabled: busy,
              busy,
            }}
          >
            {busy ? (
              <ActivityIndicator
                size="small"
                color={colors.status.error}
              />
            ) : (
              <LogOut
                size={20}
                color={colors.status.error}
              />
            )}

            <Text style={styles.logoutText}>
              {busy
                ? 'Déconnexion en cours...'
                : 'Se déconnecter'}
            </Text>
          </Pressable>
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>
            SPOTYTUBE · PRIVATE MEDIA STREAMING BY A_P
          </Text>

          <Text style={styles.footerVersion}>
            Version 1.0.0
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },

  container: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },

  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.xl,
  },

  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  versionBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.background.secondary,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.background.border,
  },

  versionBadgeText: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.semibold,
    fontSize: 10,
    letterSpacing: 1,
  },

  header: {
    gap: spacing.sm,
  },

  eyebrow: {
    color: colors.brand.accent,
    fontFamily: fontFamilies.semibold,
    fontSize: 10,
    letterSpacing: 1.5,
  },

  title: {
    color: colors.text.primary,
    fontFamily: fontFamilies.bold,
    fontSize: 30,
    lineHeight: 38,
    letterSpacing: -0.8,
  },

  description: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    lineHeight: 22,
    maxWidth: 350,
  },

  section: {
    gap: spacing.md,
  },

  sectionLabel: {
    color: colors.text.muted,
    fontFamily: fontFamilies.semibold,
    fontSize: 10,
    letterSpacing: 1.3,
  },

  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: colors.background.secondary,
    borderRadius: radius.large,
    borderWidth: 1,
    borderColor: colors.background.border,
  },

  avatar: {
    width: 50,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background.elevated,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.background.border,
  },

  profileInfo: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xxs,
  },

  username: {
    color: colors.text.primary,
    fontFamily: fontFamilies.bold,
    fontSize: 16,
  },

  email: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.regular,
    fontSize: 12,
    lineHeight: 18,
  },

  accountStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },

  verifiedStatus: {
    opacity: 1,
  },

  unverifiedStatus: {
    opacity: 0.8,
  },

  accountStatusText: {
    fontFamily: fontFamilies.medium,
    fontSize: 11,
  },

  verifiedText: {
    color: colors.brand.accent,
  },

  unverifiedText: {
    color: colors.text.secondary,
  },

  accountIcon: {
    alignSelf: 'flex-start',
  },

  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.background.secondary,
    borderRadius: radius.large,
    borderWidth: 1,
    borderColor: colors.background.border,
  },

  optionIcon: {
    width: 43,
    height: 43,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background.elevated,
    borderRadius: radius.medium,
  },

  optionInfo: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },

  optionTitle: {
    color: colors.text.primary,
    fontFamily: fontFamilies.semibold,
    fontSize: 13,
  },

  optionDescription: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.regular,
    fontSize: 11,
    lineHeight: 17,
  },

  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: colors.background.elevated,
    borderRadius: radius.pill,
  },

  statusIndicator: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.brand.accent,
  },

  statusBadgeText: {
    color: colors.brand.accent,
    fontFamily: fontFamilies.semibold,
    fontSize: 8,
    letterSpacing: 0.7,
  },

  comingSoon: {
    alignSelf: 'flex-start',
    color: colors.text.muted,
    fontFamily: fontFamilies.semibold,
    fontSize: 9,
    letterSpacing: 0.8,
    marginTop: spacing.xxs,
  },

  appInfoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.background.secondary,
    borderRadius: radius.large,
    borderWidth: 1,
    borderColor: colors.background.border,
  },

  appInfoIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background.elevated,
    borderRadius: radius.medium,
  },

  appInfoContent: {
    flex: 1,
    gap: spacing.xxs,
  },

  appName: {
    color: colors.text.primary,
    fontFamily: fontFamilies.semibold,
    fontSize: 14,
  },

  appDescription: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.regular,
    fontSize: 11,
  },

  appVersion: {
    color: colors.text.muted,
    fontFamily: fontFamilies.medium,
    fontSize: 11,
  },

  logoutButton: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.background.secondary,
    borderRadius: radius.medium,
    borderWidth: 1,
    borderColor: colors.status.error,
    overflow: 'hidden',
  },

  logoutText: {
    color: colors.status.error,
    fontFamily: fontFamilies.semibold,
    fontSize: 14,
  },

  logoutPressed: {
    opacity: 0.75,
    transform: [{ scale: 0.99 }],
  },

  disabled: {
    opacity: 0.5,
  },

  footer: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingTop: spacing.md,
  },

  footerText: {
    color: colors.text.muted,
    fontFamily: fontFamilies.medium,
    fontSize: 9,
    letterSpacing: 1,
    textAlign: 'center',
  },

  footerVersion: {
    color: colors.text.muted,
    fontFamily: fontFamilies.regular,
    fontSize: 10,
  },
});
