import { useEffect, useState } from 'react';
import { Share, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { AppIcon } from '@/components/ui/AppIcon';
import { useAuth } from '@/context/AuthContext';
import { fetchFavoriteTeamCensus, findMyClub, type MyClubCensus } from '@/lib/census-data';
import { Logger } from '@/lib/logger';
import { CensusEntryCard } from './CensusEntryCard';

const SHARE_URL = 'https://tornear.vercel.app';

interface Props {
  onPress: () => void;
  className?: string;
}

/**
 * Censo en el Inicio (rediseño de Juani, 14/12): muestra directo cómo va tu
 * club y te invita a compartirlo, para que traigas a otros hinchas.
 *
 * Si no cargaste club, o todavía no aparece en el censo, o la consulta falla,
 * queda la tarjeta de antes (`CensusEntryCard`): el Inicio nunca se rompe por esto.
 */
export function CensusClubCard({ onPress, className = 'mt-2.5' }: Props) {
  const { profile } = useAuth();
  const favoriteTeam = profile?.favorite_team ?? null;
  const [myClub, setMyClub] = useState<MyClubCensus | null>(null);

  useEffect(() => {
    if (!favoriteTeam) return;
    let cancelled = false;
    fetchFavoriteTeamCensus()
      .then((data) => {
        if (!cancelled) setMyClub(findMyClub(data.entries, favoriteTeam));
      })
      .catch((error: unknown) => Logger.warn('No se pudo cargar el censo del Inicio', { scope: 'home.census', error: String(error) }));
    return () => {
      cancelled = true;
    };
  }, [favoriteTeam]);

  if (!favoriteTeam || !myClub) return <CensusEntryCard onPress={onPress} className={className} />;

  const { entry, next } = myClub;

  const handleShare = () => {
    void Share.share({
      message: `Soy de ${entry.teamName} y vamos ${entry.position}º en el censo de hinchas de TorneAR. ¡Sumate y empujá! ${SHARE_URL}`,
    });
  };

  return (
    <View className={`${className} rounded-xl bg-surface-low p-4`}>
      <View className="mb-3 flex-row items-center gap-2">
        <Text className="font-displayBlack text-lg uppercase text-neutral-on-surface">Censo de hinchas</Text>
        <AppIcon name="chart-bar" size={18} color="#50D675" />
      </View>

      <Text className="mb-2 font-uiBold text-[11px] uppercase tracking-wider text-neutral-on-surface-variant">Así está tu club</Text>
      <View className="flex-row items-center gap-3">
        {entry.logoUrl ? (
          <Image source={{ uri: entry.logoUrl }} contentFit="contain" style={{ width: 48, height: 48 }} />
        ) : (
          <View className="h-12 w-12 items-center justify-center rounded-full bg-surface-high">
            <AppIcon name="shield-outline" size={24} color="#A0AEA3" />
          </View>
        )}
        <View className="flex-1">
          <Text className="font-uiBold text-base text-neutral-on-surface" numberOfLines={1}>{entry.teamName}</Text>
          <Text className="font-ui text-[13px] text-neutral-on-surface-variant">
            {`${entry.fans} ${entry.fans === 1 ? 'hincha censado' : 'hinchas censados'}`}
          </Text>
        </View>
        <View className="items-end">
          <Text className="font-displayBlack text-3xl text-brand-primary" style={{ fontVariant: ['tabular-nums'] }}>{entry.position}</Text>
          <Text className="font-ui text-[11px] text-neutral-on-surface-variant">Posición</Text>
        </View>
      </View>

      <View className="my-3 h-px bg-surface-variant" />
      <Text className="mb-3 font-ui text-sm text-neutral-on-surface">
        {next
          ? `¡Faltan ${next.gap} ${next.gap === 1 ? 'hincha' : 'hinchas'} para superar a ${next.teamName}!`
          : '¡Tu club va primero! Que no los alcancen.'}
      </Text>

      <TouchableOpacity
        onPress={handleShare}
        activeOpacity={0.8}
        accessibilityRole="button"
        className="flex-row items-center justify-center gap-2 rounded-lg border border-brand-primary/60 py-2.5"
      >
        <AppIcon name="share-variant-outline" size={18} color="#50D675" />
        <Text className="font-uiBold text-sm text-brand-primary">Compartí con otros hinchas</Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={onPress} activeOpacity={0.7} accessibilityRole="button" className="mt-2 items-center py-1.5">
        <Text className="font-ui text-[13px] text-neutral-on-surface-variant">Ver censo completo ›</Text>
      </TouchableOpacity>
    </View>
  );
}
