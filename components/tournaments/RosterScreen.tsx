import { useCallback, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { GlobalLoader } from '@/components/GlobalLoader';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { TABLE_WIDTH } from '@/constants/layout';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import type { EntryRoster, RosterPlayer } from '@/lib/schemas/tournament';
import { documentErrorCode, getTournamentErrorMessage, parseDocument } from '@/lib/tournament-helpers';
import {
  addMemberToRoster,
  addTournamentPlayer,
  getEntryRoster,
  removeTournamentPlayer,
  restoreTournamentPlayer,
  setTournamentPlayerDocument,
  updateTournamentPlayer,
  type TournamentResult,
} from '@/lib/tournaments-api';
import { RosterEditor } from './RosterEditor';

interface Props {
  entryId: string;
  /** Solo en el panel del organizador: arriba y abajo del plantel. */
  top?: ReactNode;
  bottom?: ReactNode;
}

/** Plantel de un equipo del torneo, para el organizador y para el capitán (D-88). */
export function RosterScreen({ entryId, top, bottom }: Props) {
  const { showAlert, AlertComponent } = useCustomAlert();
  const bottomInset = useBottomInset({ gap: 24 });
  const [roster, setRoster] = useState<EntryRoster | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<RosterPlayer | null>(null);

  const showError = useCallback((m: string) => showAlert('No se pudo', m, undefined, 'error'), [showAlert]);

  const load = useCallback(async () => {
    const r = await getEntryRoster(entryId);
    if (r.error !== null) return setFailed(r.error);
    setRoster(r.data);
    setFailed(null);
  }, [entryId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  if (!roster) {
    if (!failed) return <GlobalLoader label="Cargando el plantel" />;
    return (
      <View className="flex-1 bg-surface-base">
        <SecondaryHeader title="Plantel" />
        <EmptyState icon="account-group-outline" title="NO PUDIMOS ABRIR EL PLANTEL" description={failed} />
      </View>
    );
  }

  /** Recarga siempre: si falló porque cerraron el plantel, la pantalla se pone al día. */
  const run = async (action: Promise<TournamentResult<unknown>>): Promise<boolean> => {
    const r = await action;
    if (r.error !== null) showError(r.error);
    await load();
    return r.error === null;
  };

  /** Valida el DNI antes de tocar al jugador, para no dejarlo a medias. */
  const checkDocument = (raw: string): boolean => {
    const code = documentErrorCode(raw);
    if (code) showError(getTournamentErrorMessage({ message: code }));
    return code === null;
  };

  const isStaff = roster.access === 'STAFF';

  return (
    <KeyboardAvoidingView className="flex-1 bg-surface-base" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SecondaryHeader title={roster.team_name} subtitle="Plantel del torneo" />
      <ScrollView
        className="px-4"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 16, paddingBottom: bottomInset, gap: 24 }}
      >
        {top}
        {roster.access === 'CERRADO' ? (
          <View className="rounded-lg border border-warning-tertiary/30 bg-warning-tertiary/5 p-4">
            <Text className="font-uiBold text-[14px] text-neutral-on-surface">El plantel está cerrado</Text>
            <Text className="font-ui text-[13px] text-neutral-on-surface-variant">
              Por ahora no se puede cambiar. Si necesitás un cambio, hablá con el organizador.
            </Text>
          </View>
        ) : null}
        <RosterEditor
          roster={roster}
          onAdd={async (name, shirt, rawDoc) => {
            if (!checkDocument(rawDoc)) return false;
            const r = await addTournamentPlayer(entryId, name, shirt ?? undefined);
            if (r.error !== null) {
              showError(r.error);
              await load();
              return false;
            }
            const doc = parseDocument(rawDoc);
            if (doc) await run(setTournamentPlayerDocument(r.data, doc));
            else await load();
            return true;
          }}
          onAddMember={(profileId) => run(addMemberToRoster(entryId, profileId))}
          onUpdate={async (p, name, shirt, rawDoc) => {
            if (!checkDocument(rawDoc)) return false;
            if (!(await run(updateTournamentPlayer(p.player_id, name, shirt)))) return false;
            const doc = parseDocument(rawDoc) ?? '';
            // El capitán no ve el número: si lo deja vacío, queda el que estaba.
            if (isStaff ? doc === (p.document ?? '') : doc === '') return true;
            return run(setTournamentPlayerDocument(p.player_id, doc));
          }}
          onRemove={setConfirm}
          onRestore={(p) => run(restoreTournamentPlayer(p.player_id))}
        />
        {bottom}
      </ScrollView>
      <ConfirmDialog
        visible={confirm !== null}
        title={confirm?.has_history ? 'Dar de baja' : 'Quitar jugador'}
        message={
          confirm?.has_history
            ? `${confirm.display_name} deja el plantel y conserva sus goles, tarjetas y sanciones.`
            : `¿Quitar a ${confirm?.display_name ?? ''} del plantel?`
        }
        confirmTone="danger"
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          const target = confirm;
          setConfirm(null);
          if (target) await run(removeTournamentPlayer(target.player_id));
        }}
      />
      {AlertComponent}
    </KeyboardAvoidingView>
  );
}
