import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, FlatList, RefreshControl } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { Skeleton } from '@/components/ui/Skeleton';
import { useTabBarInset } from '@/hooks/useTabBarInset';
import type { RivalPost } from '@/lib/rival-posts-api';
import { rankRivalPosts, type RivalSortMode } from '@/lib/rival-compat';
import { shortFormat } from '@/lib/rival-posts-utils';
import { RivalListHeader } from './RivalListHeader';
import { RivalPostCard } from './RivalPostCard';
import { TABLE_WIDTH } from '@/constants/layout';

interface Props {
  /** Las ajenas, ya filtradas. */
  posts: RivalPost[];
  /** La publicación vigente del equipo activo: contra ella se calcula el %. */
  own: RivalPost | null;
  myTeamIds: string[];
  isLoading: boolean;
  isRefreshing: boolean;
  hasFilters: boolean;
  onRefresh: () => void;
  onOpenFilters: () => void;
  onClearFilters: () => void;
  onViewTeam: (post: RivalPost) => void;
  onChallenge: (post: RivalPost) => void;
  onPublish: () => void;
  onEditOwn: () => void;
  onSearchAll: () => void;
}

/** Buscar › Rival: una sola lista, ordenada por compatibilidad, distancia o nombre. */
export function RivalPostsSection({
  posts, own, myTeamIds, isLoading, isRefreshing, hasFilters,
  onRefresh, onOpenFilters, onClearFilters, onViewTeam, onChallenge, onPublish, onEditOwn, onSearchAll,
}: Props) {
  const [mode, setMode] = useState<RivalSortMode>('COMPAT');
  const [query, setQuery] = useState('');
  const bottomInset = useTabBarInset();
  const { items, hidden } = useMemo(() => rankRivalPosts(posts, own, mode, query), [posts, own, mode, query]);

  if (isLoading) return <RivalListSkeleton />;

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.post.teamId}
      renderItem={({ item }) => (
        <RivalPostCard
          post={item.post}
          compat={item.compat}
          canChallenge={!myTeamIds.includes(item.post.teamId)}
          onViewTeam={onViewTeam}
          onChallenge={onChallenge}
        />
      )}
      ListHeaderComponent={
        <RivalListHeader
          own={own}
          mode={mode}
          onModeChange={setMode}
          query={query}
          onQueryChange={setQuery}
          hasFilters={hasFilters}
          onOpenFilters={onOpenFilters}
          onPublish={onPublish}
          onEditOwn={onEditOwn}
          onSearchAll={onSearchAll}
        />
      }
      ListFooterComponent={
        hidden > 0 && own ? (
          <LinkText
            label={`${hidden === 1 ? 'Hay 1 equipo más' : `Hay ${hidden} equipos más`} que no ${hidden === 1 ? 'juega' : 'juegan'} ${shortFormat(own.format)}. Ver todos ›`}
            onPress={() => setMode('DISTANCE')}
          />
        ) : null
      }
      ListEmptyComponent={
        <EmptyList
          title={
            hasFilters
              ? 'Ningún equipo con esos filtros'
              : mode === 'NAME'
                ? 'Nadie con ese nombre busca rival'
                : hidden > 0 && own
                  ? `Nadie busca rival de ${shortFormat(own.format)} por ahora`
                  : 'Nadie busca rival por ahora'
          }
          onClearFilters={hasFilters ? onClearFilters : undefined}
          onSearchAll={mode === 'NAME' ? undefined : onSearchAll}
        />
      }
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} tintColor="#50D675" colors={['#50D675']} />}
      contentContainerStyle={{ ...TABLE_WIDTH, paddingBottom: bottomInset }}
    />
  );
}

function LinkText({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} accessibilityRole="button" className="py-3">
      <Text className="font-ui text-center text-[13px] text-brand-primary">{label}</Text>
    </TouchableOpacity>
  );
}

function EmptyList({ title, onClearFilters, onSearchAll }: { title: string; onClearFilters?: () => void; onSearchAll?: () => void }) {
  return (
    <View className="items-center px-6 pb-4 pt-10">
      <AppIcon name="sword-cross" size={44} color="#869585" />
      <Text className="font-uiBold mb-2 mt-4 text-center text-base text-neutral-on-surface">{title}</Text>
      {onClearFilters ? <LinkText label="Quitar los filtros" onPress={onClearFilters} /> : null}
      {onSearchAll ? <LinkText label="Ver otros equipos para desafiar ›" onPress={onSearchAll} /> : null}
    </View>
  );
}

function RivalListSkeleton() {
  return (
    <View className="pt-3">
      <Skeleton className="rounded-lg" style={{ height: 44 }} />
      <View className="mt-16 flex-row gap-2">
        {[1, 2, 3, 4].map((n) => (
          <Skeleton key={n} className="flex-1 rounded-lg" style={{ height: 58 }} />
        ))}
      </View>
      {[1, 2].map((n) => (
        <View key={n} className="border-b border-surface-variant py-5">
          <View className="flex-row items-center gap-3">
            <Skeleton className="rounded-full" style={{ height: 56, width: 56 }} />
            <View className="flex-1 gap-2">
              <Skeleton className="rounded" style={{ height: 16, width: '60%' }} />
              <Skeleton className="rounded" style={{ height: 12, width: '40%' }} />
            </View>
          </View>
          <Skeleton className="mt-4 rounded-lg" style={{ height: 70 }} />
          <Skeleton className="mt-4 rounded-lg" style={{ height: 44 }} />
        </View>
      ))}
    </View>
  );
}
