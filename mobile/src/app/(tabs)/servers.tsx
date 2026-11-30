import { useEffect, useState } from 'react';

import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  CheckCircle2,
  Plus,
  RefreshCw,
  Server,
  Trash2,
  Wifi,
} from 'lucide-react-native';

import { colors } from '@/theme/colors';
import { PORT_CATALOGUE } from '@/config/serveur';
import { loadCatalogue } from '@/services/api';

import { serverStorage } from '@/features/servers/services/serverStorage';
import type { MediaServer } from '@/features/servers/types/server.types';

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

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return 'Une erreur inattendue est survenue.';
}

export default function ServersScreen() {
  const [servers, setServers] = useState<MediaServer[]>([]);
  const [activeServerId, setActiveServerId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [host, setHost] = useState('');
  const [port, setPort] = useState(String(PORT_CATALOGUE));

  const [isLoading, setIsLoading] = useState(true);
  const [isChecking, setIsChecking] = useState(false);
  const [selectingId, setSelectingId] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackType, setFeedbackType] = useState<'success' | 'error'>(
    'success',
  );

  // Load saved servers when the screen is mounted.
  useEffect(() => {
    let mounted = true;

    async function loadSavedServers(): Promise<void> {
      try {
        const [savedServers, selectedId] = await Promise.all([
          serverStorage.getAll(),
          serverStorage.getActiveId(),
        ]);

        if (mounted) {
          setServers(savedServers);
          setActiveServerId(selectedId);
        }
      } catch (error: unknown) {
        if (mounted) {
          setFeedback(getErrorMessage(error));
          setFeedbackType('error');
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    }

    void loadSavedServers();

    return () => {
      mounted = false;
    };
  }, []);

  // Add and verify a new media server.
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

    try {
      const catalogue = await loadCatalogue({
        host: normalizedHost,
        cataloguePort,
      });

      const savedServer = await serverStorage.save({
        name: name.trim() || `Serveur ${normalizedHost}`,
        host: normalizedHost,
        cataloguePort,
      });

      await serverStorage.setActiveId(savedServer.id);

      const updatedServers = await serverStorage.getAll();

      setServers(updatedServers);
      setActiveServerId(savedServer.id);
      setName('');
      setHost('');

      setFeedback(
        `${savedServer.name} connecté. ${catalogue.items.length} média(s) détecté(s).`,
      );
      setFeedbackType('success');
    } catch (error: unknown) {
      setFeedback(getErrorMessage(error));
      setFeedbackType('error');
    } finally {
      setIsChecking(false);
    }
  };

  // Verify and select an existing server.
  const handleSelectServer = async (
    server: MediaServer,
  ): Promise<void> => {
    setSelectingId(server.id);
    setFeedback(null);

    try {
      const catalogue = await loadCatalogue(server);

      await serverStorage.setActiveId(server.id);

      setActiveServerId(server.id);

      setFeedback(
        `${server.name} est disponible. ${catalogue.items.length} média(s) détecté(s).`,
      );
      setFeedbackType('success');
    } catch (error: unknown) {
      setFeedback(getErrorMessage(error));
      setFeedbackType('error');
    } finally {
      setSelectingId(null);
    }
  };

  // Remove a server from local storage.
  const handleRemoveServer = async (
    server: MediaServer,
  ): Promise<void> => {
    try {
      await serverStorage.remove(server.id);

      const [updatedServers, selectedId] = await Promise.all([
        serverStorage.getAll(),
        serverStorage.getActiveId(),
      ]);

      setServers(updatedServers);
      setActiveServerId(selectedId);

      setFeedback(`${server.name} a été supprimé.`);
      setFeedbackType('success');
    } catch (error: unknown) {
      setFeedback(getErrorMessage(error));
      setFeedbackType('error');
    }
  };

  // Ask for confirmation before removing a server.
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

    let connectLabel = 'Se connecter';

    if (isSelecting) {
      connectLabel = 'Vérification...';
    } else if (isActive) {
      connectLabel = 'Vérifier la connexion';
    }

    let connectionIndicator = (
      <Wifi
        size={15}
        color={colors.brand.primary}
      />
    );

    if (isSelecting) {
      connectionIndicator = (
        <ActivityIndicator
          size="small"
          color={colors.brand.primary}
        />
      );
    }

    let activeIndicator = null;

    if (isActive) {
      activeIndicator = (
        <View style={styles.activeLabel}>
          <CheckCircle2
            color={colors.brand.primary}
            size={13}
          />

          <Text style={styles.activeText}>
            Serveur sélectionné
          </Text>
        </View>
      );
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
            color={colors.brand.primary}
            size={23}
          />
        </View>

        <View style={styles.serverInfo}>
          <Text style={styles.serverName}>
            {server.name}
          </Text>

          <Text style={styles.serverAddress}>
            {server.host}:{server.cataloguePort}
          </Text>

          {activeIndicator}

          <Pressable
            style={styles.connectButton}
            onPress={() => {
              void handleSelectServer(server);
            }}
            disabled={isSelecting}
          >
            {connectionIndicator}

            <Text style={styles.connectText}>
              {connectLabel}
            </Text>
          </Pressable>
        </View>

        <Pressable
          style={styles.removeButton}
          onPress={() => confirmRemoveServer(server)}
          accessibilityRole="button"
          accessibilityLabel={`Supprimer ${server.name}`}
        >
          <Trash2
            size={19}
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
        <ActivityIndicator
          color={colors.brand.primary}
          size="large"
          style={styles.loader}
        />
      );
    }

    if (servers.length === 0) {
      return (
        <View style={styles.emptyCard}>
          <Server
            color={colors.text.muted}
            size={35}
          />

          <Text style={styles.emptyTitle}>
            Aucun serveur enregistré
          </Text>

          <Text style={styles.emptyDescription}>
            Ajoutez l&apos;adresse IP d&apos;un serveur pour commencer.
          </Text>
        </View>
      );
    }

    return servers.map(renderServerCard);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {/* Screen heading */}
      <View style={styles.header}>
        <Text style={styles.eyebrow}>
          RÉSEAU LOCAL
        </Text>

        <Text style={styles.title}>
          Mes serveurs
        </Text>

        <Text style={styles.description}>
          Ajoutez et gérez les serveurs multimédias disponibles sur votre réseau.
        </Text>
      </View>

      {/* Add server form */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>
          AJOUTER UN SERVEUR
        </Text>

        <View style={styles.formCard}>
          <Text style={styles.label}>
            Nom du serveur
          </Text>

          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Ex : Mon serveur multimédia"
            placeholderTextColor={colors.text.muted}
            autoCapitalize="words"
            maxLength={60}
          />

          <Text style={styles.label}>
            Adresse IP
          </Text>

          <TextInput
            style={styles.input}
            value={host}
            onChangeText={setHost}
            placeholder="Adresse IP du serveur"
            placeholderTextColor={colors.text.muted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="decimal-pad"
          />

          <Text style={styles.label}>
            Port du catalogue
          </Text>

          <TextInput
            style={styles.input}
            value={port}
            onChangeText={setPort}
            placeholder="8080"
            placeholderTextColor={colors.text.muted}
            keyboardType="number-pad"
            maxLength={5}
          />

          <Pressable
            style={({ pressed }) => [
              styles.addButton,
              pressed && styles.pressed,
              isChecking && styles.disabled,
            ]}
            onPress={() => {
              void handleAddServer();
            }}
            disabled={isChecking}
          >
            {isChecking ? (
              <ActivityIndicator
                color="#FFFFFF"
                size="small"
              />
            ) : (
              <Plus
                color="#FFFFFF"
                size={19}
              />
            )}

            <Text style={styles.addButtonText}>
              {isChecking ? 'Vérification...' : 'Vérifier et ajouter'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Operation feedback */}
      {feedback !== null && (
        <View
          style={[
            styles.feedbackCard,
            feedbackType === 'error' && styles.errorCard,
          ]}
        >
          <Text
            style={[
              styles.feedbackText,
              feedbackType === 'error' && styles.errorText,
            ]}
          >
            {feedback}
          </Text>
        </View>
      )}

      {/* Saved servers */}
      <View style={styles.section}>
        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>
            SERVEURS ENREGISTRÉS ({servers.length})
          </Text>

          <RefreshCw
            color={colors.text.muted}
            size={17}
          />
        </View>

        {renderServerListContent()}
      </View>

      <Text style={styles.footer}>
        SpotyTube · Gestion des serveurs locaux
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
    marginBottom: 28,
  },

  eyebrow: {
    color: colors.brand.primary,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.6,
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

  section: {
    marginBottom: 27,
  },

  sectionTitle: {
    color: colors.text.muted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginBottom: 12,
  },

  formCard: {
    padding: 17,
    borderRadius: 16,
    backgroundColor: colors.background.secondary,
    borderWidth: 1,
    borderColor: colors.background.border,
  },

  label: {
    color: colors.text.primary,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
    marginTop: 13,
  },

  input: {
    height: 48,
    paddingHorizontal: 13,
    color: colors.text.primary,
    backgroundColor: colors.background.primary,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.background.border,
    fontSize: 14,
  },

  addButton: {
    marginTop: 22,
    height: 50,
    borderRadius: 12,
    backgroundColor: colors.brand.primary,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },

  addButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },

  feedbackCard: {
    padding: 13,
    borderRadius: 12,
    backgroundColor: colors.background.secondary,
    borderWidth: 1,
    borderColor: colors.brand.primary,
    marginBottom: 20,
  },

  feedbackText: {
    color: colors.brand.primary,
    fontSize: 13,
    lineHeight: 20,
  },

  errorCard: {
    borderColor: colors.status.error,
  },

  errorText: {
    color: colors.status.error,
  },

  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  serverCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderRadius: 15,
    backgroundColor: colors.background.secondary,
    borderWidth: 1,
    borderColor: colors.background.border,
    marginBottom: 11,
    gap: 12,
  },

  activeServerCard: {
    borderColor: colors.brand.primary,
  },

  serverIcon: {
    width: 43,
    height: 43,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background.primary,
  },

  serverInfo: {
    flex: 1,
  },

  serverName: {
    color: colors.text.primary,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },

  serverAddress: {
    color: colors.text.secondary,
    fontSize: 12,
  },

  activeLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 7,
  },

  activeText: {
    color: colors.brand.primary,
    fontSize: 11,
    fontWeight: '600',
  },

  connectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 11,
    alignSelf: 'flex-start',
  },

  connectText: {
    color: colors.brand.primary,
    fontSize: 12,
    fontWeight: '700',
  },

  removeButton: {
    padding: 9,
  },

  emptyCard: {
    padding: 28,
    borderRadius: 15,
    backgroundColor: colors.background.secondary,
    alignItems: 'center',
    gap: 12,
  },

  emptyTitle: {
    color: colors.text.primary,
    fontSize: 15,
    fontWeight: '700',
  },

  emptyDescription: {
    color: colors.text.muted,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 19,
  },

  loader: {
    marginVertical: 30,
  },

  pressed: {
    opacity: 0.7,
  },

  disabled: {
    opacity: 0.6,
  },

  footer: {
    color: colors.text.muted,
    fontSize: 11,
    textAlign: 'center',
    marginTop: 10,
  },
});