import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import { AppIcon } from '@/components/ui/AppIcon';
import { ExpandablePhoto } from '@/components/ui/image-viewer/ExpandablePhoto';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import { getTeamCategoryLabel, getTeamFormatLabel } from '@/lib/team-options';
import type { TeamStatsHeader } from './types';

type TeamHeaderProps = {
  header: TeamStatsHeader;
};

export function TeamHeader({ header }: TeamHeaderProps) {
  const shieldUrl = resolveShieldUrl(header.shieldUrl);

  return (
    <View className="items-center">
      {/* Cuadrado redondeado y no el círculo de TeamShield: el escudo se ve
          entero en la cabecera. Por eso se envuelve en vez de reemplazarse. */}
      <ExpandablePhoto uri={shieldUrl} subject={{ kind: 'shield', teamId: header.id }} title={header.name}>
        <View
          className="border border-surface-variant bg-surface-low p-1"
          style={{ height: 88, width: 88, borderRadius: 10 }}
        >
          {shieldUrl ? (
            <Image
              source={{ uri: shieldUrl }}
              style={{ width: '100%', height: '100%', borderRadius: 8 }}
              contentFit="cover"
            />
          ) : (
            <View className="h-full w-full items-center justify-center rounded-lg bg-surface-high">
              <AppIcon family="material-community" name="shield-outline" size={32} color="#A0AEA3" />
            </View>
          )}
        </View>
      </ExpandablePhoto>

      <Text className="font-displayBlack mt-3 text-center text-[28px] uppercase leading-8 text-neutral-on-surface">
        {header.name}
      </Text>
      <View className="mt-1 flex-row items-center gap-1">
        <AppIcon family="material-community" name="map-marker-outline" size={12} color="#A0AEA3" />
        <Text className="font-ui text-sm text-neutral-on-surface-variant">{header.zone}</Text>
      </View>

      <View className="mt-3 flex-row flex-wrap items-center justify-center gap-2">
        <Text className="font-uiBold rounded bg-surface-high px-2 py-0.5 text-[11px] text-neutral-on-surface">
          {getTeamCategoryLabel(header.category)}
        </Text>
        <Text className="font-uiBold rounded bg-surface-high px-2 py-0.5 text-[11px] text-neutral-on-surface">
          {getTeamFormatLabel(header.format)}
        </Text>
        {/* Promedio de edad del plantel. Se omite entero si nadie cargo su
            fecha de nacimiento: un "0 años" leeria como dato real. */}
        {header.squadAge && (
          <View className="flex-row items-center gap-1 rounded bg-surface-high px-2 py-0.5">
            <AppIcon family="material-community" name="cake-variant-outline" size={11} color="#F2F2F2" />
            <Text className="font-uiBold text-[11px] text-neutral-on-surface">
              {header.squadAge.average} años prom.
            </Text>
          </View>
        )}
      </View>

      <View className="mt-4 flex-row self-stretch border-y border-surface-variant">
        <View className="flex-1 items-center border-r border-surface-variant py-3">
          <Text
            className="font-uiBold text-xl text-brand-primary"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {header.prRating}
          </Text>
          <Text className="font-ui mt-0.5 text-xs text-neutral-on-surface-variant">
            Rating
          </Text>
        </View>
        <View className="flex-1 items-center py-3">
          <Text
            className="font-uiBold text-xl text-neutral-on-surface"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {header.fairPlayScore.toFixed(1)}
          </Text>
          <Text className="font-ui mt-0.5 text-xs text-neutral-on-surface-variant">
            Fair play
          </Text>
        </View>
      </View>
    </View>
  );
}
