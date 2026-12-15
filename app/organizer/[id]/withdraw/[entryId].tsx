import { useCallback, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { GlobalLoader } from '@/components/GlobalLoader';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import {
  expelTournamentTeam,
  getDivisionEntries,
  getDivisionFixture,
  withdrawTournamentEntry,
  type DivisionEntryRow,
  type WithdrawMode,
} from '@/lib/tournaments-api';
import type { DivisionFixtureRow } from '@/lib/tournament-helpers';
import { isMatchClosed } from '@/lib/tournament-helpers';
import { PrimaryButton, RadioCard, SectionLabel, TextField } from '@/components/tournaments/form';
import { TABLE_WIDTH } from '@/constants/layout';

type Choice = WithdrawMode | 'EXPULSAR';

const OPTIONS: { value: Choice; title: string; subtitle: string }[] = [
  { value: 'ANULAR', title: 'Anular sus partidos', subtitle: 'Los que le quedan no se juegan. En la llave pasa el rival.' },
  { value: 'PERDER', title: 'Darle los partidos por perdidos', subtitle: 'Cada rival suma el WO.' },
  { value: 'REEMPLAZAR', title: 'Lo reemplaza otro equipo', subtitle: 'El nuevo toma su zona y sus partidos pendientes.' },
  { value: 'EXPULSAR', title: 'Expulsarlo', subtitle: 'Pierde los pendientes y queda registrado en Sanciones.' },
];

/** Equipos › equipo › «Dar de baja»: qué pasa con sus partidos pendientes. */
export default function WithdrawEntryScreen() {
  const { entryId, divisionId, teamName } = useLocalSearchParams<{ id: string; entryId: string; divisionId: string; teamName?: string }>();
  const { showAlert, AlertComponent } = useCustomAlert();
  const bottomInset = useBottomInset({ gap: 24 });
  const [entries, setEntries] = useState<DivisionEntryRow[] | null>(null);
  const [fixture, setFixture] = useState<DivisionFixtureRow[]>([]);
  const [choice, setChoice] = useState<Choice>('ANULAR');
  const [replacement, setReplacement] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const showError = useCallback((m: string) => showAlert('No se pudo', m, undefined, 'error'), [showAlert]);

  const load = useCallback(async () => {
    if (!divisionId) return;
    const [e, f] = await Promise.all([getDivisionEntries(divisionId), getDivisionFixture(divisionId)]);
    if (e.error ?? f.error) showError((e.error ?? f.error) as string);
    setEntries(e.data ?? []);
    setFixture(f.data ?? []);
  }, [divisionId, showError]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const me = entries?.find((e) => e.entry_id === entryId);
  const pending = useMemo(
    () => fixture.filter((m) => me && (m.team_a_id === me.team_id || m.team_b_id === me.team_id) && !isMatchClosed(m.status) && m.status !== 'CANCELADO'),
    [fixture, me]
  );
  const candidates = useMemo(() => {
    const playing = new Set(fixture.flatMap((m) => [m.team_a_id, m.team_b_id]));
    return (entries ?? []).filter((e) => e.status === 'ACEPTADO' && e.entry_id !== entryId && !playing.has(e.team_id));
  }, [entries, fixture, entryId]);

  if (entries === null) return <GlobalLoader label="Cargando" />;

  const canSubmit = choice !== 'REEMPLAZAR' || replacement !== null;
  const submit = async () => {
    setBusy(true);
    const r =
      choice === 'EXPULSAR'
        ? await expelTournamentTeam(entryId, reason.trim())
        : await withdrawTournamentEntry(entryId, choice, replacement ?? undefined, reason.trim() || undefined);
    setBusy(false);
    if (r.error !== null) return showError(r.error);
    router.back();
  };

  return (
    <KeyboardAvoidingView className="flex-1 bg-surface-base" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SecondaryHeader title="Dar de baja" subtitle={teamName ?? me?.team_name ?? ''} />
      <ScrollView className="px-4" keyboardShouldPersistTaps="handled" contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 16, paddingBottom: bottomInset, gap: 14 }}>
        <Text className="font-ui text-[14px] leading-5 text-neutral-on-surface">
          {pending.length === 0
            ? 'No le quedan partidos por jugar. Lo que ya jugó sigue contando para sus rivales.'
            : `Le ${pending.length === 1 ? 'queda 1 partido' : `quedan ${pending.length} partidos`} por jugar. Lo que ya jugó sigue contando para sus rivales.`}
        </Text>
        <SectionLabel>¿Qué pasa con sus partidos?</SectionLabel>
        {OPTIONS.map((o) => (
          <RadioCard key={o.value} title={o.title} subtitle={o.subtitle} selected={choice === o.value} onPress={() => setChoice(o.value)} />
        ))}

        {choice === 'REEMPLAZAR' ? (
          <View className="gap-2">
            <SectionLabel>Equipo de reemplazo</SectionLabel>
            {candidates.length === 0 ? (
              <Text className="font-ui text-[13px] leading-5 text-warning-tertiary">
                Primero sumá el equipo nuevo en Equipos (con o sin cuenta). Tiene que estar aceptado y sin partidos.
              </Text>
            ) : (
              candidates.map((c) => (
                <RadioCard key={c.entry_id} title={c.team_name} subtitle={`${c.player_count} jugadores`} selected={replacement === c.entry_id} onPress={() => setReplacement(c.entry_id)} />
              ))
            )}
          </View>
        ) : null}

        <TextField label="Motivo (opcional)" value={reason} onChangeText={setReason} maxLength={200} placeholder="Ej: no se presentaron más" />
        <PrimaryButton variant="danger" label={choice === 'EXPULSAR' ? 'Expulsar' : 'Dar de baja'} loading={busy} disabled={!canSubmit} onPress={() => setConfirming(true)} />
      </ScrollView>
      <ConfirmDialog
        visible={confirming}
        title={choice === 'EXPULSAR' ? 'Expulsar al equipo' : 'Dar de baja al equipo'}
        message="El equipo sale de la tabla y no se puede deshacer."
        confirmTone="danger"
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          void submit();
        }}
      />
      {AlertComponent}
    </KeyboardAvoidingView>
  );
}
