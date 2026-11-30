
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';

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
    <View
      style={[
        styles.container,
        { aspectRatio },
      ]}
    >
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
        onLoadEnd={() => {
          setLoading(false);
        }}
        onError={handleError}
        onHttpError={handleHttpError}
        onRenderProcessGone={() => {
          setError(
            'Le processus du lecteur WebRTC a été interrompu.',
          );
          setLoading(false);
        }}
      />

      {loading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator
            size="large"
            color="#FFFFFF"
          />
          <Text style={styles.loadingText}>
            Connexion au flux WebRTC...
          </Text>
        </View>
      )}

      {Boolean(error) && (
        <View style={styles.errorOverlay}>
          <Text style={styles.errorTitle}>
            Lecture WebRTC impossible
          </Text>

          <Text style={styles.errorMessage}>
            {error}
          </Text>

          <Pressable
            onPress={handleReload}
            style={styles.reloadButton}
          >
            <Text style={styles.reloadButtonText}>
              Réessayer
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    minHeight: 220,
    overflow: 'hidden',
    borderRadius: 12,
    backgroundColor: '#000000',
  },
  webviewContainer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  webview: {
    flex: 1,
    backgroundColor: '#000000',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#101827',
  },
  loadingText: {
    color: '#FFFFFF',
    fontSize: 13,
  },
  errorOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
    padding: 20,
    backgroundColor: '#101827',
  },
  errorTitle: {
    color: '#F87171',
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  errorMessage: {
    color: '#CBD5E1',
    fontSize: 13,
    textAlign: 'center',
  },
  reloadButton: {
    paddingVertical: 11,
    paddingHorizontal: 20,
    borderRadius: 8,
    backgroundColor: '#2563EB',
  },
  reloadButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
});
