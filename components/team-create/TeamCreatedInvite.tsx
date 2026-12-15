import React, { useEffect, useState } from 'react';
import { BackHandler, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';

import { AppIcon } from '@/components/ui/AppIcon';
import { TABLE_WIDTH } from '@/constants/layout';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import { getGenericSupabaseErrorMessage } from '@/lib/auth-error-messages';
import { Logger } from '@/lib/logger';
import { shareTeamInvite, shareTeamInviteByWhatsApp } from '@/lib/share-team-invite';
import type { CreatedTeam } from '@/lib/team-create-data';

interface Props {
  team: CreatedTeam;
  /** Aviso del embajador, si lo cargó. */
  note: string | null;
  profile: { id: string; username: string | null; full_name: string | null } | null;
  onDone: () => void;
}

/**
 * Lo que se ve apenas se crea el equipo, en lugar del aviso «Equipo creado»
 * (P3-52): invitar por WhatsApp con el mensaje ya escrito, compartir por otro
 * lado o copiar el código. Se puede saltear: Inicio sigue ofreciendo invitar.
 */
export function TeamCreatedInvite({ team, note, profile, onDone }: Props) {
  const { showAlert, AlertComponent } = useCustomAlert();
  const [invited, setInvited] = useState(false);
  const [copied, setCopied] = useState(false);

  // «Atrás» en Android va a Inicio: volver al formulario invita a crear otro igual.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onDone();
      return true;
    });
    return () => subscription.remove();
  }, [onDone]);

  const handleShare = async (via: 'whatsapp' | 'other') => {
    try {
      if (via === 'whatsapp') await shareTeamInviteByWhatsApp({ team, profile, surface: 'team_create_whatsapp' });
      else await shareTeamInvite({ team, profile, surface: 'team_create' });
      setInvited(true);
    } catch (error) {
      Logger.error('No se pudo compartir la invitación al crear el equipo', { scope: 'team-create.invite', teamId: team.id, via, error });
      showAlert('No se pudo compartir', getGenericSupabaseErrorMessage(error, 'Copiá el código y pasáselo a tus amigos.'));
    }
  };

  const handleCopy = async () => {
    await Clipboard.setStringAsync(team.inviteCode);
    setCopied(true);
  };

  return (
    <SafeAreaView className="flex-1 bg-surface-base">
      <ScrollView className="px-4" contentContainerStyle={{ ...TABLE_WIDTH, flexGrow: 1, justifyContent: 'center', paddingVertical: 24 }}>
        <View className="items-center">
          <AppIcon family="material-community" name="shield-check" size={64} color="#50D675" />
          <Text className="font-uiBold mt-4 text-[13px] text-brand-primary">Equipo creado</Text>
          <Text className="font-display mt-1 text-center text-[34px] uppercase leading-none text-neutral-on-surface" numberOfLines={3}>
            {team.name}
          </Text>
          <Text className="font-ui mt-3 text-center text-[15px] leading-6 text-neutral-on-surface-variant">
            Ahora sumá a tus amigos. Mandá el link al grupo: bajan la app, piden entrar y vos los aceptás.
          </Text>
          {note ? <Text className="font-ui mt-3 text-center text-[13px] leading-5 text-warning-tertiary">{note}</Text> : null}
        </View>

        <TouchableOpacity
          onPress={() => void handleShare('whatsapp')}
          activeOpacity={0.85}
          className="mt-7 min-h-[50px] flex-row items-center justify-center gap-2 rounded-lg bg-brand-primary px-3"
        >
          <AppIcon family="material-community" name="whatsapp" size={22} color="#003914" />
          <Text className="font-uiBold text-base text-[#003914]">Invitar por WhatsApp</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => void handleShare('other')}
          activeOpacity={0.85}
          className="mt-2.5 min-h-[48px] items-center justify-center rounded-lg bg-surface-high px-3"
        >
          <Text className="font-uiBold text-sm text-neutral-on-surface">Compartir de otra forma</Text>
        </TouchableOpacity>

        <View className="mt-4 flex-row items-center justify-between rounded-lg bg-surface-container px-3.5 py-2.5">
          <Text className="font-ui shrink text-[13px] text-neutral-on-surface-variant">
            Código <Text className="font-displayBlack text-xl tracking-widest text-neutral-on-surface">{team.inviteCode}</Text>
          </Text>
          <TouchableOpacity onPress={() => void handleCopy()} activeOpacity={0.85} className="min-h-[40px] justify-center rounded-lg bg-surface-high px-3">
            <Text className="font-uiBold text-[13px] text-brand-primary">{copied ? 'Copiado' : 'Copiar'}</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity onPress={onDone} activeOpacity={0.85} className="mt-6 min-h-[44px] items-center justify-center">
          <Text className="font-uiBold text-sm text-neutral-on-surface-variant">{invited ? 'Ir a Inicio' : 'Ahora no, ir a Inicio'}</Text>
        </TouchableOpacity>
      </ScrollView>

      {AlertComponent}
    </SafeAreaView>
  );
}
