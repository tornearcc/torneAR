import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { GlobalLoader } from '@/components/GlobalLoader';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { TeamShield } from '@/components/ui/TeamShield';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import {
  annulTournamentMatch,
  correctTournamentResult,
  getTournamentMatch,
  submitTournamentResult,
} from '@/lib/tournaments-api';
import {
  eventsPayload,
  formatMatchDay,
  formatMatchTime,
  isMatchClosed,
  needsPenalties,
  resultFormFromEvents,
  teamGoalSum,
  type MatchStatus,
  type ResultForm,
} from '@/lib/tournament-helpers';
import type { TournamentMatchDetail } from '@/lib/schemas/tournament';
import { ScoreStepper } from '@/components/tournaments/ScoreStepper';
import { ScrollTabs } from '@/components/tournaments/ScrollTabs';
import { ResultEventsEditor } from '@/components/tournaments/ResultEventsEditor';
import { ChipGroup, PrimaryButton, SectionLabel } from '@/components/tournaments/form';

type Confirm = 'correct' | 'annul' | 'wo' | null;

/** Cargar o corregir el resultado de un partido de torneo (lámina 6). */
export default function OrganizerResultScreen() {
  const { matchId } = useLocalSearchParams<{ id: string; matchId: string }>();
  const router = useRouter();
  const { showAlert, AlertComponent } = useCustomAlert();
  const bottomInset = useBottomInset({ gap: 16 });
  const [detail, setDetail] = useState<TournamentMatchDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [goalsA, setGoalsA] = useState(0);
  const [goalsB, setGoalsB] = useState(0);
  const [penA, setPenA] = useState(0);
  const [penB, setPenB] = useState(0);
  const [form, setForm] = useState<ResultForm>({ played: [], goals: {}, yellows: {}, reds: {}, mvpId: null });
  const [side, setSide] = useState<'A' | 'B'>('A');
  const [woWinner, setWoWinner] = useState<'A' | 'B' | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);

  const load = useCallback(async () => {
    if (!matchId) return;
    const r = await getTournamentMatch(matchId);
    setLoading(false);
    if (r.error !== null || !r.data) {
      showAlert('No se pudo', r.error ?? 'No encontramos el partido.', undefined, 'error');
      return;
    }
    setDetail(r.data);
    setGoalsA(r.data.match.goals_a ?? 0);
    setGoalsB(r.data.match.goals_b ?? 0);
    setPenA(r.data.match.penalties_a ?? 0);
    setPenB(r.data.match.penalties_b ?? 0);
    setForm(resultFormFromEvents(r.data.events));
  }, [matchId, showAlert]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  if (loading) return <GlobalLoader label="Cargando el partido" />;
  if (!detail) {
    return (
      <View className="flex-1 bg-surface-base">
        <SecondaryHeader title="Resultado" />
        {AlertComponent}
      </View>
    );
  }

  const teamA = detail.teams.find((t) => t.side === 'A');
  const teamB = detail.teams.find((t) => t.side === 'B');
  const closed = isMatchClosed(detail.match.status as MatchStatus) && detail.match.status !== 'CANCELADO';
  const idsA = teamA?.players.map((p) => p.player_id) ?? [];
  const idsB = teamB?.players.map((p) => p.player_id) ?? [];
  // El marcador nunca queda por debajo de los goles cargados a jugadores.
  const shownA = Math.max(goalsA, teamGoalSum(form.goals, idsA));
  const shownB = Math.max(goalsB, teamGoalSum(form.goals, idsB));
  const current = side === 'A' ? teamA : teamB;
  const withPenalties = needsPenalties(detail.match.stage_kind, shownA, shownB, null);
  const penaltiesMissing = withPenalties && penA === penB;

  const save = async (wo: 'A' | 'B' | null) => {
    if (!matchId) return;
    setSaving(true);
    setFailed(false);
    const input = {
      matchId,
      goalsA: wo ? 0 : shownA,
      goalsB: wo ? 0 : shownB,
      events: wo ? [] : eventsPayload(form),
      wo,
      penaltiesA: !wo && withPenalties ? penA : null,
      penaltiesB: !wo && withPenalties ? penB : null,
    };
    const r = closed ? await correctTournamentResult(input) : await submitTournamentResult(input);
    setSaving(false);
    if (r.error !== null) {
      setFailed(true);
      showAlert('No se guardó', r.error, undefined, 'error');
      return;
    }
    showAlert('Resultado oficial', 'Ya se ven la tabla, los goleadores y el puntaje actualizados.', () => router.back());
  };

  const annul = async () => {
    if (!matchId) return;
    const r = await annulTournamentMatch(matchId);
    if (r.error !== null) return showAlert('No se pudo', r.error, undefined, 'error');
    showAlert('Partido anulado', 'No cuenta para la tabla ni para el puntaje.', () => router.back());
  };

  return (
    <View className="flex-1 bg-surface-base">
      <SecondaryHeader
        title={closed ? 'Corregir resultado' : 'Cargar resultado'}
        subtitle={[formatMatchDay(detail.match.scheduled_at), formatMatchTime(detail.match.scheduled_at), detail.match.venue_name].filter(Boolean).join(' · ')}
      />
      <ScrollView className="px-4" contentContainerStyle={{ paddingTop: 12, paddingBottom: 24, gap: 16 }} keyboardShouldPersistTaps="handled">
        <View className="flex-row items-start justify-between rounded-3xl bg-surface-container px-2 py-4">
          {[
            { team: teamA, value: shownA, set: setGoalsA, min: teamGoalSum(form.goals, idsA) },
            { team: teamB, value: shownB, set: setGoalsB, min: teamGoalSum(form.goals, idsB) },
          ].map(({ team, value, set, min }, i) => (
            <View key={team?.team_id ?? i} className="flex-1 items-center gap-2">
              <TeamShield shieldUrl={resolveShieldUrl(team?.shield_url ?? null)} size={48} name={team?.name ?? ''} />
              <Text className="min-h-[36px] text-center font-uiBold text-[13px] text-neutral-on-surface" numberOfLines={2}>
                {team?.name ?? '—'}
              </Text>
              <ScoreStepper size="sm" value={value} min={min} onChange={set} label={`Goles de ${team?.name ?? ''}`} />
            </View>
          ))}
        </View>

        {withPenalties ? (
          <View className="gap-3 rounded-3xl border border-warning-tertiary/40 bg-surface-container px-2 py-4">
            <Text className="text-center font-uiBold text-[12px] uppercase tracking-wider text-warning-tertiary">Penales</Text>
            <View className="flex-row justify-between">
              {[
                { team: teamA, value: penA, set: setPenA },
                { team: teamB, value: penB, set: setPenB },
              ].map(({ team, value, set }, i) => (
                <View key={team?.team_id ?? i} className="flex-1 items-center">
                  <ScoreStepper size="sm" value={value} onChange={set} label={`Penales de ${team?.name ?? ''}`} />
                </View>
              ))}
            </View>
            <Text className="px-2 text-center font-ui text-[12px] text-neutral-on-surface-variant">
              En la llave, un empate se define por penales.
            </Text>
          </View>
        ) : null}

        <ScrollTabs
          variant="underline"
          tabs={[
            { key: 'A', label: teamA?.name ?? 'Local' },
            { key: 'B', label: teamB?.name ?? 'Visitante' },
          ]}
          active={side}
          onChange={(k) => setSide(k as 'A' | 'B')}
        />
        <Text className="font-ui text-[12px] text-neutral-on-surface-variant">
          Tildá a los que jugaron. Al cargar un gol o una tarjeta, el jugador queda tildado solo.
        </Text>
        {current ? <ResultEventsEditor team={current} form={form} onChange={setForm} /> : null}

        {closed ? (
          <PrimaryButton variant="danger" icon="cancel" label="Anular partido" onPress={() => setConfirm('annul')} />
        ) : null}
      </ScrollView>

      <View className="flex-row gap-2 border-t border-neutral-outline/20 bg-surface-base px-4 pt-3" style={{ paddingBottom: bottomInset }}>
        <View className="flex-1">
          <PrimaryButton variant="outline" label="Marcar WO" onPress={() => setConfirm('wo')} disabled={saving} />
        </View>
        <View className="flex-[1.6]">
          <PrimaryButton
            label={failed ? 'Reintentar' : closed ? 'Guardar corrección' : 'Guardar oficial'}
            loading={saving}
            disabled={penaltiesMissing}
            onPress={() => (closed ? setConfirm('correct') : void save(null))}
          />
        </View>
      </View>

      <ConfirmDialog
        visible={confirm === 'correct'}
        title="Corregir resultado"
        message="Se recalcula el puntaje de los dos equipos, la tabla y los goleadores."
        confirmLabel="Corregir"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          void save(null);
        }}
      />
      <ConfirmDialog
        visible={confirm === 'annul'}
        title="Anular partido"
        message="El partido deja de contar para la tabla, los goleadores y el puntaje."
        confirmLabel="Anular"
        confirmTone="danger"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          void annul();
        }}
      />
      {confirm === 'wo' ? (
        <View className="absolute inset-0 justify-end bg-black/60">
          <View className="gap-4 rounded-t-3xl bg-surface-base px-4 pt-4" style={{ paddingBottom: bottomInset + 8 }}>
            <Text className="font-displayBlack text-[20px] uppercase text-neutral-on-surface">Marcar WO</Text>
            <SectionLabel>¿Quién ganó?</SectionLabel>
            <ChipGroup
              options={[
                { value: 'A', label: teamA?.name ?? 'Local' },
                { value: 'B', label: teamB?.name ?? 'Visitante' },
              ]}
              value={woWinner ?? ''}
              onChange={(v) => setWoWinner(v as 'A' | 'B')}
            />
            <Text className="font-ui text-[12px] text-neutral-on-surface-variant">El que no se presentó pierde los puntos. No se cargan goles ni tarjetas.</Text>
            <PrimaryButton
              label="Confirmar WO"
              disabled={!woWinner}
              loading={saving}
              onPress={() => {
                setConfirm(null);
                void save(woWinner);
              }}
            />
            <PrimaryButton variant="outline" label="Cancelar" onPress={() => setConfirm(null)} />
          </View>
        </View>
      ) : null}
      {AlertComponent}
    </View>
  );
}
