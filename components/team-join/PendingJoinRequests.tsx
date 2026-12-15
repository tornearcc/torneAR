import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';

import { TeamShield } from '@/components/ui/TeamShield';
import { formatPublishedAgo } from '@/lib/rival-posts-utils';
import type { MyPendingJoinRequest } from '@/lib/team-join-data';

interface Props {
  requests: MyPendingJoinRequest[];
  onCancel: (request: MyPendingJoinRequest) => void;
}

/** «Tus pedidos»: a qué equipos ya les pediste entrar y siguen sin responder (P3-52). */
export function PendingJoinRequests({ requests, onCancel }: Props) {
  if (requests.length === 0) return null;

  return (
    <View className="mt-6">
      <Text className="font-displayBlack mb-1 text-lg uppercase text-neutral-on-surface">
        {requests.length === 1 ? 'Tu pedido enviado' : 'Tus pedidos enviados'}
      </Text>
      {requests.map((request) => (
        <View key={request.id} className="min-h-[64px] flex-row items-center gap-3 border-b border-surface-variant py-3">
          <TeamShield shieldUrl={request.team.shieldUrl} size={40} name={request.team.name} />
          <View className="flex-1">
            <Text className="font-uiBold text-[15px] text-neutral-on-surface" numberOfLines={2}>{request.team.name}</Text>
            <Text className="font-ui mt-0.5 text-[13px] text-neutral-on-surface-variant">
              {`Enviado ${formatPublishedAgo(request.createdAt)} · falta que responda el capitán`}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => onCancel(request)}
            activeOpacity={0.85}
            accessibilityLabel={`Cancelar pedido a ${request.team.name}`}
            className="min-h-[44px] justify-center pl-2"
          >
            <Text className="font-uiBold text-sm text-danger-error">Cancelar</Text>
          </TouchableOpacity>
        </View>
      ))}
    </View>
  );
}
