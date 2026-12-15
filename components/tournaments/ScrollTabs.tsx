import { useEffect, useRef } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';

export interface ScrollTab {
  key: string;
  label: string;
  badge?: number;
}

interface Props {
  tabs: ScrollTab[];
  active: string;
  onChange: (key: string) => void;
  /** `underline`: pestañas de sección. `pill`: fechas y zonas. */
  variant?: 'underline' | 'pill';
}

/**
 * Pestañas que se deslizan de costado cuando no entran (360 dp con 5 pestañas
 * o 15 fechas). La activa siempre se trae a la vista.
 */
export function ScrollTabs({ tabs, active, onChange, variant = 'underline' }: Props) {
  const scrollRef = useRef<ScrollView>(null);
  const positions = useRef<Record<string, number>>({});

  useEffect(() => {
    const x = positions.current[active];
    if (x !== undefined) scrollRef.current?.scrollTo({ x: Math.max(0, x - 24), animated: true });
  }, [active]);

  const pill = variant === 'pill';

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: pill ? 8 : 18, paddingRight: 8 }}
      className={pill ? '' : 'border-b border-surface-variant'}
      accessibilityRole="tablist"
    >
      {tabs.map((tab) => {
        const selected = tab.key === active;
        return (
          <TouchableOpacity
            key={tab.key}
            onPress={() => onChange(tab.key)}
            onLayout={(e) => {
              positions.current[tab.key] = e.nativeEvent.layout.x;
              if (tab.key === active) scrollRef.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 24), animated: false });
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={tab.label}
            activeOpacity={0.8}
            className={
              pill
                ? `min-h-[40px] min-w-[56px] items-center justify-center rounded-lg border px-4 ${selected ? 'border-brand-primary bg-brand-primary/15' : 'border-transparent bg-surface-high'}`
                : `min-h-[44px] justify-center border-b-2 ${selected ? 'border-brand-primary' : 'border-transparent'}`
            }
          >
            <View className="flex-row items-center gap-1.5">
              <Text
                className={
                  pill
                    ? `font-uiBold text-[13px] ${selected ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`
                    : `font-uiBold text-[14px] ${selected ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`
                }
              >
                {tab.label}
              </Text>
              {tab.badge ? (
                <View className="min-w-[18px] items-center rounded-full bg-warning-tertiary px-1">
                  <Text className="font-uiBold text-[10px] text-surface-lowest">{tab.badge}</Text>
                </View>
              ) : null}
            </View>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}
