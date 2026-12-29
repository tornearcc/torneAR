import { useCallback, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { GlobalLoader } from '@/components/GlobalLoader';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { AppIcon } from '@/components/ui/AppIcon';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { TeamShield } from '@/components/ui/TeamShield';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import { useDiscardGuard } from '@/hooks/useDiscardGuard';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import {
  annulTournamentMatch,
  correctTournamentResult,
  getDivisionBracket,
  getMatchProposals,
  getMatchSuspendedPlayers,
  getTournamentMatch,
  proposeTournamentResult,
  submitTournamentResult,
  type ProposalOutcome,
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
import { NO_MATCH_CONTROL, type TournamentMatchDetail } from '@/lib/schemas/tournament';
import { ScoreStepper } from '@/components/tournaments/ScoreStepper';
import { ScrollTabs } from '@/components/tournaments/ScrollTabs';
import { ResultEventsEditor } from '@/components/tournaments/ResultEventsEditor';
import { ChipGroup, PrimaryButton, SectionLabel } from '@/components/tournaments/form';
import { TABLE_WIDTH } from '@/constants/layout';

type Confirm = 'correct' | 'annul' | 'wo' | null;

const BRACKET_WARNING = 'La llave ya está armada: si cambian los puestos, los cruces quedan como están hasta que la vuelvas a armar.';

const OUTCOME: Record<ProposalOutcome, { title: string; message: string }> = {
  PENDIENTE: { title: 'Resultado cargado', message: 'Falta que cargue el capitán rival. Si coinciden, queda oficial solo.' },
  OFICIAL: { title: 'Resultado oficial', message: 'Coincide con lo que cargó el rival: ya cuenta en la tabla.' },
  DIFERENTE: {
    title: 'No coincide',
    message: 'Lo que cargaste no coincide con lo del capitán rival. Lo resuelve el organizador; si te equivocaste, cargalo de nuevo.',
  },
};

interface Props {
  /** STAFF: carga oficial (organizador, administrador o árbitro). CAPTAIN: la carga de un capitán, para validar. */
  mode: 'STAFF' | 'CAPTAIN';
}

/** Cargar o corregir el resultado de un partido de torneo (lámina 6). */
export function ResultEntryScreen({ mode }: Props) {
  const { matchId, liveA, liveB } = useLocalSearchParams<{ id?: string; matchId: string; liveA?: string; liveB?: string }>();
  const captain = mode === 'CAPTAIN';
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
  const [baseline, setBaseline] = useState<string | null>(null);
  const [hasBracket, setHasBracket] = useState(false);
  const [staleBracket, setStaleBracket] = useState(false);
  const [suspendedIds, setSuspendedIds] = useState<string[]>([]);
  const suspended = useMemo(() => new Set(suspendedIds), [suspendedIds]);

  const values = JSON.stringify([goalsA, goalsB, penA, penB, form]);
  const { allowLeave, DiscardDialog } = useDiscardGuard(baseline !== null && baseline !== values);

  const load = useCallback(async () => {
    if (!matchId) return;
    const r = await getTournamentMatch(matchId);
    setLoading(false);
    if (r.error !== null || !r.data) {
      showAlert('No se pudo', r.error ?? 'No encontramos el partido.', undefined, 'error');
      return;
    }
    setDetail(r.data);
    const start = {
      a: r.data.match.goals_a ?? (Number(liveA) || 0),
      b: r.data.match.goals_b ?? (Number(liveB) || 0),
      penA: r.data.match.penalties_a ?? 0,
      penB: r.data.match.penalties_b ?? 0,
      form: resultFormFromEvents(r.data.events),
    };
    // Si viene del marcador en vivo, arranca con ese resultado.
    const ownSide = r.data.control?.my_captain_side;
    if (captain && ownSide) {
      setSide(ownSide);
      // Si ya cargó, arranca desde su carga.
      const ownTeam = r.data.teams.find((t) => t.side === ownSide)?.team_id;
      if (r.data.control?.my_proposal && ownTeam) {
        const p = await getMatchProposals(matchId);
        const mine = p.data?.find((x) => x.team_id === ownTeam);
        if (mine) {
          start.a = mine.goals_a;
          start.b = mine.goals_b;
          start.penA = mine.penalties_a ?? 0;
          start.penB = mine.penalties_b ?? 0;
          start.form = resultFormFromEvents(mine.events);
        }
      }
    }
    setGoalsA(start.a);
    setGoalsB(start.b);
    setPenA(start.penA);
    setPenB(start.penB);
    setForm(start.form);
    setBaseline(JSON.stringify([start.a, start.b, start.penA, start.penB, start.form]));
    if (!captain && r.data.match.stage_kind === 'LIGA') {
      const b = await getDivisionBracket(r.data.match.division_id);
      setHasBracket(!!b.data);
    }
    const s = await getMatchSuspendedPlayers(matchId);
    setSuspendedIds((s.data ?? []).map((x) => x.player_id));
  }, [matchId, showAlert, captain, liveA, liveB]);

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

  const control = detail.control ?? NO_MATCH_CONTROL;
  if (captain && (!control.my_captain_side || control.result_mode !== 'CAPITANES')) {
    return (
      <View className="flex-1 bg-surface-base">
        <SecondaryHeader title="Cargar resultado" />
        <EmptyState icon="lock-outline" title="NO PODÉS CARGAR ESTE PARTIDO" description="En este torneo los resultados los carga el organizador o el capitán de cada equipo." />
      </View>
    );
  }

  const teamA = detail.teams.find((t) => t.side === 'A');
  const teamB = detail.teams.find((t) => t.side === 'B');
  const closed = isMatchClosed(detail.match.status as MatchStatus) && detail.match.status !== 'CANCELADO';
  if (captain && closed) {
    return (
      <View className="flex-1 bg-surface-base">
        <SecondaryHeader title="Cargar resultado" />
        <EmptyState icon="check-decagram-outline" title="YA ES OFICIAL" description="Este partido ya tiene el resultado oficial. Si hay un error, avisale al organizador." />
      </View>
    );
  }
  const idsA = teamA?.players.map((p) => p.player_id) ?? [];
  const idsB = teamB?.players.map((p) => p.player_id) ?? [];
  // El marcador nunca queda por debajo de los goles cargados a jugadores.
  const shownA = Math.max(goalsA, teamGoalSum(form.goals, idsA));
  const shownB = Math.max(goalsB, teamGoalSum(form.goals, idsB));
  const current = side === 'A' ? teamA : teamB;
  const withPenalties = needsPenalties(detail.match.stage_kind, shownA, shownB, null);
  const penaltiesMissing = withPenalties && penA === penB;

  /** Vuelve, salvo que la llave haya quedado con una tabla vieja: ahí ofrece ir a verla. */
  const leave = async () => {
    allowLeave();
    if (hasBracket) {
      const b = await getDivisionBracket(detail.match.division_id);
      if (b.data?.table_changed) return setStaleBracket(true);
    }
    router.back();
  };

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
    if (captain) {
      const p = await proposeTournamentResult(input);
      setSaving(false);
      if (p.error !== null) {
        setFailed(true);
        showAlert('No se guardó', p.error, undefined, 'error');
        return;
      }
      const o = OUTCOME[p.data] ?? OUTCOME.PENDIENTE;
      allowLeave();
      showAlert(o.title, o.message, () => router.back(), p.data === 'DIFERENTE' ? 'warning' : 'success');
      return;
    }
    const r = closed ? await correctTournamentResult(input) : await submitTournamentResult(input);
    setSaving(false);
    if (r.error !== null) {
      setFailed(true);
      showAlert('No se guardó', r.error, undefined, 'error');
      return;
    }
    showAlert('Resultado oficial', 'Ya se ven la tabla, los goleadores y el puntaje actualizados.', () => void leave());
  };

  const annul = async () => {
    if (!matchId) return;
    const r = await annulTournamentMatch(matchId);
    if (r.error !== null) return showAlert('No se pudo', r.error, undefined, 'error');
    showAlert('Partido anulado', 'No cuenta para la tabla ni para el puntaje.', () => void leave());
  };

  return (
    <View className="flex-1 bg-surface-base">
      <SecondaryHeader
        title={captain ? 'Cargar resultado' : closed ? 'Corregir resultado' : 'Cargar resultado'}
        subtitle={[formatMatchDay(detail.match.scheduled_at), formatMatchTime(detail.match.scheduled_at), detail.match.venue_name].filter(Boolean).join(' · ')}
      />
      <ScrollView className="px-4" contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 12, paddingBottom: 24, gap: 16 }} keyboardShouldPersistTaps="handled">
        {captain ? (
          <View className="flex-row gap-2 rounded-lg border border-info-secondary/30 bg-info-secondary/10 p-3">
            <AppIcon name="information-outline" size={18} color="#8CCDFF" />
            <Text className="flex-1 font-ui text-[12px] leading-4 text-neutral-on-surface">
              {control.my_proposal
                ? 'Ya cargaste este partido: si lo guardás de nuevo, reemplaza tu carga.'
                : 'Cargá el marcador y lo de tu equipo. El rival carga lo suyo: si coinciden, queda oficial.'}
            </Text>
          </View>
        ) : !closed && control.proposal_count > 0 ? (
          <View className="gap-2 rounded-lg border border-warning-tertiary/40 bg-warning-tertiary/10 p-3">
            <Text className="font-ui text-[13px] text-neutral-on-surface">
              {control.proposal_count === 1 ? 'Un capitán ya cargó este partido.' : 'Los dos capitanes cargaron este partido y no coinciden.'}
            </Text>
            <PrimaryButton
              variant="outline"
              icon="clipboard-check-outline"
              label="Ver las cargas"
              onPress={() => router.push(`/organizer/${detail.match.tournament_id}/validate/${detail.match.id}` as never)}
            />
          </View>
        ) : null}
        <View className="flex-row items-start justify-between border-b border-surface-variant pb-5 pt-2">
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
          <View className="gap-3 rounded-lg border border-warning-tertiary/40 bg-surface-container px-2 py-4">
            <Text className="text-center font-uiBold text-[13px] text-warning-tertiary">Penales</Text>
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

        {captain ? (
          <SectionLabel>{`Tu equipo: ${current?.name ?? ''}`}</SectionLabel>
        ) : (
          <ScrollTabs
            variant="underline"
            tabs={[
              { key: 'A', label: teamA?.name ?? 'Local' },
              { key: 'B', label: teamB?.name ?? 'Visitante' },
            ]}
            active={side}
            onChange={(k) => setSide(k as 'A' | 'B')}
          />
        )}
        <Text className="font-ui text-[12px] text-neutral-on-surface-variant">
          Tildá a los que jugaron. Al cargar un gol o una tarjeta, el jugador queda tildado solo.
        </Text>
        {current ? <ResultEventsEditor team={current} form={form} onChange={setForm} suspended={suspended} /> : null}

        {closed && !captain ? (
          <PrimaryButton variant="danger" icon="cancel" label="Anular partido" onPress={() => setConfirm('annul')} />
        ) : null}
      </ScrollView>

      <View className="flex-row gap-2 border-t border-surface-variant bg-surface-base px-4 pt-3" style={{ paddingBottom: bottomInset }}>
        <View className="flex-1">
          <PrimaryButton variant="outline" label="Marcar WO" onPress={() => setConfirm('wo')} disabled={saving} />
        </View>
        <View className="flex-[1.3]">
          <PrimaryButton
            label={failed ? 'Reintentar' : captain ? 'Enviar resultado' : closed ? 'Guardar corrección' : 'Guardar oficial'}
            loading={saving}
            disabled={penaltiesMissing}
            onPress={() => (closed ? setConfirm('correct') : void save(null))}
          />
        </View>
      </View>

      <ConfirmDialog
        visible={confirm === 'correct'}
        title="Corregir resultado"
        message={`Se recalcula el puntaje de los dos equipos, la tabla y los goleadores.${hasBracket ? ` ${BRACKET_WARNING}` : ''}`}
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
        message={`El partido deja de contar para la tabla, los goleadores y el puntaje.${hasBracket ? ` ${BRACKET_WARNING}` : ''}`}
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
          <View className="gap-4 rounded-t-2xl bg-surface-base px-4 pt-4" style={{ paddingBottom: bottomInset + 8 }}>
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
            <Text className="font-ui text-[12px] text-neutral-on-surface-variant">
              {captain
                ? 'El que no se presentó pierde los puntos. Si el rival carga lo mismo, queda oficial.'
                : 'El que no se presentó pierde los puntos. No se cargan goles ni tarjetas.'}
            </Text>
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
      <ConfirmDialog
        visible={staleBracket}
        title="Cambió la tabla"
        message="La llave quedó con los cruces de antes. Revisala: si todavía no tiene resultados, la podés volver a armar."
        confirmLabel="Ver la llave"
        cancelLabel="Ahora no"
        onCancel={() => router.back()}
        onConfirm={() =>
          router.replace({ pathname: `/organizer/${detail.match.tournament_id}/bracket` as never, params: { divisionId: detail.match.division_id } })
        }
      />
      {DiscardDialog}
      {AlertComponent}
    </View>
  );
}
