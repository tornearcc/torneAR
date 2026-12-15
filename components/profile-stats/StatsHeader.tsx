import { Text, View } from 'react-native';
import { Avatar } from '@/components/ui/Avatar';
import { resolveAvatarUrl } from '@/lib/supabase-storage';
import { formatAge } from '@/lib/age';
import type { PublicProfileRow } from './types';
import { firstLetterUpper } from '@/lib/team-helpers';

function positionLabel(pos: string): string {
  return pos.replaceAll('_', ' ');
}

type StatsHeaderProps = {
  profile: PublicProfileRow;
  /**
   * Ya calculada server-side (columna derivada de `profiles_public`) — ver
   * el comentario en `ProfileStatsViewData.age`. Nunca se deriva de
   * `date_of_birth`: esa columna no es legible por SELECT directo.
   */
  age: number | null;
  /** Ver el mismo prop en `components/profile/ProfileHeader.tsx`. */
  isEmbajador?: boolean;
};

export function StatsHeader({ profile, age, isEmbajador = false }: StatsHeaderProps) {
  const avatarUrl = resolveAvatarUrl(profile.avatar_url);

  // `null` cuando el jugador no cargo su fecha de nacimiento: en ese caso no se
  // renderiza el badge en vez de mostrar un "0 años" que parece un dato real.
  const ageLabel = formatAge(age);

  return (
    <View className="flex-row items-center gap-4">
      <View
        className={`rounded-full border-2 bg-surface-lowest p-0.5 ${
          isEmbajador ? 'border-brand-gold' : 'border-surface-variant'
        }`}
        style={{ height: 88, width: 88 }}
      >
        {/* 80 = 88 − aro (2 × 2) − padding (2 × 2). */}
        <Avatar uri={avatarUrl} size={80} profileId={profile.id} name={profile.full_name} expandable />
      </View>

      <View className="min-w-0 flex-1">
        <Text className="font-displayBlack text-[26px] uppercase leading-7 text-neutral-on-surface" numberOfLines={3}>
          {profile.full_name}
        </Text>
        <Text className="font-ui mt-0.5 text-sm text-neutral-on-surface-variant" numberOfLines={1}>
          @{profile.username}
        </Text>
        <Text className="font-ui mt-1.5 text-[13px] leading-[18px] text-neutral-on-surface-variant">
          {[profile.zone ?? 'Sin zona', firstLetterUpper(positionLabel(profile.preferred_position)), ageLabel]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>
    </View>
  );
}
