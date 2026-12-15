import { Text, TouchableOpacity, View } from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';
import { router } from 'expo-router';
import { Avatar } from '@/components/ui/Avatar';
import { podiumBackground, podiumColor } from '@/constants/podium';
import type { PlayerLeaderboardEntry } from './types';

interface Props {
    entry: PlayerLeaderboardEntry;
    statLabel: string;
    isPercent?: boolean;
    index?: number;
    /** Entrada escalonada; apagada en la tabla completa (ver RankingTeamRow). */
    animated?: boolean;
}

export function PlayerLeaderboardRow({ entry, statLabel, isPercent = false, index = 0, animated = true }: Props) {
    const podium = podiumColor(entry.rankPosition);
    const isTop3 = podium !== null;
    const posColor = podium ?? '#A0AEA3';
    const background = podiumBackground(entry.rankPosition);

    const subline = [
        entry.username ? `@${entry.username}` : entry.teamName,
        entry.zone,
    ].filter(Boolean).join(' · ');

    return (
        <Animated.View entering={animated ? FadeInRight.delay(index * 50).springify() : undefined}>
        <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => router.push({ pathname: '/profile-stats', params: { profileId: entry.profileId } })}
            style={background ? { backgroundColor: background } : undefined}
            className={`flex-row items-center px-2 py-2.5 ${isTop3 ? 'mb-1 rounded-lg' : entry.isMyPlayer ? 'rounded-lg bg-brand-primary/10' : 'border-b border-surface-variant'}`}
        >
            <Text style={{ color: entry.isMyPlayer && !isTop3 ? '#50D675' : posColor, minWidth: 28 }} className="font-uiBold text-sm" numberOfLines={1}>
                {entry.rankPosition}
            </Text>

            {/* La foto abre el visor; el resto de la fila, el perfil. */}
            <View className="mr-2.5">
                <Avatar uri={entry.avatarUrl} size={35} profileId={entry.profileId} name={entry.fullName} expandable />
            </View>

            <View className="flex-1">
                <Text className={`font-uiBold text-sm ${entry.isMyPlayer ? 'text-brand-primary' : 'text-neutral-on-surface'}`} numberOfLines={2}>
                    {entry.fullName} {entry.isMyPlayer && '★'}
                </Text>
                <Text className="font-ui mt-0.5 text-[11px] text-neutral-on-surface-variant" numberOfLines={1}>
                    {subline}
                </Text>
            </View>

            <View className="ml-2 items-end">
                <Text className="font-uiBold text-base text-brand-primary">
                    {entry.value}{isPercent ? '%' : ''}
                </Text>
                <Text className="font-ui text-[11px] text-neutral-on-surface-variant">{statLabel}</Text>
            </View>
        </TouchableOpacity>
        </Animated.View>
    );
}
