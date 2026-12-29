import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { ActiveRivals } from '@/components/rival/ActiveRivals';

interface Props {
  rivalName: string;
  team: { id: string; name: string };
  onCancel: () => void;
  onContinue: () => void;
  showAlert: (title: string, message: string) => void;
}

/** Antes de desafiar a un equipo que no entra hace más de una semana. No bloquea (P3-73). */
export function InactiveRivalNotice({ rivalName, team, onCancel, onContinue, showAlert }: Props) {
  return (
    <View className="rounded-lg bg-warning-tertiary/10 p-4">
      <Text className="font-uiBold text-base text-warning-tertiary">Puede que no te respondan</Text>
      <Text className="mb-3 mt-1 font-ui text-sm leading-5 text-neutral-on-surface-variant">
        {`En ${rivalName} nadie que pueda aceptar entra a la app hace más de una semana.`}
      </Text>
      <ActiveRivals team={team} source="rival_inactivo" showAlert={showAlert} />
      <View className="mt-3 flex-row gap-2.5">
        <TouchableOpacity
          activeOpacity={0.7}
          accessibilityRole="button"
          onPress={onCancel}
          className="min-h-[46px] flex-1 items-center justify-center rounded-lg border border-surface-bright"
        >
          <Text className="font-uiBold text-sm text-neutral-on-surface">Cancelar</Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.7}
          accessibilityRole="button"
          onPress={onContinue}
          className="min-h-[46px] flex-1 items-center justify-center rounded-lg border border-surface-bright"
        >
          <Text className="font-uiBold text-sm text-neutral-on-surface">Desafiar igual</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
