
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  useRouter,
  useLocalSearchParams,
} from 'expo-router';

import { useEvent } from 'expo';

import {
  useVideoPlayer,
  VideoView,
} from 'expo-video';

import {
  useAudioPlayer,
  useAudioPlayerStatus,
} from 'expo-audio';

import { loadCatalogue, urlMedia } from '@/services/api';
import { serverStorage } from '@/features/servers/services/serverStorage';

import WebRtcPlayer from '@/features/player/components/webRtcPlayer';
import VlcRtspPlayer from '@/features/player/components/vlcRtspPlayer';

import type { MediaServer } from '@/features/servers/types/server.types';
import type {
  Catalogue,
  Media,
  Protocole,
} from '@/types/catalogue';

import { formateDuration } from '@/utils/format';

// ==================================================
// TYPES
// ==================================================

type VideoProtocol = Extract<
  Protocole,
  'http' | 'hls' | 'hls_vod' | 'rtsp' | 'webrtc'
>;

type VideoPlayerInstance = ReturnType<typeof useVideoPlayer>;
type AudioPlayerInstance = ReturnType<typeof useAudioPlayer>;
type AudioStatus = ReturnType<typeof useAudioPlayerStatus>;

interface PlaybackContext {
  readonly server: MediaServer;
  readonly catalogue: Catalogue;
  readonly media: Media;
  readonly serverName: string;
}

interface ProtocolSelectorProps {
  readonly media: Media;
  readonly catalogue: Catalogue;
  readonly selectedProtocol: VideoProtocol;
  readonly disabled: boolean;
  readonly onSelect: (protocol: VideoProtocol) => void;
}

interface VideoContentProps {
  readonly context: PlaybackContext;
  readonly protocol: VideoProtocol;
  readonly player: VideoPlayerInstance;
  readonly loading: boolean;
  readonly onRtspError: (message: string) => void;
}

interface AudioContentProps {
  readonly status: AudioStatus;
  readonly onPlayback: () => void;
  readonly onSeekBackward: () => void;
  readonly onSeekForward: () => void;
}

interface PlayerErrorProps {
  readonly message: string;
  readonly onFallback?: () => void;
}

// ==================================================
// CONSTANTES
// ==================================================

const VIDEO_PROTOCOLS: {
  readonly value: VideoProtocol;
  readonly label: string;
}[] = [
  { value: 'http', label: 'HTTP' },
  { value: 'hls_vod', label: 'HLS VOD' },
  { value: 'hls', label: 'HLS Live' },
  { value: 'rtsp', label: 'RTSP' },
  { value: 'webrtc', label: 'WebRTC' },
];

// ==================================================
// SERVICES ET UTILITAIRES
// ==================================================

async function loadPlaybackContext(
  mediaId: string | undefined,
): Promise<PlaybackContext> {
  if (!mediaId) {
    throw new Error('Identifiant du média manquant.');
  }

  const servers = await serverStorage.getAll();
  const activeServerId = await serverStorage.getActiveId();

  const server = servers.find(
    (item) => item.id === activeServerId,
  );

  if (!server) {
    throw new Error('Aucun serveur actif.');
  }

  const catalogue = await loadCatalogue(server);

  const media = catalogue.items.find(
    (item) => item.id === mediaId,
  );

  if (!media) {
    throw new Error('Média introuvable dans le catalogue.');
  }

  return {
    server,
    catalogue,
    media,
    serverName: server.name,
  };
}

function getInitialProtocol(media: Media): VideoProtocol {
  if (media.paths.hls_vod) {
    return 'hls_vod';
  }

  if (media.paths.hls) {
    return 'hls';
  }

  if (media.paths.http) {
    return 'http';
  }

  if (media.paths.rtsp) {
    return 'rtsp';
  }

  if (media.paths.webrtc) {
    return 'webrtc';
  }

  return 'http';
}

function getProtocolDescription(
  protocol: VideoProtocol,
): string {
  const descriptions: Record<VideoProtocol, string> = {
    http: 'Lecture directe du fichier vidéo.',
    hls_vod: 'Streaming HLS à la demande avec durée fixe.',
    hls: 'Streaming HLS continu via MediaMTX.',
    rtsp: 'Streaming RTSP natif via VLC et MediaMTX.',
    webrtc: 'Streaming interactif à faible latence via WebRTC.',
  };

  return descriptions[protocol];
}

function getErrorMessage(
  cause: unknown,
  fallback: string,
): string {
  if (cause instanceof Error) {
    return cause.message;
  }

  return fallback;
}

async function startVideoPlayback(
  context: PlaybackContext,
  protocol: VideoProtocol,
  player: VideoPlayerInstance,
  isActive: () => boolean,
): Promise<void> {

  if (protocol === 'rtsp' || protocol === 'webrtc') {
    return;
  }

  const uri = urlMedia(
    context.server,
    context.catalogue,
    protocol,
    context.media,
  );

  if (!uri) {
    throw new Error(
      `Le protocole ${protocol} est indisponible.`,
    );
  }

  const contentType =
    protocol === 'http'
      ? 'progressive' as const
      : 'hls' as const;

  await player.replaceAsync({
    uri,
    contentType,
  });

  if (isActive()) {
    player.play();
  }
}

function startAudioPlayback(
  context: PlaybackContext,
  player: AudioPlayerInstance,
): void {
  const uri = urlMedia(
    context.server,
    context.catalogue,
    'http',
    context.media,
  );

  if (!uri) {
    throw new Error('Adresse HTTP audio indisponible.');
  }

  player.replace(uri);
  player.play();
}

async function startPlayback(
  context: PlaybackContext,
  protocol: VideoProtocol,
  videoPlayer: VideoPlayerInstance,
  audioPlayer: AudioPlayerInstance,
  isActive: () => boolean,
): Promise<void> {
  videoPlayer.pause();
  audioPlayer.pause();

  if (context.media.type === 'video') {
    await startVideoPlayback(
      context,
      protocol,
      videoPlayer,
      isActive,
    );

    return;
  }

  startAudioPlayback(context, audioPlayer);
}

function ProtocolSelector({
  media,
  catalogue,
  selectedProtocol,
  disabled,
  onSelect,
}: ProtocolSelectorProps) {
  return (
    <View style={styles.protocolSection}>
      <Text style={styles.sectionTitle}>
        Protocole de lecture
      </Text>

      <View style={styles.protocolControls}>
        {VIDEO_PROTOCOLS.map((protocol) => {
          const available = Boolean(
            media.paths[protocol.value] &&
            catalogue.protocols[protocol.value],
          );

          const selected =
            selectedProtocol === protocol.value;

          return (
            <Pressable
              key={protocol.value}
              onPress={() => onSelect(protocol.value)}
              disabled={!available || disabled}
              style={[
                styles.protocolButton,
                selected && styles.protocolButtonActive,
                !available && styles.protocolButtonDisabled,
              ]}
            >
              <Text
                style={[
                  styles.protocolButtonText,
                  selected && styles.protocolButtonTextActive,
                  !available && styles.disabledText,
                ]}
              >
                {protocol.label}
              </Text>

              {!available && (
                <Text style={styles.disabledText}>
                  Indisponible
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.protocolDescription}>
        {getProtocolDescription(selectedProtocol)}
      </Text>
    </View>
  );
}

function VideoContent({
  context,
  protocol,
  player,
  loading,
  onRtspError,
}: VideoContentProps) {
  const { media } = context;

  let aspectRatio = 16 / 9;

  if (media.width && media.height) {
    aspectRatio = media.width / media.height;
  }

  if (protocol === 'rtsp') {
    const uri = urlMedia(
      context.server,
      context.catalogue,
      'rtsp',
      media,
    );

    if (!uri) {
      return (
        <Text style={styles.errorText}>
          Flux RTSP indisponible.
        </Text>
      );
    }

    return (
      <VlcRtspPlayer
        key={uri}
        uri={uri}
        title={media.title}
        aspectRatio={aspectRatio}
        onError={onRtspError}
      />
    );
  }

  if (protocol === 'webrtc') {
    const uri = urlMedia(
      context.server,
      context.catalogue,
      'webrtc',
      media,
    );

    if (!uri) {
      return (
        <Text style={styles.errorText}>
          Flux WebRTC indisponible.
        </Text>
      );
    }

    return (
      <WebRtcPlayer
        key={uri}
        uri={uri}
        aspectRatio={aspectRatio}
      />
    );
  }

  return (
    <View style={styles.videoContainer}>
      <VideoView
        player={player}
        style={[
          styles.video,
          { aspectRatio },
        ]}
        nativeControls
        contentFit="contain"
      />

      {loading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator
            size="large"
            color="#FFFFFF"
          />

          <Text style={styles.loadingText}>
            Préparation de la lecture...
          </Text>
        </View>
      )}
    </View>
  );
}

function AudioContent({
  status,
  onPlayback,
  onSeekBackward,
  onSeekForward,
}: AudioContentProps) {
  const playbackLabel = status.playing
    ? 'Pause'
    : 'Lecture';

  return (
    <View style={styles.audioContainer}>
      <Text style={styles.audioSymbol}>♫</Text>

      <Text style={styles.audioTitle}>
        Lecture audio
      </Text>

      {status.isBuffering && (
        <ActivityIndicator size="small" />
      )}

      <Text style={styles.secondaryText}>
        {formateDuration(status.currentTime)}
        {' / '}
        {formateDuration(status.duration)}
      </Text>

      <View style={styles.audioControls}>
        <Pressable
          onPress={onSeekBackward}
          disabled={!status.isLoaded}
          style={styles.secondaryButton}
        >
          <Text style={styles.secondaryButtonText}>
            -10 s
          </Text>
        </Pressable>

        <Pressable
          onPress={onPlayback}
          disabled={!status.isLoaded}
          style={styles.playButton}
        >
          <Text style={styles.playButtonText}>
            {playbackLabel}
          </Text>
        </Pressable>

        <Pressable
          onPress={onSeekForward}
          disabled={!status.isLoaded}
          style={styles.secondaryButton}
        >
          <Text style={styles.secondaryButtonText}>
            +10 s
          </Text>
        </Pressable>
      </View>

      {Boolean(status.error) && (
        <Text style={styles.errorText}>
          {status.error}
        </Text>
      )}
    </View>
  );
}

function PlayerError({
  message,
  onFallback,
}: PlayerErrorProps) {
  return (
    <View style={styles.errorContainer}>
      <Text style={styles.errorTitle}>
        Lecture impossible
      </Text>

      <Text style={styles.errorText}>
        {message}
      </Text>

      {onFallback && (
        <Pressable
          onPress={onFallback}
          style={styles.fallbackButton}
        >
          <Text style={styles.fallbackButtonText}>
            Basculer vers HTTP
          </Text>
        </Pressable>
      )}
    </View>
  );
}

export default function PlayerScreen() {
  const router = useRouter();

  const { mediaId } = useLocalSearchParams<{
    mediaId: string;
  }>();

  const [context, setContext] =
    useState<PlaybackContext | null>(null);

  const [selectedProtocol, setSelectedProtocol] =
    useState<VideoProtocol>('hls_vod');

  const [loading, setLoading] = useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const videoPlayer = useVideoPlayer(null);
  const audioPlayer = useAudioPlayer(null);

  const videoStatus = useEvent(
    videoPlayer,
    'statusChange',
    { status: videoPlayer.status },
  );

  const audioStatus = useAudioPlayerStatus(audioPlayer);

  // Chargement initial du média.
  useEffect(() => {
    let isActive = true;

    const execute = async () => {
      setLoading(true);
      setError(null);
      setContext(null);

      try {
        const result = await loadPlaybackContext(mediaId);

        if (!isActive) return;

        if (result.media.type === 'video') {
          setSelectedProtocol(
            getInitialProtocol(result.media),
          );
        }

        setContext(result);
      } catch (cause: unknown) {
        if (!isActive) return;

        setError(
          getErrorMessage(
            cause,
            'Impossible de charger le média.',
          ),
        );
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    };

    void execute();

    return () => {
      isActive = false;
    };
  }, [mediaId]);

  useEffect(() => {
    if (!context) return;

    let isActive = true;

    const execute = async () => {
      try {
        await startPlayback(
          context,
          selectedProtocol,
          videoPlayer,
          audioPlayer,
          () => isActive,
        );
      } catch (cause: unknown) {
        if (!isActive) return;

        setError(
          getErrorMessage(
            cause,
            'Impossible de démarrer la lecture.',
          ),
        );
      }
    };

    void execute();

    return () => {
      isActive = false;
      videoPlayer.pause();
      audioPlayer.pause();
    };
  }, [
    context,
    selectedProtocol,
    videoPlayer,
    audioPlayer,
  ]);

  const handleSelectProtocol = (
    protocol: VideoProtocol,
  ) => {
    if (
      !context?.media.paths[protocol] ||
      !context.catalogue.protocols[protocol]
    ) {
      return;
    }

    setError(null);
    setSelectedProtocol(protocol);
  };

  const handleUseHttp = () => {
    if (!context?.media.paths.http) return;

    setError(null);
    setSelectedProtocol('http');
  };

  const handleRtspError = useCallback(
    (message: string) => {
      setError(message);
    },
    [],
  );

  const handleAudioPlayback = () => {
    if (audioStatus.playing) {
      audioPlayer.pause();
      return;
    }

    audioPlayer.play();
  };

  const handleSeekBackward = () => {
    const position = Math.max(
      0,
      audioStatus.currentTime - 10,
    );

    void audioPlayer.seekTo(position);
  };

  const handleSeekForward = () => {
    const position = Math.min(
      audioStatus.duration,
      audioStatus.currentTime + 10,
    );

    void audioPlayer.seekTo(position);
  };

  const canUseHttpFallback = Boolean(
    context?.media.type === 'video' &&
    selectedProtocol !== 'http' &&
    context?.media.paths.http,
  );

  if (loading) {
    return (
      <View style={styles.fullStateContainer}>
        <ActivityIndicator size="large" />

        <Text style={styles.secondaryText}>
          Chargement du média...
        </Text>
      </View>
    );
  }

  if (!context) {
    return (
      <View style={styles.container}>
        <PlayerError
          message={error ?? 'Impossible de charger le média.'}
        />

        <Pressable
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Text style={styles.backButtonText}>
            ← Retour
          </Text>
        </Pressable>
      </View>
    );
  }

  const { media, serverName, catalogue } = context;

  const isVideo = media.type === 'video';

  const isLive = isVideo && selectedProtocol === 'hls';

  const isWebRtc = isVideo && selectedProtocol === 'webrtc';

  const isRtsp = isVideo && selectedProtocol === 'rtsp';

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Pressable
        onPress={() => router.back()}
        style={styles.backButton}
      >
        <Text style={styles.backButtonText}>
          ← Retour
        </Text>
      </Pressable>

      <View style={styles.content}>
        <Text style={styles.serverName}>
          Serveur : {serverName}
        </Text>

        <Text style={styles.title}>
          {media.title}
        </Text>

        <Text style={styles.secondaryText}>
          {isVideo ? 'Vidéo' : 'Audio'}
          {' · '}

          {isLive
            ? 'Diffusion continue'
            : formateDuration(media.duration)}
        </Text>

        {isVideo && (
          <ProtocolSelector
            media={media}
            catalogue={catalogue}
            selectedProtocol={selectedProtocol}
            disabled={videoStatus.status === 'loading'}
            onSelect={handleSelectProtocol}
          />
        )}

        {isVideo ? (
          <VideoContent
            context={context}
            protocol={selectedProtocol}
            player={videoPlayer}
            loading={videoStatus.status === 'loading'}
            onRtspError={handleRtspError}
          />
        ) : (
          <AudioContent
            status={audioStatus}
            onPlayback={handleAudioPlayback}
            onSeekBackward={handleSeekBackward}
            onSeekForward={handleSeekForward}
          />
        )}

        {Boolean(error) && (
          <PlayerError
            message={error ?? ''}
            onFallback={
              canUseHttpFallback
                ? handleUseHttp
                : undefined
            }
          />
        )}

        {isVideo &&
          !isWebRtc &&
          !isRtsp &&
          videoStatus.status === 'error' && (
            <Text style={styles.errorText}>
              Le lecteur vidéo a rencontré une erreur.
            </Text>
          )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 20,
    backgroundColor: '#101827',
  },
  content: {
    gap: 16,
  },
  fullStateContainer: {
    flex: 1,
    minHeight: 250,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#101827',
  },
  backButton: {
    alignSelf: 'flex-start',
    paddingVertical: 10,
    marginBottom: 20,
  },
  backButtonText: {
    color: '#93C5FD',
    fontSize: 16,
    fontWeight: '600',
  },
  serverName: {
    color: '#94A3B8',
    fontSize: 13,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 23,
    fontWeight: '700',
  },
  secondaryText: {
    color: '#94A3B8',
    fontSize: 14,
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  protocolSection: {
    gap: 10,
  },
  protocolControls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  protocolButton: {
    minWidth: 85,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 11,
    paddingHorizontal: 15,
    borderWidth: 1,
    borderColor: '#475569',
    borderRadius: 9,
    backgroundColor: '#1E293B',
  },
  protocolButtonActive: {
    borderColor: '#3B82F6',
    backgroundColor: '#1D4ED8',
  },
  protocolButtonDisabled: {
    opacity: 0.45,
  },
  protocolButtonText: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '600',
  },
  protocolButtonTextActive: {
    color: '#FFFFFF',
  },
  protocolDescription: {
    color: '#94A3B8',
    fontSize: 12,
  },
  disabledText: {
    color: '#94A3B8',
    fontSize: 10,
  },
  videoContainer: {
    width: '100%',
    overflow: 'hidden',
    borderRadius: 12,
    backgroundColor: '#000000',
  },
  video: {
    width: '100%',
    maxHeight: 420,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  loadingText: {
    color: '#FFFFFF',
    fontSize: 14,
  },
  audioContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    paddingVertical: 40,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#1E293B',
  },
  audioSymbol: {
    color: '#60A5FA',
    fontSize: 76,
  },
  audioTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
  },
  audioControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 12,
  },
  playButton: {
    backgroundColor: '#2563EB',
    paddingVertical: 13,
    paddingHorizontal: 22,
    borderRadius: 10,
  },
  playButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  secondaryButton: {
    backgroundColor: '#334155',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  secondaryButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  errorContainer: {
    gap: 12,
    padding: 16,
    borderRadius: 10,
    backgroundColor: '#3F1D2A',
  },
  errorTitle: {
    color: '#F87171',
    fontSize: 18,
    fontWeight: '700',
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 14,
    textAlign: 'center',
  },
  fallbackButton: {
    alignSelf: 'flex-start',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: '#2563EB',
  },
  fallbackButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
});
