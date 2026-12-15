import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { TeamShield } from '@/components/ui/TeamShield';
import { AppIcon } from '@/components/ui/AppIcon';
import type { RivalPost } from '@/lib/rival-posts-api';
import { daysLabel, slotsLabel } from '@/lib/rival-compat';
import { formatDistanceKm, formatPublishedAgo, longFormat, matchTypePrefLabel } from '@/lib/rival-posts-utils';

interface Props {
  post: RivalPost;
  /** % con tu publicación; null si no se puede calcular. */
  compat: number | null;
  /** Falso si es otro equipo tuyo: se puede ver, no desafiar. */
  canChallenge: boolean;
  onViewTeam: (post: RivalPost) => void;
  onChallenge: (post: RivalPost) => void;
}

/**
 * Una publicación de Buscar › Rival (rediseño de Juani, 14/12): a todo el ancho,
 * sin caja, separada de la siguiente por una línea.
 */
export function RivalPostCard({ post, compat, canChallenge, onViewTeam, onChallenge }: Props) {
  const distance = formatDistanceKm(post.distanceKm);

  return (
    <View className="border-b border-surface-variant py-5">
      <View className="flex-row items-center gap-3">
        <TeamShield shieldUrl={post.shieldUrl} size={56} name={post.teamName} />
        <View className="flex-1">
          <Text className="font-uiBold text-base text-neutral-on-surface" numberOfLines={2}>{post.teamName}</Text>
          <Text className="font-ui mt-0.5 text-xs text-neutral-on-surface-variant" numberOfLines={2}>
            {`${post.postZone} · ${formatPublishedAgo(post.publishedAt)}`}
          </Text>
        </View>
        <View className="items-end">
          {compat !== null ? (
            <Text className="font-uiBold text-2xl text-brand-primary" accessibilityLabel={`${compat}% compatible`}>{`${compat}%`}</Text>
          ) : null}
          {distance ? <Text className="font-ui text-xs text-neutral-on-surface-variant">{distance}</Text> : null}
        </View>
      </View>

      <View className="mt-4 flex-row flex-wrap gap-y-2.5">
        <Info icon="soccer" text={longFormat(post.format)} />
        <Info icon="calendar-blank-outline" text={daysLabel(post)} />
        <Info icon="clock-outline" text={slotsLabel(post)} />
        <Info icon="trophy-outline" text={matchTypePrefLabel(post.matchTypePref)} />
        <Info
          icon={post.venueName ? 'map-marker-check-outline' : 'map-marker-outline'}
          text={post.venueName ? `Cancha confirmada: ${post.venueName}` : 'Sin cancha'}
          highlight={post.venueName !== null}
          wide
        />
      </View>

      {post.note ? (
        <Text className="font-ui mt-3 text-[13px] leading-5 text-neutral-on-surface-variant">«{post.note}»</Text>
      ) : null}

      <View className="mt-4 flex-row">
        <Stat value={post.eloRating} label="Rating" />
        <Stat value={post.matchesPlayed} label="PJ" />
        <Stat value={post.memberCount} label={post.memberCount === 1 ? 'Jugador' : 'Jugadores'} />
      </View>

      <View className="mt-4 flex-row gap-2.5">
        <TouchableOpacity
          onPress={() => onViewTeam(post)}
          activeOpacity={0.8}
          accessibilityRole="button"
          className="min-h-[44px] flex-1 items-center justify-center rounded-lg border border-surface-variant bg-surface-low px-2"
        >
          <Text className="font-uiBold text-center text-sm text-neutral-on-surface">Ver equipo</Text>
        </TouchableOpacity>
        {canChallenge ? (
          <TouchableOpacity
            onPress={() => onChallenge(post)}
            activeOpacity={0.85}
            accessibilityRole="button"
            className="min-h-[44px] flex-1 items-center justify-center rounded-lg bg-brand-primary px-2"
          >
            <Text className="font-uiBold text-center text-sm text-surface-lowest">Desafiar rival</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

function Info({ icon, text, highlight = false, wide = false }: { icon: string; text: string; highlight?: boolean; wide?: boolean }) {
  return (
    <View className={`${wide ? 'w-full' : 'w-1/2'} flex-row items-center gap-2 pr-2`}>
      <AppIcon name={icon} size={17} color={highlight ? '#50D675' : '#A0AEA3'} />
      <Text className="font-ui flex-1 text-[13px] text-neutral-on-surface" numberOfLines={2}>{text}</Text>
    </View>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View className="flex-1 items-center">
      <Text className="font-uiBold text-lg text-neutral-on-surface" style={{ fontVariant: ['tabular-nums'] }}>{value}</Text>
      <Text className="font-ui text-xs text-neutral-on-surface-variant">{label}</Text>
    </View>
  );
}
