import React from 'react';
import { View, Text } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';

interface Props {
  step: 1 | 2 | 3;
  /** 0 a 1: cuánto del plantel está completo (solo pinta el paso 1). */
  teamProgress: number;
}

const STEPS = [
  { label: 'Tu equipo', icon: 'account-group-outline' },
  { label: 'Tu primer rival', icon: 'sword-cross' },
  { label: 'Tu primer partido', icon: 'trophy-outline' },
] as const;

/**
 * Los 3 pasos de Inicio como una «misión» (rediseño de Juani, 14/12): un
 * ícono por paso, verde el que estás haciendo o ya hiciste, y una barrita
 * abajo que se va llenando. Explica de qué se trata la app sin tutorial.
 */
export function JourneyBar({ step, teamProgress }: Props) {
  return (
    <View className="mb-4 flex-row gap-2" accessibilityLabel={`Paso ${step} de 3: ${STEPS[step - 1].label}`}>
      {STEPS.map((s, i) => {
        const n = i + 1;
        const fill = n < step ? 1 : n === step ? (n === 1 ? Math.max(teamProgress, 0.08) : 0.5) : 0;
        const active = n <= step;
        return (
          <View key={s.label} className="flex-1 items-center gap-1.5">
            <View
              className={`h-11 w-11 items-center justify-center rounded-full ${active ? 'border border-brand-primary bg-brand-primary/15' : 'bg-surface-high'}`}
            >
              <AppIcon name={s.icon} size={22} color={active ? '#50D675' : '#A0AEA3'} />
            </View>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              className={`text-xs ${active ? 'font-uiBold text-brand-primary' : 'font-ui text-neutral-on-surface-variant'}`}
            >
              {s.label}
            </Text>
            <View className="h-1 w-full overflow-hidden rounded-full bg-surface-high">
              <View className="h-1 rounded-full bg-brand-primary" style={{ width: `${Math.round(fill * 100)}%` }} />
            </View>
          </View>
        );
      })}
    </View>
  );
}
