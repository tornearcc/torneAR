import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import type { TabType } from './types';

interface MarketTabsProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  /** Torneos (P3-20): solo para las cuentas con la función habilitada. */
  showTournaments?: boolean;
}

const TABS: { value: TabType; label: string }[] = [
  // Rediseño, etapa 3 (spec §6-7): qué buscás vos. Rival · Jugadores · Equipo.
  { value: 'RIVALS_LOOKING', label: 'Rival' },
  { value: 'PLAYERS_LOOKING', label: 'Jugadores' },
  { value: 'TEAMS_LOOKING', label: 'Equipo' },
];

/** Texto suelto sobre el fondo; la activa en verde con una rayita (rediseño de Juani, 14/12). */
export function MarketTabs({ activeTab, onTabChange, showTournaments = false }: MarketTabsProps) {
  const tabs = showTournaments ? [...TABS, { value: 'TOURNAMENTS' as TabType, label: 'Torneos' }] : TABS;
  return (
    <View className="flex-row border-b border-surface-variant">
      {tabs.map((tab) => {
        const active = activeTab === tab.value;
        return (
          <TouchableOpacity
            key={tab.value}
            className={`min-h-[44px] flex-1 items-center justify-center border-b-2 px-1 ${active ? 'border-brand-primary' : 'border-transparent'}`}
            onPress={() => onTabChange(tab.value)}
            activeOpacity={0.8}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            <Text
              className={`text-sm ${active ? 'font-uiBold text-brand-primary' : 'font-ui text-neutral-on-surface-variant'}`}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
