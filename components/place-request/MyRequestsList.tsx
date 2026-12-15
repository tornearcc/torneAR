import React from 'react';
import { Text, View } from 'react-native';

import type { MyVenueRequest } from '@/lib/venue-requests-api';

function statusText(request: MyVenueRequest): { label: string; tone: string } {
  switch (request.status) {
    case 'APROBADO':
      return request.kind === 'CIUDAD'
        ? { label: `Ya está${request.zoneName ? ` como ${request.zoneName}` : ''}`, tone: 'text-brand-primary' }
        : { label: `Sumada como ${request.venueName ?? request.name}`, tone: 'text-brand-primary' };
    case 'YA_EXISTIA':
      return { label: `Ya estaba como ${request.venueName ?? request.name}`, tone: 'text-info-secondary' };
    case 'RECHAZADO':
      return {
        label: `No se pudo${request.rejectReason ? `: ${request.rejectReason}` : ''}`,
        tone: 'text-danger-error',
      };
    default:
      return { label: 'Pendiente de revisión', tone: 'text-warning-tertiary' };
  }
}

export function MyRequestsList({ requests }: { requests: MyVenueRequest[] }) {
  if (requests.length === 0) return null;

  return (
    <View>
      <Text className="mb-1 font-displayBlack text-lg uppercase text-neutral-on-surface">Mis pedidos</Text>
      <View>
        {requests.map((request) => {
          const status = statusText(request);
          return (
            <View key={request.id} className="border-b border-surface-variant py-3">
              <Text className="font-uiBold text-sm text-neutral-on-surface">
                {request.kind === 'CIUDAD' ? 'Ciudad' : 'Cancha'}: {request.name}
              </Text>
              <Text className={`mt-0.5 font-ui text-xs ${status.tone}`}>{status.label}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}
