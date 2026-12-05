import {
  useCallback,
  useDeferredValue,
  useMemo,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useFocusEffect, useRouter } from 'expo-router';

import {
  AlertCircle as AlertCircleIcon,
  Library,
  Music2,
  RefreshCw,
  Search,
  Server,
  Video,
  Wifi,
} from 'lucide-react-native';

import AppLogo from '@/components/branding/AppLogo';
import CarteMedia from '@/components/CarteMedia';

import { colors } from '@/theme/colors';
import { fontFamilies } from '@/theme/typography';
import { spacing } from '@/theme/spacing';
import { radius } from '@/theme/radius';

import { getApiErrorMessage } from '@/core/api/apiErrors';

import { activeServerStorage } from '@/features/servers/services/activeServerStorage';
import { useListServersQuery } from '@/features/servers/services/serverApi';
import { buildServerAssetUrl } from '@/features/servers/utils/serverUrls';

import { useListMediaQuery } from '@/features/media/services/mediaApi';
import type {
  MediaItem,
  MediaType,
} from '@/features/media/types/media.types';

type CategoryFilter = 'all' | MediaType;

const CATEGORY_FILTERS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'Tout' },
  { id: 'video', label: 'Vidéos' },
  { id: 'audio', label: 'Musiques' },
];

export default function DiscoverScreen() {
  const router = useRouter();

  const [activeServerId, setActiveServerId] = useState<string | null>(null);
  const [hasLoadedActiveServer, setHasLoadedActiveServer] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');

  const deferredSearch = useDeferredValue(search);
  const trimmedQuery = deferredSearch.trim();

  const {
    data: servers = [],
    isLoading: serversLoading,
    isFetching: serversFetching,
    error: serversError,
    refetch: refetchServers,
  } = useListServersQuery();

  const activeServer = useMemo(
    () => servers.find((server) => server.id === activeServerId) ?? null,
    [servers, activeServerId],
  );

  const mediaArgs = activeServer
    ? {
        serverId: activeServer.id,
        pageSize: 100,
        type: category === 'all' ? undefined : category,
        query: trimmedQuery || undefined,
      }
    : undefined;

  const {
    data: mediaPage,
    isLoading: mediaLoading,
    isFetching: mediaFetching,
    error: mediaError,
    refetch: refetchMedia,
  } = useListMediaQuery(mediaArgs, {
    skip: activeServer === null,
  });

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      void activeServerStorage
        .getActiveId()
        .then((id) => {
          if (!isActive) return;
          setActiveServerId(id);
        })
        .finally(() => {
          if (isActive) setHasLoadedActiveServer(true);
        });

      return () => {
        isActive = false;
      };
    }, []),
  );

  const handleRefresh = useCallback(() => {
    void refetchServers();

    if (activeServer) {
      void refetchMedia();
    }
  }, [activeServer, refetchMedia, refetchServers]);

  const handleOpenMedia = (media: MediaItem): void => {
    router.push({
      pathname: '/player/[mediaId]',
      params: { mediaId: media.id },
    });
  };

  const serversById = useMemo(
    () => new Map(servers.map((server) => [server.id, server] as const)),
    [servers],
  );

  const getThumbnailUrl = (media: MediaItem): string | null =>
    buildServerAssetUrl(
      serversById.get(media.serverId),
      media.thumbnailPath,
    );

  const items = mediaPage?.items ?? [];
  const videos = items.filter((item) => item.type === 'video');
  const audios = items.filter((item) => item.type === 'audio');
  const totalMedia = mediaPage?.total ?? 0;
  const isTruncated =
    mediaPage !== undefined && mediaPage.total > items.length;

  const isLoading =
    serversLoading ||
    !hasLoadedActiveServer ||
    (activeServer !== null && mediaLoading);

  const isRefreshing =
    (serversFetching && !serversLoading) ||
    (mediaFetching && !mediaLoading);

  const requestError = mediaError ?? serversError;
  const errorMessage = requestError
    ? getApiErrorMessage(requestError)
    : null;

  const libraryDescription = isTruncated
    ? `Affichage des ${items.length} premiers médias sur ${totalMedia}.`
    : 'Tous vos contenus multimédias.';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={colors.brand.primary}
            colors={[colors.brand.primary]}
            progressBackgroundColor={colors.background.elevated}
          />
        }
      >
        <View style={styles.brandHeader}>
          <AppLogo variant="wordmark" width={176} />
          <View style={styles.lanBadge}>
            <Wifi size={14} color={colors.brand.accent} />
            <Text style={styles.lanBadgeText}>LAN DIRECT</Text>
          </View>
        </View>

        <View style={styles.hero}>
          <Text style={styles.eyebrow}>VOTRE BIBLIOTHÈQUE</Text>
          <Text style={styles.heroTitle}>
            Tout votre univers,{'\n'}au même endroit.
          </Text>
          <Text style={styles.heroDescription}>
            Retrouvez vos vidéos et musiques accessibles depuis votre réseau
            local.
          </Text>
        </View>

        {activeServer && (
          <View style={styles.serverBanner}>
            <View style={styles.serverIcon}>
              <Server size={21} color={colors.brand.primary} />
            </View>
            <View style={styles.serverInfo}>
              <Text style={styles.serverLabel}>SERVEUR SÉLECTIONNÉ</Text>
              <Text style={styles.serverName} numberOfLines={1}>
                {activeServer.name}
              </Text>
              <Text style={styles.serverAddress}>
                {activeServer.host}:{activeServer.port}
              </Text>
            </View>
            <Pressable
              onPress={handleRefresh}
              disabled={isRefreshing}
              style={({ pressed }) => [
                styles.refreshButton,
                pressed && styles.buttonPressed,
                isRefreshing && styles.disabledButton,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Actualiser la bibliothèque"
              accessibilityState={{
                disabled: isRefreshing,
                busy: isRefreshing,
              }}
            >
              {isRefreshing ? (
                <ActivityIndicator color={colors.brand.primary} size="small" />
              ) : (
                <RefreshCw size={19} color={colors.brand.primary} />
              )}
            </Pressable>
          </View>
        )}

        {activeServer && (
          <View style={styles.filters}>
            <View style={styles.searchField}>
              <Search size={17} color={colors.text.muted} />
              <TextInput
                style={styles.searchInput}
                value={search}
                onChangeText={setSearch}
                placeholder="Rechercher un média..."
                placeholderTextColor={colors.text.muted}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                accessibilityLabel="Rechercher dans la bibliothèque"
              />
            </View>

            <View style={styles.categoryRow}>
              {CATEGORY_FILTERS.map((filter) => {
                const selected = category === filter.id;

                return (
                  <Pressable
                    key={filter.id}
                    onPress={() => setCategory(filter.id)}
                    style={({ pressed }) => [
                      styles.categoryChip,
                      selected && styles.categoryChipActive,
                      pressed && styles.buttonPressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <Text
                      style={[
                        styles.categoryChipText,
                        selected && styles.categoryChipTextActive,
                      ]}
                    >
                      {filter.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {isLoading && (
          <View style={styles.stateContainer}>
            <ActivityIndicator size="large" color={colors.brand.primary} />
            <Text style={styles.stateText}>
              Chargement de votre bibliothèque...
            </Text>
          </View>
        )}

        {!isLoading && errorMessage !== null && (
          <View style={styles.stateCard}>
            <View style={styles.stateIcon}>
              <AlertCircleIcon size={27} color={colors.status.error} />
            </View>
            <Text style={styles.stateTitle}>
              Impossible de charger la bibliothèque
            </Text>
            <Text style={styles.stateText}>{errorMessage}</Text>
            <Pressable
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && styles.primaryButtonPressed,
              ]}
              onPress={handleRefresh}
              accessibilityRole="button"
            >
              <Text style={styles.primaryButtonText}>Réessayer</Text>
            </Pressable>
          </View>
        )}

        {!isLoading && errorMessage === null && activeServer === null && (
          <View style={styles.stateCard}>
            <View style={styles.stateIcon}>
              <Server size={29} color={colors.brand.primary} />
            </View>
            <Text style={styles.stateTitle}>
              {servers.length === 0
                ? 'Aucun serveur enregistré'
                : 'Aucun serveur sélectionné'}
            </Text>
            <Text style={styles.stateText}>
              {servers.length === 0
                ? 'Ajoutez un serveur multimédia pour accéder à votre bibliothèque locale.'
                : 'Choisissez un serveur dans la liste pour afficher sa bibliothèque.'}
            </Text>
            <Pressable
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && styles.primaryButtonPressed,
              ]}
              onPress={() => router.push('/(tabs)/servers')}
              accessibilityRole="button"
            >
              <Text style={styles.primaryButtonText}>Gérer mes serveurs</Text>
            </Pressable>
          </View>
        )}

        {!isLoading &&
          errorMessage === null &&
          activeServer !== null &&
          mediaPage !== undefined && (
            <>
              <View style={styles.libraryHeader}>
                <View style={styles.libraryHeading}>
                  <Text style={styles.libraryTitle}>Votre bibliothèque</Text>
                  <Text style={styles.libraryDescription}>
                    {libraryDescription}
                  </Text>
                </View>
                <View style={styles.mediaCountBadge}>
                  <Text style={styles.mediaCount}>
                    {totalMedia} {totalMedia > 1 ? 'médias' : 'média'}
                  </Text>
                </View>
              </View>

              <View style={styles.statsRow}>
                <View style={styles.statCard}>
                  <View style={styles.statIcon}>
                    <Library size={18} color={colors.text.primary} />
                  </View>
                  <Text style={styles.statValue}>{totalMedia}</Text>
                  <Text style={styles.statLabel}>MÉDIAS</Text>
                </View>
                <View style={styles.statCard}>
                  <View style={styles.statIcon}>
                    <Video size={18} color={colors.brand.primary} />
                  </View>
                  <Text style={styles.statValue}>{videos.length}</Text>
                  <Text style={styles.statLabel}>VIDÉOS</Text>
                </View>
                <View style={styles.statCard}>
                  <View style={styles.statIcon}>
                    <Music2 size={18} color={colors.brand.primary} />
                  </View>
                  <Text style={styles.statValue}>{audios.length}</Text>
                  <Text style={styles.statLabel}>AUDIOS</Text>
                </View>
              </View>

              {totalMedia === 0 && (
                <View style={styles.emptyCatalog}>
                  <View style={styles.stateIcon}>
                    <Library size={29} color={colors.text.muted} />
                  </View>
                  <Text style={styles.stateTitle}>
                    {trimmedQuery.length > 0
                      ? 'Aucun résultat'
                      : 'Bibliothèque vide'}
                  </Text>
                  <Text style={styles.stateText}>
                    {trimmedQuery.length > 0
                      ? 'Aucun média ne correspond à votre recherche.'
                      : 'Aucun média n’est actuellement disponible sur ce serveur. Lancez une synchronisation depuis l’écran Serveurs.'}
                  </Text>
                </View>
              )}

              {videos.length > 0 && (
                <View style={styles.mediaSection}>
                  <View style={styles.sectionHeader}>
                    <View style={styles.sectionTitleContainer}>
                      <Video size={19} color={colors.brand.primary} />
                      <Text style={styles.sectionTitle}>Vidéos</Text>
                    </View>
                    <Text style={styles.sectionCount}>{videos.length}</Text>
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

              {audios.length > 0 && (
                <View style={styles.mediaSection}>
                  <View style={styles.sectionHeader}>
                    <View style={styles.sectionTitleContainer}>
                      <Music2 size={19} color={colors.brand.primary} />
                      <Text style={styles.sectionTitle}>Musiques</Text>
                    </View>
                    <Text style={styles.sectionCount}>{audios.length}</Text>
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
          SPOTYTUBE · PRIVATE MEDIA STREAMING BY A_P
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  container: {
    flex: 1,
    backgroundColor: colors.background.primary,
  },
  content: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxxl,
    gap: spacing.xl,
  },
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  lanBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.background.secondary,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.background.border,
  },
  lanBadgeText: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.semibold,
    fontSize: 9,
    letterSpacing: 1,
  },
  hero: {
    gap: spacing.sm,
  },
  eyebrow: {
    color: colors.brand.accent,
    fontFamily: fontFamilies.semibold,
    fontSize: 10,
    letterSpacing: 1.6,
  },
  heroTitle: {
    color: colors.text.primary,
    fontFamily: fontFamilies.bold,
    fontSize: 30,
    lineHeight: 38,
    letterSpacing: -0.8,
  },
  heroDescription: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    lineHeight: 22,
    maxWidth: 330,
  },
  serverBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.background.secondary,
    borderRadius: radius.large,
    borderWidth: 1,
    borderColor: colors.background.border,
  },
  serverIcon: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background.elevated,
    borderRadius: radius.medium,
  },
  serverInfo: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xxs,
  },
  serverLabel: {
    color: colors.text.muted,
    fontFamily: fontFamilies.semibold,
    fontSize: 9,
    letterSpacing: 1.2,
  },
  serverName: {
    color: colors.text.primary,
    fontFamily: fontFamilies.semibold,
    fontSize: 14,
  },
  serverAddress: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.regular,
    fontSize: 11,
  },
  refreshButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background.elevated,
    borderRadius: radius.medium,
  },
  disabledButton: {
    opacity: 0.5,
  },
  buttonPressed: {
    opacity: 0.7,
  },
  filters: {
    gap: spacing.md,
  },
  searchField: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.background.secondary,
    borderRadius: radius.medium,
    borderWidth: 1,
    borderColor: colors.background.border,
  },
  searchInput: {
    flex: 1,
    minHeight: 46,
    color: colors.text.primary,
    fontFamily: fontFamilies.regular,
    fontSize: 14,
  },
  categoryRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  categoryChip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    backgroundColor: colors.background.secondary,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.background.border,
  },
  categoryChipActive: {
    backgroundColor: 'rgba(225, 6, 0, 0.14)',
    borderColor: colors.brand.primary,
  },
  categoryChipText: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.medium,
    fontSize: 12,
  },
  categoryChipTextActive: {
    color: colors.text.primary,
    fontFamily: fontFamilies.semibold,
  },
  libraryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  libraryHeading: {
    flex: 1,
    gap: spacing.xxs,
  },
  libraryTitle: {
    color: colors.text.primary,
    fontFamily: fontFamilies.bold,
    fontSize: 19,
    letterSpacing: -0.4,
  },
  libraryDescription: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.regular,
    fontSize: 12,
  },
  mediaCountBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: colors.background.elevated,
    borderRadius: radius.pill,
  },
  mediaCount: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.medium,
    fontSize: 11,
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  statCard: {
    flex: 1,
    minWidth: 0,
    padding: spacing.md,
    backgroundColor: colors.background.secondary,
    borderRadius: radius.large,
    borderWidth: 1,
    borderColor: colors.background.border,
    gap: spacing.xs,
  },
  statIcon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background.elevated,
    borderRadius: radius.small,
  },
  statValue: {
    color: colors.text.primary,
    fontFamily: fontFamilies.bold,
    fontSize: 23,
    lineHeight: 28,
  },
  statLabel: {
    color: colors.text.muted,
    fontFamily: fontFamilies.semibold,
    fontSize: 9,
    letterSpacing: 1,
  },
  mediaSection: {
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.text.primary,
    fontFamily: fontFamilies.semibold,
    fontSize: 16,
  },
  sectionCount: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.medium,
    fontSize: 12,
  },
  stateContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.huge,
    gap: spacing.md,
  },
  stateCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: colors.background.secondary,
    borderWidth: 1,
    borderColor: colors.background.border,
    borderRadius: radius.large,
    gap: spacing.md,
  },
  stateIcon: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background.elevated,
    borderRadius: radius.large,
  },
  stateTitle: {
    color: colors.text.primary,
    fontFamily: fontFamilies.semibold,
    fontSize: 16,
    textAlign: 'center',
  },
  stateText: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.regular,
    fontSize: 13,
    lineHeight: 21,
    textAlign: 'center',
  },
  primaryButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    marginTop: spacing.xs,
    backgroundColor: colors.brand.primary,
    borderRadius: radius.medium,
  },
  primaryButtonPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.98 }],
  },
  primaryButtonText: {
    color: colors.text.primary,
    fontFamily: fontFamilies.semibold,
    fontSize: 13,
  },
  emptyCatalog: {
    alignItems: 'center',
    padding: spacing.xl,
    backgroundColor: colors.background.secondary,
    borderWidth: 1,
    borderColor: colors.background.border,
    borderRadius: radius.large,
    gap: spacing.md,
  },
  footer: {
    color: colors.text.muted,
    fontFamily: fontFamilies.medium,
    fontSize: 9,
    letterSpacing: 1.1,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
});
