import { Text, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { TeamShield } from '@/components/ui/TeamShield';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import { formatMatchDay, formatMatchTime, type DivisionFixtureRow, type OrganizerSummary } from '@/lib/tournament-helpers';
import { CounterTile, SectionLabel } from '../form';

interface Props {
  summary: OrganizerSummary;
  minRoster: number | null;
  onOpenResults: () => void;
  onOpenTeams: () => void;
  onOpenMatch: (matchId: string) => void;
  /** Partidos con cargas de los capitanes para validar (modo CAPITANES). */
  toValidate: DivisionFixtureRow[];
  onOpenValidate: (matchId: string) => void;
  /** Jugadores con una suspensión sin cumplir. */
  suspendedCount: number;
  onOpenSanctions: () => void;
}

function Alert({ icon, color, title, detail, onPress }: { icon: string; color: string; title: string; detail: string; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      className="min-h-[60px] flex-row items-center gap-3 rounded-2xl bg-surface-container p-3"
    >
      <View className="h-9 w-9 items-center justify-center rounded-xl bg-surface-high">
        <AppIcon name={icon} size={18} color={color} />
      </View>
      <View className="flex-1">
        <Text className="font-uiBold text-[14px] text-neutral-on-surface">{title}</Text>
        <Text className="font-ui text-[12px] text-neutral-on-surface-variant" numberOfLines={2}>{detail}</Text>
      </View>
      <AppIcon family="material-icons" name="chevron-right" size={20} color="#869585" />
    </TouchableOpacity>
  );
}

function MiniMatch({ m, onPress }: { m: DivisionFixtureRow; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.85} accessibilityRole="button" className="rounded-2xl bg-surface-container px-3 py-2.5">
      <Text className="mb-1.5 font-ui text-[11px] text-neutral-on-surface-variant" numberOfLines={1}>
        {[formatMatchDay(m.scheduled_at), m.venue_name].filter(Boolean).join(' · ')}
      </Text>
      <View className="flex-row items-center">
        <View className="flex-1 flex-row items-center gap-2">
          <TeamShield shieldUrl={resolveShieldUrl(m.team_a_shield)} size={26} name={m.team_a_name} />
          <Text className="flex-1 font-uiBold text-[13px] text-neutral-on-surface" numberOfLines={2}>{m.team_a_name}</Text>
        </View>
        <Text className="w-[60px] text-center font-displayBlack text-[20px] text-brand-primary">{formatMatchTime(m.scheduled_at)}</Text>
        <View className="flex-1 flex-row items-center justify-end gap-2">
          <Text className="flex-1 text-right font-uiBold text-[13px] text-neutral-on-surface" numberOfLines={2}>{m.team_b_name}</Text>
          <TeamShield shieldUrl={resolveShieldUrl(m.team_b_shield)} size={26} name={m.team_b_name} />
        </View>
      </View>
    </TouchableOpacity>
  );
}

/** Panel › Resumen (lámina 6): lo urgente primero. */
export function SummaryTab({ summary, minRoster, onOpenResults, onOpenTeams, onOpenMatch, toValidate, onOpenValidate, suspendedCount, onOpenSanctions }: Props) {
  const { requests, shortRosters, upcoming } = summary;
  const toLoad = summary.toLoad.filter((m) => !toValidate.some((v) => v.match_id === m.match_id));
  const nothing = toLoad.length === 0 && requests.length === 0 && shortRosters.length === 0 && toValidate.length === 0;
  return (
    <View className="gap-4">
      <View className="flex-row gap-2">
        <CounterTile value={toLoad.length} label="Por cargar" tone="warning" onPress={onOpenResults} />
        <CounterTile value={requests.length} label="Pedidos" onPress={onOpenTeams} />
        <CounterTile value={shortRosters.length} label="Planteles cortos" tone="danger" onPress={onOpenTeams} />
      </View>

      <View>
        <SectionLabel>Para resolver</SectionLabel>
        <View className="gap-2">
          {toValidate.length > 0 ? (
            <Alert
              icon="clipboard-check-outline"
              color="#8CCDFF"
              title={`${toValidate.length} ${toValidate.length === 1 ? 'resultado' : 'resultados'} para validar`}
              detail={`Cargados por los capitanes: ${toValidate[0].team_a_name} vs ${toValidate[0].team_b_name}${toValidate.length > 1 ? ' y más' : ''}`}
              onPress={() => (toValidate.length === 1 ? onOpenValidate(toValidate[0].match_id) : onOpenResults())}
            />
          ) : null}
          {toLoad.length > 0 ? (
            <Alert
              icon="clock-outline"
              color="#FABD32"
              title={`${toLoad.length} ${toLoad.length === 1 ? 'resultado' : 'resultados'} para cargar`}
              detail={`${toLoad[0].team_a_name} vs ${toLoad[0].team_b_name}${toLoad.length > 1 ? ' y más' : ''}`}
              onPress={() => (toLoad.length === 1 ? onOpenMatch(toLoad[0].match_id) : onOpenResults())}
            />
          ) : null}
          {requests.length > 0 ? (
            <Alert
              icon="account-plus-outline"
              color="#53E076"
              title={`${requests.length} ${requests.length === 1 ? 'pedido' : 'pedidos'} para entrar`}
              detail={requests.map((r) => r.team_name).join(', ')}
              onPress={onOpenTeams}
            />
          ) : null}
          {shortRosters.length > 0 ? (
            <Alert
              icon="account-group-outline"
              color="#FFB4AB"
              title={`${shortRosters.length} ${shortRosters.length === 1 ? 'equipo incompleto' : 'equipos incompletos'}`}
              detail={`No llegan a ${minRoster} jugadores: ${shortRosters.map((r) => r.team_name).join(', ')}`}
              onPress={onOpenTeams}
            />
          ) : null}
          {suspendedCount > 0 ? (
            <Alert
              icon="account-cancel-outline"
              color="#FFB4AB"
              title={`${suspendedCount} ${suspendedCount === 1 ? 'jugador suspendido' : 'jugadores suspendidos'}`}
              detail="Figuran marcados al cargar el resultado de su próximo partido."
              onPress={onOpenSanctions}
            />
          ) : null}
          {nothing ? (
            <View className="flex-row items-center gap-2 rounded-2xl bg-brand-primary/10 p-3">
              <AppIcon name="check-circle-outline" size={18} color="#53E076" />
              <Text className="flex-1 font-ui text-[13px] text-neutral-on-surface">Todo al día. No hay nada pendiente.</Text>
            </View>
          ) : null}
        </View>
      </View>

      {upcoming.length > 0 ? (
        <View>
          <SectionLabel>Próximos partidos</SectionLabel>
          <View className="gap-2">
            {upcoming.map((m) => (
              <MiniMatch key={m.match_id} m={m} onPress={() => onOpenMatch(m.match_id)} />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}
