import { ScrollView, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import { SHIELD_PRESETS } from '@/lib/shield-presets';
import { resolveShieldUrl } from '@/lib/supabase-storage';

/** Elegir uno de los escudos prediseñados (P3-26) para el torneo o un equipo sin cuenta. */
export function ShieldPresetPicker({ value, onChange }: { value: string | null; onChange: (path: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 8 }}>
      {SHIELD_PRESETS.map((path, i) => {
        const selected = value === path;
        const uri = resolveShieldUrl(path);
        return (
          <TouchableOpacity
            key={path}
            onPress={() => onChange(path)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`Escudo ${i + 1}`}
            className={`h-14 w-14 items-center justify-center rounded-full bg-surface-high ${selected ? 'border-2 border-brand-primary' : 'border border-neutral-outline/20'}`}
          >
            {uri ? <Image source={{ uri }} style={{ width: 36, height: 36 }} contentFit="contain" /> : <View />}
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}
