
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
} from 'lucide-react-native';

import { colors } from '@/theme/colors';
import type { Media } from '@/types/catalogue';
import { formateDuration } from '@/utils/format';

type CarteMediaProps = Readonly<{
  media: Media;
  thumbnailUrl: string | null;
  onPress: () => void;
}>;

export default function CarteMedia({
  media,
  thumbnailUrl,
  onPress,
}: CarteMediaProps) {
  return (
    <Pressable
      onPress={onPress}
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
            {media.type === 'video' ? (
              <Film
                size={29}
                color={colors.brand.primary}
              />
            ) : (
              <Music2
                size={29}
                color={colors.brand.primary}
              />
            )}
          </View>
        )}
      </View>

      <View style={styles.info}>
        <Text
          style={styles.title}
          numberOfLines={2}
        >
          {media.title}
        </Text>

        <Text style={styles.details}>
          {media.type === 'video' ? 'Vidéo' : 'Audio'}
          {' · '}
          {formateDuration(media.duration)}
        </Text>

        {media.width && media.height && (
          <Text style={styles.resolution}>
            {media.width} × {media.height}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 11,
    marginBottom: 11,
    gap: 13,
    backgroundColor: colors.background.secondary,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.background.border,
  },

  artworkContainer: {
    width: 88,
    height: 76,
    borderRadius: 10,
    overflow: 'hidden',
  },

  image: {
    width: '100%',
    height: '100%',
    backgroundColor: colors.background.primary,
  },

  imagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background.primary,
  },

  info: {
    flex: 1,
    justifyContent: 'center',
  },

  title: {
    color: colors.text.primary,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 6,
  },

  details: {
    color: colors.text.secondary,
    fontSize: 12,
  },

  resolution: {
    color: colors.text.muted,
    fontSize: 11,
    marginTop: 5,
  },

  pressed: {
    opacity: 0.7,
  },
});
