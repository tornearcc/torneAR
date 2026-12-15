import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';

interface Props {
  /** Capitán o subcapitán: se pierde desafíos y pedidos; el resto, partidos y respuestas. */
  managesTeam: boolean;
  /** Ya dijo que no: se activan desde los ajustes del teléfono. */
  needsSettings: boolean;
  onActivate: () => void;
  onDismiss: () => void;
}

/** Aviso de Inicio para activar las notificaciones; se cierra y no vuelve (P3-52). */
export function PushPromptCard({ managesTeam, needsSettings, onActivate, onDismiss }: Props) {
  return (
    <View className="mb-5 rounded-lg bg-surface-container p-4">
      <View className="flex-row items-start gap-3">
        <AppIcon family="material-community" name="bell-ring-outline" size={22} color="#50D675" />
        <View className="flex-1">
          <Text className="font-uiBold text-[15px] text-neutral-on-surface">Activá las notificaciones</Text>
          <Text className="font-ui mt-1 text-[13px] leading-5 text-neutral-on-surface-variant">
            {managesTeam
              ? 'Te avisamos cuando te desafían o alguien pide entrar a tu equipo.'
              : 'Te avisamos cuando un equipo te responde o hay partido.'}
          </Text>
        </View>
        <TouchableOpacity onPress={onDismiss} activeOpacity={0.7} accessibilityLabel="Cerrar aviso" hitSlop={12}>
          <AppIcon family="material-community" name="close" size={20} color="#A0AEA3" />
        </TouchableOpacity>
      </View>
      <TouchableOpacity onPress={onActivate} activeOpacity={0.85} className="mt-3 min-h-[44px] items-center justify-center rounded-lg bg-surface-high px-3">
        <Text className="font-uiBold text-sm text-brand-primary">{needsSettings ? 'Abrir los ajustes' : 'Activar'}</Text>
      </TouchableOpacity>
    </View>
  );
}
