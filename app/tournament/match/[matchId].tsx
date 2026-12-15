import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { GlobalLoader } from '@/components/GlobalLoader';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { TeamShield } from '@/components/ui/TeamShield';
import { AppIcon } from '@/components/ui/AppIcon';
import { useBottomInset } from '@/hooks/useBottomInset';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import { getTournamentLive, getTournamentMatch } from '@/lib/tournaments-api';
import { LiveControlPanel } from '@/components/tournaments/LiveControlPanel';
import type { LiveScore } from '@/components/tournaments/FixtureList';
import { resultShareContent } from '@/lib/tournament-share';
import { ShareTournamentButton } from '@/components/tournaments/ShareTournamentButton';
import { MatchControlPanel } from '@/components/tournaments/MatchControlPanel';
import { shareMatchSheets } from '@/lib/match-sheet-share';
import { PrimaryButton } from '@/components/tournaments/form';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import { formatMatchDay, formatMatchTime, formatScore, isMatchClosed, type MatchStatus } from '@/lib/tournament-helpers';
import type { TournamentMatchDetail, TournamentMatchTeam } from '@/lib/schemas/tournament';
import { TABLE_WIDTH } from '@/constants/layout';

const EVENT_LINES: { kind: 'GOL' | 'AMARILLA' | 'ROJA' | 'MVP'; icon: string; color: string; label: string }[] = [
  { kind: 'GOL', icon: 'soccer', color: '#50D675', label: 'Goles' },
  { kind: 'AMARILLA', icon: 'card', color: '#FABD32', label: 'Amarillas' },
  { kind: 'ROJA', icon: 'card', color: '#FF5449', label: 'Rojas' },
  { kind: 'MVP', icon: 'star-circle', color: '#8CCDFF', label: 'Figura' },
];

/** Ficha de un partido de torneo, de solo lectura. El organizador ve el botón para cargar o corregir. */
export default function TournamentMatchScreen() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const bottomInset = useBottomInset({ gap: 24 });
  const [detail, setDetail] = useState<TournamentMatchDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const { showAlert, AlertComponent } = useCustomAlert();
  const [printing, setPrinting] = useState(false);
  const [live, setLive] = useState<LiveScore | null>(null);

  const fetchLive = useCallback(async (tournamentId: string) => {
    if (!matchId) return;
    const r = await getTournamentLive(tournamentId);
    const row = r.data?.find((x) => x.match_id === matchId);
    if (row) setLive({ a: row.goals_a ?? 0, b: row.goals_b ?? 0 });
  }, [matchId]);

  const load = useCallback(() => {
    if (!matchId) return;
    void getTournamentMatch(matchId).then((r) => {
      setDetail(r.data);
      setError(r.error);
      setLoading(false);
      if (r.data?.match.status === 'EN_VIVO') void fetchLive(r.data.match.tournament_id);
    });
  }, [matchId, fetchLive]);

  useFocusEffect(load);

  // En vivo: el público ve el marcador nuevo cada 30 segundos; el staff lo cambia acá mismo.
  const isLiveForViewer = detail?.match.status === 'EN_VIVO' && !detail.can_load;
  const liveTournament = detail?.match.tournament_id ?? null;
  useEffect(() => {
    if (!isLiveForViewer || !liveTournament) return;
    const timer = setInterval(() => {
      void getTournamentLive(liveTournament).then((r) => {
        const row = r.data?.find((x) => x.match_id === matchId);
        if (row) setLive({ a: row.goals_a ?? 0, b: row.goals_b ?? 0 });
        else load();
      });
    }, 30000);
    return () => clearInterval(timer);
  }, [isLiveForViewer, liveTournament, matchId, load]);

  if (loading) return <GlobalLoader label="Cargando el partido" />;
  if (!detail) {
    return (
      <View className="flex-1 bg-surface-base">
        <SecondaryHeader title="Partido" />
        <EmptyState icon="soccer-field" title="NO PUDIMOS ABRIR EL PARTIDO" description={error ?? 'Probá de nuevo en un rato.'} />
      </View>
    );
  }

  const printSheet = async () => {
    setPrinting(true);
    const failed = await shareMatchSheets([detail.match.id]);
    setPrinting(false);
    if (failed) showAlert('No se pudo', failed, undefined, 'error');
  };

  const m = detail.match;
  const status = m.status as MatchStatus;
  const closed = isMatchClosed(status);
  const teamA = detail.teams.find((t) => t.side === 'A');
  const teamB = detail.teams.find((t) => t.side === 'B');
  const isLive = status === 'EN_VIVO';
  const center =
    status === 'CANCELADO'
      ? 'Anulado'
      : isLive
        ? `${live?.a ?? 0}-${live?.b ?? 0}`
        : closed
          ? formatScore({ status, goals_a: m.goals_a, goals_b: m.goals_b })
          : formatMatchTime(m.scheduled_at);

  return (
    <View className="flex-1 bg-surface-base">
      <SecondaryHeader
        title="Partido"
        subtitle={[m.round_name, formatMatchDay(m.scheduled_at), m.venue_name].filter(Boolean).join(' · ')}
        rightSlot={
          closed && status !== 'CANCELADO' ? (
            <ShareTournamentButton
              label="Compartir resultado"
              tournamentName={m.tournament_name ?? 'Torneo'}
              tournamentShield={m.tournament_shield ?? null}
              subtitle={m.division_name ?? ''}
              getContent={() => resultShareContent(detail)}
            />
          ) : undefined
        }
      />
      <ScrollView className="px-4" contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 16, paddingBottom: bottomInset, gap: 16 }}>
        <View className="flex-row items-center border-b border-surface-variant pb-5 pt-2">
          <TeamSide team={teamA} />
          <View className="w-[88px] items-center">
            {isLive ? <Text className="font-uiBold text-[11px] uppercase tracking-wider text-danger-error">● En vivo</Text> : null}
            <Text className={`font-uiBold ${isLive ? 'text-3xl text-danger-error' : status === 'CANCELADO' ? 'text-base text-danger-error' : closed ? 'text-3xl text-neutral-on-surface' : 'text-2xl text-brand-primary'}`} style={{ fontVariant: ['tabular-nums'] }}>{center}</Text>
            {status === 'FINALIZADO' && m.penalties_a != null && m.penalties_b != null ? (
              <Text className="font-uiBold text-[11px] text-warning-tertiary">{`Penales ${m.penalties_a} – ${m.penalties_b}`}</Text>
            ) : null}
            {status === 'WO_A' || status === 'WO_B' ? (
              <Text className="font-ui text-[11px] text-neutral-on-surface-variant">
                Ganó {status === 'WO_A' ? teamA?.name : teamB?.name}
              </Text>
            ) : null}
          </View>
          <TeamSide team={teamB} />
        </View>

        {m.match_type === 'RANKING' ? (
          <View className="flex-row items-center gap-2 rounded-lg bg-warning-tertiary/10 px-3 py-2">
            <AppIcon name="trophy-outline" size={16} color="#FABD32" />
            <Text className="flex-1 font-ui text-[12px] text-neutral-on-surface">Este partido suma al puntaje del ranking.</Text>
          </View>
        ) : null}

        {closed && detail.events.length > 0 ? (
          <View className="gap-3">
            {EVENT_LINES.map((line) => {
              const rows = detail.teams.map((team) => ({
                team,
                items: detail.events
                  .filter((e) => e.kind === line.kind && e.team_id === team.team_id)
                  .map((e) => {
                    const p = team.players.find((x) => x.player_id === e.player_id);
                    const name = p?.display_name ?? 'Jugador';
                    return e.quantity > 1 && line.kind === 'GOL' ? `${name} (${e.quantity})` : name;
                  }),
              }));
              if (rows.every((r) => r.items.length === 0)) return null;
              return (
                <View key={line.kind} className="border-b border-surface-variant pb-3">
                  <View className="mb-2 flex-row items-center gap-2">
                    <AppIcon name={line.icon} size={16} color={line.color} />
                    <Text className="font-uiBold text-sm text-neutral-on-surface">{line.label}</Text>
                  </View>
                  <View className="flex-row gap-3">
                    {rows.map((r) => (
                      <Text key={r.team.team_id} className={`flex-1 font-ui text-[13px] leading-5 text-neutral-on-surface ${r.team.side === 'B' ? 'text-right' : ''}`}>
                        {r.items.join('\n') || '—'}
                      </Text>
                    ))}
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}

        <LiveControlPanel
          detail={detail}
          live={live}
          onLiveChange={setLive}
          onChanged={load}
          showError={(msg) => showAlert('No se pudo', msg, undefined, 'error')}
        />

        <MatchControlPanel
          detail={detail}
          closed={closed}
          onChanged={load}
          showError={(msg) => showAlert('No se pudo', msg, undefined, 'error')}
        />

        {detail.can_load && status !== 'CANCELADO' ? (
          <TouchableOpacity
            onPress={() =>
              router.push({
                pathname: `/organizer/${m.tournament_id}/result/${m.id}` as never,
                params: isLive && live ? { liveA: String(live.a), liveB: String(live.b) } : {},
              })
            }
            activeOpacity={0.85}
            accessibilityRole="button"
            className="min-h-[48px] flex-row items-center justify-center gap-2 rounded-lg bg-brand-primary"
          >
            <AppIcon name={closed ? 'pencil' : 'scoreboard-outline'} size={18} color="#003914" />
            <Text className="font-uiBold text-sm text-[#003914]">{closed ? 'Corregir resultado' : 'Cargar resultado'}</Text>
          </TouchableOpacity>
        ) : null}

        {detail.can_load && status !== 'CANCELADO' ? (
          <PrimaryButton variant="outline" icon="printer-outline" label="Imprimir planilla" loading={printing} onPress={() => void printSheet()} />
        ) : null}
      </ScrollView>
      {AlertComponent}
    </View>
  );
}

function TeamSide({ team }: { team?: TournamentMatchTeam }) {
  return (
    <View className="flex-1 items-center gap-2">
      <TeamShield shieldUrl={resolveShieldUrl(team?.shield_url ?? null)} size={52} name={team?.name ?? '?'} />
      <Text className="text-center font-uiBold text-[13px] leading-4 text-neutral-on-surface" numberOfLines={2}>
        {team?.name ?? 'A definir'}
      </Text>
    </View>
  );
}
