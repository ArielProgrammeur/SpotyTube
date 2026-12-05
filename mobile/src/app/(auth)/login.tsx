
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';

import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { Link, useRouter } from 'expo-router';

import AppLogo from '@/components/branding/AppLogo';

import { tokenStorage } from '@/core/storage/tokenStorage';
import { getApiErrorMessage } from '@/core/api/apiErrors';

import {
  normalizeUser,
  useLoginMutation,
} from '@/features/auth/services/authApi';

import { setUser } from '@/features/auth/slices/authSlice';
import { useAppDispatch } from '@/store/hooks';

import AuthInput from '@/features/auth/components/AuthInput';
import AuthButton from '@/features/auth/components/AuthButton';

import {
  loginSchema,
  type LoginFormValues,
} from '@/features/auth/schemas/login.schema';

import { colors } from '@/theme/colors';
import { fontFamilies } from '@/theme/typography';

export default function LoginScreen() {
  // react-hook-form 7.x n'est pas encore compatible avec le React Compiler.
  // On exclut ce composant de la compilation automatique (cf. FAQ RHF).
  'use no memo';

  const router = useRouter();
  const dispatch = useAppDispatch();

  const [login] = useLoginMutation();

  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
    mode: 'onTouched',
  });



const submitLogin = async (values: LoginFormValues): Promise<void> => {
  const totalTimer = '[AUTH TIMING] Durée totale';
  let activeTimer = '[AUTH TIMING] API';

  console.time(totalTimer);
  console.time(activeTimer);

  try {
    const response = await login(values).unwrap();

    console.timeEnd(activeTimer);

    activeTimer = '[AUTH TIMING] Stockage des tokens';
    console.time(activeTimer);

    await tokenStorage.saveTokens(
      response.access_token,
      response.refresh_token,
    );

    console.timeEnd(activeTimer);

    activeTimer = '[AUTH TIMING] Redux';
    console.time(activeTimer);

    dispatch(setUser(normalizeUser(response.user)));

    console.timeEnd(activeTimer);

    activeTimer = '[AUTH TIMING] Navigation';
    console.time(activeTimer);

    router.replace('/(tabs)');

    console.timeEnd(activeTimer);
  } catch (error: unknown) {
    console.timeEnd(activeTimer);

    Alert.alert(
      'Connexion impossible',
      getApiErrorMessage(
        error,
        'Adresse e-mail ou mot de passe invalide.',
      ),
    );
  } finally {
    console.timeEnd(totalTimer);
  }
};

const onSubmit = handleSubmit(
  submitLogin,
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
    <SafeAreaView
      style={styles.safeArea}
      edges={['top', 'bottom']}
    >
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={
            Platform.OS === 'ios' ? 'interactive' : 'on-drag'
          }
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.content}>
            <View style={styles.brandSection}>
              <AppLogo
                variant="wordmark"
                width={190}
                accessibilityLabel="SpotyTube"
              />

              <View style={styles.brandBadge}>
                <View style={styles.brandIndicator} />

                <Text style={styles.brandEyebrow}>
                  VOTRE MÉDIATHÈQUE PRIVÉE
                </Text>
              </View>

              <View style={styles.introduction}>
                <Text style={styles.title}>
                  Bon retour parmi nous.
                </Text>

                <Text style={styles.subtitle}>
                  Retrouvez vos contenus multimédias et
                  accédez à vos serveurs locaux depuis
                  un seul espace.
                </Text>
              </View>
            </View>

            <View style={styles.formCard}>
              <View style={styles.formHeader}>
                <Text style={styles.formTitle}>
                  Connectez-vous
                </Text>

                <Text style={styles.formSubtitle}>
                  Entrez vos identifiants pour continuer.
                </Text>
              </View>

              <View style={styles.form}>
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
                      textContentType="emailAddress"
                      returnKeyType="next"
                    />
                  )}
                />

                <Controller
                  control={control}
                  name="password"
                  render={({
                    field: { onChange, onBlur, value },
                    fieldState: { error },
                  }) => (
                    <AuthInput
                      label="Mot de passe"
                      placeholder="Saisissez votre mot de passe"
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      error={error?.message}
                      secureTextEntry
                      autoCapitalize="none"
                      autoComplete="current-password"
                      textContentType="password"
                      returnKeyType="done"
                      onSubmitEditing={() => {void onSubmit();}}
                    />
                  )}
                />

                <View style={styles.forgotPasswordContainer}>
                  <Link href="/(auth)/forgot-password" asChild>
                    <Pressable
                      accessibilityRole="link"
                      hitSlop={8}
                    >
                      <Text style={styles.link}>
                        Mot de passe oublié ?
                      </Text>
                    </Pressable>
                  </Link>
                </View>

                <AuthButton
                  title="Se connecter"
                  loadingTitle="Connexion en cours..."
                  onPress={handlePress}
                  loading={isSubmitting}
                  disabled={isSubmitting}
                />
              </View>
            </View>

            <View style={styles.footer}>
              <Text style={styles.footerText}>
                Vous n&apos;avez pas encore de compte ?
              </Text>

              <Link href="/(auth)/register" asChild>
                <Pressable
                  accessibilityRole="link"
                  hitSlop={8}
                >
                  <Text style={styles.link}>
                    Créer un compte
                  </Text>
                </Pressable>
              </Link>
            </View>

            <View style={styles.legalContainer}>
              <View style={styles.legalDivider} />

              <Text style={styles.legal}>
                STREAM · PLAY · ENJOY
              </Text>

              <Text style={styles.legalCaption}>
                PRIVATE MEDIA STREAMING BY A_P
              </Text>
            </View>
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
  keyboardContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 30,
  },
  content: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    gap: 30,
  },
  brandSection: {
    gap: 16,
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 9,
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: colors.background.border,
    borderRadius: 999,
    backgroundColor: colors.background.secondary,
  },
  brandIndicator: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.brand.primary,
  },
  brandEyebrow: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.medium,
    fontSize: 10,
    letterSpacing: 1.3,
  },
  introduction: {
    gap: 10,
  },
  title: {
    color: colors.text.primary,
    fontFamily: fontFamilies.bold,
    fontSize: 30,
    lineHeight: 38,
    letterSpacing: -0.8,
  },
  subtitle: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    lineHeight: 22,
    maxWidth: 380,
  },
  formCard: {
    width: '100%',
    padding: 20,
    gap: 24,
    borderWidth: 1,
    borderColor: colors.background.border,
    borderRadius: 20,
    backgroundColor: colors.background.secondary,
  },
  formHeader: {
    gap: 6,
  },
  formTitle: {
    color: colors.text.primary,
    fontFamily: fontFamilies.semibold,
    fontSize: 19,
    lineHeight: 26,
  },
  formSubtitle: {
    color: colors.text.muted,
    fontFamily: fontFamilies.regular,
    fontSize: 13,
    lineHeight: 19,
  },
  form: {
    gap: 20,
  },
  forgotPasswordContainer: {
    alignItems: 'flex-end',
    marginTop: -8,
  },
  link: {
    color: colors.brand.accent,
    fontFamily: fontFamilies.semibold,
    fontSize: 13,
    lineHeight: 20,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  footerText: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.regular,
    fontSize: 13,
    lineHeight: 20,
  },
  legalContainer: {
    alignItems: 'center',
    gap: 8,
  },
  legalDivider: {
    width: 40,
    height: 2,
    borderRadius: 2,
    marginBottom: 4,
    backgroundColor: colors.brand.primary,
  },
  legal: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.semibold,
    fontSize: 10,
    letterSpacing: 2,
  },
  legalCaption: {
    color: colors.text.muted,
    fontFamily: fontFamilies.regular,
    fontSize: 9,
    letterSpacing: 1.4,
  },
});
