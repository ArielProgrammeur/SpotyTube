
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import AppLogo from '@/components/branding/AppLogo';
import AuthInput from '@/features/auth/components/AuthInput';
import AuthButton from '@/features/auth/components/AuthButton';

import {
  registerSchema,
  type RegisterFormValues,
} from '@/features/auth/schemas/register.schema';

import { colors } from '@/theme/colors';
import { fontFamilies } from '@/theme/typography';
import { spacing } from '@/theme/spacing';
import { radius } from '@/theme/radius';

import { tokenStorage } from '@/core/storage/tokenStorage';
import { getApiErrorMessage } from '@/core/api/apiErrors';
import {
  normalizeUser,
  useRegisterMutation,
} from '@/features/auth/services/authApi';
import { setUser } from '@/features/auth/slices/authSlice';
import { useAppDispatch } from '@/store/hooks';

export default function RegisterScreen() {
  // react-hook-form 7.x n'est pas encore compatible avec le React Compiler.
  // On exclut ce composant de la compilation automatique (cf. FAQ RHF).
  'use no memo';

  const router = useRouter();
  const dispatch = useAppDispatch();
  const [registerUser] = useRegisterMutation();

  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      username: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
    mode: 'onTouched',
  });

  const submitRegistration = async (
    values: RegisterFormValues,
  ): Promise<void> => {
    try {
      const response = await registerUser({
        username: values.username,
        email: values.email,
        password: values.password,
      }).unwrap();

      await tokenStorage.saveTokens(
        response.access_token,
        response.refresh_token,
      );

      dispatch(setUser(normalizeUser(response.user)));
      router.replace('/(tabs)');
    } catch (error: unknown) {
      Alert.alert(
        'Inscription impossible',
        getApiErrorMessage(
          error,
          'Impossible de créer votre compte. Veuillez réessayer.',
        ),
      );
    }
  };

  const onSubmit = handleSubmit(
    submitRegistration,
    (errors) => {
      const firstError = Object.values(errors).find(
        (fieldError) => fieldError?.message,
      );

      Alert.alert(
        'Formulaire incomplet',
        firstError?.message ??
          'Vérifiez les informations saisies puis réessayez.',
      );
    },
  );

  const handlePress = (): void => {
    void onSubmit();
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          keyboardDismissMode={
            Platform.OS === 'ios' ? 'interactive' : 'on-drag'
          }
        >
          <View style={styles.content}>
            <View style={styles.header}>
              <AppLogo variant="wordmark" width={190} />

              <View style={styles.introduction}>
                <View style={styles.eyebrow}>
                  <View style={styles.eyebrowIndicator} />
                  <Text style={styles.eyebrowText}>
                    CRÉATION DE COMPTE
                  </Text>
                </View>

                <Text style={styles.title}>
                  Rejoignez votre univers .
                </Text>

                <Text style={styles.subtitle}>
                  Créez votre compte pour retrouver votre expérience
                  SpotyTube en un seul endroit.
                </Text>
              </View>
            </View>

            <View style={styles.formCard}>
              <View style={styles.formHeader}>
                <Text style={styles.formTitle}>
                  Informations du compte
                </Text>

                <Text style={styles.formDescription}>
                  Renseignez vos informations pour commencer.
                </Text>
              </View>

              <View style={styles.formSection}>
                <Text style={styles.sectionLabel}>
                  IDENTITÉ
                </Text>

                <View style={styles.fields}>
                  <Controller
                    control={control}
                    name="username"
                    render={({
                      field: { onChange, onBlur, value },
                      fieldState: { error },
                    }) => (
                      <AuthInput
                        label="Nom d'utilisateur"
                        placeholder="Votre nom d'utilisateur"
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        error={error?.message}
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="username-new"
                        returnKeyType="next"
                      />
                    )}
                  />

                  <Controller
                    control={control}
                    name="email"
                    render={({
                      field: { onChange, onBlur, value },
                      fieldState: { error },
                    }) => (
                      <AuthInput
                        label="Adresse e-mail"
                        placeholder="exemple@email.com"
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        error={error?.message}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="email"
                        returnKeyType="next"
                      />
                    )}
                  />
                </View>
              </View>

              <View style={styles.sectionDivider} />

              {/* Account security */}
              <View style={styles.formSection}>
                <Text style={styles.sectionLabel}>
                  SÉCURITÉ DU COMPTE
                </Text>

                <View style={styles.fields}>
                  <Controller
                    control={control}
                    name="password"
                    render={({
                      field: { onChange, onBlur, value },
                      fieldState: { error },
                    }) => (
                      <AuthInput
                        label="Mot de passe"
                        placeholder="8 caractères minimum"
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        error={error?.message}
                        secureTextEntry
                        autoCapitalize="none"
                        autoComplete="new-password"
                        returnKeyType="next"
                      />
                    )}
                  />

                  <Controller
                    control={control}
                    name="confirmPassword"
                    render={({
                      field: { onChange, onBlur, value },
                      fieldState: { error },
                    }) => (
                      <AuthInput
                        label="Confirmer le mot de passe"
                        placeholder="Saisissez à nouveau votre mot de passe"
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        error={error?.message}
                        secureTextEntry
                        autoCapitalize="none"
                        autoComplete="new-password"
                        returnKeyType="done"
                      />
                    )}
                  />
                </View>
              </View>

              <View style={styles.submitContainer}>
                <AuthButton
                  title="Créer mon compte"
                  onPress={handlePress}
                  loading={isSubmitting}
                  disabled={isSubmitting}
                />
              </View>
            </View>

            <View style={styles.footer}>
              <Text style={styles.footerText}>
                Vous avez déjà un compte ?
              </Text>

              <Link href="/(auth)/login" asChild>
                <Text accessibilityRole="link" style={styles.link}>
                  Se connecter
                </Text>
              </Link>
            </View>

            <Text style={styles.legal}>
              SPOTYTUBE · PRIVATE MEDIA STREAMING BY A_P
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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

  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
  },

  content: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    gap: spacing.xl,
  },

  header: {
    gap: spacing.lg,
  },

  introduction: {
    gap: spacing.md,
  },

  eyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },

  eyebrowIndicator: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.brand.primary,
  },

  eyebrowText: {
    color: colors.brand.accent,
    fontFamily: fontFamilies.semibold,
    fontSize: 10,
    letterSpacing: 1.5,
  },

  title: {
    color: colors.text.primary,
    fontFamily: fontFamilies.bold,
    fontSize: 27,
    lineHeight: 34,
    letterSpacing: -0.7,
  },

  subtitle: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    lineHeight: 21,
  },

  formCard: {
    backgroundColor: colors.background.secondary,
    borderWidth: 1,
    borderColor: colors.background.border,
    borderRadius: radius.extraLarge,
    padding: spacing.lg,
    gap: spacing.lg,
  },

  formHeader: {
    gap: spacing.xs,
  },

  formTitle: {
    color: colors.text.primary,
    fontFamily: fontFamilies.semibold,
    fontSize: 18,
    letterSpacing: -0.3,
  },

  formDescription: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.regular,
    fontSize: 12,
    lineHeight: 18,
  },

  formSection: {
    gap: spacing.md,
  },

  sectionLabel: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.semibold,
    fontSize: 10,
    letterSpacing: 1.3,
  },

  fields: {
    gap: spacing.md,
  },

  sectionDivider: {
    height: 1,
    backgroundColor: colors.background.border,
  },

  submitContainer: {
    marginTop: spacing.xs,
  },

  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },

  footerText: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.regular,
    fontSize: 13,
  },

  link: {
    color: colors.brand.accent,
    fontFamily: fontFamilies.semibold,
    fontSize: 13,
  },

  legal: {
    color: colors.text.muted,
    fontFamily: fontFamilies.medium,
    fontSize: 9,
    letterSpacing: 1.2,
    textAlign: 'center',
  },
});
