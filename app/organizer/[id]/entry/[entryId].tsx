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
  getEntryPlayers,
  removeTournamentPlayer,
  updateTournamentPlayer,
  type EntryPlayerRow,
} from '@/lib/tournaments-api';
import { RosterEditor } from '@/components/tournaments/RosterEditor';
import { PrimaryButton } from '@/components/tournaments/form';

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
  const [confirm, setConfirm] = useState<EntryPlayerRow | null>(null);

  const showError = useCallback((m: string) => showAlert('No se pudo', m, undefined, 'error'), [showAlert]);

  const load = useCallback(async () => {
    if (!entryId) return;
    const r = await getEntryPlayers(entryId);
    if (r.error !== null) showError(r.error);
    setPlayers(r.data ?? []);
  }, [entryId, showError]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  if (players === null) return <GlobalLoader label="Cargando el plantel" />;
  const min = minRoster ? Number.parseInt(minRoster, 10) || null : null;

  return (
    <KeyboardAvoidingView className="flex-1 bg-surface-base" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SecondaryHeader title={teamName ?? 'Plantel'} subtitle="Plantel del torneo" />
      <ScrollView className="px-4" keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: 16, paddingBottom: bottomInset, gap: 24 }}>
        <PrimaryButton
          variant="outline"
          icon="shield-key-outline"
          label="Escudo, código y pedidos «Soy yo»"
          onPress={() => router.push(`/tournament/team/${entryId}` as never)}
        />
        <RosterEditor
          players={players}
          minRoster={min}
          onAdd={async (name, shirt) => {
            const r = await addTournamentPlayer(entryId, name, shirt ?? undefined);
            if (r.error !== null) {
              showError(r.error);
              return false;
            }
            await load();
            return true;
          }}
          onUpdate={async (p, name, shirt) => {
            const r = await updateTournamentPlayer(p.player_id, name, shirt);
            if (r.error !== null) {
              showError(r.error);
              return false;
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
