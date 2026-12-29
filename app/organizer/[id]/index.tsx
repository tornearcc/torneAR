import { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { GlobalLoader } from '@/components/GlobalLoader';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import {
  getDivisionEntries,
  getDivisionFixture,
  getDivisionPendingValidations,
  getDivisionSanctions,
  getDivisionStandings,
  getTournament,
  getTournamentFollow,
  type DivisionEntryRow,
  type DivisionStandingRow,
} from '@/lib/tournaments-api';
import {
  formatMatchDay,
  formatScore,
  groupFixtureByRound,
  currentRoundIndex,
  isMatchClosed,
  organizerSummary,
  tableTies,
  tieKey,
  tiesThatMatter,
  type DivisionFixtureRow,
  lastQualifyingPosition,
} from '@/lib/tournament-helpers';
import type { TournamentDetail } from '@/lib/schemas/tournament';
import { ScrollTabs } from '@/components/tournaments/ScrollTabs';
import { DivisionSelector } from '@/components/tournaments/DivisionSelector';
import { FixtureList } from '@/components/tournaments/FixtureList';
import { MatchTeamsRow } from '@/components/tournaments/MatchTeamsRow';
import { PrimaryButton, SectionLabel } from '@/components/tournaments/form';
import { SummaryTab } from '@/components/tournaments/organizer/SummaryTab';
import { TieBreakCard } from '@/components/tournaments/organizer/TieBreakCard';
import { PrintRoundButton } from '@/components/tournaments/organizer/PrintRoundButton';
import { TeamsTab } from '@/components/tournaments/organizer/TeamsTab';
import { SettingsTab } from '@/components/tournaments/organizer/SettingsTab';
import { shortFormat } from '@/components/tournaments/types';
import { PADDED_WIDTH } from '@/constants/layout';

type TabKey = 'resumen' | 'fixture' | 'resultados' | 'equipos' | 'torneo';

/** Panel del organizador (lámina 6): Resumen · Fixture · Resultados · Equipos · Torneo. */
export default function OrganizerPanelScreen() {
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const { showAlert, AlertComponent } = useCustomAlert();
  const bottomInset = useBottomInset({ gap: 24 });

  const [detail, setDetail] = useState<TournamentDetail | null>(null);
  const [divisionId, setDivisionId] = useState<string | null>(null);
  const [fixture, setFixture] = useState<DivisionFixtureRow[]>([]);
  const [entries, setEntries] = useState<DivisionEntryRow[]>([]);
  const [pendingIds, setPendingIds] = useState<string[]>([]);
  const [followers, setFollowers] = useState(0);
  const [suspendedCount, setSuspendedCount] = useState(0);
  const [activeTab, setActiveTab] = useState<TabKey>((tab as TabKey) ?? 'resumen');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [standings, setStandings] = useState<DivisionStandingRow[]>([]);
  const [confirmState, setConfirmState] = useState<{ title: string; message: string; onYes: () => void } | null>(null);

  const showError = useCallback((message: string) => showAlert('No se pudo', message, undefined, 'error'), [showAlert]);

  const load = useCallback(
    async (pickedDivision: string | null) => {
      if (!id) return;
      const [t, follow] = await Promise.all([getTournament(id), getTournamentFollow(id)]);
      setFollowers(follow.data?.followers ?? 0);
      if (t.error !== null || !t.data.my_role) {
        setFailed(t.error ?? 'No tenés permiso para administrar este torneo.');
        setLoading(false);
        return;
      }
      setDetail(t.data);
      const div = t.data.divisions.find((d) => d.id === pickedDivision) ?? t.data.divisions[0] ?? null;
      setDivisionId(div?.id ?? null);
      if (div) {
        const [f, e, v, s, st] = await Promise.all([
          getDivisionFixture(div.id),
          getDivisionEntries(div.id),
          getDivisionPendingValidations(div.id),
          getDivisionSanctions(div.id),
          getDivisionStandings(div.id),
        ]);
        setStandings(st.data ?? []);
        if (f.error ?? e.error) showError((f.error ?? e.error) as string);
        setFixture(f.data ?? []);
        setEntries(e.data ?? []);
        setPendingIds((v.data ?? []).map((x) => x.match_id));
        setSuspendedCount(new Set((s.data ?? []).filter((x) => x.kind === 'SUSPENSION' && (x.remaining ?? 0) > 0).map((x) => x.player_id)).size);
      } else {
        setStandings([]);
        setFixture([]);
        setEntries([]);
        setPendingIds([]);
        setSuspendedCount(0);
      }
      setFailed(null);
      setLoading(false);
    },
    [id, showError]
  );

  useFocusEffect(
    useCallback(() => {
      void load(divisionId);
      // Al volver al panel se recarga la división que estaba elegida.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load])
  );

  const division = detail?.divisions.find((d) => d.id === divisionId);
  const rounds = useMemo(() => groupFixtureByRound(fixture), [fixture]);
  const summary = useMemo(() => organizerSummary(fixture, entries, division?.min_roster ?? null, new Date()), [fixture, entries, division]);
  const league = division?.stages.find((s) => s.kind === 'LIGA');
  // Con la llave armada ya no se define desde acá: la tabla no decide más los cruces.
  const openTies = fixture.some((m) => m.stage_kind === 'LLAVE')
    ? []
    : tiesThatMatter(tableTies(standings), lastQualifyingPosition(league)).filter((x) => !x.resolved);
  const toValidate = useMemo(() => fixture.filter((m) => pendingIds.includes(m.match_id)), [fixture, pendingIds]);

  if (loading) return <GlobalLoader label="Cargando el panel" />;
  if (!detail || failed) {
    return (
      <View className="flex-1 bg-surface-base">
        <SecondaryHeader title="Panel del organizador" />
        <EmptyState icon="lock-outline" title="NO PUDIMOS ABRIR EL PANEL" description={failed ?? ''} />
      </View>
    );
  }

  const t = detail.tournament;
  const openMatch = (matchId: string) => router.push(`/organizer/${t.id}/result/${matchId}` as never);
  const openValidate = (matchId: string) => router.push(`/organizer/${t.id}/validate/${matchId}` as never);
  const openSanctions = () => router.push({ pathname: `/organizer/${t.id}/sanctions` as never, params: { divisionId: division?.id ?? '', role: detail.my_role ?? '' } });
  const tabs = [
    { key: 'resumen', label: 'Resumen', badge: summary.toLoad.filter((m) => !pendingIds.includes(m.match_id)).length + summary.requests.length + toValidate.length + openTies.length || undefined },
    { key: 'fixture', label: 'Fixture' },
    { key: 'resultados', label: 'Resultados', badge: toValidate.length || undefined },
    { key: 'equipos', label: 'Equipos', badge: summary.requests.length || undefined },
    { key: 'torneo', label: 'Torneo' },
  ];

  return (
    <View className="flex-1 bg-surface-base">
      <SecondaryHeader title={t.name} subtitle={`Panel del organizador${division ? ` · ${shortFormat(division.format)} ${division.name}` : ''}`} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ ...PADDED_WIDTH, paddingHorizontal: 16, paddingTop: 12, paddingBottom: bottomInset, gap: 14 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor="#50D675"
            onRefresh={async () => {
              setRefreshing(true);
              await load(divisionId);
              setRefreshing(false);
            }}
          />
        }
      >
        <DivisionSelector
          divisions={detail.divisions}
          active={divisionId ?? ''}
          onChange={(next) => {
            setDivisionId(next);
            void load(next);
          }}
        />
        <ScrollTabs tabs={tabs} active={activeTab} onChange={(k) => setActiveTab(k as TabKey)} />

        {!division && activeTab !== 'torneo' ? (
          <EmptyState compact icon="shape-outline" title="SIN DIVISIONES" description="Sumá una división desde la pestaña Torneo." />
        ) : activeTab === 'resumen' && division ? (
          <SummaryTab
            summary={summary}
            minRoster={division.min_roster}
            onOpenResults={() => setActiveTab('resultados')}
            onOpenTeams={() => setActiveTab('equipos')}
            onOpenMatch={openMatch}
            toValidate={toValidate}
            onOpenValidate={openValidate}
            suspendedCount={suspendedCount}
            followers={followers}
            onOpenSanctions={openSanctions}
            tieCards={
              openTies.length > 0 && detail.my_role !== 'ARBITRO'
                ? openTies.map((tie) => (
                    <TieBreakCard key={tieKey(tie)} divisionId={division.id} tie={tie} showError={showError} onSaved={() => load(divisionId)} />
                  ))
                : null
            }
          />
        ) : activeTab === 'fixture' && division ? (
          <View className="gap-4">
            {division.stages.some((s) => s.kind === 'LLAVE') ? (
              <PrimaryButton
                icon="tournament"
                label="Llave"
                onPress={() => router.push({ pathname: `/organizer/${t.id}/bracket` as never, params: { divisionId: division.id } })}
              />
            ) : null}
            <PrimaryButton
              variant={division.stages.some((s) => s.kind === 'LLAVE') ? 'outline' : 'solid'}
              icon="calendar-edit"
              label={division.stages.some((s) => s.kind === 'LIGA') ? (rounds.length > 0 ? 'Editar fixture' : 'Armar fixture') : 'Horarios y canchas'}
              onPress={() => router.push({ pathname: `/organizer/${t.id}/fixture` as never, params: { divisionId: division.id } })}
            />
            <FixtureList
              rounds={rounds}
              initialRoundIndex={currentRoundIndex(rounds)}
              onPressMatch={openMatch}
              roundAction={(round) => <PrintRoundButton key={round.roundId} matches={round.matches} showError={showError} />}
            />
          </View>
        ) : activeTab === 'resultados' && division ? (
          <ResultsList fixture={fixture} toLoad={summary.toLoad} toValidate={toValidate} onPress={openMatch} onValidate={openValidate} />
        ) : activeTab === 'equipos' && division ? (
          <TeamsTab
            tournamentId={t.id}
            tournamentName={t.name}
            joinCode={t.join_code ?? null}
            division={division}
            entries={entries}
            onChanged={() => void load(divisionId)}
            onOpenEntry={(e) =>
              router.push({ pathname: `/organizer/${t.id}/entry/${e.entry_id}` as never, params: { teamName: e.team_name, divisionId: division.id } })
            }
            showError={showError}
          />
        ) : (
          <SettingsTab
            detail={detail}
            division={division}
            onOpenStaff={() => router.push(`/organizer/${t.id}/staff` as never)}
            onOpenSanctions={openSanctions}
            matchCount={fixture.length}
            acceptedCount={entries.filter((e) => e.status === 'ACEPTADO').length}
            onChanged={() => void load(divisionId)}
            onViewPublic={() => router.push(`/tournament/${t.id}` as never)}
            showError={showError}
            confirm={(title, message, onYes) => setConfirmState({ title, message, onYes })}
          />
        )}
      </ScrollView>
      <ConfirmDialog
        visible={confirmState !== null}
        title={confirmState?.title ?? ''}
        message={confirmState?.message ?? ''}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          const action = confirmState?.onYes;
          setConfirmState(null);
          action?.();
        }}
      />
      {AlertComponent}
    </View>
  );
}

function ResultsList({
  fixture,
  toLoad: allToLoad,
  toValidate,
  onPress,
  onValidate,
}: {
  fixture: DivisionFixtureRow[];
  toLoad: DivisionFixtureRow[];
  toValidate: DivisionFixtureRow[];
  onPress: (id: string) => void;
  onValidate: (id: string) => void;
}) {
  const toLoad = allToLoad.filter((m) => !toValidate.some((v) => v.match_id === m.match_id));
  const done = fixture
    .filter((m) => isMatchClosed(m.status))
    .sort((a, b) => (b.scheduled_at ?? '').localeCompare(a.scheduled_at ?? ''));
  const Row = ({ m, validate }: { m: DivisionFixtureRow; validate?: boolean }) => (
    <TouchableOpacity
      onPress={() => (validate ? onValidate(m.match_id) : onPress(m.match_id))}
      accessibilityRole="button"
      activeOpacity={0.85}
      className="min-h-[56px] justify-center border-b border-surface-variant pb-3 pt-1"
    >
      <MatchTeamsRow
        teamA={{ name: m.team_a_name, shieldUrl: m.team_a_shield }}
        teamB={{ name: m.team_b_name, shieldUrl: m.team_b_shield }}
        shieldSize={26}
      >
        <Text className={`text-center font-uiBold text-base ${validate ? 'text-info-secondary' : 'text-neutral-on-surface'}`}>
          {isMatchClosed(m.status) ? formatScore(m) : validate ? 'Validar' : 'Cargar'}
        </Text>
        <Text className="text-center font-ui text-[10px] text-neutral-on-surface-variant">{formatMatchDay(m.scheduled_at)}</Text>
      </MatchTeamsRow>
    </TouchableOpacity>
  );
  return (
    <View className="gap-5">
      {toValidate.length > 0 ? (
        <View>
          <SectionLabel>{`Para validar (${toValidate.length})`}</SectionLabel>
          <View className="gap-2">{toValidate.map((m) => <Row key={m.match_id} m={m} validate />)}</View>
        </View>
      ) : null}
      <View>
        <SectionLabel>{`Para cargar (${toLoad.length})`}</SectionLabel>
        {toLoad.length === 0 ? (
          <Text className="font-ui text-[13px] text-neutral-on-surface-variant">No hay partidos jugados sin resultado.</Text>
        ) : (
          <View className="gap-2">{toLoad.map((m) => <Row key={m.match_id} m={m} />)}</View>
        )}
      </View>
      <View>
        <SectionLabel>{`Cargados (${done.length})`}</SectionLabel>
        <Text className="mb-2 font-ui text-[12px] text-neutral-on-surface-variant">Tocá uno para corregirlo o anularlo.</Text>
        <View className="gap-2">{done.map((m) => <Row key={m.match_id} m={m} />)}</View>
      </View>
    </View>
  );
}
