import { Text, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';

interface Props {
  value: number;
  onChange: (value: number) => void;
  /** Para lectores de pantalla: «Goles de Galácticos FC». */
  label: string;
  min?: number;
  max?: number;
  /** `sm` para goles por jugador en la carga de resultados. */
  size?: 'md' | 'sm';
}

/** − valor +, con botones de 48 dp (o 40 dp en `sm`) para tocar con el dedo. */
export function ScoreStepper({ value, onChange, label, min = 0, max = 99, size = 'md' }: Props) {
  const btn = size === 'md' ? 48 : 40;
  const canDec = value > min;
  const canInc = value < max;
  return (
    <View className="flex-row items-center gap-2" accessibilityLabel={`${label}: ${value}`}>
      <TouchableOpacity
        onPress={() => canDec && onChange(value - 1)}
        disabled={!canDec}
        accessibilityRole="button"
        accessibilityLabel={`Restar uno a ${label}`}
        className={`items-center justify-center rounded-lg bg-surface-high ${canDec ? '' : 'opacity-40'}`}
        style={{ width: btn, height: btn }}
      >
        <AppIcon name="minus" size={20} />
      </TouchableOpacity>
      <Text
        className={`text-center font-uiBold text-neutral-on-surface ${size === 'md' ? 'text-3xl' : 'text-xl'}`}
        style={{ minWidth: size === 'md' ? 44 : 28, fontVariant: ['tabular-nums'] }}
      >
        {value}
      </Text>
      <TouchableOpacity
        onPress={() => canInc && onChange(value + 1)}
        disabled={!canInc}
        accessibilityRole="button"
        accessibilityLabel={`Sumar uno a ${label}`}
        className={`items-center justify-center rounded-lg bg-brand-primary/20 ${canInc ? '' : 'opacity-40'}`}
        style={{ width: btn, height: btn }}
      >
        <AppIcon name="plus" size={20} color="#50D675" />
      </TouchableOpacity>
    </View>
  );
}
