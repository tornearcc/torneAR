import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { ChallengeSheet } from '@/components/rival/ChallengeSheet';
import { TeamShield } from '@/components/ui/TeamShield';
import { Logger } from '@/lib/logger';
import { fetchSuggestedRivals, type SuggestedRival } from '@/lib/rival-posts-api';
import { formatDistanceKm } from '@/lib/rival-posts-utils';

interface Props {
  /** El equipo propio, el que desafía. */
  team: { id: string; name: string };
  /** De dónde viene, para medir qué camino sirve. */
  source: 'aviso_vencido' | 'rival_inactivo';
  showAlert: (title: string, message: string) => void;
}

/** Hasta 3 rivales activos cerca, con su botón. Si no hay, ofrece publicar «Buscamos rival» (P3-73). */
export function ActiveRivals({ team, source, showAlert }: Props) {
  const [rivals, setRivals] = useState<SuggestedRival[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [target, setTarget] = useState<SuggestedRival | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);

  const load = useCallback(
    () =>
      fetchSuggestedRivals(team.id, 3, true)
        .then((rows) => {
          setRivals(rows);
          setFailed(false);
        })
        .catch((error: unknown) => {
          Logger.warn('No se pudieron cargar los rivales activos', { scope: 'ActiveRivals.load', teamId: team.id, error });
          setRivals([]);
          setFailed(true);
        }),
    [team.id],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const open = (rival: SuggestedRival) => {
    Logger.info('Rival activo elegido', { scope: 'ActiveRivals.open', event: 'rival.active_pick', source, rivalTeamId: rival.teamId });
    setTarget(rival);
    setSheetVisible(true);
  };

  if (rivals === null) return <ActivityIndicator className="my-6" color="#50D675" />;

  if (failed) {
    return (
      <TouchableOpacity onPress={() => void load()} activeOpacity={0.7} className="min-h-[44px] justify-center">
        <Text className="font-ui text-sm text-neutral-on-surface-variant">
          No pudimos buscar equipos. <Text className="font-uiBold text-brand-primary">Reintentar</Text>
        </Text>
      </TouchableOpacity>
    );
  }

  if (rivals.length === 0) {
    return (
      <View>
        <Text className="font-ui text-sm leading-5 text-neutral-on-surface-variant">
          Por ahora no hay otros equipos activos cerca tuyo. Publicá que buscan rival y los demás los pueden desafiar.
        </Text>
        <TouchableOpacity
          activeOpacity={0.8}
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/(modals)/rival-post-create', params: { teamId: team.id } })}
          className="mt-3 min-h-[46px] items-center justify-center rounded-lg bg-brand-primary"
        >
          <Text className="font-uiBold text-sm text-[#003914]">Publicar «Buscamos rival»</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View>
      <Text className="mb-3 font-ui text-sm leading-5 text-neutral-on-surface">Estos equipos están activos cerca tuyo:</Text>
      {rivals.map((rival) => {
        const active = rival.reasons.find((reason) => reason.startsWith('Activo'));
        const other = rival.reasons.find((reason) => !reason.startsWith('Activo') && !reason.startsWith('Busca rival'));
        const detail = [formatDistanceKm(rival.distanceKm), other].filter(Boolean).join(' · ');
        return (
          <View key={rival.teamId} className="flex-row items-center gap-3 border-t border-surface-bright py-3">
            <TouchableOpacity
              className="min-w-0 flex-1 flex-row items-center gap-3"
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`Ver equipo ${rival.teamName}`}
              onPress={() => router.push({ pathname: '/team-stats', params: { teamId: rival.teamId, viewerTeamId: team.id } })}
            >
              <TeamShield shieldUrl={rival.shieldUrl} size={40} name={rival.teamName} />
              <View className="min-w-0 flex-1">
                <Text className="font-uiBold text-sm text-neutral-on-surface" numberOfLines={2}>{rival.teamName}</Text>
                {detail ? <Text className="mt-0.5 font-ui text-xs text-neutral-on-surface-variant">{detail}</Text> : null}
                {active ? <Text className="mt-0.5 font-uiBold text-xs text-brand-primary">● {active}</Text> : null}
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={`Desafiar a ${rival.teamName}`}
              onPress={() => open(rival)}
              className="min-h-[44px] items-center justify-center rounded-lg bg-brand-primary px-3.5"
            >
              <Text className="font-uiBold text-sm text-[#003914]">Desafiar</Text>
            </TouchableOpacity>
          </View>
        );
      })}
      {target ? (
        <ChallengeSheet
          key={target.teamId}
          post={{ teamId: target.teamId, teamName: target.teamName, matchTypePref: 'AMBOS' }}
          team={team}
          visible={sheetVisible}
          onClose={() => setSheetVisible(false)}
          showAlert={(title, message) => {
            showAlert(title, message);
            void load();
          }}
        />
      ) : null}
    </View>
  );
}
