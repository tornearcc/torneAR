import React from 'react';
import { View, Text } from 'react-native';
import { TeamJoinRequestRow } from './types';
import { requestStatusChip } from '@/lib/team-helpers';

interface TeamManageHistoryRequestsProps {
  requests: TeamJoinRequestRow[];
  /**
   * Profile ids que YA son del plantel. Una solicitud ACEPTADA no significa que
   * el jugador entró: el alta la confirma él desde "Mis solicitudes". Sin este
   * dato, el capitán ve "Aceptada" y da por hecho que ya está adentro.
   */
  memberProfileIds?: Set<string>;
}

export function TeamManageHistoryRequests({ requests, memberProfileIds }: TeamManageHistoryRequestsProps) {
  if (requests.length === 0) {
    return (
      <View className="border-b border-surface-variant pt-4">
        <View className="mb-2 flex-row items-center justify-between">
          <Text className="font-uiBold text-sm text-neutral-on-surface">Historial de solicitudes</Text>
          <Text className="font-ui text-xs text-neutral-on-surface-variant" style={{ fontVariant: ['tabular-nums'] }}>0</Text>
        </View>
        <Text className="font-ui pb-4 text-sm text-neutral-on-surface-variant">Todavía no hay historial.</Text>
      </View>
    );
  }

  return (
    <View className="border-b border-surface-variant pt-4">
      <View className="mb-2 flex-row items-center justify-between">
        <Text className="font-uiBold text-sm text-neutral-on-surface">Historial de solicitudes</Text>
        <Text className="font-ui text-xs text-neutral-on-surface-variant" style={{ fontVariant: ['tabular-nums'] }}>{requests.length}</Text>
      </View>

      <View>
          {requests.map((request) => (
            <HistoryCard
              key={request.id}
              request={request}
              isMember={memberProfileIds?.has(request.profile_id) ?? true}
            />
          ))}
        </View>
    </View>
  );
}

function HistoryCard({
  request,
  isMember,
}: {
  request: TeamJoinRequestRow;
  isMember: boolean;
}) {
  // Aceptada pero todavía sin entrar: falta que el jugador confirme el traspaso.
  const esperandoConfirmacion = request.status === 'ACEPTADA' && !isMember;

  const chip = esperandoConfirmacion
    ? { label: 'Esperando al jugador', className: 'bg-warning-tertiary/15 text-warning-tertiary' }
    : requestStatusChip(request.status);

  return (
    <View className="border-t border-surface-variant py-3">
      <Text className="font-uiBold text-sm text-neutral-on-surface">
        {request.profiles?.full_name ?? request.profiles?.username ?? 'Jugador'}
      </Text>
      <Text className="font-ui mt-1 text-xs text-neutral-on-surface-variant">
        @{request.profiles?.username ?? 'sin_usuario'}
      </Text>
      <View className="mt-2 flex-row items-center justify-between">
        <Text className="font-ui text-[11px] text-neutral-on-surface-variant">
          {new Date(request.created_at).toLocaleDateString('es-AR')}
        </Text>
        <Text className={`font-uiBold rounded px-2 py-0.5 text-[11px] ${chip.className}`}>
          {chip.label}
        </Text>
      </View>

      {esperandoConfirmacion && (
        <Text className="font-ui mt-2 text-[11px] leading-4 text-neutral-on-surface-variant">
          Ya lo aprobaste. Entra al plantel cuando confirme el traspaso desde su app.
        </Text>
      )}
    </View>
  );
}
