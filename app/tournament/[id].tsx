import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { GlobalLoader } from '@/components/GlobalLoader';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { AppIcon } from '@/components/ui/AppIcon';
import { EmptyState } from '@/components/ui/EmptyState';
import { TeamShield } from '@/components/ui/TeamShield';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import { useFollowPushOffer } from '@/hooks/useFollowPushOffer';
import { useBottomInset } from '@/hooks/useBottomInset';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import {
  getDivisionBracket,
  getDivisionEntries,
  getDivisionFixture,
  getDivisionScorers,
  getDivisionStandings,
  getDivisionStats,
  getTournament,
  getTournamentFollow,
  getTournamentLive,
  type TournamentLink,
  type TournamentLiveRow,
  type DivisionEntryRow,
  type DivisionScorerRow,
  type DivisionStandingRow,
  type DivisionStatRow,
} from '@/lib/tournaments-api';
import { currentRoundIndex, groupFixtureByRound, type FixtureRound } from '@/lib/tournament-helpers';
import type { DivisionBracket, TournamentDetail } from '@/lib/schemas/tournament';
import { TournamentHeader } from '@/components/tournaments/TournamentHeader';
import { DivisionSelector } from '@/components/tournaments/DivisionSelector';
import { ScrollTabs } from '@/components/tournaments/ScrollTabs';
import { FixtureList } from '@/components/tournaments/FixtureList';
import { LiveStrip } from '@/components/tournaments/LiveStrip';
import { BracketView } from '@/components/tournaments/BracketView';
import { ShareTournamentButton } from '@/components/tournaments/ShareTournamentButton';
import { ShareLinkButton } from '@/components/tournaments/ShareLinkButton';
import { FollowButton } from '@/components/tournaments/FollowButton';
import { bracketShareContent, fixtureRoundShareContent, standingsShareContent } from '@/lib/tournament-share';
import { StandingsTable } from '@/components/tournaments/StandingsTable';
import { DivisionStats } from '@/components/tournaments/DivisionStats';
import { TournamentInfo } from '@/components/tournaments/TournamentInfo';
import { ReportModal } from '@/components/reports/ReportModal';
import { CATEGORY_LABEL, TOURNAMENT_LINK_LABEL, TOURNAMENT_STATUS_LABEL, shortFormat, type BadgeTone } from '@/components/tournaments/types';
import { PADDED_WIDTH } from '@/constants/layout';

type TabKey = 'fixture' | 'llave' | 'tabla' | 'estadisticas' | 'equipos' | 'info';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'fixture', label: 'Fixture' },
  { key: 'llave', label: 'Llave' },
  { key: 'tabla', label: 'Tabla' },
  { key: 'estadisticas', label: 'Estadísticas' },
  { key: 'equipos', label: 'Equipos' },
  { key: 'info', label: 'Info' },
];

interface DivisionData {
  rounds: FixtureRound[];
  standings: DivisionStandingRow[];
  scorers: DivisionScorerRow[];
  stats: DivisionStatRow[];
  entries: DivisionEntryRow[];
  bracket: DivisionBracket | null;
}

/** Ficha pública del torneo (láminas 1 y 2): fixture, tabla, estadísticas, equipos e info. */
export default function TournamentScreen() {
  const { id, tab, division: divisionParam, round: roundParam } = useLocalSearchParams<{ id: string; tab?: string; division?: string; round?: string }>();
  const { showAlert, AlertComponent } = useCustomAlert();
  const bottomInset = useBottomInset({ gap: 24 });

  const [detail, setDetail] = useState<TournamentDetail | null>(null);
  const [divisionId, setDivisionId] = useState<string | null>(divisionParam ?? null);
  // undefined: no se pudo saber; no se ofrece seguir.
  const [link, setLink] = useState<TournamentLink | null | undefined>(undefined);
  const [data, setData] = useState<DivisionData | null>(null);
  const [reporting, setReporting] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>(TABS.some((t) => t.key === tab) ? (tab as TabKey) : 'fixture');
  const [zone, setZone] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [live, setLive] = useState<TournamentLiveRow[]>([]);

  const { offerPush, PushOfferDialog } = useFollowPushOffer(detail?.tournament.name ?? '');

  const load = useCallback(
    async (pickedDivision: string | null) => {
      if (!id) return;
      const [t, liveRes, follow] = await Promise.all([getTournament(id), getTournamentLive(id), getTournamentFollow(id)]);
      if (follow.data) setLink(follow.data.link);
      setLive(liveRes.data ?? []);
      if (t.error !== null) {
        setFailed(t.error);
        setLoading(false);
        return;
      }
      setDetail(t.data);
      const div = t.data.divisions.find((d) => d.id === pickedDivision) ?? t.data.divisions[0] ?? null;
      setDivisionId(div?.id ?? null);
      if (!div) {
        setData({ rounds: [], standings: [], scorers: [], stats: [], entries: [], bracket: null });
        setLoading(false);
        return;
      }
      const hasBracket = div.stages.some((s) => s.kind === 'LLAVE');
      const [fixture, standings, scorers, stats, entries, bracket] = await Promise.all([
        getDivisionFixture(div.id),
        getDivisionStandings(div.id),
        getDivisionScorers(div.id, 20),
        getDivisionStats(div.id),
        getDivisionEntries(div.id),
        hasBracket ? getDivisionBracket(div.id) : Promise.resolve({ data: null, error: null } as const),
      ]);
      const firstError = [fixture, standings, scorers, stats, entries, bracket].find((r) => r.error !== null);
      if (firstError?.error) showAlert('No se pudo cargar todo', firstError.error, undefined, 'error');
      setData({
        rounds: groupFixtureByRound(fixture.data ?? []),
        standings: standings.data ?? [],
        scorers: scorers.data ?? [],
        stats: stats.data ?? [],
        entries: entries.data ?? [],
        bracket: bracket.data ?? null,
      });
      setFailed(null);
      setLoading(false);
    },
    [id, showAlert]
  );

  useFocusEffect(
    useCallback(() => {
      void load(divisionId);
      // Al volver a la pantalla se recarga la división que estaba elegida.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load])
  );

  // Mientras haya partidos en vivo, el marcador se actualiza cada 30 segundos.
  // Si alguno terminó, se recarga la división para ver el resultado final.
  const liveKey = live.map((r) => r.match_id).join(',');
  useEffect(() => {
    if (!id || liveKey === '') return;
    const timer = setInterval(() => {
      void getTournamentLive(id).then((r) => {
        if (r.error !== null) return;
        const next = r.data.map((x) => x.match_id).join(',');
        setLive(r.data);
        if (next !== liveKey) void load(divisionId);
      });
    }, 30000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, liveKey]);

  const onChangeDivision = (next: string) => {
    setDivisionId(next);
    setZone(null);
    setData(null);
    void load(next);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await load(divisionId);
    setRefreshing(false);
  };

  const division = detail?.divisions.find((d) => d.id === divisionId);
  const roundIndex = useMemo(() => currentRoundIndex(data?.rounds ?? []), [data]);
  const zones = useMemo(
    () => [...new Set((data?.standings ?? []).map((r) => r.group_label).filter((g): g is string => !!g))].sort(),
    [data]
  );
  const activeZone = zone && zones.includes(zone) ? zone : zones[0] ?? null;

  if (loading) return <GlobalLoader label="Cargando el torneo" />;

  if (!detail || failed) {
    return (
      <View className="flex-1 bg-surface-base">
        <SecondaryHeader title="Torneo" />
        <EmptyState
          icon="trophy-broken"
          title="NO PUDIMOS ABRIR EL TORNEO"
          description={failed ?? 'Puede que el torneo ya no esté disponible.'}
          actionLabel="Reintentar"
          onAction={() => {
            setLoading(true);
            void load(divisionId);
          }}
        />
        {AlertComponent}
      </View>
    );
  }

  const t = detail.tournament;
  const status = TOURNAMENT_STATUS_LABEL[t.status];
  const badges: { label: string; tone: BadgeTone }[] = [{ label: status.label, tone: status.tone }];
  if (division?.counts_for_ranking) badges.push({ label: 'Suma al ranking', tone: 'warning' });
  if (link === 'JUEGA') badges.push(TOURNAMENT_LINK_LABEL.JUEGA);
  if (t.is_demo) badges.push({ label: 'Demo', tone: 'muted' });

  const roundsCount = data?.rounds.length ?? 0;
  const subtitle = [
    division ? `${shortFormat(division.format)} · ${division.name || CATEGORY_LABEL[division.category]}` : null,
    roundsCount > 0 && division?.stages.some((st) => st.kind === 'LIGA') ? `Fecha ${roundIndex + 1} de ${roundsCount}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const league = division?.stages.find((s) => s.kind === 'LIGA');
  const hasBracketStage = !!division?.stages.some((s) => s.kind === 'LLAVE');
  // Sin fase de llave no hay pestaña «Llave»; sin fase de liga no hay «Tabla».
  const tabs = TABS.filter((tb) => (tb.key !== 'llave' || hasBracketStage) && (tb.key !== 'tabla' || !!league));
  const shownTab: TabKey = tabs.some((tb) => tb.key === activeTab) ? activeTab : 'fixture';
  const isStaff = detail.my_role !== null;
  // Al que organiza o juega no hace falta: ya lo tiene en «Tus torneos». Terminado, solo se deja de seguir.
  const canFollow = link === 'SIGUE' || (link === null && (t.status === 'INSCRIPCION' || t.status === 'EN_CURSO'));
  const canJoin = t.status === 'INSCRIPCION' && !isStaff;

  return (
    <View className="flex-1 bg-surface-base">
      <SecondaryHeader
        title={t.name}
        subtitle={subtitle}
        rightSlot={
          <View className="flex-row items-center gap-3">
          {isStaff ? null : (
            <TouchableOpacity
              onPress={() => setReporting(true)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Denunciar torneo"
            >
              <AppIcon family="material-community" name="flag-outline" size={20} color="#869585" />
            </TouchableOpacity>
          )}
          <ShareTournamentButton
            label="Compartir placa"
            tournamentName={t.name}
            tournamentShield={t.shield_url}
            subtitle={division ? `${shortFormat(division.format)} · ${division.name || CATEGORY_LABEL[division.category]}` : ''}
            getContent={() =>
              !data
                ? null
                : shownTab === 'llave'
                  ? bracketShareContent(data.bracket, 'ORO')
                  : shownTab === 'tabla'
                    ? standingsShareContent(data.standings, activeZone, league?.qualify_per_group ?? null, league?.plata_per_group ?? null)
                    : fixtureRoundShareContent(data.rounds[roundIndex])
            }
          />
          </View>
        }
      />
      <ScrollView
        contentContainerStyle={{ ...PADDED_WIDTH, paddingHorizontal: 16, paddingTop: 16, paddingBottom: bottomInset, gap: 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor="#50D675" />}
      >
        <TournamentHeader
          name={t.name}
          subtitle={[t.owner_name ? `Organiza ${t.owner_name}` : null, t.zone].filter(Boolean).join(' · ')}
          shieldUrl={t.shield_url}
          badges={badges}
        />

        {isStaff || canJoin ? (
          <View className="flex-row gap-2">
            {canJoin ? (
              <TouchableOpacity
                onPress={() => router.push({ pathname: '/tournament-join', params: { tournamentId: t.id } })}
                activeOpacity={0.85}
                accessibilityRole="button"
                className="min-h-[48px] flex-1 flex-row items-center justify-center gap-2 rounded-lg bg-brand-primary px-3"
              >
                <AppIcon name="plus" size={18} color="#003914" />
                <Text className="shrink text-center font-uiBold text-sm text-[#003914]">Anotar mi equipo</Text>
              </TouchableOpacity>
            ) : null}
            {isStaff ? (
              <TouchableOpacity
                onPress={() => router.push(`/organizer/${t.id}`)}
                activeOpacity={0.85}
                accessibilityRole="button"
                className="min-h-[48px] flex-1 flex-row items-center justify-center gap-2 rounded-lg border border-brand-primary/50 px-3"
              >
                <AppIcon name="clipboard-edit-outline" size={18} color="#50D675" />
                <Text className="shrink text-center font-uiBold text-sm text-brand-primary">Panel del organizador</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}

        {canFollow || t.status !== 'CANCELADO' ? (
          <View className="flex-row gap-2">
            {canFollow ? (
              <View className="flex-1">
                <FollowButton
                  tournamentId={t.id}
                  secondary={canJoin}
                  following={link === 'SIGUE'}
                  onChange={(next) => {
                    setLink(next ? 'SIGUE' : null);
                    if (next) void offerPush();
                  }}
                  onError={(message) => showAlert('No se pudo', message, undefined, 'error')}
                />
              </View>
            ) : null}
            {t.status === 'BORRADOR' || t.status === 'CANCELADO' ? null : (
              <View className="flex-1">
                <ShareLinkButton id={t.id} name={t.name} />
              </View>
            )}
          </View>
        ) : null}

        <LiveStrip rows={live} onPressMatch={(matchId) => router.push(`/tournament/match/${matchId}`)} />

        <DivisionSelector divisions={detail.divisions} active={divisionId ?? ''} onChange={onChangeDivision} />
        <ScrollTabs tabs={tabs} active={shownTab} onChange={(k) => setActiveTab(k as TabKey)} />

        {!data ? (
          <GlobalLoader label="Cargando la división" />
        ) : shownTab === 'fixture' ? (
          <FixtureList
            key={divisionId}
            rounds={data.rounds}
            initialRoundIndex={roundIndex}
            initialRoundId={divisionId === divisionParam ? roundParam : null}
            highlightTeamIds={detail.my_team_ids}
            live={Object.fromEntries(live.map((r) => [r.match_id, { a: r.goals_a ?? 0, b: r.goals_b ?? 0 }]))}
            onPressMatch={(matchId) => router.push(`/tournament/match/${matchId}`)}
          />
        ) : shownTab === 'llave' ? (
          <BracketView
            bracket={data.bracket}
            highlightTeamIds={detail.my_team_ids}
            onPressMatch={(matchId) => router.push(`/tournament/match/${matchId}`)}
          />
        ) : shownTab === 'tabla' ? (
          data.standings.length === 0 ? (
            <EmptyState compact icon="table-large" title="TODAVÍA NO HAY TABLA" description="La tabla se arma sola con los equipos anotados y los resultados." />
          ) : (
            <View className="gap-3">
              {zones.length > 1 ? (
                <ScrollTabs
                  variant="pill"
                  tabs={zones.map((z) => ({ key: z, label: `Zona ${z}` }))}
                  active={activeZone ?? ''}
                  onChange={setZone}
                />
              ) : null}
              <StandingsTable
                rows={data.standings.filter((r) => !activeZone || r.group_label === activeZone)}
                highlightTeamIds={detail.my_team_ids}
                qualifyCount={league?.qualify_per_group ?? null}
                plataCount={league?.plata_per_group ?? null}
              />
            </View>
          )
        ) : shownTab === 'estadisticas' ? (
          <DivisionStats stats={data.stats} scorers={data.scorers} />
        ) : shownTab === 'equipos' ? (
          <EntriesList entries={data.entries} />
        ) : (
          <TournamentInfo tournament={t} division={division} />
        )}
      </ScrollView>
      <ReportModal visible={reporting} onClose={() => setReporting(false)} entityType="TOURNAMENT" entityId={t.id} />
      {PushOfferDialog}
      {AlertComponent}
    </View>
  );
}

function EntriesList({ entries }: { entries: DivisionEntryRow[] }) {
  const accepted = entries.filter((e) => e.status === 'ACEPTADO');
  if (accepted.length === 0) {
    return (
      <EmptyState compact icon="shield-outline" title="TODAVÍA NO HAY EQUIPOS" description="Cuando el organizador acepte equipos, aparecen acá." />
    );
  }
  return (
    <View>
      {accepted.map((e) => {
        const canOpen = !e.tournament_only;
        return (
          <TouchableOpacity
            key={e.entry_id}
            onPress={() => router.push(`/tournament/team/${e.entry_id}` as never)}
            activeOpacity={0.85}
            accessibilityRole="button"
            className={"min-h-[60px] flex-row items-center gap-3 border-b border-surface-variant py-2.5"}
          >
            <TeamShield shieldUrl={resolveShieldUrl(e.shield_url)} size={36} name={e.team_name} />
            <View className="flex-1">
              <Text className="font-uiBold text-sm text-neutral-on-surface" numberOfLines={2}>
                {e.team_name}
              </Text>
              <Text className="font-ui text-[12px] text-neutral-on-surface-variant" numberOfLines={2}>
                {[e.group_label ? `Zona ${e.group_label}` : null, `${e.player_count} jugadores`, canOpen ? 'En TorneAR' : null]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
            <AppIcon family="material-icons" name="chevron-right" size={20} color="#869585" />
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
