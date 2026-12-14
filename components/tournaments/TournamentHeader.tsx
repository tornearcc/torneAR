import { Text, View } from 'react-native';
import { TeamShield } from '@/components/ui/TeamShield';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import { Badge } from './Badge';
import type { BadgeTone } from './types';

interface Props {
  name: string;
  subtitle?: string | null;
  shieldUrl?: string | null;
  badges?: { label: string; tone: BadgeTone }[];
}

/** Escudo del torneo, nombre y estado (lámina 1, «Perfil del torneo»). */
export function TournamentHeader({ name, subtitle, shieldUrl, badges = [] }: Props) {
  return (
    <View className="flex-row items-center gap-3">
      <TeamShield shieldUrl={resolveShieldUrl(shieldUrl ?? null)} size={64} name={name} isMyTeam />
      <View className="min-w-0 flex-1 gap-1">
        <Text className="font-displayBlack text-[28px] uppercase leading-7 text-neutral-on-surface" numberOfLines={3}>
          {name}
        </Text>
        {subtitle ? (
          <Text className="font-ui text-[12px] text-neutral-on-surface-variant" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
        {badges.length > 0 ? (
          <View className="flex-row flex-wrap gap-1.5">
            {badges.map((b) => (
              <Badge key={b.label} label={b.label} tone={b.tone} />
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}
