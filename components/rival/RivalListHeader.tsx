import React from 'react';
import { View, Text, TextInput, TouchableOpacity } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import type { RivalPost } from '@/lib/rival-posts-api';
import type { RivalSortMode } from '@/lib/rival-compat';
import { formatExpiresIn } from '@/lib/rival-posts-utils';

interface Props {
  own: RivalPost | null;
  mode: RivalSortMode;
  onModeChange: (mode: RivalSortMode) => void;
  query: string;
  onQueryChange: (query: string) => void;
  hasFilters: boolean;
  onOpenFilters: () => void;
  onPublish: () => void;
  onEditOwn: () => void;
  /** Búsqueda entre todos los equipos, también los que no publicaron. */
  onSearchAll: () => void;
}

const MODES: { value: RivalSortMode; label: string; icon: string }[] = [
  { value: 'COMPAT', label: 'Compatibilidad', icon: 'handshake-outline' },
  { value: 'DISTANCE', label: 'Distancia', icon: 'map-marker-distance' },
  { value: 'NAME', label: 'Nombre', icon: 'magnify' },
];

const LIST_TITLE: Record<RivalSortMode, string> = {
  COMPAT: 'Recomendados para vos',
  DISTANCE: 'Rivales cerca tuyo',
  NAME: 'Resultados de búsqueda',
};

function ownDetail(own: RivalPost): string {
  const alerted = own.alertedCount > 0 ? ` · avisamos a ${own.alertedCount} ${own.alertedCount === 1 ? 'equipo' : 'equipos'}` : '';
  return `${own.teamName} · ${formatExpiresIn(own.expiresAt)}${alerted}`;
}

/** Arriba de la lista de Buscar › Rival (rediseño de Juani, 14/12). */
export function RivalListHeader({
  own, mode, onModeChange, query, onQueryChange, hasFilters, onOpenFilters, onPublish, onEditOwn, onSearchAll,
}: Props) {
  return (
    <View>
      {/* Una fila chica, no un bloque: lo importante son los equipos. */}
      <TouchableOpacity
        onPress={own ? onEditOwn : onPublish}
        activeOpacity={0.85}
        accessibilityRole="button"
        className="flex-row items-center gap-3 border-b border-surface-variant py-3"
      >
        <View className={`h-10 w-10 items-center justify-center rounded-full ${own ? 'bg-brand-primary/15' : 'bg-brand-primary'}`}>
          <AppIcon name={own ? 'pencil-outline' : 'plus'} size={own ? 20 : 24} color={own ? '#50D675' : '#0E0E0E'} />
        </View>
        <View className="flex-1">
          <Text className="font-uiBold text-sm text-neutral-on-surface">
            {own ? 'Tu publicación está visible' : 'Publicá que buscan rival'}
          </Text>
          <Text className="font-ui mt-0.5 text-xs text-neutral-on-surface-variant">
            {own ? ownDetail(own) : 'Avisales a los equipos de tu zona'}
          </Text>
        </View>
        <AppIcon name="chevron-right" size={20} color="#A0AEA3" />
      </TouchableOpacity>

      <Text className="font-displayBlack mt-4 text-center text-[22px] uppercase text-neutral-on-surface">
        Encontrá tu próximo rival
      </Text>
      <Text className="font-ui mt-0.5 text-center text-xs text-neutral-on-surface-variant">
        No busques cualquier rival. Encontrá el rival ideal.
      </Text>

      <View className="mt-3 flex-row gap-2">
        {MODES.map((m) => (
          <OptionButton key={m.value} icon={m.icon} label={m.label} active={mode === m.value} onPress={() => onModeChange(m.value)} />
        ))}
        <OptionButton icon="tune" label="Filtros" active={hasFilters} onPress={onOpenFilters} />
      </View>

      {mode === 'NAME' ? (
        <View className="mt-3">
          <View className="min-h-[44px] flex-row items-center gap-2 rounded-lg bg-surface-high px-3">
            <AppIcon name="magnify" size={20} color="#A0AEA3" />
            <TextInput
              value={query}
              onChangeText={onQueryChange}
              placeholder="Nombre del equipo"
              placeholderTextColor="#A0AEA3"
              autoCorrect={false}
              returnKeyType="search"
              accessibilityLabel="Nombre del equipo"
              className="font-ui flex-1 py-2.5 text-sm text-neutral-on-surface"
            />
          </View>
          <TouchableOpacity onPress={onSearchAll} activeOpacity={0.7} accessibilityRole="button" className="py-3">
            <Text className="font-ui text-[13px] text-brand-primary">Buscar también entre los que no publicaron ›</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <Text className={`font-uiBold text-base text-neutral-on-surface ${mode === 'NAME' ? 'mt-1' : 'mt-5'}`}>{LIST_TITLE[mode]}</Text>
      {mode === 'COMPAT' && !own ? (
        <Text className="font-ui mt-0.5 text-xs text-neutral-on-surface-variant">
          Por ahora van por cercanía. Publicá que buscan rival y te mostramos qué tan compatibles son.
        </Text>
      ) : null}
    </View>
  );
}

function OptionButton({ icon, label, active, onPress }: { icon: string; label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      className={`min-h-[58px] flex-1 items-center justify-center gap-1 rounded-lg border px-0.5 py-2 ${
        active ? 'border-brand-primary bg-brand-primary/10' : 'border-surface-high bg-surface-high'
      }`}
    >
      <AppIcon name={icon} size={20} color={active ? '#50D675' : '#A0AEA3'} />
      {/* «Compatibilidad» en un cuarto de 320: letra fija y chica, no agranda. */}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={1}
        className={`font-uiBold text-[10px] ${active ? 'text-brand-primary' : 'text-neutral-on-surface'}`}
        style={{ letterSpacing: -0.4 }}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}
