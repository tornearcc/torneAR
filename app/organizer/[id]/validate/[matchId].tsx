import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { GlobalLoader } from '@/components/GlobalLoader';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { AppIcon } from '@/components/ui/AppIcon';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import {
  acceptTournamentProposal,
  getMatchProposals,
  getTournamentMatch,
  rejectTournamentProposals,
} from '@/lib/tournaments-api';
import { formatMatchDay } from '@/lib/tournament-helpers';
import type { MatchProposal, TournamentMatchDetail } from '@/lib/schemas/tournament';
import { PrimaryButton, SectionLabel } from '@/components/tournaments/form';
import { TABLE_WIDTH } from '@/constants/layout';

const KIND_LABEL: Record<string, string> = { GOL: 'Goles', AMARILLA: 'Amarillas', ROJA: 'Rojas', MVP: 'Figura' };

/** Resultados › un partido con cargas de los capitanes: aceptar una, rechazar o cargar otro. */
export default function ValidateResultScreen() {
  const { id, matchId } = useLocalSearchParams<{ id: string; matchId: string }>();
  const { showAlert, AlertComponent } = useCustomAlert();
  const bottomInset = useBottomInset({ gap: 24 });
  const [detail, setDetail] = useState<TournamentMatchDetail | null>(null);
  const [proposals, setProposals] = useState<MatchProposal[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);

  const showError = useCallback((m: string) => showAlert('No se pudo', m, undefined, 'error'), [showAlert]);

  const load = useCallback(async () => {
    if (!matchId) return;
    const [d, p] = await Promise.all([getTournamentMatch(matchId), getMatchProposals(matchId)]);
    if (d.error ?? p.error) showError((d.error ?? p.error) as string);
    setDetail(d.data);
    setProposals(p.data ?? []);
  }, [matchId, showError]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  if (proposals === null) return <GlobalLoader label="Cargando las cargas" />;
  const teamA = detail?.teams.find((t) => t.side === 'A');
  const teamB = detail?.teams.find((t) => t.side === 'B');
  const differs =
    proposals.length === 2 &&
    (proposals[0].goals_a !== proposals[1].goals_a ||
      proposals[0].goals_b !== proposals[1].goals_b ||
      proposals[0].wo !== proposals[1].wo ||
      proposals[0].penalties_a !== proposals[1].penalties_a ||
      proposals[0].penalties_b !== proposals[1].penalties_b);

  const scoreText = (p: MatchProposal) => {
    if (p.wo) return `WO · ganó ${p.wo === 'A' ? teamA?.name ?? 'Local' : teamB?.name ?? 'Visitante'}`;
    const pens = p.penalties_a != null && p.penalties_b != null ? ` (penales ${p.penalties_a}–${p.penalties_b})` : '';
    return `${teamA?.name ?? 'Local'} ${p.goals_a} – ${p.goals_b} ${teamB?.name ?? 'Visitante'}${pens}`;
  };

  const accept = async (p: MatchProposal) => {
    setBusy(p.team_id);
    const r = await acceptTournamentProposal(matchId, p.team_id);
    setBusy(null);
    if (r.error !== null) return showError(r.error);
    showAlert('Resultado oficial', 'Ya se ven la tabla, los goleadores y el puntaje actualizados.', () => router.back(), 'success');
  };

  return (
    <View className="flex-1 bg-surface-base">
      <SecondaryHeader title="Validar resultado" subtitle={detail ? [detail.match.round_name, formatMatchDay(detail.match.scheduled_at)].filter(Boolean).join(' · ') : ''} />
      <ScrollView className="px-4" contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 16, paddingBottom: bottomInset, gap: 14 }}>
        {proposals.length === 0 ? (
          <EmptyState compact icon="clipboard-check-outline" title="SIN CARGAS PENDIENTES" description="Los capitanes todavía no cargaron este partido, o ya se validó." />
        ) : (
          <>
            <View className={`flex-row gap-2 rounded-lg p-3 ${differs ? 'bg-warning-tertiary/10' : 'border border-surface-variant'}`}>
              <AppIcon name={differs ? 'alert-outline' : 'information-outline'} size={18} color={differs ? '#FABD32' : '#8CCDFF'} />
              <Text className="flex-1 font-ui text-[13px] leading-5 text-neutral-on-surface">
                {differs
                  ? 'Los capitanes cargaron resultados distintos. Elegí el correcto o cargá vos el oficial.'
                  : 'Falta que cargue el otro capitán. Podés aceptar esta carga ahora si ya sabés que es la correcta.'}
              </Text>
            </View>
            {proposals.map((p) => {
              const byKind = ['GOL', 'AMARILLA', 'ROJA', 'MVP']
                .map((k) => ({
                  k,
                  names: p.events.filter((e) => e.kind === k).map((e) => (e.quantity > 1 ? `${e.player_name} (${e.quantity})` : e.player_name)),
                }))
                .filter((x) => x.names.length > 0);
              return (
                <View key={p.team_id} className="gap-2 rounded-lg border border-surface-variant p-4">
                  <SectionLabel>{`Cargó ${p.team_name}`}</SectionLabel>
                  <Text className="font-uiBold text-lg leading-6 text-neutral-on-surface">{scoreText(p)}</Text>
                  <Text className="font-ui text-[12px] text-neutral-on-surface-variant">{p.submitted_by_name ?? 'Capitán'}</Text>
                  {byKind.map((x) => (
                    <Text key={x.k} className="font-ui text-[13px] leading-5 text-neutral-on-surface">
                      <Text className="font-uiBold">{`${KIND_LABEL[x.k]}: `}</Text>
                      {x.names.join(', ')}
                    </Text>
                  ))}
                  <PrimaryButton label="Aceptar este resultado" icon="check" loading={busy === p.team_id} disabled={busy !== null} onPress={() => void accept(p)} />
                </View>
              );
            })}
            <PrimaryButton
              variant="outline"
              icon="pencil"
              label="Cargar otro resultado"
              onPress={() => router.replace(`/organizer/${id}/result/${matchId}` as never)}
            />
            <PrimaryButton variant="danger" label="Rechazar las cargas" onPress={() => setRejecting(true)} />
          </>
        )}
      </ScrollView>
      <ConfirmDialog
        visible={rejecting}
        title="Rechazar las cargas"
        message="Se borran las cargas de los capitanes y tienen que volver a cargar el partido."
        confirmTone="danger"
        onCancel={() => setRejecting(false)}
        onConfirm={async () => {
          setRejecting(false);
          const r = await rejectTournamentProposals(matchId);
          if (r.error !== null) return showError(r.error);
          router.back();
        }}
      />
      {AlertComponent}
    </View>
  );
}
