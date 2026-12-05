import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';

import { colors, radius, spacing } from '@/theme';

interface WebRtcPlayerProps {
  readonly uri: string;
  readonly aspectRatio?: number;
}

export default function WebRtcPlayer({
  uri,
  aspectRatio = 16 / 9,
}: WebRtcPlayerProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const readerUrl = `${uri}${uri.includes('?') ? '&' : '?'}controls=true&muted=false&autoplay=true&playsinline=true`;

  const handleReload = () => {
    setError(null);
    setLoading(true);
    setReloadKey((current) => current + 1);
  };

  const handleError = (event: {
    nativeEvent: { description?: string };
  }) => {
    setLoading(false);
    setError(
      event.nativeEvent.description ||
        'Impossible de se connecter au flux WebRTC.',
    );
  };

  const handleHttpError = (event: {
    nativeEvent: {
      statusCode: number;
      description?: string;
    };
  }) => {
    const { statusCode, description } = event.nativeEvent;
    setLoading(false);
    setError(
      description ||
        `Le serveur WebRTC a répondu avec le statut ${statusCode}.`,
    );
  };

  return (
    <View style={[styles.container, { aspectRatio }]}>
      <WebView
        key={reloadKey}
        source={{ uri: readerUrl }}
        style={styles.webview}
        containerStyle={styles.webviewContainer}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        allowsFullscreenVideo
        mediaPlaybackRequiresUserAction={false}
        mixedContentMode="compatibility"
        onLoadStart={() => {
          setLoading(true);
          setError(null);
        }}
        onLoadEnd={() => setLoading(false)}
        onError={handleError}
        onHttpError={handleHttpError}
        onRenderProcessGone={() => {
          setError('Le processus du lecteur WebRTC a été interrompu.');
          setLoading(false);
        }}
      />

      {loading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color={colors.brand.accent} />
          <Text style={styles.loadingText}>Connexion au flux WebRTC...</Text>
        </View>
      )}

      {Boolean(error) && (
        <View style={styles.errorOverlay}>
          <Text style={styles.errorTitle}>Lecture WebRTC impossible</Text>
          <Text style={styles.errorMessage}>{error}</Text>
          <Pressable
            onPress={handleReload}
            style={({ pressed }) => [
              styles.reloadButton,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Réessayer la connexion WebRTC"
          >
            <Text style={styles.reloadButtonText}>Réessayer</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    overflow: 'hidden',
    borderRadius: radius.large,
    borderWidth: 1,
    borderColor: colors.background.border,
    backgroundColor: colors.background.primary,
  },
  webviewContainer: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  webview: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: 'rgba(0, 0, 0, 0.76)',
  },
  loadingText: {
    color: colors.text.primary,
    fontSize: 13,
    textAlign: 'center',
  },
  errorOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    backgroundColor: 'rgba(0, 0, 0, 0.90)',
  },
  errorTitle: {
    color: colors.status.error,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  errorMessage: {
    color: colors.text.secondary,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  reloadButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.medium,
    backgroundColor: colors.brand.primary,
  },
  reloadButtonText: {
    color: colors.text.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.72,
  },
});
