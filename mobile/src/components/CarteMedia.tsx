
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  Film,
  Music2,
  Play,
} from 'lucide-react-native';

import { colors } from '@/theme/colors';
import { fontFamilies } from '@/theme/typography';
import { spacing } from '@/theme/spacing';
import { radius } from '@/theme/radius';

import type { MediaItem } from '@/features/media/types/media.types';
import { formateDuration } from '@/utils/format';

type CarteMediaProps = Readonly<{
  media: MediaItem;
  thumbnailUrl: string | null;
  onPress: () => void;
}>;

export default function CarteMedia({
  media,
  thumbnailUrl,
  onPress,
}: CarteMediaProps) {
  const isVideo = media.type === 'video';

  return (
    <Pressable
      onPress={onPress}
      android_ripple={{
        color: 'rgba(255,255,255,0.08)',
        borderless: false,
      }}
      style={({ pressed }) => [
        styles.card,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`Ouvrir ${media.title}`}
    >
      <View style={styles.artworkContainer}>
        {thumbnailUrl ? (
          <Image
            source={{ uri: thumbnailUrl }}
            style={styles.image}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.imagePlaceholder}>
            {isVideo ? (
              <Film
                size={28}
                color={colors.brand.primary}
              />
            ) : (
              <Music2
                size={28}
                color={colors.brand.primary}
              />
            )}
          </View>
        )}

        <View style={styles.playBadge}>
          <Play
            size={14}
            color={colors.text.primary}
            fill={colors.text.primary}
          />
        </View>
      </View>

      <View style={styles.info}>
        <Text
          style={styles.title}
          numberOfLines={2}
        >
          {media.title}
        </Text>

        <View style={styles.metadata}>
          <Text style={styles.mediaType}>
            {isVideo ? 'VIDÉO' : 'AUDIO'}
          </Text>

          <View style={styles.metadataDot} />

          <Text style={styles.duration}>
            {formateDuration(media.duration)}
          </Text>
        </View>

        {media.width && media.height && (
          <Text style={styles.resolution}>
            {media.width} × {media.height}
          </Text>
        )}
      </View>

      <View style={styles.actionIndicator}>
        <Play
          size={16}
          color={colors.brand.accent}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 104,
    padding: spacing.sm,
    gap: spacing.md,
    backgroundColor: colors.background.secondary,
    borderRadius: radius.large,
    borderWidth: 1,
    borderColor: colors.background.border,
    overflow: 'hidden',
  },

  artworkContainer: {
    width: 104,
    height: 80,
    borderRadius: radius.medium,
    overflow: 'hidden',
    backgroundColor: colors.background.elevated,
  },

  image: {
    width: '100%',
    height: '100%',
    backgroundColor: colors.background.elevated,
  },

  imagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background.elevated,
  },

  playBadge: {
    position: 'absolute',
    right: spacing.xs,
    bottom: spacing.xs,
    width: 27,
    height: 27,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.75)',
    borderRadius: radius.pill,
  },

  info: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    gap: spacing.xs,
  },

  title: {
    color: colors.text.primary,
    fontFamily: fontFamilies.semibold,
    fontSize: 13,
    lineHeight: 18,
  },

  metadata: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },

  mediaType: {
    color: colors.brand.accent,
    fontFamily: fontFamilies.semibold,
    fontSize: 9,
    letterSpacing: 0.8,
  },

  metadataDot: {
    width: 3,
    height: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.text.muted,
  },

  duration: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.regular,
    fontSize: 11,
  },

  resolution: {
    alignSelf: 'flex-start',
    color: colors.text.muted,
    fontFamily: fontFamilies.medium,
    fontSize: 10,
  },

  actionIndicator: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background.elevated,
    borderRadius: radius.pill,
  },

  pressed: {
    opacity: 0.82,
    transform: [{ scale: 0.99 }],
  },
});
