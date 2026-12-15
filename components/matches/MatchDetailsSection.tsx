import { View, Text } from 'react-native';
import type { MatchDetailViewData } from '@/components/matches/types';
import { InfoRow } from '@/components/ui/InfoRow';

interface Props {
  match: MatchDetailViewData;
}

// `minWidth: 0` + `ellipsizeMode`: el tile "Lugar" recibe "{complejo} — {dirección}"
// concatenado en media pantalla. Sin poder encoger, `numberOfLines` no trunca y
// el texto se sale del recuadro.
function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('es-AR', { weekday: 'short', day: '2-digit', month: 'short' });
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
}

function formatFormat(fmt: string): string {
  return fmt.replace('FUTBOL_', 'F').replace('_', ' ');
}

export function MatchDetailsSection({ match }: Props) {
  return (
    <View className="mt-3">
      <Text className="font-uiBold mb-1 text-base text-neutral-on-surface">Detalles</Text>
      <InfoRow label="Fecha" value={match.scheduledAt ? formatDate(match.scheduledAt) : '—'} />
      <InfoRow label="Hora" value={match.scheduledAt ? formatTime(match.scheduledAt) : '—'} />
      <InfoRow label="Lugar" value={match.venueName ?? match.location ?? 'Sin definir'} />
      <InfoRow
        label="Formato"
        value={match.format ? `${formatFormat(match.format)} · ${match.durationMinutes ?? '?'} min` : '—'}
      />
      {match.signalAmount !== null && <InfoRow label="Seña" value={`$${match.signalAmount}`} />}
      {match.totalCost !== null && <InfoRow label="Costo total" value={`$${match.totalCost}`} />}
    </View>
  );
}
