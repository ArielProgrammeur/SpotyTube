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
import type { VlcPlayer, VlcStatus } from 'rn-vlc-plyr';

import { colors, radius, spacing } from '@/theme';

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
    () => ({ uri, title, vlcOptions: RTSP_OPTIONS }),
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
    if (status !== 'error') return;
    onError(
      player.error?.message ?? 'Impossible de lire le flux RTSP.',
    );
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
            <ActivityIndicator size="large" color={colors.brand.accent} />
            <Text style={styles.loadingText}>{STATUS_LABELS[status]}</Text>
          </View>
        )}

        {hasError && (
          <View style={styles.errorOverlay}>
            <Text style={styles.errorTitle}>Flux RTSP indisponible</Text>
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
        <Text style={styles.statusText}>{STATUS_LABELS[status]}</Text>
      </View>

      <View style={styles.controls}>
        <Pressable
          onPress={handlePlayback}
          disabled={isBuffering && !hasError}
          style={({ pressed }) => [
            styles.controlButton,
            (isBuffering && !hasError) && styles.disabledButton,
            pressed && !(isBuffering && !hasError) && styles.pressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel={playbackLabel}
          accessibilityState={{ disabled: isBuffering && !hasError }}
        >
          <Text style={styles.controlButtonText}>{playbackLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: spacing.md,
  },
  videoContainer: {
    width: '100%',
    overflow: 'hidden',
    borderRadius: radius.large,
    borderWidth: 1,
    borderColor: colors.background.border,
    backgroundColor: colors.background.primary,
  },
  video: {
    ...StyleSheet.absoluteFill,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: 'rgba(0, 0, 0, 0.70)',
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
    padding: spacing.lg,
    gap: spacing.sm,
    backgroundColor: 'rgba(0, 0, 0, 0.88)',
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
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  statusIndicator: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
  },
  statusIndicatorActive: {
    backgroundColor: '#22C55E',
  },
  statusIndicatorInactive: {
    backgroundColor: colors.text.muted,
  },
  statusText: {
    color: colors.text.secondary,
    fontSize: 11,
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  controlButton: {
    minHeight: 42,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    borderRadius: radius.medium,
    backgroundColor: colors.background.elevated,
    borderWidth: 1,
    borderColor: colors.background.border,
  },
  controlButtonText: {
    color: colors.text.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.72,
  },
});
