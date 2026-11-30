
import { useCallback, useState } from 'react';

import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  useFocusEffect,
  useRouter,
} from 'expo-router';

import {
  AlertCircle,
  RefreshCw,
  Server,
  Video,
  Music2,
} from 'lucide-react-native';

import { colors } from '@/theme/colors';

import {
  loadCatalogue,
  urlMediaAsset,
} from '@/services/api';

import { serverStorage } from '@/features/servers/services/serverStorage';

import type { MediaServer } from '@/features/servers/types/server.types';
import type { Catalogue, Media } from '@/types/catalogue';

import CarteMedia from '@/components/CarteMedia';

export default function DiscoverScreen() {
  const router = useRouter();

  const [server, setServer] = useState<MediaServer | null>(null);
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);


const chargerDonnees = useCallback(
  async (isActive: () => boolean = () => true) => {
    setIsLoading(true);
    setError(null);

    try {
      const savedServers = await serverStorage.getAll();
      const activeId = await serverStorage.getActiveId();

      const activeServer =
        savedServers.find((item) => item.id === activeId) ?? null;

      if (!isActive()) return;

      setServer(activeServer);

      if (!activeServer) {
        setCatalogue(null);
        return;
      }

      const data = await loadCatalogue(activeServer);

      if (!isActive()) return;

      setCatalogue(data);
    } catch (error: unknown) {
      if (!isActive()) return;

      setCatalogue(null);
      setError(
        error instanceof Error
          ? error.message
          : 'Impossible de charger le catalogue.',
      );
    } finally {
      if (isActive()) {
        setIsLoading(false);
      }
    }
  },
  [],
);

useFocusEffect(
  useCallback(() => {
    let isActive = true;

    void chargerDonnees(() => isActive);

    return () => {
      isActive = false;
    };
  }, [chargerDonnees]),
);

  const handleRefresh = () => {
    void chargerDonnees();
  };

  const handleOpenMedia = (media: Media): void => {
    router.push({
      pathname: '/player/[mediaId]',
      params: {
        mediaId: media.id,
      },
    });
  };

  const getThumbnailUrl = (media: Media): string | null => {
    if (!server || !catalogue || !media.thumbnail) {
      return null;
    }

    try {
      return urlMediaAsset(
        server,
        catalogue,
        media.thumbnail,
      );
    } catch {
      return null;
    }
  };

  const videos = catalogue
    ? catalogue.items.filter((item) => item.type === 'video')
    : [];

  const audios = catalogue
    ? catalogue.items.filter((item) => item.type === 'audio')
    : [];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Text style={styles.eyebrow}>
          VOTRE UNIVERS MULTIMÉDIA
        </Text>

        <Text style={styles.title}>
          Découvrir
        </Text>

        <Text style={styles.description}>
          Retrouvez les films, vidéos et musiques disponibles sur votre réseau local.
        </Text>
      </View>

      {server && (
        <View style={styles.serverBanner}>
          <View style={styles.serverIcon}>
            <Server
              size={21}
              color={colors.brand.primary}
            />
          </View>

          <View style={styles.serverInfo}>
            <Text style={styles.serverLabel}>
              SERVEUR ACTIF
            </Text>

            <Text style={styles.serverName}>
              {server.name}
            </Text>

            <Text style={styles.serverAddress}>
              {server.host}:{server.cataloguePort}
            </Text>
          </View>

          <Pressable
            onPress={handleRefresh}
            style={styles.refreshButton}
            accessibilityRole="button"
            accessibilityLabel="Actualiser le catalogue"
          >
            <RefreshCw
              size={19}
              color={colors.brand.primary}
            />
          </Pressable>
        </View>
      )}

      {isLoading && (
        <View style={styles.stateContainer}>
          <ActivityIndicator
            size="large"
            color={colors.brand.primary}
          />

          <Text style={styles.stateText}>
            Chargement du catalogue multimédia...
          </Text>
        </View>
      )}

      {!isLoading && error !== null && (
        <View style={styles.stateCard}>
          <AlertCircle
            size={34}
            color={colors.status.error}
          />

          <Text style={styles.stateTitle}>
            Impossible de charger le catalogue
          </Text>

          <Text style={styles.stateText}>
            {error}
          </Text>

          <Pressable
            style={styles.primaryButton}
            onPress={handleRefresh}
          >
            <Text style={styles.primaryButtonText}>
              Réessayer
            </Text>
          </Pressable>
        </View>
      )}

      {!isLoading && error === null && server === null && (
        <View style={styles.stateCard}>
          <Server
            size={38}
            color={colors.brand.primary}
          />

          <Text style={styles.stateTitle}>
            Aucun serveur sélectionné
          </Text>

          <Text style={styles.stateText}>
            Ajoutez un serveur multimédia et sélectionnez-le pour découvrir son catalogue.
          </Text>

          <Pressable
            style={styles.primaryButton}
            onPress={() => router.push('/(tabs)/servers')}
          >
            <Text style={styles.primaryButtonText}>
              Gérer mes serveurs
            </Text>
          </Pressable>
        </View>
      )}

      {!isLoading && error === null && catalogue !== null && (
        <>
          <View style={styles.catalogueSummary}>
            <Text style={styles.catalogueTitle}>
              Votre bibliothèque
            </Text>

            <Text style={styles.catalogueCount}>
              {catalogue.items.length} média(s)
            </Text>
          </View>

          {catalogue.items.length === 0 && (
            <View style={styles.emptyCatalog}>
              <Video
                color={colors.text.muted}
                size={33}
              />

              <Text style={styles.stateTitle}>
                Bibliothèque vide
              </Text>

              <Text style={styles.stateText}>
                Aucun média n&apos;est actuellement disponible sur ce serveur.
              </Text>
            </View>
          )}

          {/* Videos */}
          {videos.length > 0 && (
            <View style={styles.mediaSection}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleContainer}>
                  <Video
                    size={19}
                    color={colors.brand.primary}
                  />

                  <Text style={styles.sectionTitle}>
                    Vidéos
                  </Text>
                </View>

                <Text style={styles.sectionCount}>
                  {videos.length}
                </Text>
              </View>

              {videos.map((media) => (
                <CarteMedia
                  key={media.id}
                  media={media}
                  thumbnailUrl={getThumbnailUrl(media)}
                  onPress={() => handleOpenMedia(media)}
                />
              ))}
            </View>
          )}

          {/* Audio */}
          {audios.length > 0 && (
            <View style={styles.mediaSection}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleContainer}>
                  <Music2
                    size={19}
                    color={colors.brand.primary}
                  />

                  <Text style={styles.sectionTitle}>
                    Musiques
                  </Text>
                </View>

                <Text style={styles.sectionCount}>
                  {audios.length}
                </Text>
              </View>

              {audios.map((media) => (
                <CarteMedia
                  key={media.id}
                  media={media}
                  thumbnailUrl={getThumbnailUrl(media)}
                  onPress={() => handleOpenMedia(media)}
                />
              ))}
            </View>
          )}
        </>
      )}

      <Text style={styles.footer}>
        SpotyTube · Bibliothèque multimédia locale
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },

  content: {
    paddingHorizontal: 22,
    paddingTop: 35,
    paddingBottom: 35,
  },

  header: {
    marginBottom: 25,
  },

  eyebrow: {
    color: colors.brand.primary,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.5,
    marginBottom: 10,
  },

  title: {
    color: colors.text.primary,
    fontSize: 30,
    fontWeight: '700',
    marginBottom: 8,
  },

  description: {
    color: colors.text.secondary,
    fontSize: 14,
    lineHeight: 22,
  },

  serverBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.brand.primary,
    backgroundColor: colors.background.secondary,
    marginBottom: 25,
    gap: 12,
  },

  serverIcon: {
    width: 43,
    height: 43,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background.primary,
  },

  serverInfo: {
    flex: 1,
  },

  serverLabel: {
    color: colors.text.muted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 4,
  },

  serverName: {
    color: colors.text.primary,
    fontSize: 14,
    fontWeight: '700',
  },

  serverAddress: {
    color: colors.text.secondary,
    fontSize: 11,
    marginTop: 4,
  },

  refreshButton: {
    padding: 10,
  },

  catalogueSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },

  catalogueTitle: {
    color: colors.text.primary,
    fontSize: 19,
    fontWeight: '700',
  },

  catalogueCount: {
    color: colors.text.muted,
    fontSize: 12,
  },

  mediaSection: {
    marginBottom: 23,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 13,
  },

  sectionTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },

  sectionTitle: {
    color: colors.text.primary,
    fontSize: 16,
    fontWeight: '700',
  },

  sectionCount: {
    color: colors.text.muted,
    fontSize: 12,
  },

  stateContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
    gap: 14,
  },

  stateCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 27,
    borderRadius: 16,
    backgroundColor: colors.background.secondary,
    borderWidth: 1,
    borderColor: colors.background.border,
    gap: 13,
    marginTop: 10,
  },

  stateTitle: {
    color: colors.text.primary,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },

  stateText: {
    color: colors.text.secondary,
    fontSize: 13,
    lineHeight: 21,
    textAlign: 'center',
  },

  primaryButton: {
    paddingHorizontal: 23,
    paddingVertical: 13,
    borderRadius: 11,
    backgroundColor: colors.brand.primary,
    marginTop: 8,
  },

  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },

  emptyCatalog: {
    alignItems: 'center',
    padding: 25,
    gap: 12,
    backgroundColor: colors.background.secondary,
    borderRadius: 15,
  },

  footer: {
    color: colors.text.muted,
    fontSize: 11,
    textAlign: 'center',
    marginTop: 15,
  },
});
