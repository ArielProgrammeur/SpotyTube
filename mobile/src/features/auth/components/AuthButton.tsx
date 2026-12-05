
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { colors } from '@/theme/colors';
import { fontFamilies } from '@/theme/typography';
import { radius } from '@/theme/radius';
import { spacing } from '@/theme/spacing';

type AuthButtonProps = {
  readonly title: string;
  readonly onPress: () => void;
  readonly loading?: boolean;
  readonly disabled?: boolean;
  readonly loadingTitle?: string;
  readonly accessibilityLabel?: string;
};

export default function AuthButton({
  title,
  onPress,
  loading = false,
  disabled = false,
  loadingTitle = 'Traitement en cours...',
  accessibilityLabel,
}: AuthButtonProps) {
  const isDisabled = disabled || loading;
  const currentLabel = loading ? loadingTitle : title;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      android_ripple={{
        color: 'rgba(255, 255, 255, 0.16)',
        borderless: false,
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? currentLabel}
      accessibilityState={{
        disabled: isDisabled,
        busy: loading,
      }}
      style={({ pressed }) => [
        styles.button,
        isDisabled && styles.disabled,
        pressed && !isDisabled && styles.pressed,
      ]}
    >
      {loading ? (
        <View style={styles.loadingContent}>
          <ActivityIndicator
            color={colors.text.primary}
            size="small"
          />
          <Text style={styles.text}>
            {currentLabel}
          </Text>
        </View>
      ) : (
        <Text style={styles.text}>
          {title}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 56,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand.primary,
    borderRadius: radius.medium,
    paddingHorizontal: spacing.lg,
    overflow: 'hidden',
    shadowColor: colors.brand.primary,
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 3,
  },

  text: {
    color: colors.text.primary,
    fontFamily: fontFamilies.semibold,
    fontSize: 15,
    lineHeight: 21,
  },

  loadingContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },

  disabled: {
    opacity: 0.55,
    shadowOpacity: 0,
    elevation: 0,
  },

  pressed: {
    opacity: 0.88,
    backgroundColor: colors.brand.accent,
    transform: [{ scale: 0.98 }],
  },
});
