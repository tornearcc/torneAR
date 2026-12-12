import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { AppIcon } from '@/components/ui/AppIcon';
import { getCheckinLocation } from '@/lib/checkin-location';
import { tournamentCheckin } from '@/lib/tournaments-api';
import { checkinWindow } from '@/lib/tournament-helpers';
import { NO_MATCH_CONTROL, type TournamentMatchDetail } from '@/lib/schemas/tournament';
import { PrimaryButton } from './form';

interface Props {
  detail: TournamentMatchDetail;
  /** El partido ya tiene resultado oficial (o está anulado). */
  closed: boolean;
  onChanged: () => void;
  showError: (message: string) => void;
}

/**
 * Ficha del partido: lo que puede hacer el capitán en un torneo con control
 * (etapa 3): check-in del equipo y carga del resultado para validar.
 */
export function MatchControlPanel({ detail, closed, onChanged, showError }: Props) {
  const control = detail.control ?? NO_MATCH_CONTROL;
  const [busy, setBusy] = useState(false);
  // Hora de cuando se abrió la ficha (se refresca al volver a la pantalla).
  const [now] = useState(() => Date.now());
  if (closed) return null;

  const m = detail.match;
  const mySide = control.my_checkin_side;
  const ckWindow = checkinWindow(m.scheduled_at, new Date(now));
  const canLoad = control.result_mode === 'CAPITANES' && control.my_captain_side !== null;
  const started = !m.scheduled_at || new Date(m.scheduled_at).getTime() <= now;
  if (!control.checkin_required && !canLoad) return null;

  const doCheckin = async () => {
    if (!mySide) return;
    const team = detail.teams.find((t) => t.side === mySide);
    if (!team) return;
    setBusy(true);
    let lat: number | null = null;
    let lng: number | null = null;
    if (m.venue_id) {
      const loc = await getCheckinLocation();
      if (!loc.ok) {
        setBusy(false);
        return showError(loc.message);
      }
      lat = loc.coords.lat;
      lng = loc.coords.lng;
    }
    const r = await tournamentCheckin(m.id, team.team_id, lat, lng);
    setBusy(false);
    if (r.error !== null) return showError(r.error);
    onChanged();
  };

  return (
    <View className="gap-3">
      {control.checkin_required ? (
        <View className="gap-2 rounded-2xl bg-surface-container p-3">
          <Text className="font-uiBold text-[12px] uppercase tracking-wider text-neutral-on-surface-variant">Check-in</Text>
          {detail.teams.map((t) => {
            const done = control.checkins.includes(t.side as 'A' | 'B');
            return (
              <View key={t.team_id} className="min-h-[32px] flex-row items-center gap-2">
                <AppIcon name={done ? 'check-circle' : 'clock-outline'} size={18} color={done ? '#53E076' : '#869585'} />
                <Text className="flex-1 font-ui text-[14px] text-neutral-on-surface" numberOfLines={1}>{t.name}</Text>
                <Text className={`font-uiBold text-[12px] ${done ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`}>
                  {done ? 'Llegó' : 'Sin check-in'}
                </Text>
              </View>
            );
          })}
          {mySide && !control.checkins.includes(mySide) ? (
            ckWindow === 'ABIERTO' ? (
              <PrimaryButton icon="map-marker-check-outline" label="Hacer check-in" loading={busy} onPress={() => void doCheckin()} />
            ) : (
              <Text className="font-ui text-[12px] text-neutral-on-surface-variant">
                {ckWindow === 'ANTES'
                  ? 'El check-in se abre 1 hora antes del partido, desde la cancha.'
                  : ckWindow === 'CERRADO'
                    ? 'El check-in ya cerró.'
                    : 'El partido todavía no tiene horario.'}
              </Text>
            )
          ) : null}
        </View>
      ) : null}

      {canLoad ? (
        <View className="gap-2">
          {control.my_proposal ? (
            <View className="flex-row items-center gap-2 rounded-xl bg-info-secondary/10 px-3 py-2">
              <AppIcon name="clock-outline" size={16} color="#8CCDFF" />
              <Text className="flex-1 font-ui text-[12px] text-neutral-on-surface">
                Ya cargaste el resultado. Falta que lo cargue el rival o que lo valide el organizador.
              </Text>
            </View>
          ) : null}
          {started ? (
            <PrimaryButton
              variant={control.my_proposal ? 'outline' : 'solid'}
              icon="scoreboard-outline"
              label={control.my_proposal ? 'Cambiar mi carga' : 'Cargar resultado'}
              onPress={() => router.push(`/tournament/result/${m.id}` as never)}
            />
          ) : (
            <Text className="font-ui text-[12px] text-neutral-on-surface-variant">
              Cuando empiece el partido, vas a poder cargar el resultado desde acá.
            </Text>
          )}
        </View>
      ) : null}
    </View>
  );
}
