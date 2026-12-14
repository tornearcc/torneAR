import { useState } from 'react';
import { Text, View } from 'react-native';
import { cancelTournamentLive, setTournamentLiveScore, startTournamentMatchLive } from '@/lib/tournaments-api';
import type { TournamentMatchDetail } from '@/lib/schemas/tournament';
import { ScoreStepper } from './ScoreStepper';
import { PrimaryButton, SectionLabel } from './form';
import type { LiveScore } from './FixtureList';

interface Props {
  detail: TournamentMatchDetail;
  live: LiveScore | null;
  onLiveChange: (score: LiveScore) => void;
  onChanged: () => void;
  showError: (message: string) => void;
}

/**
 * Partido en vivo (etapa 4), para el staff: «Empezar en vivo», el marcador que
 * ve todo el mundo mientras se juega y «Volver a programado» si se tocó por
 * error. Al terminar, el resultado se carga con «Cargar resultado» como siempre.
 */
export function LiveControlPanel({ detail, live, onLiveChange, onChanged, showError }: Props) {
  const [busy, setBusy] = useState(false);
  const m = detail.match;
  if (!detail.can_load) return null;
  const teamA = detail.teams.find((t) => t.side === 'A');
  const teamB = detail.teams.find((t) => t.side === 'B');

  if (m.status === 'PENDIENTE' || m.status === 'CONFIRMADO') {
    if (!teamA || !teamB) return null;
    return (
      <View className="gap-2 rounded-2xl bg-surface-container p-4">
        <SectionLabel>En vivo</SectionLabel>
        <Text className="font-ui text-[13px] text-neutral-on-surface-variant">
          Cuando arranque, tocá «Empezar en vivo»: todos ven el marcador en la ficha del torneo mientras se juega.
        </Text>
        <PrimaryButton
          variant="outline"
          icon="access-point"
          label="Empezar en vivo"
          loading={busy}
          onPress={async () => {
            setBusy(true);
            const r = await startTournamentMatchLive(m.id);
            setBusy(false);
            if (r.error !== null) return showError(r.error);
            onLiveChange({ a: 0, b: 0 });
            onChanged();
          }}
        />
      </View>
    );
  }

  if (m.status !== 'EN_VIVO') return null;
  const score = live ?? { a: 0, b: 0 };

  const update = async (next: LiveScore) => {
    const prev = score;
    onLiveChange(next);
    const r = await setTournamentLiveScore(m.id, next.a, next.b);
    if (r.error !== null) {
      onLiveChange(prev);
      showError(r.error);
    }
  };

  return (
    <View className="gap-3 rounded-2xl border border-danger-error/30 bg-danger-error/5 p-4">
      <SectionLabel>Marcador en vivo</SectionLabel>
      {[
        { team: teamA, value: score.a, set: (v: number) => void update({ a: v, b: score.b }) },
        { team: teamB, value: score.b, set: (v: number) => void update({ a: score.a, b: v }) },
      ].map(({ team, value, set }) => (
        <View key={team?.team_id ?? 'x'} className="flex-row items-center gap-3">
          <Text className="flex-1 font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={2}>
            {team?.name ?? '—'}
          </Text>
          <ScoreStepper value={value} onChange={set} label={`Goles de ${team?.name ?? 'equipo'}`} size="sm" />
        </View>
      ))}
      <Text className="font-ui text-[12px] text-neutral-on-surface-variant">
        Cada cambio se ve al instante. Al terminar, tocá «Cargar resultado» para dejarlo oficial con goles y tarjetas.
      </Text>
      <PrimaryButton
        variant="danger"
        label="Volver a programado"
        loading={busy}
        onPress={async () => {
          setBusy(true);
          const r = await cancelTournamentLive(m.id);
          setBusy(false);
          if (r.error !== null) return showError(r.error);
          onChanged();
        }}
      />
    </View>
  );
}
