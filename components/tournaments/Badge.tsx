import { Text, View } from 'react-native';
import { BADGE_TONE_CLASS, type BadgeTone } from './types';

export function Badge({ label, tone = 'primary' }: { label: string; tone?: BadgeTone }) {
  const cls = BADGE_TONE_CLASS[tone];
  return (
    <View className={`self-start rounded-md border px-2 py-0.5 ${cls.box}`}>
      <Text className={`font-uiBold text-[10px] uppercase tracking-wide ${cls.text}`} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}
