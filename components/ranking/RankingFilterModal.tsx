import { useState } from 'react';
import { Text, TouchableOpacity, View, ScrollView } from 'react-native';
import { SafeAreaBottomSheet } from '@/components/ui/SafeAreaBottomSheet';
import { ZoneSelectSheet, ZoneSelectTrigger } from '@/components/ui/ZoneSelect';
import type { RankingFiltersState } from './types';

const CATEGORIES = ['HOMBRES', 'MUJERES', 'MIXTO'] as const;
const FORMATS = ['FUTBOL_5', 'FUTBOL_6', 'FUTBOL_7', 'FUTBOL_8', 'FUTBOL_9', 'FUTBOL_11'] as const;
const FORMAT_LABELS: Record<string, string> = { FUTBOL_5: 'F5', FUTBOL_6: 'F6', FUTBOL_7: 'F7', FUTBOL_8: 'F8', FUTBOL_9: 'F9', FUTBOL_11: 'F11' };

interface Props {
    visible: boolean;
    onClose: () => void;
    filters: RankingFiltersState;
    onApply: (filters: RankingFiltersState) => void;
}

export function RankingFilterModal({ visible, onClose, filters, onApply }: Props) {
    const [localFilters, setLocalFilters] = useState<RankingFiltersState>(filters);
    const [zonePickerOpen, setZonePickerOpen] = useState(false);

    // El estado local se re-inicializa desde las props en el flanco de apertura,
    // ajustándolo durante el render en vez de copiarlo con un efecto: así el
    // sheet nunca llega a pintar un frame con los filtros de la apertura
    // anterior. `wasVisible` es lo que detecta ese flanco.
    const [wasVisible, setWasVisible] = useState(visible);
    if (visible !== wasVisible) {
        setWasVisible(visible);
        if (visible) setLocalFilters(filters);
    }

    const updateFilter = <K extends keyof RankingFiltersState>(key: K, value: RankingFiltersState[K] | null) => {
        setLocalFilters(prev => ({ ...prev, [key]: prev[key] === value ? null : value }));
    };

    return (
        <SafeAreaBottomSheet
            visible={visible}
            onClose={onClose}
            dismissOnBackdropPress
            surfaceClassName="bg-surface-container"
            /* Hermano del sheet DENTRO del <Modal>: anidar dos Modal nativos
               rompe el back y el teclado en Android. */
            overlay={
                <ZoneSelectSheet
                    inline
                    visible={zonePickerOpen}
                    onClose={() => setZonePickerOpen(false)}
                    selectedValue={localFilters.zone}
                    onSelect={(zone) => setLocalFilters(prev => ({ ...prev, zone: zone.value }))}
                    title="Filtrar por zona"
                    clearLabel="Global (todas)"
                    onClear={() => setLocalFilters(prev => ({ ...prev, zone: null }))}
                    onBeforePlaceRequest={onClose}
                />
            }
        >
            <View className="px-5 pt-3" style={{ flexShrink: 1 }}>
                <View className="mx-auto mb-4 h-1 w-9 rounded-full bg-surface-high" />
                <Text className="mb-4 font-displayBlack text-xl uppercase text-neutral-on-surface">Filtros</Text>

                <ScrollView showsVerticalScrollIndicator={false}>
                    {/* Zona — un chip por zona era una grilla de 245 vistas
                        montadas de golpe, y empujaba Formato y Categoría fuera
                        de la pantalla. */}
                    <View className="mb-5">
                        <ZoneSelectTrigger
                            label="Zona"
                            value={localFilters.zone}
                            placeholder="Global"
                            onPress={() => setZonePickerOpen(true)}
                        />
                    </View>

                    {/* Formato */}
                    <Text className="mb-2 font-uiBold text-sm text-neutral-on-surface">Formato</Text>
                    <View className="mb-5 flex-row flex-wrap gap-2">
                        {FORMATS.map(fmt => (
                            <TouchableOpacity key={fmt} onPress={() => updateFilter('format', fmt)} className={`min-h-[40px] justify-center rounded-lg border px-3.5 ${localFilters.format === fmt ? 'border-brand-primary bg-brand-primary/15' : 'border-transparent bg-surface-high'}`}>
                                <Text className={`font-uiBold text-[13px] ${localFilters.format === fmt ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`}>{FORMAT_LABELS[fmt]}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>

                    {/* Categoría */}
                    <Text className="mb-2 font-uiBold text-sm text-neutral-on-surface">Categoría</Text>
                    <View className="mb-5 flex-row flex-wrap gap-2">
                        {CATEGORIES.map(cat => (
                            <TouchableOpacity key={cat} onPress={() => updateFilter('category', cat)} className={`min-h-[40px] justify-center rounded-lg border px-3.5 ${localFilters.category === cat ? 'border-brand-primary bg-brand-primary/15' : 'border-transparent bg-surface-high'}`}>
                                <Text className={`font-uiBold text-[13px] capitalize ${localFilters.category === cat ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`}>{cat.toLowerCase()}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>

                    {/* Rivales Ideales toggle */}
                    <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => setLocalFilters(prev => ({ ...prev, rivalesIdeales: !prev.rivalesIdeales }))}
                        className="mb-5 flex-row items-center justify-between border-y border-surface-variant py-3"
                    >
                        <View className="flex-1 pr-4">
                            <Text className="font-uiBold text-sm text-neutral-on-surface">Rivales ideales</Text>
                            <Text className="mt-0.5 font-ui text-xs text-neutral-on-surface-variant">Solo equipos con rating ±200 del tuyo</Text>
                        </View>
                        <View className={`h-6 w-[42px] rounded-full ${localFilters.rivalesIdeales ? 'bg-warning-tertiary' : 'bg-surface-high'}`}>
                            <View className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white shadow transition-all ${localFilters.rivalesIdeales ? 'right-[3px]' : 'left-[3px]'}`} />
                        </View>
                    </TouchableOpacity>

                    <TouchableOpacity activeOpacity={0.8} onPress={() => { onApply(localFilters); onClose(); }} className="mb-1 min-h-[44px] items-center justify-center rounded-lg bg-brand-primary px-4 py-2.5">
                        <Text className="font-uiBold text-sm text-[#003914]">Aplicar filtros</Text>
                    </TouchableOpacity>

                    <TouchableOpacity activeOpacity={0.6} onPress={() => setLocalFilters({ zone: null, category: null, format: null, rivalesIdeales: false })} className="min-h-[44px] items-center justify-center">
                        <Text className="font-uiBold text-[13px] text-neutral-on-surface-variant">Limpiar todo</Text>
                    </TouchableOpacity>
                </ScrollView>
            </View>
        </SafeAreaBottomSheet>
    );
}