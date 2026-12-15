import { useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { TeamShield } from '@/components/ui/TeamShield';
import { EmptyState } from '@/components/ui/EmptyState';
import { AppIcon } from '@/components/ui/AppIcon';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import { bracketLabel, formatMatchDay, formatMatchTime } from '@/lib/tournament-helpers';
import type { BracketRound, BracketSlot, DivisionBracket } from '@/lib/schemas/tournament';
import { ScrollTabs } from './ScrollTabs';

const CARD_WIDTH = 164;
const MAX_CARD_WIDTH = 280;
const COLUMN_GAP = 12;
/** Alto reservado por casillero de la primera ronda (tarjeta + aire). */
const SLOT_HEIGHT = 92;

interface Props {
  bracket: DivisionBracket | null;
  onPressMatch: (matchId: string) => void;
  highlightTeamIds?: string[];
  /** Texto del estado vacío (el organizador ve otro). */
  emptyDescription?: string;
}

/** La llave: una columna por ronda, deslizable de costado; selector de copa con Oro y Plata. */
export function BracketView({ bracket, onPressMatch, highlightTeamIds = [], emptyDescription }: Props) {
  const [picked, setPicked] = useState<string | null>(null);
  const [width, setWidth] = useState(0);

  if (!bracket || bracket.brackets.length === 0) {
    return (
      <EmptyState
        compact
        icon="tournament"
        title="TODAVÍA NO HAY LLAVE"
        description={emptyDescription ?? 'Cuando el organizador arme la llave, vas a ver acá los cruces y quién pasa.'}
      />
    );
  }

  const current = bracket.brackets.find((b) => b.bracket === picked) ?? bracket.brackets[0];
  const mainRounds = current.rounds.filter((r) => !r.is_third_place);
  const thirdRound = current.rounds.find((r) => r.is_third_place);
  const firstCount = Math.max(mainRounds[0]?.slots.length ?? 1, 1);
  const columnHeight = firstCount * SLOT_HEIGHT;
  // En tablet las rondas se reparten el ancho; en el celular se desliza de costado.
  const columns = mainRounds.length + (thirdRound ? 1 : 0);
  const fitWidth = Math.floor((width - COLUMN_GAP * (columns - 1)) / columns);
  const scrolls = fitWidth < CARD_WIDTH;
  const columnWidth = Math.min(Math.max(fitWidth, CARD_WIDTH), MAX_CARD_WIDTH);

  return (
    <View className="gap-3" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {bracket.brackets.length > 1 ? (
        <ScrollTabs
          variant="pill"
          tabs={bracket.brackets.map((b) => ({ key: b.bracket, label: bracketLabel(b.bracket) }))}
          active={current.bracket}
          onChange={setPicked}
        />
      ) : null}

      {current.champion ? (
        <View className="flex-row items-center gap-3 rounded-lg border border-brand-gold/40 bg-brand-gold/10 px-3 py-3">
          <AppIcon name="trophy" size={26} color="#FABD32" />
          <TeamShield shieldUrl={resolveShieldUrl(current.champion.shield_url)} size={36} name={current.champion.name} />
          <View className="flex-1">
            <Text className="font-uiBold text-[11px] uppercase tracking-wider text-brand-gold">
              {current.bracket === 'PRINCIPAL' ? 'Campeón' : `Campeón · ${bracketLabel(current.bracket)}`}
            </Text>
            <Text className="font-uiBold text-lg text-neutral-on-surface" numberOfLines={2}>
              {current.champion.name}
            </Text>
          </View>
        </View>
      ) : null}

      {width > 0 && scrolls ? (
        <Text className="font-ui text-[12px] text-neutral-on-surface-variant">Deslizá de costado para ver todas las rondas.</Text>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: COLUMN_GAP, paddingRight: scrolls ? 16 : 0 }}>
        {mainRounds.map((round) => (
          <RoundColumn
            key={round.number}
            round={round}
            width={columnWidth}
            height={columnHeight}
            onPressMatch={onPressMatch}
            highlightTeamIds={highlightTeamIds}
          />
        ))}
        {thirdRound ? (
          <RoundColumn round={thirdRound} width={columnWidth} height={SLOT_HEIGHT} onPressMatch={onPressMatch} highlightTeamIds={highlightTeamIds} />
        ) : null}
      </ScrollView>
    </View>
  );
}

function RoundColumn({
  round,
  width,
  height,
  onPressMatch,
  highlightTeamIds,
}: {
  round: BracketRound;
  width: number;
  height: number;
  onPressMatch: (matchId: string) => void;
  highlightTeamIds: string[];
}) {
  return (
    <View style={{ width }} className="gap-2">
      <Text className="font-uiBold text-[12px] uppercase tracking-wider text-neutral-on-surface-variant" numberOfLines={1}>
        {round.name}
      </Text>
      <View style={{ height }} className="justify-around">
        {round.slots.map((slot) => (
          <SlotCard key={slot.slot} slot={slot} onPressMatch={onPressMatch} highlightTeamIds={highlightTeamIds} />
        ))}
      </View>
    </View>
  );
}

function SlotCard({
  slot,
  onPressMatch,
  highlightTeamIds,
}: {
  slot: BracketSlot;
  onPressMatch: (matchId: string) => void;
  highlightTeamIds: string[];
}) {
  const highlight = [slot.team_a?.id, slot.team_b?.id].some((id) => !!id && highlightTeamIds.includes(id));
  const played = slot.winner !== null;
  const caption = played
    ? slot.status === 'WO_A' || slot.status === 'WO_B'
      ? 'Final · WO'
      : slot.penalties_a !== null
        ? 'Final · penales'
        : 'Final'
    : slot.scheduled_at
      ? `${formatMatchDay(slot.scheduled_at)} · ${formatMatchTime(slot.scheduled_at)}`
      : slot.match_id
        ? 'Sin horario'
        : 'A definir';
  const matchId = slot.match_id;

  return (
    <TouchableOpacity
      disabled={!matchId}
      onPress={() => matchId && onPressMatch(matchId)}
      activeOpacity={0.85}
      accessibilityRole={matchId ? 'button' : undefined}
      accessibilityLabel={`${slot.team_a?.name ?? 'A definir'} contra ${slot.team_b?.name ?? 'A definir'}, ${caption}`}
      className={`rounded-lg border px-2.5 py-2 ${highlight ? 'border-brand-primary/50 bg-brand-primary/10' : 'border-surface-variant'}`}
    >
      <Text className="mb-1 font-ui text-[11px] text-neutral-on-surface-variant" numberOfLines={1}>
        {caption}
      </Text>
      <TeamLine
        team={slot.team_a}
        goals={slot.goals_a}
        penalties={slot.penalties_a}
        state={!played ? 'open' : slot.winner === 'A' ? 'won' : 'lost'}
      />
      <TeamLine
        team={slot.team_b}
        goals={slot.goals_b}
        penalties={slot.penalties_b}
        state={!played ? 'open' : slot.winner === 'B' ? 'won' : 'lost'}
      />
    </TouchableOpacity>
  );
}

function TeamLine({
  team,
  goals,
  penalties,
  state,
}: {
  team: BracketSlot['team_a'];
  goals: number | null;
  penalties: number | null;
  state: 'open' | 'won' | 'lost';
}) {
  const nameClass =
    state === 'won' ? 'text-neutral-on-surface' : state === 'lost' ? 'text-neutral-on-surface-variant' : 'text-neutral-on-surface';
  return (
    <View className="min-h-[26px] flex-row items-center gap-1.5">
      {team ? (
        <TeamShield shieldUrl={resolveShieldUrl(team.shield_url)} size={18} name={team.name} />
      ) : (
        <View className="h-[18px] w-[18px] rounded-full border border-dashed border-neutral-outline/50" />
      )}
      <Text
        className={`flex-1 text-[12px] ${team ? `font-uiBold ${nameClass}` : 'font-ui italic text-neutral-outline'}`}
        numberOfLines={1}
      >
        {team?.name ?? 'A definir'}
      </Text>
      {goals !== null ? (
        <Text className={`font-uiBold text-sm ${state === 'won' ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`}>
          {goals}
          {penalties !== null ? <Text className="font-ui text-[11px]"> ({penalties})</Text> : null}
        </Text>
      ) : null}
    </View>
  );
}
