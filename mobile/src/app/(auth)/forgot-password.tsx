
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
import { Link } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import AppLogo from '@/components/branding/AppLogo';
import AuthInput from '@/features/auth/components/AuthInput';
import AuthButton from '@/features/auth/components/AuthButton';

import {
  forgotPasswordSchema,
  type ForgotPasswordFormValues,
} from '@/features/auth/schemas/forgot-password.schema';

import { colors } from '@/theme/colors';
import { fontFamilies } from '@/theme/typography';
import { spacing } from '@/theme/spacing';
import { radius } from '@/theme/radius';

export default function ForgotPasswordScreen() {
  // react-hook-form 7.x n'est pas encore compatible avec le React Compiler.
  // On exclut ce composant de la compilation automatique (cf. FAQ RHF).
  'use no memo';

  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: '',
    },
    mode: 'onTouched',
  });

  const onSubmit = handleSubmit((values) => {
    Alert.alert(
      'Récupération indisponible',
      `La récupération du mot de passe par e-mail n'est pas encore activée. L'adresse ${values.email} pourra être utilisée lorsque ce service sera disponible.`,
    );
  });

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
                    RÉCUPÉRATION DU COMPTE
                  </Text>
                </View>

                <Text style={styles.title}>
                  Mot de passe oublié ?
                </Text>

                <Text style={styles.subtitle}>
                  Pas d&apos;inquiétude. Indiquez l&apos;adresse e-mail
                  associée à votre compte pour commencer la
                  récupération de votre accès.
                </Text>
              </View>
            </View>

            {/* Email form */}
            <View style={styles.formCard}>
              <View style={styles.formHeader}>
                <Text style={styles.formTitle}>
                  Votre adresse e-mail
                </Text>

                <Text style={styles.formDescription}>
                  Utilisez l&apos;adresse associée à votre compte SpotyTube.
                </Text>
              </View>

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
                    returnKeyType="done"
                    onSubmitEditing={() => {
                      void onSubmit();
                    }}
                  />
                )}
              />

              <AuthButton
                title="Vérifier mon adresse"
                onPress={onSubmit}
                loading={isSubmitting}
                disabled={isSubmitting}
              />
            </View>

            {/* Back to login */}
            <View style={styles.footer}>
              <Text style={styles.footerText}>
                Vous vous souvenez de votre mot de passe ?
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
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxl,
  },

  content: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    gap: spacing.xxxl,
  },

  header: {
    gap: spacing.xxl,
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
    fontSize: 28,
    lineHeight: 36,
    letterSpacing: -0.8,
  },

  subtitle: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    lineHeight: 22,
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
    textAlign: 'center',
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
