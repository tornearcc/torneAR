import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { EmptyState } from '@/components/ui/EmptyState';
import { TeamJoinRequestRow } from './types';
import { positionLabel, firstLetterUpper } from '@/lib/team-helpers';
import { Avatar } from '@/components/ui/Avatar';
import { resolveAvatarUrl } from '@/lib/supabase-storage';

interface TeamManagePendingRequestsProps {
  requests: TeamJoinRequestRow[];
  processingRequestId: string | null;
  onApprove: (request: TeamJoinRequestRow) => void;
  onReject: (request: TeamJoinRequestRow) => void;
}

export function TeamManagePendingRequests({
  requests,
  processingRequestId,
  onApprove,
  onReject,
}: TeamManagePendingRequestsProps) {
  if (requests.length === 0) {
    return (
      <View className="mt-6">
        <View className="flex-row items-center justify-between border-b border-surface-variant pb-2.5">
          <Text className="font-displayBlack text-lg uppercase text-neutral-on-surface">Solicitudes pendientes</Text>
          <Text className="font-uiBold text-sm text-neutral-on-surface-variant" style={{ fontVariant: ['tabular-nums'] }}>0</Text>
        </View>
        <EmptyState
          compact
          icon="account-clock-outline"
          title="Sin solicitudes"
          description="Cuando alguien pida sumarse con el código de invitación, la solicitud aparece acá para que la apruebes o la rechaces."
        />
      </View>
    );
  }

  return (
    <View className="mt-6">
      <View className="flex-row items-center justify-between border-b border-surface-variant pb-2.5">
        <Text className="font-displayBlack text-lg uppercase text-neutral-on-surface">Solicitudes pendientes</Text>
        <Text className="font-uiBold text-sm text-neutral-on-surface-variant" style={{ fontVariant: ['tabular-nums'] }}>{requests.length}</Text>
      </View>

      <View>
          {requests.map((request) => (
            <RequestCard
              key={request.id}
              request={request}
              processing={processingRequestId === request.id}
              onApprove={() => onApprove(request)}
              onReject={() => onReject(request)}
            />
          ))}
        </View>
    </View>
  );
}

function RequestCard({
  request,
  processing,
  onApprove,
  onReject,
}: {
  request: TeamJoinRequestRow;
  processing: boolean;
  onApprove: () => void;
  onReject: () => void;
}) {
  return (
    <View className="border-b border-surface-variant py-3.5">
      <View className="flex-row items-center gap-3">
        <Avatar
          uri={resolveAvatarUrl(request.profiles?.avatar_url)}
          size={40}
          profileId={request.profile_id}
          name={request.profiles?.full_name ?? request.profiles?.username ?? undefined}
          backgroundClassName="bg-surface-variant"
          expandable
        />
        <View className="flex-1">
          <Text className="font-uiBold text-sm text-neutral-on-surface">
            {request.profiles?.full_name ?? request.profiles?.username ?? 'Jugador'}
          </Text>
          <Text className="font-ui text-xs text-neutral-on-surface-variant">
            @{request.profiles?.username ?? 'sin_usuario'}
          </Text>
        </View>
        <Text className="font-uiBold rounded bg-surface-high px-2 py-0.5 text-[11px] text-neutral-on-surface-variant">
          {firstLetterUpper(positionLabel(request.profiles?.preferred_position ?? 'CUALQUIERA'))}
        </Text>
      </View>

      <View className="mt-3 flex-row gap-2.5">
        {processing ? (
          <View className="min-h-[42px] w-full flex-row items-center justify-center rounded-lg bg-surface-high">
            <ActivityIndicator size="small" color="#A0AEA3" />
            <Text className="font-uiBold ml-2 text-[11px] text-neutral-on-surface-variant">
              Procesando...
            </Text>
          </View>
        ) : (
          <>
            <TouchableOpacity
              onPress={onReject}
              activeOpacity={0.9}
              className="min-h-[42px] flex-1 flex-row items-center justify-center rounded-lg border border-surface-variant"
            >
              <AppIcon family="material-community" name="close" size={16} color="#A0AEA3" />
              <Text className="font-uiBold ml-1.5 text-sm text-neutral-on-surface">
                Rechazar
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={onApprove}
              activeOpacity={0.9}
              className="min-h-[42px] flex-1 flex-row items-center justify-center rounded-lg bg-brand-primary"
            >
              <AppIcon family="material-community" name="check" size={16} color="#003914" />
              <Text className="font-uiBold ml-1.5 text-sm text-[#003914]">
                Aprobar
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  );
}
