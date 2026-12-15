import React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { TeamShield } from '@/components/ui/TeamShield';
import type { TeamPreview } from '@/lib/team-join-data';
import { getTeamCategoryLabel, getTeamFormatLabel } from '@/lib/team-options';

interface Props {
  team: TeamPreview;
  /** Ya hay un pedido mío sin responder en este equipo. */
  sent: boolean;
  submitting: boolean;
  onSend: () => void;
  onCancelRequest: () => void;
  onSeeOthers: () => void;
}

/**
 * El equipo elegido (por código o de la lista). Antes de pedir: «Enviar
 * solicitud». Después queda en «Pedido enviado», con cancelar y ver otros
 * equipos: antes salía un aviso, se cerraba la pantalla y no quedaba rastro (P3-52).
 */
export function TeamJoinCard({ team, sent, submitting, onSend, onCancelRequest, onSeeOthers }: Props) {
  return (
    <View className={`mt-6 rounded-lg border p-4 ${sent ? 'border-brand-primary/35 bg-brand-primary/10' : 'border-surface-variant bg-surface-container'}`}>
      {sent && (
        <View className="mb-3 flex-row items-center gap-2">
          <AppIcon family="material-community" name="check-circle" size={20} color="#50D675" />
          <Text className="font-uiBold text-base text-brand-primary">Pedido enviado</Text>
        </View>
      )}

      {/* Escudo a la izquierda: confirma que el código llevó al club correcto;
          los nombres se repiten entre zonas. */}
      <View className="flex-row items-center gap-3">
        <TeamShield shieldUrl={team.shieldUrl} name={team.name} size={52} teamId={team.id} expandable />
        <View className="flex-1">
          <Text className="font-displayBlack text-xl uppercase text-neutral-on-surface" numberOfLines={2}>{team.name}</Text>
          <Text className="font-ui mt-0.5 text-sm text-neutral-on-surface-variant">{team.zone}</Text>
        </View>
      </View>

      {sent ? (
        <>
          <Text className="font-ui mt-3 text-sm leading-5 text-neutral-on-surface-variant">
            Le avisamos al capitán. Cuando responda te llega una notificación. Mientras, podés pedir entrar a otros equipos.
          </Text>
          <TouchableOpacity onPress={onSeeOthers} activeOpacity={0.85} className="mt-4 min-h-[44px] items-center justify-center rounded-lg bg-brand-primary px-3">
            <Text className="font-uiBold text-sm text-[#003914]">Ver otros equipos</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onCancelRequest} activeOpacity={0.85} className="mt-2.5 min-h-[44px] items-center justify-center rounded-lg border border-surface-variant px-3">
            <Text className="font-uiBold text-sm text-neutral-on-surface">Cancelar pedido</Text>
          </TouchableOpacity>
        </>
      ) : (
        <>
          <View className="mt-3 flex-row flex-wrap items-center gap-2">
            <Text className="font-uiBold rounded bg-surface-high px-2 py-0.5 text-[11px] text-neutral-on-surface">{getTeamCategoryLabel(team.category)}</Text>
            <Text className="font-uiBold rounded bg-surface-high px-2 py-0.5 text-[11px] text-neutral-on-surface">{getTeamFormatLabel(team.preferred_format)}</Text>
            <Text className="font-ui text-xs text-neutral-on-surface-variant" style={{ fontVariant: ['tabular-nums'] }}>Rating {team.elo_rating}</Text>
          </View>

          <TouchableOpacity
            onPress={onSend}
            activeOpacity={0.9}
            disabled={submitting}
            className={`mt-4 min-h-[44px] flex-row items-center justify-center rounded-lg ${submitting ? 'bg-brand-primary/45' : 'bg-brand-primary'}`}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#003914" />
            ) : (
              <>
                <AppIcon family="material-community" name="send-outline" size={18} color="#003914" />
                <Text className="font-uiBold ml-2 text-sm text-[#003914]">Enviar solicitud</Text>
              </>
            )}
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}
