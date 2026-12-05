import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { GestureResponderEvent } from 'react-native';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';

import {
  AlertCircle,
  ArrowLeft,
  Check,
  Music2,
  Pause,
  Play,
  Radio,
  Server,
  SkipBack,
  SkipForward,
  Video,
} from 'lucide-react-native';

import AppLogo from '@/components/branding/AppLogo';
import { getApiErrorMessage } from '@/core/api/apiErrors';

import { useGetMediaQuery, useListMediaQuery } from '@/features/media/services/mediaApi';
import type { MediaItem } from '@/features/media/types/media.types';

import {
  useCreateStreamMutation,
  useStopStreamMutation,
} from '@/features/streams/services/streamApi';
import type {
  SelectedStreamMode,
  StreamMode,
  StreamSession,
} from '@/features/streams/types/stream.types';

import WebRtcPlayer from '@/features/player/components/webRtcPlayer';
import VlcRtspPlayer from '@/features/player/components/vlcRtspPlayer';

import { formateDuration } from '@/utils/format';
import { colors, radius, spacing } from '@/theme';

type VideoProtocol = SelectedStreamMode;

type VideoPlayerInstance = ReturnType<typeof useVideoPlayer>;
type AudioPlayerInstance = ReturnType<typeof useAudioPlayer>;
type AudioStatus = ReturnType<typeof useAudioPlayerStatus>;

interface ProtocolSelectorProps {
  readonly media: MediaItem;
  readonly selectedProtocol: VideoProtocol;
  readonly disabled: boolean;
  readonly onSelect: (protocol: VideoProtocol) => void;
}

interface VideoContentProps {
  readonly media: MediaItem;
  readonly protocol: VideoProtocol;
  readonly streamUrl: string;
  readonly player: VideoPlayerInstance;
  readonly loading: boolean;
  readonly onRtspError: (message: string) => void;
}

interface AudioContentProps {
  readonly status: AudioStatus;
  readonly title: string;
  readonly trackPosition: string;
  readonly canPlayPrevious: boolean;
  readonly canPlayNext: boolean;
  readonly onPlayback: () => void;
  readonly onPrevious: () => void;
  readonly onNext: () => void;
  readonly onSeek: (position: number) => void;
}

interface PlayerErrorProps {
  readonly message: string;
  readonly onFallback?: () => void;
}

interface PlayerHeaderProps {
  readonly statusLabel: string;
  readonly onBack: () => void;
}

const VIDEO_PROTOCOLS: {
  readonly value: VideoProtocol;
  readonly label: string;
}[] = [
  { value: 'http', label: 'HTTP' },
  { value: 'hls_vod', label: 'HLS VOD' },
  { value: 'hls', label: 'HLS LIVE' },
  { value: 'rtsp', label: 'RTSP' },
  { value: 'webrtc', label: 'WebRTC' },
];

// Un même cadre 16:9 est utilisé pour tous les protocoles afin d'éviter
// les variations de hauteur liées aux métadonnées parfois absentes ou erronées.
const VIDEO_ASPECT_RATIO = 16 / 9;

function getInitialProtocol(paths: Record<string, string>): VideoProtocol {
  if (paths.hls_vod) return 'hls_vod';
  if (paths.hls) return 'hls';
  if (paths.http) return 'http';
  if (paths.rtsp) return 'rtsp';
  if (paths.webrtc) return 'webrtc';
  return 'http';
}

function getProtocolDescription(protocol: VideoProtocol): string {
  const descriptions: Record<VideoProtocol, string> = {
    http: 'Lecture directe du fichier vidéo.',
    hls_vod: 'Streaming HLS à la demande avec durée fixe.',
    hls: 'Streaming HLS continu via MediaMTX.',
    rtsp: 'Streaming RTSP natif via VLC et MediaMTX.',
    webrtc: 'Streaming interactif à faible latence via WebRTC.',
  };

  return descriptions[protocol];
}

function resolveErrorMessage(cause: unknown, fallback: string): string {
  const apiMessage = getApiErrorMessage(cause, '');

  if (apiMessage) {
    return apiMessage;
  }

  if (cause instanceof Error && cause.message) {
    return cause.message;
  }

  return fallback;
}

function getPlaybackStatusLabel(
  media: MediaItem,
  protocol: VideoProtocol,
): string {
  if (media.type === 'audio') return 'AUDIO';

  switch (protocol) {
    case 'hls':
      return 'EN DIRECT';
    case 'webrtc':
      return 'WEBRTC';
    case 'rtsp':
      return 'RTSP NATIF';
    default:
      return 'LECTURE';
  }
}

async function startVideoPlayback(
  protocol: VideoProtocol,
  streamUrl: string,
  player: VideoPlayerInstance,
  isActive: () => boolean,
): Promise<void> {
  if (protocol === 'rtsp' || protocol === 'webrtc') return;

  const contentType =
    protocol === 'http' ? ('progressive' as const) : ('hls' as const);

  await player.replaceAsync({ uri: streamUrl, contentType });

  if (isActive()) player.play();
}

function startAudioPlayback(
  streamUrl: string,
  player: AudioPlayerInstance,
): void {
  player.replace(streamUrl);
  player.play();
}

async function startPlayback(
  media: MediaItem,
  protocol: VideoProtocol,
  streamUrl: string,
  videoPlayer: VideoPlayerInstance,
  audioPlayer: AudioPlayerInstance,
  isActive: () => boolean,
): Promise<void> {
  videoPlayer.pause();
  audioPlayer.pause();

  if (media.type === 'video') {
    await startVideoPlayback(protocol, streamUrl, videoPlayer, isActive);
    return;
  }

  startAudioPlayback(streamUrl, audioPlayer);
}

function PlayerHeader({ statusLabel, onBack }: PlayerHeaderProps) {
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Retour"
        onPress={onBack}
        android_ripple={{ color: 'rgba(255,255,255,0.08)' }}
        style={({ pressed }) => [
          styles.backButton,
          pressed && styles.pressed,
        ]}
      >
        <ArrowLeft size={20} color={colors.text.primary} />
      </Pressable>

      <AppLogo variant="wordmark" width={136} />

      <View style={styles.statusBadge}>
        <View style={styles.statusIndicator} />
        <Text style={styles.statusBadgeText}>{statusLabel}</Text>
      </View>
    </View>
  );
}

function ProtocolSelector({
  media,
  selectedProtocol,
  disabled,
  onSelect,
}: ProtocolSelectorProps) {
  return (
    <View style={styles.protocolSection}>
      <View style={styles.sectionHeading}>
        <View style={styles.sectionIcon}>
          <Radio size={17} color={colors.brand.accent} />
        </View>
        <View style={styles.sectionHeadingText}>
          <Text style={styles.sectionTitle}>Protocole de lecture</Text>
          <Text style={styles.sectionSubtitle}>
            Sélectionnez le mode de diffusion
          </Text>
        </View>
      </View>

      <View style={styles.protocolControls}>
        {VIDEO_PROTOCOLS.map((protocol) => {
          const available = Boolean(media.paths[protocol.value]);
          const selected = selectedProtocol === protocol.value;
          let availabilityLabel = 'Indisponible';

          if (available && selected) {
            availabilityLabel = 'Sélectionné';
          } else if (available) {
            availabilityLabel = 'Disponible';
          }

          return (
            <Pressable
              key={protocol.value}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled: !available || disabled }}
              onPress={() => onSelect(protocol.value)}
              disabled={!available || disabled}
              android_ripple={{ color: 'rgba(255,255,255,0.08)' }}
              style={({ pressed }) => [
                styles.protocolButton,
                selected && styles.protocolButtonActive,
                !available && styles.protocolButtonDisabled,
                pressed && available && styles.pressed,
              ]}
            >
              <View style={styles.protocolButtonTop}>
                <Text
                  style={[
                    styles.protocolButtonText,
                    selected && styles.protocolButtonTextActive,
                    !available && styles.disabledText,
                  ]}
                >
                  {protocol.label}
                </Text>
                {selected && (
                  <Check size={14} color={colors.brand.accent} />
                )}
              </View>
              <Text
                style={[
                  styles.protocolAvailability,
                  selected && styles.protocolAvailabilityActive,
                  !available && styles.disabledText,
                ]}
              >
                {availabilityLabel}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.protocolDescriptionContainer}>
        <View style={styles.descriptionIndicator} />
        <Text style={styles.protocolDescription}>
          {getProtocolDescription(selectedProtocol)}
        </Text>
      </View>
    </View>
  );
}

function VideoContent({
  media,
  protocol,
  streamUrl,
  player,
  loading,
  onRtspError,
}: VideoContentProps) {
  if (protocol === 'rtsp') {
    return (
      <VlcRtspPlayer
        key={streamUrl}
        uri={streamUrl}
        title={media.title}
        aspectRatio={VIDEO_ASPECT_RATIO}
        onError={onRtspError}
      />
    );
  }

  if (protocol === 'webrtc') {
    return (
      <WebRtcPlayer
        key={streamUrl}
        uri={streamUrl}
        aspectRatio={VIDEO_ASPECT_RATIO}
      />
    );
  }

  return (
    <View style={[styles.videoFrame, { aspectRatio: VIDEO_ASPECT_RATIO }]}>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        nativeControls
        contentFit="contain"
      />
      {loading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color={colors.brand.accent} />
          <Text style={styles.loadingText}>Préparation de la lecture...</Text>
        </View>
      )}
    </View>
  );
}

function AudioContent({
  status,
  title,
  trackPosition,
  canPlayPrevious,
  canPlayNext,
  onPlayback,
  onPrevious,
  onNext,
  onSeek,
}: AudioContentProps) {
  const [progressWidth, setProgressWidth] = useState(0);
  const progress = status.duration > 0
    ? Math.min(100, (status.currentTime / status.duration) * 100)
    : 0;

  const playbackLabel = status.playing
    ? 'Mettre en pause'
    : 'Reprendre la lecture';

  const handleProgressPress = (event: GestureResponderEvent) => {
    if (!status.isLoaded || status.duration <= 0 || progressWidth <= 0) {
      return;
    }

    const ratio = Math.max(
      0,
      Math.min(1, event.nativeEvent.locationX / progressWidth),
    );
    onSeek(ratio * status.duration);
  };

  return (
    <View style={styles.audioContainer}>
      <View style={styles.audioArtwork}>
        <View style={styles.audioArtworkInner}>
          <Music2 size={54} color={colors.brand.accent} strokeWidth={1.5} />
        </View>
        <View style={styles.audioArtworkBadge}>
          <View style={styles.statusIndicator} />
          <Text style={styles.audioArtworkBadgeText}>AUDIO</Text>
        </View>
      </View>

      <View style={styles.audioInformation}>
        <Text style={styles.audioTitle} numberOfLines={2}>
          {title}
        </Text>
        <Text style={styles.audioSubtitle}>{trackPosition}</Text>
      </View>

      {status.isBuffering && (
        <View style={styles.audioBuffering}>
          <ActivityIndicator size="small" color={colors.brand.accent} />
          <Text style={styles.audioBufferingText}>
            Chargement du flux audio...
          </Text>
        </View>
      )}

      <View style={styles.audioTimeline}>
        <Pressable
          accessibilityRole="adjustable"
          accessibilityLabel="Position dans la piste audio"
          accessibilityValue={{
            min: 0,
            max: Math.floor(status.duration || 0),
            now: Math.floor(status.currentTime || 0),
          }}
          accessibilityHint="Touchez la barre pour changer la position de lecture."
          disabled={!status.isLoaded || status.duration <= 0}
          onLayout={(event) => {
            setProgressWidth(event.nativeEvent.layout.width);
          }}
          onPress={handleProgressPress}
          style={styles.audioProgressTouchArea}
        >
          <View style={styles.audioProgressTrack}>
            <View
              style={[
                styles.audioProgressFill,
                { width: `${progress}%` },
              ]}
            />
          </View>
          <View
            style={[
              styles.audioProgressThumb,
              { left: `${progress}%` },
            ]}
          />
        </Pressable>

        <View style={styles.audioTimeLabels}>
          <Text style={styles.audioTime}>
            {formateDuration(status.currentTime)}
          </Text>
          <Text style={styles.audioTime}>
            {formateDuration(status.duration)}
          </Text>
        </View>
      </View>

      <View style={styles.audioControls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Piste précédente"
          accessibilityState={{ disabled: !canPlayPrevious }}
          onPress={onPrevious}
          disabled={!canPlayPrevious}
          style={({ pressed }) => [
            styles.trackButton,
            !canPlayPrevious && styles.controlDisabled,
            pressed && canPlayPrevious && styles.pressed,
          ]}
        >
          <SkipBack size={25} color={colors.text.primary} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={playbackLabel}
          accessibilityState={{ disabled: !status.isLoaded }}
          onPress={onPlayback}
          disabled={!status.isLoaded}
          android_ripple={{ color: 'rgba(255,255,255,0.2)' }}
          style={({ pressed }) => [
            styles.playButton,
            !status.isLoaded && styles.controlDisabled,
            pressed && status.isLoaded && styles.playButtonPressed,
          ]}
        >
          {status.playing ? (
            <Pause
              size={25}
              color={colors.text.primary}
              fill={colors.text.primary}
            />
          ) : (
            <Play
              size={25}
              color={colors.text.primary}
              fill={colors.text.primary}
            />
          )}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Piste suivante"
          accessibilityState={{ disabled: !canPlayNext }}
          onPress={onNext}
          disabled={!canPlayNext}
          style={({ pressed }) => [
            styles.trackButton,
            !canPlayNext && styles.controlDisabled,
            pressed && canPlayNext && styles.pressed,
          ]}
        >
          <SkipForward size={25} color={colors.text.primary} />
        </Pressable>
      </View>

      {Boolean(status.error) && (
        <View style={styles.audioError}>
          <AlertCircle size={17} color={colors.status.error} />
          <Text style={styles.errorText}>{status.error}</Text>
        </View>
      )}
    </View>
  );
}

function PlayerError({ message, onFallback }: PlayerErrorProps) {
  return (
    <View style={styles.errorContainer}>
      <View style={styles.errorIconContainer}>
        <AlertCircle size={22} color={colors.status.error} />
      </View>
      <View style={styles.errorContent}>
        <Text style={styles.errorTitle}>Lecture impossible</Text>
        <Text style={styles.errorText}>{message}</Text>
      </View>
      {onFallback && (
        <Pressable
          accessibilityRole="button"
          onPress={onFallback}
          android_ripple={{ color: 'rgba(255,255,255,0.12)' }}
          style={({ pressed }) => [
            styles.fallbackButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.fallbackButtonText}>Basculer vers HTTP</Text>
        </Pressable>
      )}
    </View>
  );
}

function LoadingState() {
  return (
    <View style={styles.stateContainer}>
      <ActivityIndicator size="large" color={colors.brand.accent} />
      <Text style={styles.stateTitle}>Chargement du média</Text>
      <Text style={styles.stateDescription}>
        Récupération du média et préparation de la session de lecture...
      </Text>
    </View>
  );
}

export default function PlayerScreen() {
  const router = useRouter();
  const { mediaId } = useLocalSearchParams<{ mediaId?: string }>();

  const mediaIdValue = typeof mediaId === 'string' ? mediaId : undefined;

  const {
    data: media,
    isLoading: mediaLoading,
    error: mediaError,
  } = useGetMediaQuery(mediaIdValue ?? '', {
    skip: !mediaIdValue,
  });

  const audioArgs = media?.type === 'audio'
    ? {
        serverId: media.serverId,
        type: 'audio' as const,
        pageSize: 100,
      }
    : undefined;

  const { data: audioPage } = useListMediaQuery(audioArgs, {
    skip: !media || media.type !== 'audio',
  });

  const [createStream] = useCreateStreamMutation();
  const [stopStream] = useStopStreamMutation();

  const [session, setSession] = useState<StreamSession | null>(null);
  const [selectedProtocol, setSelectedProtocol] =
    useState<VideoProtocol>('http');
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const videoPlayer = useVideoPlayer(null);
  const audioPlayer = useAudioPlayer(null);

  const videoStatus = useEvent(
    videoPlayer,
    'statusChange',
    { status: videoPlayer.status },
  );
  const audioStatus = useAudioPlayerStatus(audioPlayer);

  const sessionIdRef = useRef<string | null>(null);
  const requestIdRef = useRef(0);
  const loadedMediaIdRef = useRef<string | null>(null);

  const openStream = useCallback(
    async (mode: StreamMode): Promise<void> => {
      if (!media) return;

      const requestId = ++requestIdRef.current;

      setIsStarting(true);
      setError(null);

      try {
        const next = await createStream({
          mediaId: media.id,
          preferredMode: mode,
        }).unwrap();

        if (requestId !== requestIdRef.current) {
          void stopStream(next.id).unwrap().catch(() => undefined);
          return;
        }

        const previousId = sessionIdRef.current;
        sessionIdRef.current = next.id;
        setSession(next);

        if (next.mode) {
          setSelectedProtocol(next.mode);
        }

        if (previousId && previousId !== next.id) {
          void stopStream(previousId).unwrap().catch(() => undefined);
        }
      } catch (cause: unknown) {
        if (requestId !== requestIdRef.current) return;
        setError(
          resolveErrorMessage(
            cause,
            'Impossible de préparer la session de lecture.',
          ),
        );
      } finally {
        if (requestId === requestIdRef.current) {
          setIsStarting(false);
        }
      }
    },
    [createStream, media, stopStream],
  );

  useEffect(() => {
    if (!media || loadedMediaIdRef.current === media.id) return;

    loadedMediaIdRef.current = media.id;
    setSession(null);
    setSelectedProtocol(getInitialProtocol(media.paths));
    setError(null);

    void openStream('auto');
  }, [media, openStream]);

  useEffect(() => {
    return () => {
      const streamId = sessionIdRef.current;

      if (!streamId) return;

      sessionIdRef.current = null;
      void stopStream(streamId).unwrap().catch(() => undefined);
    };
  }, [stopStream]);

  const streamUrl = session?.streamUrl ?? null;

  useEffect(() => {
    if (!media || !streamUrl) return;

    let isActive = true;

    const execute = async () => {
      try {
        await startPlayback(
          media,
          selectedProtocol,
          streamUrl,
          videoPlayer,
          audioPlayer,
          () => isActive,
        );
      } catch (cause: unknown) {
        if (!isActive) return;
        setError(
          resolveErrorMessage(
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
    audioPlayer,
    media,
    selectedProtocol,
    streamUrl,
    videoPlayer,
  ]);

  const handleSelectProtocol = (protocol: VideoProtocol): void => {
    if (!media?.paths[protocol] || isStarting) {
      return;
    }

    setError(null);
    void openStream(protocol);
  };

  const handleUseHttp = () => {
    handleSelectProtocol('http');
  };

  const handleRtspError = useCallback((message: string) => {
    setError(message);
  }, []);

  const handleAudioPlayback = () => {
    if (audioStatus.playing) {
      audioPlayer.pause();
      return;
    }
    audioPlayer.play();
  };

  const handleAudioSeek = (position: number) => {
    void audioPlayer.seekTo(position);
  };

  const handleBack = () => router.back();

  if (mediaLoading || (!media && !mediaError)) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <LoadingState />
      </SafeAreaView>
    );
  }

  if (!media) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.errorScreen}>
          <PlayerHeader statusLabel="ERREUR" onBack={handleBack} />
          <View style={styles.errorScreenContent}>
            <PlayerError
              message={getApiErrorMessage(
                mediaError,
                'Impossible de charger le média.',
              )}
            />
            <Pressable
              accessibilityRole="button"
              onPress={handleBack}
              android_ripple={{ color: 'rgba(255,255,255,0.08)' }}
              style={({ pressed }) => [
                styles.secondaryBackButton,
                pressed && styles.pressed,
              ]}
            >
              <ArrowLeft size={17} color={colors.text.primary} />
              <Text style={styles.secondaryBackButtonText}>
                Retour au catalogue
              </Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const isVideo = media.type === 'video';
  const isLive = isVideo && selectedProtocol === 'hls';
  const isWebRtc = isVideo && selectedProtocol === 'webrtc';
  const isRtsp = isVideo && selectedProtocol === 'rtsp';
  const statusLabel = getPlaybackStatusLabel(media, selectedProtocol);
  const serverName = media.serverName ?? 'Serveur local';

  const audioTracks = audioPage?.items ?? [];
  const audioTrackIndex = audioTracks.findIndex(
    (item) => item.id === media.id,
  );
  const previousAudioTrack = audioTrackIndex > 0
    ? audioTracks[audioTrackIndex - 1]
    : undefined;
  const nextAudioTrack =
    audioTrackIndex >= 0 && audioTrackIndex < audioTracks.length - 1
      ? audioTracks[audioTrackIndex + 1]
      : undefined;

  const navigateToAudioTrack = (track: MediaItem | undefined) => {
    if (!track) return;
    audioPlayer.pause();
    setError(null);
    router.replace({
      pathname: '/player/[mediaId]',
      params: { mediaId: track.id },
    });
  };

  const trackPosition = audioTrackIndex >= 0
    ? `Piste ${audioTrackIndex + 1} sur ${audioTracks.length} · ${serverName}`
    : `Bibliothèque audio · ${serverName}`;

  const canUseHttpFallback = Boolean(
    isVideo &&
    selectedProtocol !== 'http' &&
    media.paths.http,
  );

  const videoLoading = isStarting || videoStatus.status === 'loading';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <PlayerHeader statusLabel={statusLabel} onBack={handleBack} />

        <View style={styles.content}>
          <View style={styles.mediaInformation}>
            <View style={styles.serverBadge}>
              <Server size={13} color={colors.text.secondary} />
              <Text style={styles.serverName} numberOfLines={1}>
                {serverName}
              </Text>
            </View>

            <Text style={styles.title}>{media.title}</Text>

            <View style={styles.mediaMetadata}>
              <View style={styles.mediaTypeBadge}>
                {isVideo ? (
                  <Video size={14} color={colors.brand.accent} />
                ) : (
                  <Music2 size={14} color={colors.brand.accent} />
                )}
                <Text style={styles.mediaTypeText}>
                  {isVideo ? 'VIDÉO' : 'AUDIO'}
                </Text>
              </View>
              <View style={styles.metadataSeparator} />
              <Text style={styles.secondaryText}>
                {isLive ? 'Diffusion continue' : formateDuration(media.duration)}
              </Text>
            </View>
          </View>

          <View style={styles.playerSection}>
            {isVideo ? (
              streamUrl ? (
                <VideoContent
                  media={media}
                  protocol={selectedProtocol}
                  streamUrl={streamUrl}
                  player={videoPlayer}
                  loading={videoLoading}
                  onRtspError={handleRtspError}
                />
              ) : (
                <View style={styles.videoUnavailable}>
                  {isStarting ? (
                    <ActivityIndicator
                      size="large"
                      color={colors.brand.accent}
                    />
                  ) : (
                    <AlertCircle size={24} color={colors.status.error} />
                  )}
                  <Text style={styles.errorText}>
                    {isStarting
                      ? 'Préparation de la session de lecture...'
                      : 'Aucune session de lecture active.'}
                  </Text>
                </View>
              )
            ) : streamUrl ? (
              <AudioContent
                status={audioStatus}
                title={media.title}
                trackPosition={trackPosition}
                canPlayPrevious={Boolean(previousAudioTrack)}
                canPlayNext={Boolean(nextAudioTrack)}
                onPlayback={handleAudioPlayback}
                onPrevious={() => navigateToAudioTrack(previousAudioTrack)}
                onNext={() => navigateToAudioTrack(nextAudioTrack)}
                onSeek={handleAudioSeek}
              />
            ) : (
              <View style={styles.audioContainer}>
                {isStarting ? (
                  <ActivityIndicator
                    size="large"
                    color={colors.brand.accent}
                  />
                ) : (
                  <AlertCircle size={24} color={colors.status.error} />
                )}
                <Text style={styles.audioSubtitle}>
                  {isStarting
                    ? 'Préparation de la session audio...'
                    : 'Aucune session audio active.'}
                </Text>
              </View>
            )}
          </View>

          {isVideo && (
            <ProtocolSelector
              media={media}
              selectedProtocol={selectedProtocol}
              disabled={isStarting || videoStatus.status === 'loading'}
              onSelect={handleSelectProtocol}
            />
          )}

          {Boolean(error) && (
            <PlayerError
              message={error ?? ''}
              onFallback={canUseHttpFallback ? handleUseHttp : undefined}
            />
          )}

          {isVideo &&
            !isWebRtc &&
            !isRtsp &&
            videoStatus.status === 'error' && (
              <View style={styles.videoErrorMessage}>
                <AlertCircle size={16} color={colors.status.error} />
                <Text style={styles.errorText}>
                  Le lecteur vidéo a rencontré une erreur.
                </Text>
              </View>
            )}

          <View style={styles.connectionInformation}>
            <View style={styles.connectionIcon}>
              <Server size={17} color={colors.brand.accent} />
            </View>
            <View style={styles.connectionTextContainer}>
              <Text style={styles.connectionTitle}>
                Connexion LAN directe
              </Text>
              <Text style={styles.connectionDescription}>
                Session de lecture contrôlée par l’API et diffusée depuis votre
                serveur local.
              </Text>
            </View>
            <View style={styles.connectionStatus}>
              <View style={styles.connectionStatusDot} />
            </View>
          </View>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>SPOTYTUBE</Text>
          <View style={styles.footerSeparator} />
          <Text style={styles.footerText}>OBSIDIAN STREAM ENGINE</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
  },
  header: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.xxl,
  },
  backButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.medium,
    borderWidth: 1,
    borderColor: colors.background.border,
    backgroundColor: colors.background.secondary,
    overflow: 'hidden',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(225, 6, 0, 0.35)',
    backgroundColor: 'rgba(225, 6, 0, 0.10)',
  },
  statusIndicator: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.brand.accent,
  },
  statusBadgeText: {
    color: colors.text.primary,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  content: {
    gap: spacing.xl,
  },
  mediaInformation: {
    gap: spacing.sm,
  },
  serverBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    maxWidth: '100%',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.small,
    backgroundColor: colors.background.secondary,
  },
  serverName: {
    flexShrink: 1,
    color: colors.text.secondary,
    fontSize: 12,
    fontWeight: '500',
  },
  title: {
    color: colors.text.primary,
    fontSize: 25,
    fontWeight: '700',
    lineHeight: 32,
  },
  mediaMetadata: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  mediaTypeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  mediaTypeText: {
    color: colors.text.secondary,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  metadataSeparator: {
    width: 4,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.text.muted,
  },
  secondaryText: {
    color: colors.text.secondary,
    fontSize: 13,
  },
  playerSection: {
    width: '100%',
  },
  videoFrame: {
    width: '100%',
    overflow: 'hidden',
    borderRadius: radius.large,
    borderWidth: 1,
    borderColor: colors.background.border,
    backgroundColor: colors.background.primary,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
  },
  loadingText: {
    color: colors.text.primary,
    fontSize: 13,
    fontWeight: '500',
  },
  videoUnavailable: {
    aspectRatio: VIDEO_ASPECT_RATIO,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.large,
    backgroundColor: colors.background.secondary,
  },
  protocolSection: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.large,
    borderWidth: 1,
    borderColor: colors.background.border,
    backgroundColor: colors.background.secondary,
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.medium,
    backgroundColor: 'rgba(225, 6, 0, 0.12)',
  },
  sectionHeadingText: {
    flex: 1,
    gap: 2,
  },
  sectionTitle: {
    color: colors.text.primary,
    fontSize: 15,
    fontWeight: '700',
  },
  sectionSubtitle: {
    color: colors.text.muted,
    fontSize: 11,
  },
  protocolControls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  protocolButton: {
    flexGrow: 1,
    flexBasis: '29%',
    minWidth: 88,
    minHeight: 64,
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: colors.background.border,
    borderRadius: radius.medium,
    backgroundColor: colors.background.elevated,
    overflow: 'hidden',
  },
  protocolButtonActive: {
    borderColor: colors.brand.primary,
    backgroundColor: 'rgba(225, 6, 0, 0.12)',
  },
  protocolButtonDisabled: {
    opacity: 0.42,
  },
  protocolButtonTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  protocolButtonText: {
    color: colors.text.secondary,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  protocolButtonTextActive: {
    color: colors.text.primary,
  },
  protocolAvailability: {
    color: colors.text.muted,
    fontSize: 10,
  },
  protocolAvailabilityActive: {
    color: colors.brand.accent,
  },
  protocolDescriptionContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  descriptionIndicator: {
    width: 3,
    minHeight: 27,
    borderRadius: radius.pill,
    backgroundColor: colors.brand.primary,
  },
  protocolDescription: {
    flex: 1,
    color: colors.text.secondary,
    fontSize: 12,
    lineHeight: 19,
  },
  disabledText: {
    color: colors.text.muted,
  },
  audioContainer: {
    alignItems: 'center',
    gap: spacing.xl,
    padding: spacing.xl,
    borderRadius: radius.large,
    borderWidth: 1,
    borderColor: colors.background.border,
    backgroundColor: colors.background.secondary,
  },
  audioArtwork: {
    width: 190,
    height: 190,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.extraLarge,
    borderWidth: 1,
    borderColor: colors.background.border,
    backgroundColor: colors.background.elevated,
  },
  audioArtworkInner: {
    width: 142,
    height: 142,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.extraLarge,
    borderWidth: 1,
    borderColor: 'rgba(225, 6, 0, 0.3)',
    backgroundColor: 'rgba(225, 6, 0, 0.08)',
  },
  audioArtworkBadge: {
    position: 'absolute',
    bottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.background.card,
  },
  audioArtworkBadgeText: {
    color: colors.text.secondary,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  audioInformation: {
    width: '100%',
    alignItems: 'center',
    gap: spacing.xs,
  },
  audioTitle: {
    color: colors.text.primary,
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
  },
  audioSubtitle: {
    color: colors.text.muted,
    fontSize: 12,
    textAlign: 'center',
  },
  audioBuffering: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  audioBufferingText: {
    color: colors.text.secondary,
    fontSize: 12,
  },
  audioTimeline: {
    width: '100%',
    gap: spacing.sm,
  },
  audioProgressTouchArea: {
    width: '100%',
    height: 26,
    justifyContent: 'center',
  },
  audioProgressTrack: {
    height: 5,
    overflow: 'hidden',
    borderRadius: radius.pill,
    backgroundColor: colors.background.border,
  },
  audioProgressFill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.brand.primary,
  },
  audioProgressThumb: {
    position: 'absolute',
    top: 8,
    width: 10,
    height: 10,
    marginLeft: -5,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.text.primary,
    backgroundColor: colors.brand.accent,
  },
  audioTimeLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  audioTime: {
    color: colors.text.muted,
    fontSize: 11,
    fontWeight: '500',
  },
  audioControls: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxl,
  },
  trackButton: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.background.elevated,
    overflow: 'hidden',
  },
  playButton: {
    width: 66,
    height: 66,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.brand.primary,
    overflow: 'hidden',
  },
  playButtonPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.96 }],
  },
  controlDisabled: {
    opacity: 0.4,
  },
  audioError: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.medium,
    backgroundColor: 'rgba(220, 38, 38, 0.10)',
  },
  errorContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.large,
    borderWidth: 1,
    borderColor: 'rgba(220, 38, 38, 0.3)',
    backgroundColor: 'rgba(220, 38, 38, 0.08)',
  },
  errorIconContainer: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.medium,
    backgroundColor: 'rgba(220, 38, 38, 0.12)',
  },
  errorContent: {
    flex: 1,
    minWidth: 150,
    gap: spacing.xs,
  },
  errorTitle: {
    color: colors.status.error,
    fontSize: 14,
    fontWeight: '700',
  },
  errorText: {
    color: colors.text.secondary,
    fontSize: 12,
    lineHeight: 18,
  },
  fallbackButton: {
    alignSelf: 'flex-start',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.medium,
    backgroundColor: colors.brand.primary,
    overflow: 'hidden',
  },
  fallbackButtonText: {
    color: colors.text.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  videoErrorMessage: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.medium,
    backgroundColor: 'rgba(220, 38, 38, 0.08)',
  },
  connectionInformation: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.large,
    borderWidth: 1,
    borderColor: colors.background.border,
    backgroundColor: colors.background.secondary,
  },
  connectionIcon: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.medium,
    backgroundColor: 'rgba(225, 6, 0, 0.10)',
  },
  connectionTextContainer: {
    flex: 1,
    gap: 3,
  },
  connectionTitle: {
    color: colors.text.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  connectionDescription: {
    color: colors.text.muted,
    fontSize: 10,
    lineHeight: 15,
  },
  connectionStatus: {
    width: 9,
    height: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
  },
  connectionStatusDot: {
    width: 5,
    height: 5,
    borderRadius: radius.pill,
    backgroundColor: '#22C55E',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingTop: spacing.xxl,
  },
  footerText: {
    color: colors.text.muted,
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 1,
  },
  footerSeparator: {
    width: 3,
    height: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.text.muted,
  },
  stateContainer: {
    flex: 1,
    minHeight: 300,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
  stateTitle: {
    color: colors.text.primary,
    fontSize: 16,
    fontWeight: '700',
  },
  stateDescription: {
    maxWidth: 270,
    color: colors.text.secondary,
    fontSize: 12,
    lineHeight: 19,
    textAlign: 'center',
  },
  errorScreen: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  errorScreenContent: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing.lg,
  },
  secondaryBackButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.medium,
    borderWidth: 1,
    borderColor: colors.background.border,
    backgroundColor: colors.background.secondary,
    overflow: 'hidden',
  },
  secondaryBackButtonText: {
    color: colors.text.primary,
    fontSize: 13,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.72,
  },
});
