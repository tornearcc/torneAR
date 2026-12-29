import { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { TeamShield } from '@/components/ui/TeamShield';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import { completeTieOrder, tieTitle, type TableTie } from '@/lib/tournament-helpers';
import { setDivisionTiebreak } from '@/lib/tournaments-api';
import { PrimaryButton } from '../form';

interface Props {
  divisionId: string;
  tie: TableTie;
  onSaved: () => void | Promise<void>;
  showError: (message: string) => void;
}

/** Equipos iguales en todos los criterios: el organizador toca en orden quién va primero. */
export function TieBreakCard({ divisionId, tie, onSaved, showError }: Props) {
  const [editing, setEditing] = useState(!tie.resolved);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const ids = tie.teams.map((t) => t.team_id);
  const order = completeTieOrder(ids, picked);

  if (!editing) {
    return (
      <View className="flex-row items-center gap-3 rounded-lg border border-surface-variant p-3">
        <Text className="flex-1 font-ui text-[13px] text-neutral-on-surface">
          {`Empate ya definido: ${tie.teams.map((t, i) => `${tie.from + i}.º ${t.team_name}`).join(', ')}.`}
        </Text>
        <TouchableOpacity onPress={() => setEditing(true)} accessibilityRole="button" className="min-h-[44px] justify-center px-2">
          <Text className="font-uiBold text-[13px] text-brand-primary">Cambiar</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const save = async () => {
    if (!order) return;
    setBusy(true);
    const r = await setDivisionTiebreak(divisionId, order);
    if (r.error !== null) showError(r.error);
    await onSaved();
    setBusy(false);
    setPicked([]);
    if (r.error === null) setEditing(false);
  };

  return (
    <View className="gap-3 rounded-lg border border-warning-tertiary/40 bg-surface-container p-4">
      <View className="flex-row items-start gap-2">
        <AppIcon name="alert-outline" size={18} color="#FABD32" />
        <View className="flex-1 gap-1">
          <Text className="font-uiBold text-[14px] text-neutral-on-surface">{tieTitle(tie)}</Text>
          <Text className="font-ui text-[13px] text-neutral-on-surface-variant">
            Son iguales en todos los criterios de desempate. Tocalos en el orden en que quedan, por ejemplo después de un sorteo.
          </Text>
        </View>
      </View>
      <View>
        {tie.teams.map((t) => {
          const at = order ? order.indexOf(t.team_id) : picked.indexOf(t.team_id);
          return (
            <TouchableOpacity
              key={t.team_id}
              disabled={busy}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={at >= 0 ? `${t.team_name}, queda ${tie.from + at}.º` : `${t.team_name}, sin puesto`}
              onPress={() => setPicked(picked.includes(t.team_id) ? picked.filter((x) => x !== t.team_id) : [...(order ? [] : picked), t.team_id])}
              className="min-h-[52px] flex-row items-center gap-3 border-t border-surface-variant py-2"
            >
              <Text className={`w-8 text-center font-uiBold text-[15px] ${at >= 0 ? 'text-brand-primary' : 'text-neutral-outline'}`}>
                {at >= 0 ? `${tie.from + at}.º` : '–'}
              </Text>
              <TeamShield shieldUrl={resolveShieldUrl(t.shield_url)} size={28} name={t.team_name} />
              <Text className="flex-1 font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={2}>{t.team_name}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <PrimaryButton label="Guardar el orden" disabled={!order} loading={busy} onPress={() => void save()} />
      {tie.resolved ? <PrimaryButton variant="outline" label="Dejarlo como está" onPress={() => setEditing(false)} /> : null}
    </View>
  );
}
