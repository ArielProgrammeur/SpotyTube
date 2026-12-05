
import { useState } from 'react';

import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';

import { Eye, EyeOff } from 'lucide-react-native';

import { colors } from '@/theme/colors';
import { fontFamilies } from '@/theme/typography';

type AuthInputProps = Omit<
  TextInputProps,
  'value' | 'onChangeText' | 'secureTextEntry'
> & {
  readonly label: string;
  readonly value: string;
  readonly onChangeText: (value: string) => void;
  readonly error?: string;
  readonly secureTextEntry?: boolean;
};

export default function AuthInput({
  label,
  value,
  onChangeText,
  error,
  secureTextEntry = false,
  onFocus,
  onBlur,
  accessibilityHint,
  ...inputProps
}: AuthInputProps) {
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  const isSecure = secureTextEntry && !isPasswordVisible;

  const handleFocus: NonNullable<TextInputProps['onFocus']> = (
    event,
  ) => {
    setIsFocused(true);
    onFocus?.(event);
  };

  const handleBlur: NonNullable<TextInputProps['onBlur']> = (
    event,
  ) => {
    setIsFocused(false);
    onBlur?.(event);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>
        {label}
      </Text>

      <View
        style={[
          styles.inputContainer,
          isFocused && styles.inputFocused,
          error && styles.inputError,
        ]}
      >
        <TextInput
          {...inputProps}
          value={value}
          onChangeText={onChangeText}
          onFocus={handleFocus}
          onBlur={handleBlur}
          secureTextEntry={isSecure}
          accessibilityLabel={label}
          accessibilityHint={error ?? accessibilityHint}
          placeholderTextColor={colors.text.muted}
          selectionColor={colors.brand.primary}
          cursorColor={colors.brand.primary}
          style={styles.input}
        />

        {secureTextEntry && (
          <Pressable
            onPress={() =>
              setIsPasswordVisible((previous) => !previous)
            }
            accessibilityRole="button"
            accessibilityLabel={
              isPasswordVisible
                ? 'Masquer le mot de passe'
                : 'Afficher le mot de passe'
            }
            accessibilityState={{
              selected: isPasswordVisible,
            }}
            hitSlop={4}
            style={styles.visibilityButton}
          >
            {isPasswordVisible ? (
              <EyeOff
                color={colors.text.secondary}
                size={20}
              />
            ) : (
              <Eye
                color={colors.text.secondary}
                size={20}
              />
            )}
          </Pressable>
        )}
      </View>

      {Boolean(error) && (
        <Text
          style={styles.errorText}
          accessibilityRole="alert"
        >
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: 8,
  },
  label: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    lineHeight: 19,
  },
  inputContainer: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background.elevated,
    borderWidth: 1,
    borderColor: colors.background.border,
    borderRadius: 12,
    paddingLeft: 16,
    paddingRight: 6,
  },
  inputFocused: {
    borderColor: colors.brand.primary,
  },
  inputError: {
    borderColor: colors.status.error,
  },
  input: {
    flex: 1,
    minHeight: 54,
    color: colors.text.primary,
    fontFamily: fontFamilies.regular,
    fontSize: 15,
    paddingVertical: 12,
  },
  visibilityButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  errorText: {
    color: colors.status.error,
    fontFamily: fontFamilies.regular,
    fontSize: 12,
    lineHeight: 18,
  },
});
