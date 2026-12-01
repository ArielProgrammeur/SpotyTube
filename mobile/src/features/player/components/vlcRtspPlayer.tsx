
import { useCallback, useEffect, useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  VlcPlayerView,
  useVlcPlayer,
  useVlcPlayerStatus,
} from 'rn-vlc-plyr';

import type {
  VlcPlayer,
  VlcStatus,
} from 'rn-vlc-plyr';

interface VlcRtspPlayerProps {
  readonly uri: string;
  readonly title: string;
  readonly aspectRatio: number;
  readonly onError: (message: string) => void;
}

const RTSP_OPTIONS = [
  ':rtsp-tcp',
  ':network-caching=1500',
];

const STATUS_LABELS: Record<VlcStatus, string> = {
  idle: 'Initialisation du lecteur...',
  opening: 'Connexion au flux RTSP...',
  buffering: 'Mise en mémoire tampon...',
  playing: 'Lecture en cours',
  paused: 'Lecture en pause',
  stopped: 'Lecture arrêtée',
  ended: 'Lecture terminée',
  error: 'Une erreur est survenue',
};

function configureVlcPlayer(player: VlcPlayer): void {
  player.autoPlay = true;
  player.volume = 100;
  player.muted = false;
  player.loop = false;
  player.timeUpdateInterval = 500;
}

export default function VlcRtspPlayer({
  uri,
  title,
  aspectRatio,
  onError,
}: VlcRtspPlayerProps) {
  const source = useMemo(
    () => ({
      uri,
      title,
      vlcOptions: RTSP_OPTIONS,
    }),
    [uri, title],
  );

  const player = useVlcPlayer(source, configureVlcPlayer);

  const status = useVlcPlayerStatus(player);

  const isBuffering =
    status === 'idle' ||
    status === 'opening' ||
    status === 'buffering';

  const isPlaying = status === 'playing';
  const hasError = status === 'error';

  useEffect(() => {
    if (status !== 'error') {
      return;
    }

    const message =
      player.error?.message ??
      'Impossible de lire le flux RTSP.';

    onError(message);
  }, [status, player, onError]);

  const handlePlayback = useCallback(() => {
    if (status === 'playing') {
      player.pause();
      return;
    }

    player.play();
  }, [player, status]);

  let playbackLabel = 'Lecture';

  if (hasError) {
    playbackLabel = 'Réessayer';
  } else if (isPlaying) {
    playbackLabel = 'Pause';
  }

  return (
    <View style={styles.container}>
      <View style={[styles.videoContainer, { aspectRatio }]}>
        <VlcPlayerView
          player={player}
          style={styles.video}
          resizeMode="contain"
          surfaceType="texture"
          keepScreenOn
        />

        {isBuffering && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator
              size="large"
              color="#FFFFFF"
            />

            <Text style={styles.loadingText}>
              {STATUS_LABELS[status]}
            </Text>
          </View>
        )}

        {hasError && (
          <View style={styles.errorOverlay}>
            <Text style={styles.errorTitle}>
              Flux RTSP indisponible
            </Text>

            <Text style={styles.errorMessage}>
              {player.error?.message ??
                'Vérifie la connexion au serveur multimédia.'}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.statusContainer}>
        <View
          style={[
            styles.statusIndicator,
            isPlaying
              ? styles.statusIndicatorActive
              : styles.statusIndicatorInactive,
          ]}
        />

        <Text style={styles.statusText}>
          {STATUS_LABELS[status]}
        </Text>
      </View>

      <View style={styles.controls}>
        <Pressable
          onPress={handlePlayback}
          disabled={isBuffering && !hasError}
          style={[
            styles.controlButton,
            styles.primaryButton,
            isBuffering && !hasError && styles.disabledButton,
          ]}
          accessibilityRole="button"
          accessibilityLabel={playbackLabel}
        >
          <Text style={styles.primaryButtonText}>
            {playbackLabel}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: 12,
  },
  videoContainer: {
    width: '100%',
    overflow: 'hidden',
    borderRadius: 12,
    backgroundColor: '#000000',
  },
  video: {
    width: '100%',
    height: '100%',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
  },
  loadingText: {
    color: '#FFFFFF',
    fontSize: 14,
    textAlign: 'center',
  },
  errorOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    gap: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
  },
  errorTitle: {
    color: '#F87171',
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  errorMessage: {
    color: '#FCA5A5',
    fontSize: 13,
    textAlign: 'center',
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusIndicatorActive: {
    backgroundColor: '#22C55E',
  },
  statusIndicatorInactive: {
    backgroundColor: '#94A3B8',
  },
  statusText: {
    color: '#94A3B8',
    fontSize: 12,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  controlButton: {
    paddingVertical: 11,
    paddingHorizontal: 17,
    borderRadius: 9,
    backgroundColor: '#334155',
  },
  primaryButton: {
    backgroundColor: '#2563EB',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.5,
  },
});
