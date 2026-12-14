import { Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import type { TournamentMatchTeam } from '@/lib/schemas/tournament';
import type { ResultForm } from '@/lib/tournament-helpers';
import { ScoreStepper } from './ScoreStepper';

interface Props {
  team: TournamentMatchTeam;
  form: ResultForm;
  onChange: (next: ResultForm) => void;
  /** Jugadores suspendidos para este partido: se marcan, no se bloquean. */
  suspended?: ReadonlySet<string>;
}

function bump(map: Record<string, number>, id: string, value: number): Record<string, number> {
  const next = { ...map };
  if (value <= 0) delete next[id];
  else next[id] = value;
  return next;
}

/**
 * Plantel de un equipo en la carga de resultados (lámina 6): quién jugó, goles por jugador,
 * tarjetas y MVP. Cargar un gol o una tarjeta marca al jugador como presente.
 */
export function ResultEventsEditor({ team, form, onChange, suspended }: Props) {
  const { width, fontScale } = useWindowDimensions();
  // Con la letra agrandada el contador le come el lugar al nombre: va en su propia fila.
  const narrow = width / fontScale < 300;
  const markPlayed = (id: string, f: ResultForm): ResultForm => (f.played.includes(id) ? f : { ...f, played: [...f.played, id] });

  if (team.players.length === 0) {
    return <Text className="font-ui text-[13px] text-neutral-on-surface-variant">Este equipo no tiene jugadores cargados. Sumalos desde «Equipos».</Text>;
  }

  return (
    <View className="gap-2">
      {team.players.map((p) => {
        const played = form.played.includes(p.player_id);
        const goals = form.goals[p.player_id] ?? 0;
        const yellow = (form.yellows[p.player_id] ?? 0) > 0;
        const red = (form.reds[p.player_id] ?? 0) > 0;
        const mvp = form.mvpId === p.player_id;
        const stepper = (
          <ScoreStepper
            size="sm"
            value={goals}
            label={`Goles de ${p.display_name}`}
            max={20}
            onChange={(v) => onChange(markPlayed(p.player_id, { ...form, goals: bump(form.goals, p.player_id, v) }))}
          />
        );
        return (
          <View key={p.player_id} className={`rounded-2xl px-3 py-2 ${played ? 'bg-surface-container' : 'bg-surface-container/50'}`}>
            <View className="flex-row items-center gap-2">
              <TouchableOpacity
                onPress={() =>
                  onChange(
                    played
                      ? { ...form, played: form.played.filter((x) => x !== p.player_id) }
                      : { ...form, played: [...form.played, p.player_id] }
                  )
                }
                accessibilityRole="checkbox"
                accessibilityState={{ checked: played }}
                accessibilityLabel={`${p.display_name} jugó`}
                className="h-11 w-11 items-center justify-center"
              >
                <AppIcon name={played ? 'checkbox-marked' : 'checkbox-blank-outline'} size={22} color={played ? '#53E076' : '#869585'} />
              </TouchableOpacity>
              <View className="flex-1">
                <Text className="font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={2}>
                  {p.shirt_number !== null ? `${p.shirt_number}. ` : ''}
                  {p.display_name}
                </Text>
                {suspended?.has(p.player_id) ? (
                  <Text className="font-uiBold text-[11px] uppercase text-danger-error">Suspendido</Text>
                ) : null}
              </View>
              {narrow ? null : stepper}
            </View>
            {narrow ? (
              <View className="mt-1 flex-row items-center gap-3 pl-[52px]">
                <Text className="font-ui text-[13px] text-neutral-on-surface-variant">Goles</Text>
                {stepper}
              </View>
            ) : null}
            <View className="mt-1 flex-row flex-wrap gap-2 pl-[52px]">
              <EventChip
                label="Amarilla"
                active={yellow}
                tone="#FABD32"
                onPress={() => onChange(markPlayed(p.player_id, { ...form, yellows: bump(form.yellows, p.player_id, yellow ? 0 : 1) }))}
              />
              <EventChip
                label="Roja"
                active={red}
                tone="#FFB4AB"
                onPress={() => onChange(markPlayed(p.player_id, { ...form, reds: bump(form.reds, p.player_id, red ? 0 : 1) }))}
              />
              <EventChip
                label="MVP"
                active={mvp}
                tone="#53E076"
                onPress={() => onChange(markPlayed(p.player_id, { ...form, mvpId: mvp ? null : p.player_id }))}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

function EventChip({ label, active, tone, onPress }: { label: string; active: boolean; tone: string; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: active }}
      accessibilityLabel={label}
      className="min-h-[36px] justify-center rounded-xl border px-3"
      style={{ borderColor: active ? tone : 'rgba(134,149,133,0.3)', backgroundColor: active ? `${tone}26` : 'transparent' }}
    >
      <Text className="font-uiBold text-[12px]" style={{ color: active ? tone : '#BCCBB9' }}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}
