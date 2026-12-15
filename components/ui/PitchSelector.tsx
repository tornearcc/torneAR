import * as Haptics from 'expo-haptics';
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';

type Position = 'CUALQUIERA' | 'ARQUERO' | 'DEFENSOR' | 'MEDIOCAMPISTA' | 'DELANTERO';

interface PitchSelectorProps {
  value: string;
  onChange: (val: Position) => void;
}

export const PitchSelector = ({ value, onChange }: PitchSelectorProps) => {
  const positions: { id: Position; label: string }[] = [
    { id: 'DELANTERO', label: 'Delantero' },
    { id: 'MEDIOCAMPISTA', label: 'Mediocampista' },
    { id: 'DEFENSOR', label: 'Defensor' },
    { id: 'ARQUERO', label: 'Arquero' },
  ];

  return (
    <View className="w-full aspect-[2/2.7] max-w-[300px] mx-auto bg-surface-lowest border border-surface-variant rounded-lg relative overflow-hidden flex-col mb-3 ">
      {/* Líneas de la cancha (Fondo) */}
      <View className="absolute inset-0 z-0 pointer-events-none">
        <View className="absolute top-1/2 left-0 right-0 h-[2px] bg-surface-variant -translate-y-1/2" />
        <View className="absolute top-1/2 left-1/2 w-24 h-24 rounded-full border-[2px] border-surface-variant -translate-x-1/2 -translate-y-1/2" />
        <View className="absolute top-1/2 left-1/2 w-1.5 h-1.5 rounded-full bg-surface-variant -translate-x-1/2 -translate-y-1/2" />
        <View className="absolute top-0 left-1/2 w-40 h-16 border-b-[2px] border-x-[2px] border-surface-variant -translate-x-1/2" />
        <View className="absolute top-0 left-1/2 w-16 h-6 border-b-[2px] border-x-[2px] border-surface-variant -translate-x-1/2" />
        <View className="absolute top-16 left-1/2 w-16 h-6 border-b-[2px] border-x-[2px] border-t-0 border-surface-variant rounded-bl-full rounded-br-full -translate-x-1/2" />
        <View className="absolute bottom-0 left-1/2 w-40 h-16 border-t-[2px] border-x-[2px] border-surface-variant -translate-x-1/2" />
        <View className="absolute bottom-0 left-1/2 w-16 h-6 border-t-[2px] border-x-[2px] border-surface-variant -translate-x-1/2" />
        <View className="absolute bottom-16 left-1/2 w-16 h-6 border-t-[2px] border-x-[2px] border-b-0 border-surface-variant rounded-tl-full rounded-tr-full -translate-x-1/2" />
      </View>

      {/* Zonas Clickables */}
      {positions.map((pos, index) => {
        const isSelected = value === pos.id;
        // SOLUCIÓN: Calculamos si es el último elemento en JS, no en Tailwind
        const isLast = index === positions.length - 1;

        return (
          <TouchableOpacity
            key={pos.id}
            activeOpacity={0.9}
            onPress={() => {
              if (pos.id !== value) Haptics.selectionAsync();
              onChange(pos.id);
            }}
            // SOLUCIÓN: Usamos ${isLast ? '' : 'border-b'} en lugar de last:border-b-0
            className={`flex-1 justify-center items-center z-10 border-surface-variant ${isLast ? '' : 'border-b'}`}
          >
            {/* Fondo Verde si está seleccionado */}
            {isSelected && (
              <View className="absolute inset-0 bg-brand-primary/20" />
            )}

            {/* Pill de Texto */}
            <View className={`flex-row items-center justify-center gap-1.5 rounded-lg border px-4 py-2 ${isSelected ? 'border-brand-primary bg-surface-base' : 'bg-surface-base/90 border-surface-variant'}`}>
              {isSelected && <AppIcon family="material-community" name="check" size={16} color="#50D675" />}
              <Text className={`font-uiBold text-sm ${isSelected ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`}>
                {pos.label}
              </Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};