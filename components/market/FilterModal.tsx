import React, { useState } from 'react';
import {
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { SafeAreaBottomSheet } from '@/components/ui/SafeAreaBottomSheet';
import { HeroButton } from '@/components/ui/HeroButton';
import { ZoneSelectSheet, ZoneSelectTrigger } from '@/components/ui/ZoneSelect';
import { RivalFilterFields } from '@/components/rival/RivalFilterFields';
import type { RivalFilters } from '@/lib/rival-compat';
import { MarketSortBy, TabType } from './types';

const DAYS_OF_WEEK = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
];

interface FilterModalProps {
  visible: boolean;
  activeTab: TabType;
  zone: string | null;
  selectedDays: string[];
  sortBy: MarketSortBy;
  /** Solo se muestran en Rival, donde el orden se elige en la pantalla. */
  rivalFilters: RivalFilters;
  onApply: (zone: string | null, days: string[], sortBy: MarketSortBy, rivalFilters: RivalFilters) => void;
  onClose: () => void;
}

export function FilterModal({
  visible,
  activeTab,
  zone,
  selectedDays,
  sortBy,
  rivalFilters,
  onApply,
  onClose,
}: FilterModalProps) {
  const [localZone, setLocalZone] = useState<string | null>(zone);
  const [localDays, setLocalDays] = useState<string[]>(selectedDays);
  const [localSortBy, setLocalSortBy] = useState<MarketSortBy>(sortBy);
  const [localRival, setLocalRival] = useState<RivalFilters>(rivalFilters);
  const [zonePickerOpen, setZonePickerOpen] = useState(false);

  // El estado local se re-inicializa desde las props en el flanco de apertura,
  // ajustándolo durante el render en vez de copiarlo con un efecto: así el
  // sheet nunca llega a pintar un frame con los filtros de la apertura
  // anterior. `wasVisible` es lo que detecta ese flanco.
  //
  // De paso desaparece un problema del efecto: tenía `selectedDays` en deps y
  // esa prop es un array, así que si el padre lo recreaba en un render
  // cualquiera, la selección en curso se pisaba con la del padre en medio de
  // la edición.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setLocalZone(zone);
      setLocalDays(selectedDays);
      setLocalSortBy(sortBy);
      setLocalRival(rivalFilters);
    }
  }

  function toggleDay(day: string) {
    setLocalDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  }

  function handleApply() {
    onApply(localZone, localDays, localSortBy, localRival);
    onClose();
  }

  return (
    <SafeAreaBottomSheet
      visible={visible}
      onClose={onClose}
      maxHeight="85%"
      /* Adentro del <Modal>, no como hermano del sheet en la pantalla: dos
         ventanas nativas anidadas se pelean el back y el teclado en Android. */
      overlay={
        <ZoneSelectSheet
          inline
          visible={zonePickerOpen}
          onClose={() => setZonePickerOpen(false)}
          selectedValue={localZone}
          onSelect={(selected) => setLocalZone(selected.value)}
          title="Filtrar por zona"
          clearLabel="Cualquier zona"
          onClear={() => setLocalZone(null)}
          onBeforePlaceRequest={onClose}
        />
      }
    >
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 py-4">
        <Text className="font-displayBlack text-xl uppercase text-neutral-on-surface">
          Filtros
        </Text>
        <TouchableOpacity
          onPress={onClose}
          activeOpacity={0.7}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          className="p-1"
        >
          <AppIcon family="material-icons" name="close" size={20} color="#F2F2F2" />
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24 }}
      >
        {/* Zone Section
            Antes: un chip por zona. Con 245 zonas activas eran 245 vistas
            montadas de una dentro del ScrollView del sheet, y el filtro más
            usado quedaba a varias pantallas de scroll de distancia. */}
        <View className="px-5 mb-5">
          <ZoneSelectTrigger
            label="Zona"
            value={localZone}
            placeholder="Cualquiera"
            onPress={() => setZonePickerOpen(true)}
          />
        </View>

        {/* Day Section — publicaciones de equipo y Buscan rival */}
        {activeTab !== 'PLAYERS_LOOKING' && activeTab !== 'TOURNAMENTS' && (
          <View className="px-5 mb-5">
            <Text className="font-uiBold mb-2 text-sm text-neutral-on-surface">
              Día del partido
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {DAYS_OF_WEEK.map((day) => {
                const isSelected = localDays.includes(day);
                return (
                  <TouchableOpacity
                    key={day}
                    activeOpacity={0.7}
                    onPress={() => toggleDay(day)}
                    className={`min-h-[40px] justify-center rounded-lg border px-3.5 ${
                      isSelected
                        ? 'border-brand-primary bg-brand-primary/15'
                        : 'border-transparent bg-surface-high'
                    }`}
                  >
                    <Text
                      className={`font-uiBold text-[13px] ${
                        isSelected ? 'text-brand-primary' : 'text-neutral-on-surface-variant'
                      }`}
                    >
                      {day}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {activeTab === 'RIVALS_LOOKING' && <RivalFilterFields value={localRival} onChange={setLocalRival} />}

        {/* Sort Section — los torneos se filtran solo por zona y en Rival el orden se elige afuera */}
        {activeTab !== 'TOURNAMENTS' && activeTab !== 'RIVALS_LOOKING' && (
        <View className="px-5 mb-5">
          <Text className="font-uiBold mb-2 text-sm text-neutral-on-surface">
            Ordenar por
          </Text>
          <View className="gap-2.5">
            {/* Recent option */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => setLocalSortBy('recent')}
              className={`min-h-[48px] flex-row items-center rounded-lg border px-4 ${
                localSortBy === 'recent'
                  ? 'border-brand-primary bg-brand-primary/10'
                  : 'border-surface-variant'
              }`}
            >
              {/* Radio circle */}
              <View
                className={`w-5 h-5 rounded-full border-2 items-center justify-center mr-3 ${
                  localSortBy === 'recent' ? 'border-brand-primary' : 'border-neutral-on-surface-variant'
                }`}
              >
                {localSortBy === 'recent' && (
                  <View className="w-2.5 h-2.5 rounded-full bg-brand-primary" />
                )}
              </View>
              <Text className="font-ui flex-1 text-sm text-neutral-on-surface">
                Más reciente
              </Text>
            </TouchableOpacity>

            {/* Nearest option */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => setLocalSortBy('nearest')}
              className={`min-h-[48px] flex-row items-center rounded-lg border px-4 ${
                localSortBy === 'nearest'
                  ? 'border-brand-primary bg-brand-primary/10'
                  : 'border-surface-variant'
              }`}
            >
              <View
                className={`w-5 h-5 rounded-full border-2 items-center justify-center mr-3 ${
                  localSortBy === 'nearest' ? 'border-brand-primary' : 'border-neutral-on-surface-variant'
                }`}
              >
                {localSortBy === 'nearest' && (
                  <View className="w-2.5 h-2.5 rounded-full bg-brand-primary" />
                )}
              </View>
              <Text className="font-ui flex-1 text-sm text-neutral-on-surface">
                Partido más cercano
              </Text>
            </TouchableOpacity>
          </View>
        </View>
        )}

        {/* Apply Button */}
        <View className="px-5">
          <HeroButton label="Aplicar filtros" onPress={handleApply} />
        </View>
      </ScrollView>
    </SafeAreaBottomSheet>
  );
}
