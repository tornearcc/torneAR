import { useState } from 'react';
import { Modal, ScrollView, Text, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { GOLD, isGoldBadge } from '@/constants/podium';
import type { EarnedBadge } from './types';

type Props = {
  badges: EarnedBadge[];
};

export function BadgesSection({ badges }: Props) {
  const [selected, setSelected] = useState<EarnedBadge | null>(null);
  const earned = badges.filter((b) => b.isEarned);
  const locked = badges.filter((b) => !b.isEarned);

  return (
    <View className="mt-6">
      <View className="mb-3 flex-row items-center justify-between">
        <Text className="font-displayBlack text-lg uppercase text-neutral-on-surface">
          Insignias · {earned.length}/{badges.length}
        </Text>
      </View>

      {badges.length === 0 ? (
        <View>
          <Text className="font-ui text-sm text-neutral-on-surface-variant">
            Todavía no hay insignias disponibles.
          </Text>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 14 }}
        >
          {earned.map((badge) => (
            <TouchableOpacity
              key={`e-${badge.id}`}
              activeOpacity={0.85}
              className="items-center gap-2"
              onPress={() => setSelected(badge)}
            >
              {/* "MVP de Oro" y "Fair Play Oro" van doradas: se llaman así en el
                  catálogo y pintarlas del verde genérico contradecía su nombre. */}
              <View
                className={`h-16 w-16 items-center justify-center rounded-full border-2 bg-surface-low ${
                  isGoldBadge(badge.slug) ? 'border-brand-gold' : 'border-brand-primary'
                }`}
              >
                <AppIcon
                  family="material-community"
                  name={badge.iconUrl}
                  size={24}
                  color={isGoldBadge(badge.slug) ? GOLD : '#50D675'}
                />
              </View>
              <Text
                className="font-uiBold max-w-[72px] text-center text-[11px] text-neutral-on-surface"
                numberOfLines={2}>
                {badge.name}
              </Text>
            </TouchableOpacity>
          ))}

          {locked.map((badge) => (
            <TouchableOpacity
              key={`l-${badge.id}`}
              activeOpacity={0.85}
              className="items-center gap-2"
              onPress={() => setSelected(badge)}
            >
              <View className="relative h-16 w-16 items-center justify-center rounded-full border border-dashed border-neutral-outline bg-surface-low opacity-40">
                <AppIcon family="material-community" name={badge.iconUrl} size={24} color="#595959" />
                <View className="absolute h-6 w-6 items-center justify-center rounded-full bg-neutral-outline">
                  <AppIcon family="material-community" name="lock-outline" size={12} color="#8CCDFF" />
                </View>
              </View>
              <Text
                className="font-uiBold max-w-[72px] text-center text-[11px] text-neutral-on-surface-variant"
                numberOfLines={2}>
                {badge.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      <Modal visible={!!selected} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
        <TouchableWithoutFeedback onPress={() => setSelected(null)}>
          <View className="flex-1 items-center justify-center bg-black/80 px-5">
            <TouchableWithoutFeedback>
              <View className="w-full max-w-sm rounded-xl border border-surface-variant bg-surface-container p-5">
                {selected && (
                  <>
                    <View className="mb-3 flex-row items-center justify-between gap-3">
                      <Text className="font-displayBlack flex-1 text-xl uppercase text-neutral-on-surface">{selected.name}</Text>
                      <View
                        className={`rounded px-2 py-0.5 ${selected.isEarned ? 'bg-brand-primary/25' : 'bg-neutral-outline/20'}`}>
                        <Text
                          className={`font-uiBold text-[11px] ${selected.isEarned ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`}>
                          {selected.isEarned ? 'Ganada' : 'Bloqueada'}
                        </Text>
                      </View>
                    </View>
                    <Text className="font-ui text-sm leading-5 text-neutral-on-surface-variant">
                      {selected.criteriaDescription}
                    </Text>
                    <TouchableOpacity
                      activeOpacity={0.9}
                      onPress={() => setSelected(null)}
                      className="mt-5 min-h-[44px] items-center justify-center rounded-lg bg-brand-primary"
                    >
                      <Text className="font-uiBold text-sm text-[#003914]">Entendido</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </View>
  );
}
