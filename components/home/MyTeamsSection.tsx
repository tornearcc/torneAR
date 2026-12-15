import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { TeamShield } from '@/components/ui/TeamShield';
import { getTeamRoleLabel } from '@/lib/team-options';
import type { HomeTeamSnapshot } from './types';

interface Props {
  teams: HomeTeamSnapshot[];
  onPressTeam: (teamId: string) => void;
}

/**
 * «MIS EQUIPOS» del Inicio (rediseño de Juani, 14/12): un título, y cada
 * equipo con el escudo más grande, tu rol, rating y partidos, y victorias,
 * empates y derrotas en números grandes. Una sola tarjeta con líneas finas
 * entre equipos, en vez de una caja por equipo.
 */
export function MyTeamsSection({ teams, onPressTeam }: Props) {
  if (teams.length === 0) return null;
  return (
    <View className="mt-1 rounded-xl bg-surface-low px-4 pb-1 pt-4">
      <View className="mb-1 flex-row items-baseline justify-between">
        <Text className="font-displayBlack text-lg uppercase text-neutral-on-surface">Mis equipos</Text>
        <Text className="font-ui text-[13px] text-brand-primary">{teams.length === 1 ? '1 equipo' : `${teams.length} equipos`}</Text>
      </View>
      {teams.map((team, index) => (
        <TeamRow key={team.id} team={team} divider={index > 0} onPress={() => onPressTeam(team.id)} />
      ))}
    </View>
  );
}

function TeamRow({ team, divider, onPress }: { team: HomeTeamSnapshot; divider: boolean; onPress: () => void }) {
  const isCaptain = team.role === 'CAPITAN';
  const played = team.seasonWins + team.seasonDraws + team.seasonLosses;
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={`Abrir ${team.name}`}
      className={`py-3.5 ${divider ? 'border-t border-surface-variant' : ''}`}
    >
      <View className="flex-row items-center gap-3.5">
        <TeamShield shieldUrl={team.shieldUrl} size={56} name={team.name} isMyTeam />
        <View className="flex-1">
          <Text className="font-uiBold text-base text-neutral-on-surface" numberOfLines={1}>{team.name}</Text>
          <View className="mt-0.5 flex-row items-center gap-1">
            <AppIcon name={isCaptain ? 'crown-outline' : 'account-outline'} size={14} color={isCaptain ? '#FABD32' : '#A0AEA3'} />
            <Text className={`font-ui text-[13px] ${isCaptain ? 'text-brand-gold' : 'text-neutral-on-surface-variant'}`}>
              {getTeamRoleLabel(team.role)}
            </Text>
          </View>
          <Text className="font-ui mt-0.5 text-xs text-neutral-on-surface-variant">{`Rating ${team.eloRating} · ${played} PJ`}</Text>
        </View>
        <AppIcon name="chevron-right" size={20} color="#A0AEA3" />
      </View>
      <View className="mt-3 flex-row">
        <Stat value={team.seasonWins} label="Victorias" colorClass="text-brand-primary" />
        <Stat value={team.seasonDraws} label="Empates" colorClass="text-brand-gold" />
        <Stat value={team.seasonLosses} label="Derrotas" colorClass="text-danger-error" />
      </View>
    </TouchableOpacity>
  );
}

function Stat({ value, label, colorClass }: { value: number; label: string; colorClass: string }) {
  return (
    <View className="flex-1 items-center">
      <Text className={`font-displayBlack text-2xl ${colorClass}`} style={{ fontVariant: ['tabular-nums'] }}>{value}</Text>
      <Text className="font-ui text-xs text-neutral-on-surface-variant">{label}</Text>
    </View>
  );
}
