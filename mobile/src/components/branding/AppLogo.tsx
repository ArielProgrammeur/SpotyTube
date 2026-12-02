
import {
  Image,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import SpotyTubeSymbol from '../../../assets/branding/spotytube-symbol.png';

import { colors } from '@/theme/colors';
import { fontFamilies } from '@/theme/typography';

export type AppLogoVariant = 'symbol' | 'wordmark' | 'lockup';

interface AppLogoProps {
  readonly variant?: AppLogoVariant;
  readonly width?: number;
  readonly style?: StyleProp<ViewStyle>;
  readonly accessibilityLabel?: string;
}

interface BrandTextProps {
  readonly fontSize: number;
  readonly taglineFontSize?: number;
}

function BrandName({ fontSize }: { readonly fontSize: number }) {
  return (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.72}
      allowFontScaling={false}
      style={[
        styles.brandName,
        {
          fontSize,
          lineHeight: fontSize * 1.25,
        },
      ]}
    >
      <Text style={styles.brandWhite}>Spoty</Text>
      <Text style={styles.brandRed}>Tube</Text>
    </Text>
  );
}

function BrandTagline({ fontSize }: { readonly fontSize: number }) {
  return (
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.8}
      allowFontScaling={false}
      style={[
        styles.tagline,
        {
          fontSize,
          lineHeight: fontSize * 1.6,
        },
      ]}
    >
      STREAM · PLAY · ENJOY
    </Text>
  );
}

function BrandText({
  fontSize,
  taglineFontSize = 7,
}: BrandTextProps) {
  return (
    <View style={styles.wordmarkTextContainer}>
      <BrandName fontSize={fontSize} />
      <BrandTagline fontSize={taglineFontSize} />
    </View>
  );
}

export default function AppLogo({
  variant = 'lockup',
  width = 200,
  style,
  accessibilityLabel = 'SpotyTube',
}: AppLogoProps) {
  if (variant === 'symbol') {
    return (
      <View style={[{ width, height: width }, style]}>
        <Image
          source={SpotyTubeSymbol}
          resizeMode="contain"
          accessible={false}
          style={styles.symbol}
        />
      </View>
    );
  }

  if (variant === 'wordmark') {
    const symbolSize = Math.min(width * 0.22, 52);
    const brandFontSize = Math.min(width * 0.12, 24);

    return (
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel}
        style={[
          styles.wordmarkContainer,
          { width },
          style,
        ]}
      >
        <Image
          source={SpotyTubeSymbol}
          resizeMode="contain"
          accessible={false}
          style={{
            width: symbolSize,
            height: symbolSize,
          }}
        />

        <BrandText
          fontSize={brandFontSize}
          taglineFontSize={7}
        />
      </View>
    );
  }

  const lockupSymbolSize = width * 0.48;
  const lockupFontSize = Math.min(width * 0.15, 24);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.lockupContainer,
        { width },
        style,
      ]}
    >
      <Image
        source={SpotyTubeSymbol}
        resizeMode="contain"
        accessible={false}
        style={{
          width: lockupSymbolSize,
          height: lockupSymbolSize,
        }}
      />

      <BrandText
        fontSize={lockupFontSize}
        taglineFontSize={8}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  symbol: {
    width: '100%',
    height: '100%',
  },

  wordmarkContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  wordmarkTextContainer: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: 3,
  },

  brandName: {
    width: '100%',
    flexShrink: 1,
    fontFamily: fontFamilies.bold,
    letterSpacing: -0.8,
    includeFontPadding: false,
  },

  brandWhite: {
    color: colors.text.primary,
  },

  brandRed: {
    color: colors.brand.primary,
  },

  tagline: {
    maxWidth: '100%',
    color: colors.text.secondary,
    fontFamily: fontFamilies.medium,
    letterSpacing: 0.8,
    includeFontPadding: false,
  },

  lockupContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});
