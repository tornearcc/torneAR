import { Text, View } from 'react-native';

/**
 * Dato en una línea: nombre a la izquierda, valor a la derecha y una línea fina
 * abajo. Reemplaza las grillas de cajitas grises (rediseño de Juani): el valor
 * usa todo el ancho que sobra, así no se corta en 320.
 */
export function InfoRow({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <View className={`min-h-[42px] flex-row items-center gap-3 py-2 ${last ? '' : 'border-b border-surface-variant'}`}>
      <Text className="shrink-0 font-ui text-[13px] text-neutral-on-surface-variant">{label}</Text>
      <Text className="min-w-0 flex-1 text-right font-uiBold text-sm text-neutral-on-surface">{value}</Text>
    </View>
  );
}
