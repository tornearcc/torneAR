import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import type { RivalFilters } from '@/lib/rival-compat';
import { shortFormat, TIME_SLOTS, type TeamFormat, type TimeSlot } from '@/lib/rival-posts-utils';

const FORMATS: TeamFormat[] = ['FUTBOL_5', 'FUTBOL_6', 'FUTBOL_7', 'FUTBOL_8', 'FUTBOL_9', 'FUTBOL_11'];
const MATCH_TYPES = [
  { value: 'AMISTOSO', label: 'Amistoso' },
  { value: 'RANKING', label: 'Ranking' },
] as const;

interface Props {
  value: RivalFilters;
  onChange: (value: RivalFilters) => void;
}

/** Filtros propios de Buscar › Rival, adentro del sheet de filtros de Buscar. */
export function RivalFilterFields({ value, onChange }: Props) {
  const set = (patch: Partial<RivalFilters>) => onChange({ ...value, ...patch });
  const toggleSlot = (slot: TimeSlot) =>
    set({ slots: value.slots.includes(slot) ? value.slots.filter((s) => s !== slot) : [...value.slots, slot] });

  return (
    <>
      <Group title="Modalidad">
        {FORMATS.map((f) => (
          <Pill key={f} label={shortFormat(f)} selected={value.format === f} onPress={() => set({ format: value.format === f ? null : f })} />
        ))}
      </Group>
      <Group title="Horario">
        {TIME_SLOTS.map((s) => (
          <Pill key={s.value} label={s.label} selected={value.slots.includes(s.value)} onPress={() => toggleSlot(s.value)} />
        ))}
      </Group>
      <Group title="Tipo de partido">
        {MATCH_TYPES.map((t) => (
          <Pill
            key={t.value}
            label={t.label}
            selected={value.matchType === t.value}
            onPress={() => set({ matchType: value.matchType === t.value ? null : t.value })}
          />
        ))}
      </Group>
      <Group title="Además">
        <Pill label="Con cancha" selected={value.withVenue} onPress={() => set({ withVenue: !value.withVenue })} />
        <Pill label="Nivel parecido" selected={value.similarLevel} onPress={() => set({ similarLevel: !value.similarLevel })} />
      </Group>
    </>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="mb-6 px-5">
      <Text className="mb-3 text-sm font-medium uppercase tracking-wider text-neutral-on-surface-variant">{title}</Text>
      <View className="flex-row flex-wrap gap-2">{children}</View>
    </View>
  );
}

function Pill({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={`rounded-full border px-4 py-2 ${selected ? 'border-brand-primary bg-brand-primary' : 'border-surface-high bg-surface-high'}`}
    >
      <Text className={`text-sm font-medium ${selected ? 'text-black' : 'text-neutral-on-surface'}`}>{label}</Text>
    </TouchableOpacity>
  );
}
