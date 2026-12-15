import { Text, TouchableOpacity, View } from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';
import { Image } from 'expo-image';
import { AppIcon } from '@/components/ui/AppIcon';
import { ExpandablePhoto } from '@/components/ui/image-viewer/ExpandablePhoto';
import { podiumBackground, podiumColor } from '@/constants/podium';
import { RANKING_COL, RANKING_ROW_PX, useShowEfficiency } from './rankingGrid';
import type { RankingTeamEntry } from './types';

interface Props {
    entry: RankingTeamEntry;
    onPress: (teamId: string) => void;
    index?: number;
    /**
     * Entrada escalonada. En la tabla completa va apagada: el delay crece con
     * el índice y la fila 100 tardaría 5 s en aparecer.
     */
    animated?: boolean;
    /** Tiene «Buscan rival» vigente: punto verde junto al nombre (P3-19). */
    seekingRival?: boolean;
}

export function RankingTeamRow({ entry, onPress, index = 0, animated = true, seekingRival = false }: Props) {
    const showEfficiency = useShowEfficiency();
    const podium = podiumColor(entry.rankPosition);
    const isTop3 = podium !== null;
    const posColor = podium ?? '#869585';
    const background = podiumBackground(entry.rankPosition);

    // % Efectividad on-the-fly (seguro si no jugó partidos).
    const winRate = entry.matchesPlayed > 0
        ? Math.round((entry.seasonWins / entry.matchesPlayed) * 100)
        : 0;

    return (
        <Animated.View entering={animated ? FadeInRight.delay(index * 50).springify() : undefined}>
        <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => onPress(entry.teamId)}
            /* El podio gana sobre "mi equipo": si mi equipo está entre los tres
               primeros, la fila va con el color de su puesto. Del 4.º en
               adelante no hay caja, solo una línea entre filas. */
            style={{ paddingHorizontal: RANKING_ROW_PX, ...(background ? { backgroundColor: background } : null) }}
            className={`flex-row items-center py-2.5 ${isTop3
                ? 'mb-1 rounded-lg'
                : entry.isMyTeam
                    ? 'rounded-lg bg-brand-primary/10'
                    : 'border-b border-surface-variant'
                }`}
        >
            {/* Posición */}
            <View style={{ width: RANKING_COL.position }} className="flex-row items-center gap-0.5">
                <Text
                    style={{ color: entry.isMyTeam && !isTop3 ? '#50D675' : posColor }}
                    className="font-uiBold text-sm"
                    numberOfLines={1}
                >
                    {entry.rankPosition}
                </Text>
                {podium && <AppIcon family="material-community" name="trophy" size={14} color={podium} />}
            </View>

            {/* Escudo — el ancho de la celda es fijo y el escudo se centra
                dentro, para que un equipo con escudo y otro sin el no corran la
                columna del nombre. */}
            <View style={{ width: RANKING_COL.shield }}>
                {entry.shieldUrl ? (
                    <ExpandablePhoto
                        uri={entry.shieldUrl}
                        subject={{ kind: 'shield', teamId: entry.teamId }}
                        title={entry.teamName}
                        hitSlop={6}
                    >
                        <Image source={{ uri: entry.shieldUrl }} style={{ width: 39, height: 39, borderRadius: 19.5 }} contentFit="cover" />
                    </ExpandablePhoto>
                ) : (
                    <View className="h-[39px] w-[39px] items-center justify-center rounded-full bg-surface-high">
                        <AppIcon family="material-community" name="shield" size={21} color="#869585" />
                    </View>
                )}
            </View>

            {/* Nombre e info — ya truncaba con numberOfLines; se agrega
                minWidth 0 para que tambien encoja en el target web. */}
            <View className="flex-1" style={{ minWidth: 0 }}>
                <Text className={`font-uiBold text-sm ${entry.isMyTeam ? 'text-brand-primary' : 'text-neutral-on-surface'}`} numberOfLines={2}>
                    {entry.teamName} {entry.isMyTeam && '★'}
                </Text>
                <Text className="font-ui mt-0.5 text-[11px] text-neutral-on-surface-variant" numberOfLines={1}>
                    {entry.seasonWins}V · {entry.seasonDraws}E · {entry.seasonLosses}D
                </Text>
                {seekingRival ? (
                    <Text className="font-uiBold mt-0.5 text-[11px] text-brand-primary" numberOfLines={1}>● Busca rival</Text>
                ) : null}
            </View>

            {/* Efectividad — ancho fijo: con ancho automatico "100%" y "0%"
                median distinto y corrian la columna de Rating fila por fila. */}
            {showEfficiency ? (
                <View style={{ width: RANKING_COL.efficiency }} className="shrink-0 items-end">
                    <Text
                        className={`font-ui text-[13px] ${entry.isMyTeam ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        style={{ fontVariant: ['tabular-nums'] }}
                    >
                        {winRate}%
                    </Text>
                </View>
            ) : null}

            {/* Rating */}
            <View style={{ width: RANKING_COL.rating }} className="shrink-0 items-end">
                <Text
                    className={`font-uiBold text-[15px] ${entry.isMyTeam ? 'text-brand-primary' : 'text-neutral-on-surface'}`}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={{ fontVariant: ['tabular-nums'] }}
                >
                    {entry.eloRating}
                </Text>
                <Text className="mt-0.5 font-ui text-[11px] text-neutral-on-surface-variant" numberOfLines={1}>{entry.matchesPlayed} PJ</Text>
            </View>

            <View style={{ width: RANKING_COL.chevron }} className="items-end">
                <AppIcon family="material-community" name="chevron-right" size={14} color="#869585" />
            </View>
        </TouchableOpacity>
        </Animated.View>
    );
}