import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';

import { TeamShield } from '@/components/ui/TeamShield';
import { positionWantedLabel } from '@/lib/position-wanted';
import type { MarketTeamPost } from '@/lib/market-api';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import type { TeamMissingPlayers } from '@/lib/team-join-missing';

interface Props {
  zone: string | null;
  posts: MarketTeamPost[];
  onOpenPost: () => void;
  onPublish: () => void;
  /** Equipos de la zona que no completan su formato (embudo 10/12). */
  teamsMissing?: TeamMissingPlayers[];
  onPickTeam?: (team: TeamMissingPlayers) => void;
  /** Equipos con un pedido mío sin responder: dicen «Enviado» en vez de «Sumarme». */
  requestedTeamIds?: ReadonlySet<string>;
}

/**
 * «Sumarme a un equipo», debajo del código (rediseño, etapa 2; spec §8.1, 1c):
 * los equipos de tu zona a los que les falta uno y, SIEMPRE al final, publicar
 * que buscás equipo, para que la pantalla nunca quede sin salida.
 */
export function FindTeamSection({ zone, posts, onOpenPost, onPublish, teamsMissing = [], onPickTeam, requestedTeamIds }: Props) {
  return (
    <View className="mt-6">
      <View className="mb-4 flex-row items-center gap-3">
        <View className="h-px flex-1 bg-surface-variant" />
        <Text className="font-ui text-[13px] text-neutral-outline">o buscá uno</Text>
        <View className="h-px flex-1 bg-surface-variant" />
      </View>

      {posts.length > 0 && (
        <View className="mb-5">
          <Text className="font-displayBlack mb-1 text-lg uppercase text-neutral-on-surface">
            {zone ? `Les falta uno en ${zone}` : 'Les falta uno'}
          </Text>
          {posts.map((post) => (
            <TouchableOpacity
              key={post.id}
              onPress={onOpenPost}
              activeOpacity={0.85}
              className="min-h-[64px] flex-row items-center gap-3 border-b border-surface-variant py-3"
            >
              <TeamShield shieldUrl={resolveShieldUrl(post.teams?.shield_url)} size={40} name={post.teams?.name} />
              <View className="flex-1">
                <Text className="font-uiBold text-[15px] text-neutral-on-surface" numberOfLines={2}>{post.teams?.name ?? 'Equipo'}</Text>
                <Text className="font-ui mt-0.5 text-[13px] text-neutral-on-surface-variant">{positionWantedLabel(post.position_wanted)}</Text>
              </View>
              <Text className="font-uiBold text-sm text-brand-primary">Ver</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {teamsMissing.length > 0 && onPickTeam && (
        <View className="mb-5">
          <Text className="font-displayBlack mb-1 text-lg uppercase text-neutral-on-surface">
            {zone ? `Equipos de ${zone} que necesitan jugadores` : 'Equipos que necesitan jugadores'}
          </Text>
          {teamsMissing.map((t) => (
            <TouchableOpacity
              key={t.id}
              onPress={() => onPickTeam(t)}
              activeOpacity={0.85}
              className="min-h-[64px] flex-row items-center gap-3 border-b border-surface-variant py-3"
            >
              <TeamShield shieldUrl={t.shieldUrl} size={40} name={t.name} />
              <View className="flex-1">
                <Text className="font-uiBold text-[15px] text-neutral-on-surface" numberOfLines={2}>{t.name}</Text>
                <Text className="font-ui mt-0.5 text-[13px] text-neutral-on-surface-variant">
                  {`${t.preferred_format.replace('FUTBOL_', 'F')} · son ${t.members}, ${t.missing === 1 ? 'falta 1' : `faltan ${t.missing}`}`}
                </Text>
              </View>
              {requestedTeamIds?.has(t.id) ? (
                <Text className="font-uiBold text-sm text-neutral-on-surface-variant">Enviado</Text>
              ) : (
                <Text className="font-uiBold text-sm text-brand-primary">Sumarme</Text>
              )}
            </TouchableOpacity>
          ))}
        </View>
      )}

      <View className="rounded-lg bg-surface-container p-4">
        <Text className="font-uiBold text-[15px] text-neutral-on-surface">¿No ves uno que te sirva?</Text>
        <Text className="font-ui mt-1.5 text-[13px] leading-5 text-neutral-on-surface-variant">
          Publicá que buscás equipo. Los capitanes de tu zona te ven y te escriben.
        </Text>
        <TouchableOpacity onPress={onPublish} activeOpacity={0.85} className="mt-3 min-h-[44px] items-center justify-center rounded-lg bg-brand-primary">
          <Text className="font-uiBold text-sm text-[#003914]">Publicar que busco equipo</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
