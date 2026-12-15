import { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { GlobalLoader } from '@/components/GlobalLoader';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import {
  addTournamentPlayer,
  entryDocumentsEnabled,
  getEntryDocuments,
  getEntryPlayers,
  removeTournamentPlayer,
  setTournamentPlayerDocument,
  updateTournamentPlayer,
  type EntryPlayerRow,
} from '@/lib/tournaments-api';
import { getTournamentErrorMessage, parseDocument } from '@/lib/tournament-helpers';
import { RosterEditor } from '@/components/tournaments/RosterEditor';
import { PrimaryButton } from '@/components/tournaments/form';
import { TABLE_WIDTH } from '@/constants/layout';

/** Plantel de un equipo del torneo (organizador). */
export default function EntryRosterScreen() {
  const { id, entryId, teamName, minRoster, divisionId } = useLocalSearchParams<{
    id: string;
    entryId: string;
    teamName?: string;
    minRoster?: string;
    divisionId?: string;
  }>();
  const { showAlert, AlertComponent } = useCustomAlert();
  const bottomInset = useBottomInset({ gap: 24 });
  const [players, setPlayers] = useState<EntryPlayerRow[] | null>(null);
  const [documents, setDocuments] = useState<Record<string, string>>({});
  const [usesDocuments, setUsesDocuments] = useState(false);
  const [confirm, setConfirm] = useState<EntryPlayerRow | null>(null);

  const showError = useCallback((m: string) => showAlert('No se pudo', m, undefined, 'error'), [showAlert]);

  const load = useCallback(async () => {
    if (!entryId) return;
    const [r, d, e] = await Promise.all([getEntryPlayers(entryId), getEntryDocuments(entryId), entryDocumentsEnabled(entryId)]);
    const failed = r.error ?? d.error ?? e.error;
    if (failed) showError(failed);
    setDocuments(Object.fromEntries((d.data ?? []).map((x) => [x.player_id, x.document])));
    setUsesDocuments(e.data === true);
    setPlayers(r.data ?? []);
  }, [entryId, showError]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  /** Valida el DNI antes de tocar al jugador, para no dejarlo a medias. */
  const checkDocument = (raw: string): string | null => {
    const doc = parseDocument(raw);
    if (doc === null) showError(getTournamentErrorMessage({ message: 'INVALID_DOCUMENT' }));
    return doc;
  };

  if (players === null) return <GlobalLoader label="Cargando el plantel" />;
  const min = minRoster ? Number.parseInt(minRoster, 10) || null : null;

  return (
    <KeyboardAvoidingView className="flex-1 bg-surface-base" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SecondaryHeader title={teamName ?? 'Plantel'} subtitle="Plantel del torneo" />
      <ScrollView className="px-4" keyboardShouldPersistTaps="handled" contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 16, paddingBottom: bottomInset, gap: 24 }}>
        <PrimaryButton
          variant="outline"
          icon="shield-key-outline"
          label="Escudo, código y pedidos «Soy yo»"
          onPress={() => router.push(`/tournament/team/${entryId}` as never)}
        />
        <RosterEditor
          players={players}
          documents={documents}
          usesDocuments={usesDocuments}
          minRoster={min}
          onAdd={async (name, shirt, rawDoc) => {
            const doc = checkDocument(rawDoc);
            if (doc === null) return false;
            const r = await addTournamentPlayer(entryId, name, shirt ?? undefined);
            if (r.error !== null) {
              showError(r.error);
              return false;
            }
            if (doc) {
              const d = await setTournamentPlayerDocument(r.data, doc);
              if (d.error !== null) showError(d.error);
            }
            await load();
            return true;
          }}
          onUpdate={async (p, name, shirt, rawDoc) => {
            const doc = checkDocument(rawDoc);
            if (doc === null) return false;
            const r = await updateTournamentPlayer(p.player_id, name, shirt);
            if (r.error !== null) {
              showError(r.error);
              return false;
            }
            if (doc !== (documents[p.player_id] ?? '')) {
              const d = await setTournamentPlayerDocument(p.player_id, doc);
              if (d.error !== null) {
                showError(d.error);
                return false;
              }
            }
            await load();
            return true;
          }}
          onRemove={(p) => setConfirm(p)}
        />
        <View>
          <PrimaryButton
            variant="danger"
            label="Dar de baja al equipo"
            onPress={() =>
              router.push({ pathname: `/organizer/${id}/withdraw/${entryId}` as never, params: { divisionId: divisionId ?? '', teamName: teamName ?? '' } })
            }
          />
        </View>
      </ScrollView>
      <ConfirmDialog
        visible={confirm !== null}
        title="Quitar jugador"
        message={`¿Quitar a ${confirm?.display_name ?? ''} del plantel?`}
        confirmTone="danger"
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          const target = confirm;
          setConfirm(null);
          if (target) {
            const r = await removeTournamentPlayer(target.player_id);
            if (r.error !== null) return showError(r.error);
            await load();
          }
        }}
      />
      {AlertComponent}
    </KeyboardAvoidingView>
  );
}
