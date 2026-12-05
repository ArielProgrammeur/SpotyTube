
import { useEffect, useState } from 'react';

import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Network,
  Plus,
  RefreshCw,
  Server,
  Trash2,
  Wifi,
} from 'lucide-react-native';

import AppLogo from '@/components/branding/AppLogo';

import { colors } from '@/theme/colors';
import { fontFamilies } from '@/theme/typography';
import { spacing } from '@/theme/spacing';
import { radius } from '@/theme/radius';

import { PORT_CATALOGUE } from '@/config/serveur';
import { getApiErrorMessage } from '@/core/api/apiErrors';

import { activeServerStorage } from '@/features/servers/services/activeServerStorage';
import {
  useConnectServerMutation,
  useCreateServerMutation,
  useDeleteServerMutation,
  useListServersQuery,
  useSyncServerMutation,
} from '@/features/servers/services/serverApi';
import type {
  MediaServer,
  ServerStatus,
} from '@/features/servers/types/server.types';

function isValidIPv4(value: string): boolean {
  const parts = value.split('.');

  if (parts.length !== 4) {
    return false;
  }

  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) {
      return false;
    }

    const number = Number(part);

    return number >= 0 && number <= 255;
  });
}

const SERVER_STATUS_LABELS: Record<ServerStatus, string> = {
  unknown: 'Jamais vérifié',
  online: 'En ligne',
  offline: 'Hors ligne',
  error: 'Erreur de connexion',
};

function getServerStatusColor(status: ServerStatus): string {
  if (status === 'online') return colors.status.success;
  if (status === 'offline' || status === 'error') {
    return colors.status.error;
  }
  return colors.text.muted;
}

export default function ServersScreen() {
  const [activeServerId, setActiveServerId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [host, setHost] = useState('');
  const [port, setPort] = useState(String(PORT_CATALOGUE));

  const [isChecking, setIsChecking] = useState(false);
  const [selectingId, setSelectingId] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackType, setFeedbackType] = useState<'success' | 'error'>(
    'success',
  );

  const {
    data: servers = [],
    isLoading,
    isFetching,
    error: serversError,
    refetch,
  } = useListServersQuery();

  const [createServer] = useCreateServerMutation();
  const [connectServer] = useConnectServerMutation();
  const [syncServer] = useSyncServerMutation();
  const [deleteServer] = useDeleteServerMutation();

  const isRefreshing = isFetching && !isLoading;
  const isBusy = isChecking || selectingId !== null;

  const effectiveFeedback =
    feedback ??
    (serversError ? getApiErrorMessage(serversError) : null);
  const effectiveFeedbackType: 'success' | 'error' = feedback
    ? feedbackType
    : 'error';

  useEffect(() => {
    let mounted = true;

    void activeServerStorage.getActiveId().then((id) => {
      if (mounted) setActiveServerId(id);
    });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (isLoading || activeServerId === null) return;

    const stillExists = servers.some(
      (server) => server.id === activeServerId,
    );

    if (!stillExists) {
      void activeServerStorage.setActiveId(null);
    }
  }, [activeServerId, isLoading, servers]);

  const showError = (cause: unknown, fallback: string): void => {
    setFeedback(getApiErrorMessage(cause, fallback));
    setFeedbackType('error');
  };

  const handleRefresh = (): void => {
    setFeedback(null);
    void refetch();
  };

  const handleAddServer = async (): Promise<void> => {
    const normalizedHost = host.trim();
    const cataloguePort = Number(port);

    if (!isValidIPv4(normalizedHost)) {
      setFeedback('Veuillez saisir une adresse IPv4 valide.');
      setFeedbackType('error');
      return;
    }

    if (
      !Number.isInteger(cataloguePort) ||
      cataloguePort < 1 ||
      cataloguePort > 65535
    ) {
      setFeedback('Veuillez saisir un port valide entre 1 et 65535.');
      setFeedbackType('error');
      return;
    }

    setIsChecking(true);
    setFeedback(null);

    let createdId: string | null = null;

    try {
      const created = await createServer({
        name: name.trim() || `Serveur ${normalizedHost}`,
        host: normalizedHost,
        port: cataloguePort,
      }).unwrap();

      createdId = created.id;

      const connected = await connectServer(created.id).unwrap();
      const synced = await syncServer(connected.id).unwrap();

      await activeServerStorage.setActiveId(connected.id);

      setActiveServerId(connected.id);
      setName('');
      setHost('');
      setPort(String(PORT_CATALOGUE));

      setFeedback(
        `${connected.name} est disponible. ${synced.total} média(s) synchronisé(s).`,
      );
      setFeedbackType('success');
    } catch (cause: unknown) {
      if (createdId !== null) {
        void deleteServer(createdId).unwrap().catch(() => undefined);
      }

      showError(cause, 'Impossible d’ajouter ce serveur.');
    } finally {
      setIsChecking(false);
    }
  };

  const handleSelectServer = async (
    server: MediaServer,
  ): Promise<void> => {
    if (isBusy) return;

    setSelectingId(server.id);
    setFeedback(null);

    try {
      const connected = await connectServer(server.id).unwrap();
      const synced = await syncServer(connected.id).unwrap();

      await activeServerStorage.setActiveId(connected.id);

      setActiveServerId(connected.id);

      setFeedback(
        `${connected.name} est disponible. ${synced.total} média(s) synchronisé(s).`,
      );
      setFeedbackType('success');
    } catch (cause: unknown) {
      showError(cause, 'Impossible de se connecter à ce serveur.');
    } finally {
      setSelectingId(null);
    }
  };

  // Remove a saved server.
  const handleRemoveServer = async (
    server: MediaServer,
  ): Promise<void> => {
    try {
      await deleteServer(server.id).unwrap();

      if (activeServerId === server.id) {
        await activeServerStorage.setActiveId(null);
        setActiveServerId(null);
      }

      setFeedback(`${server.name} a été supprimé.`);
      setFeedbackType('success');
    } catch (cause: unknown) {
      showError(cause, 'Impossible de supprimer ce serveur.');
    }
  };

  // Confirm server removal.
  const confirmRemoveServer = (server: MediaServer): void => {
    Alert.alert(
      'Supprimer ce serveur ?',
      `Voulez-vous supprimer ${server.name} de vos serveurs enregistrés ?`,
      [
        {
          text: 'Annuler',
          style: 'cancel',
        },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: () => {
            void handleRemoveServer(server);
          },
        },
      ],
    );
  };

  // Render one saved server.
  const renderServerCard = (server: MediaServer) => {
    const isActive = server.id === activeServerId;
    const isSelecting = selectingId === server.id;

    let connectLabel = isActive
      ? 'Vérifier la connexion'
      : 'Vérifier et sélectionner';

    if (isSelecting) {
      connectLabel = 'Vérification en cours...';
    }

    return (
      <View
        key={server.id}
        style={[
          styles.serverCard,
          isActive && styles.activeServerCard,
        ]}
      >
        <View style={styles.serverIcon}>
          <Server
            color={isActive ? colors.brand.primary : colors.text.secondary}
            size={22}
          />
        </View>

        <View style={styles.serverInfo}>
          <Text
            style={styles.serverName}
            numberOfLines={1}
          >
            {server.name}
          </Text>

          <Text style={styles.serverAddress}>
            {server.host}:{server.port}
          </Text>

          <View style={styles.statusRow}>
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor: getServerStatusColor(server.status),
                },
              ]}
            />
            <Text style={styles.statusText}>
              {SERVER_STATUS_LABELS[server.status]}
            </Text>
          </View>

          {isActive && (
            <View style={styles.activeLabel}>
              <CheckCircle2
                color={colors.brand.accent}
                size={14}
              />

              <Text style={styles.activeText}>
                Serveur sélectionné
              </Text>
            </View>
          )}

          <Pressable
            style={({ pressed }) => [
              styles.connectButton,
              pressed && styles.pressed,
            ]}
            onPress={() => {
              void handleSelectServer(server);
            }}
            disabled={isBusy}
            accessibilityRole="button"
            accessibilityLabel={`${connectLabel} : ${server.name}`}
            accessibilityState={{
              disabled: isBusy,
              busy: isSelecting,
            }}
          >
            {isSelecting ? (
              <ActivityIndicator
                color={colors.brand.accent}
                size="small"
              />
            ) : (
              <Wifi
                size={15}
                color={colors.brand.accent}
              />
            )}

            <Text style={styles.connectText}>
              {connectLabel}
            </Text>

            {!isSelecting && (
              <ChevronRight
                size={15}
                color={colors.brand.accent}
              />
            )}
          </Pressable>
        </View>

        <Pressable
          style={({ pressed }) => [
            styles.removeButton,
            pressed && styles.removePressed,
          ]}
          onPress={() => confirmRemoveServer(server)}
          disabled={isBusy}
          accessibilityRole="button"
          accessibilityLabel={`Supprimer ${server.name}`}
        >
          <Trash2
            size={18}
            color={colors.status.error}
          />
        </Pressable>
      </View>
    );
  };


  // Render the appropriate state of the server list.
  const renderServerListContent = () => {
    if (isLoading) {
      return (
        <View style={styles.loaderContainer}>
          <ActivityIndicator
            color={colors.brand.primary}
            size="large"
          />

          <Text style={styles.stateText}>
            Chargement des serveurs...
          </Text>
        </View>
      );
    }

    if (serversError && servers.length === 0) {
      return (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIcon}>
            <AlertCircle
              color={colors.status.error}
              size={28}
            />
          </View>

          <Text style={styles.emptyTitle}>
            Impossible de charger les serveurs
          </Text>

          <Text style={styles.emptyDescription}>
            {getApiErrorMessage(serversError)}
          </Text>
        </View>
      );
    }

    if (servers.length === 0) {
      return (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIcon}>
            <Network
              color={colors.text.muted}
              size={28}
            />
          </View>

          <Text style={styles.emptyTitle}>
            Aucun serveur enregistré
          </Text>

          <Text style={styles.emptyDescription}>
            Ajoutez votre premier serveur pour accéder
            à votre bibliothèque multimédia locale.
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.serverList}>
        {servers.map(renderServerCard)}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={
            Platform.OS === 'ios' ? 'interactive' : 'on-drag'
          }
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={colors.brand.primary}
              colors={[colors.brand.primary]}
            />
          }
        >
          {/* Brand header */}
          <View style={styles.brandHeader}>
            <AppLogo variant="wordmark" width={176} />

            <View style={styles.lanBadge}>
              <Wifi size={14} color={colors.brand.accent} />

              <Text style={styles.lanBadgeText}>
                LAN DIRECT
              </Text>
            </View>
          </View>

          {/* Screen heading */}
          <View style={styles.header}>
            <Text style={styles.eyebrow}>
              GESTION DU RÉSEAU LOCAL
            </Text>

            <Text style={styles.title}>
              Vos serveurs.
            </Text>

            <Text style={styles.description}>
              Connectez et gérez vos bibliothèques multimédias
              directement sur votre réseau local.
            </Text>
          </View>

          {/* Add server */}
          <View style={styles.section}>
            <View style={styles.sectionHeading}>
              <View style={styles.sectionHeadingIcon}>
                <Plus
                  color={colors.brand.accent}
                  size={19}
                />
              </View>

              <View style={styles.sectionHeadingText}>
                <Text style={styles.cardTitle}>
                  Connexion directe
                </Text>

                <Text style={styles.cardDescription}>
                  Ajoutez un serveur par son adresse IP.
                </Text>
              </View>
            </View>

            <View style={styles.formCard}>
              <View style={styles.field}>
                <Text style={styles.label}>
                  NOM DU SERVEUR
                </Text>

                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  placeholder="Ex : Mon serveur multimédia"
                  placeholderTextColor={colors.text.muted}
                  autoCapitalize="words"
                  autoCorrect={false}
                  maxLength={60}
                  returnKeyType="next"
                  accessibilityLabel="Nom du serveur"
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>
                  ADRESSE IPv4
                </Text>

                <TextInput
                  style={styles.input}
                  value={host}
                  onChangeText={setHost}
                  placeholder="Ex : 192.168.1.100"
                  placeholderTextColor={colors.text.muted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="decimal-pad"
                  returnKeyType="next"
                  accessibilityLabel="Adresse IP du serveur"
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>
                  PORT DU CATALOGUE
                </Text>

                <TextInput
                  style={styles.input}
                  value={port}
                  onChangeText={setPort}
                  placeholder="8080"
                  placeholderTextColor={colors.text.muted}
                  keyboardType="number-pad"
                  maxLength={5}
                  returnKeyType="done"
                  accessibilityLabel="Port du catalogue"
                />
              </View>

              <Pressable
                style={({ pressed }) => [
                  styles.addButton,
                  pressed && styles.addButtonPressed,
                  isChecking && styles.disabled,
                ]}
                onPress={() => {
                  void handleAddServer();
                }}
                disabled={isChecking || selectingId !== null}
                accessibilityRole="button"
                accessibilityState={{
                  disabled: isChecking || selectingId !== null,
                  busy: isChecking,
                }}
              >
                {isChecking ? (
                  <ActivityIndicator
                    color={colors.text.primary}
                    size="small"
                  />
                ) : (
                  <Plus
                    color={colors.text.primary}
                    size={19}
                  />
                )}

                <Text style={styles.addButtonText}>
                  {isChecking
                    ? 'Vérification en cours...'
                    : 'Vérifier et ajouter'}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Feedback */}
          {effectiveFeedback !== null && (
            <View
              style={[
                styles.feedbackCard,
                effectiveFeedbackType === 'error' && styles.errorCard,
              ]}
            >
              {effectiveFeedbackType === 'error' ? (
                <AlertCircle
                  size={19}
                  color={colors.status.error}
                />
              ) : (
                <CheckCircle2
                  size={19}
                  color={colors.brand.accent}
                />
              )}

              <Text
                style={[
                  styles.feedbackText,
                  effectiveFeedbackType === 'error' && styles.errorText,
                ]}
              >
                {effectiveFeedback}
              </Text>
            </View>
          )}

          {/* Saved servers */}
          <View style={styles.section}>
            <View style={styles.listHeader}>
              <View style={styles.listHeading}>
                <Text style={styles.cardTitle}>
                  Serveurs enregistrés
                </Text>

                <Text style={styles.cardDescription}>
                  {servers.length}{' '}
                  {servers.length > 1 ? 'serveurs' : 'serveur'} local(aux)
                </Text>
              </View>

              <Pressable
                style={({ pressed }) => [
                  styles.refreshButton,
                  pressed && styles.pressed,
                ]}
                onPress={handleRefresh}
                disabled={isRefreshing || isLoading}
                accessibilityRole="button"
                accessibilityLabel="Actualiser la liste des serveurs"
              >
                {isRefreshing ? (
                  <ActivityIndicator
                    size="small"
                    color={colors.brand.accent}
                  />
                ) : (
                  <RefreshCw
                    size={18}
                    color={colors.text.secondary}
                  />
                )}
              </Pressable>
            </View>

            {renderServerListContent()}
          </View>

          <Text style={styles.footer}>
            SPOTYTUBE · PRIVATE MEDIA STREAMING BY A_P
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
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
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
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

  header: {
    gap: spacing.sm,
  },

  eyebrow: {
    color: colors.brand.accent,
    fontFamily: fontFamilies.semibold,
    fontSize: 10,
    letterSpacing: 1.5,
  },

  title: {
    color: colors.text.primary,
    fontFamily: fontFamilies.bold,
    fontSize: 30,
    lineHeight: 38,
    letterSpacing: -0.8,
  },

  description: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    lineHeight: 22,
    maxWidth: 350,
  },

  section: {
    gap: spacing.md,
  },

  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },

  sectionHeadingIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background.secondary,
    borderRadius: radius.medium,
    borderWidth: 1,
    borderColor: colors.background.border,
  },

  sectionHeadingText: {
    flex: 1,
    gap: spacing.xxs,
  },

  cardTitle: {
    color: colors.text.primary,
    fontFamily: fontFamilies.semibold,
    fontSize: 17,
    letterSpacing: -0.3,
  },

  cardDescription: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.regular,
    fontSize: 12,
    lineHeight: 18,
  },

  formCard: {
    padding: spacing.lg,
    gap: spacing.lg,
    backgroundColor: colors.background.secondary,
    borderRadius: radius.extraLarge,
    borderWidth: 1,
    borderColor: colors.background.border,
  },

  field: {
    gap: spacing.xs,
  },

  label: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.semibold,
    fontSize: 10,
    letterSpacing: 1.1,
  },

  input: {
    minHeight: 52,
    paddingHorizontal: spacing.md,
    color: colors.text.primary,
    backgroundColor: colors.background.primary,
    borderRadius: radius.medium,
    borderWidth: 1,
    borderColor: colors.background.border,
    fontFamily: fontFamilies.regular,
    fontSize: 14,
  },

  addButton: {
    minHeight: 52,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.brand.primary,
    borderRadius: radius.medium,
    marginTop: spacing.xs,
  },

  addButtonText: {
    color: colors.text.primary,
    fontFamily: fontFamilies.semibold,
    fontSize: 14,
  },

  addButtonPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.99 }],
  },

  disabled: {
    opacity: 0.55,
  },

  feedbackCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.background.secondary,
    borderRadius: radius.medium,
    borderWidth: 1,
    borderColor: colors.brand.primary,
  },

  errorCard: {
    borderColor: colors.status.error,
  },

  feedbackText: {
    flex: 1,
    color: colors.brand.accent,
    fontFamily: fontFamilies.medium,
    fontSize: 12,
    lineHeight: 19,
  },

  errorText: {
    color: colors.status.error,
  },

  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },

  listHeading: {
    flex: 1,
    gap: spacing.xxs,
  },

  refreshButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background.secondary,
    borderRadius: radius.medium,
    borderWidth: 1,
    borderColor: colors.background.border,
  },

  serverList: {
    gap: spacing.md,
  },

  serverCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    gap: spacing.md,
    backgroundColor: colors.background.secondary,
    borderRadius: radius.large,
    borderWidth: 1,
    borderColor: colors.background.border,
  },

  activeServerCard: {
    borderColor: colors.brand.primary,
    backgroundColor: colors.background.elevated,
  },

  serverIcon: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background.primary,
    borderRadius: radius.medium,
  },

  serverInfo: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xxs,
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

  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xxs,
  },

  statusDot: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
  },

  statusText: {
    color: colors.text.muted,
    fontFamily: fontFamilies.medium,
    fontSize: 10,
  },

  activeLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },

  activeText: {
    color: colors.brand.accent,
    fontFamily: fontFamilies.semibold,
    fontSize: 10,
  },

  connectButton: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    marginTop: spacing.xs,
    paddingVertical: spacing.xs,
  },

  connectText: {
    color: colors.brand.accent,
    fontFamily: fontFamilies.semibold,
    fontSize: 11,
  },

  removeButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.medium,
    backgroundColor: colors.background.primary,
  },

  removePressed: {
    opacity: 0.65,
  },

  emptyCard: {
    alignItems: 'center',
    padding: spacing.xl,
    backgroundColor: colors.background.secondary,
    borderRadius: radius.large,
    borderWidth: 1,
    borderColor: colors.background.border,
    gap: spacing.md,
  },

  emptyIcon: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background.elevated,
    borderRadius: radius.large,
  },

  emptyTitle: {
    color: colors.text.primary,
    fontFamily: fontFamilies.semibold,
    fontSize: 15,
    textAlign: 'center',
  },

  emptyDescription: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.regular,
    fontSize: 12,
    lineHeight: 19,
    textAlign: 'center',
  },

  loaderContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxxl,
    gap: spacing.md,
  },

  stateText: {
    color: colors.text.secondary,
    fontFamily: fontFamilies.regular,
    fontSize: 12,
  },

  pressed: {
    opacity: 0.75,
  },

  footer: {
    color: colors.text.muted,
    fontFamily: fontFamilies.medium,
    fontSize: 9,
    letterSpacing: 1.1,
    textAlign: 'center',
  },
});
