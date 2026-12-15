import { useState } from 'react';
import { Modal, ScrollView, Text, TouchableOpacity, TouchableWithoutFeedback, View } from 'react-native';
import { BadgeItem } from './types';
import { AppIcon } from '@/components/ui/AppIcon';
import { EmptyState } from '@/components/ui/EmptyState';
import { GOLD, isGoldBadge } from '@/constants/podium';

type ProfileBadgesSectionProps = {
  badges: BadgeItem[];
};

function getHowToUnlock(badge: BadgeItem): string {
  if (badge.criteriaDescription && badge.criteriaDescription.trim().length > 0) {
    return badge.criteriaDescription;
  }
  return 'Participá en más partidos y completá desafíos para desbloquear esta insignia.';
}

export function ProfileBadgesSection({ badges }: ProfileBadgesSectionProps) {
  const earnedBadges = badges.filter((b) => b.isEarned);
  const lockedBadges = badges.filter((b) => !b.isEarned);
  const [selectedBadge, setSelectedBadge] = useState<BadgeItem | null>(null);

  return (
    <View className="mt-6">
      <View className="mb-3 flex-row items-center justify-between">
        <Text className="font-displayBlack text-lg uppercase text-neutral-on-surface">
          Insignias
        </Text>
        <Text className="font-uiBold text-[11px] text-neutral-on-surface-variant" style={{ fontVariant: ['tabular-nums'] }}>
          {earnedBadges.length} de {badges.length}
        </Text>
      </View>

      {badges.length === 0 ? (
        <View className="border-y border-surface-variant">
          <EmptyState
            compact
            icon="medal-outline"
            title="Sin insignias"
            description="Todavía no hay insignias disponibles. Jugá partidos oficiales y completá desafíos para empezar a desbloquearlas."
          />
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 14 }}
        >
          {/* Insignias ganadas */}
          {earnedBadges.map((badge) => (
            <TouchableOpacity
              key={`earned-${badge.id}`}
              activeOpacity={0.85}
              className="items-center gap-2"
              onPress={() => setSelectedBadge(badge)}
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
                  name={badge.iconUrl || 'medal-outline'}
                  size={24}
                  color={isGoldBadge(badge.slug) ? GOLD : '#50D675'}
                />
              </View>
              <Text
                className="font-uiBold max-w-[72px] text-center text-[11px] text-neutral-on-surface"
                numberOfLines={2}
              >
                {badge.name}
              </Text>
            </TouchableOpacity>
          ))}

          {/* Insignias bloqueadas */}
          {lockedBadges.map((badge) => (
            <TouchableOpacity
              key={`locked-${badge.id}`}
              activeOpacity={0.85}
              className="items-center gap-2"
              onPress={() => setSelectedBadge(badge)}
            >
              <View className="relative h-16 w-16 items-center justify-center rounded-full border border-dashed border-neutral-outline bg-surface-low">
                <AppIcon family="material-community" name={badge.iconUrl || 'medal-outline'} size={24} color="#595959" />
                <View className="absolute h-6 w-6 items-center justify-center rounded-full bg-neutral-outline">
                  <AppIcon family="material-community" name="lock-outline" size={12} color="#8CCDFF" />
                </View>
              </View>
              <Text
                className="font-uiBold max-w-[72px] text-center text-[11px] text-neutral-on-surface-variant"
                numberOfLines={2}
              >
                {badge.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      <Modal
        visible={!!selectedBadge}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedBadge(null)}
      >
        <TouchableWithoutFeedback onPress={() => setSelectedBadge(null)}>
          <View className="flex-1 items-center justify-center bg-black/80 px-5">
            <TouchableWithoutFeedback>
              <View className="w-full max-w-sm rounded-xl border border-surface-variant bg-surface-container p-5">
                {selectedBadge && (
                  <>
                    <View className="mb-3 flex-row items-center justify-between gap-3">
                      <Text className="font-displayBlack flex-1 text-xl uppercase text-neutral-on-surface">{selectedBadge.name}</Text>
                      <View className={`rounded px-2 py-0.5 ${selectedBadge.isEarned ? 'bg-brand-primary/25' : 'bg-neutral-outline-variant/20'}`}>
                        <Text className={`font-uiBold text-[11px] ${selectedBadge.isEarned ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`}>
                          {selectedBadge.isEarned ? 'Ganada' : 'Bloqueada'}
                        </Text>
                      </View>
                    </View>

                    <Text className="font-ui text-sm leading-5 text-neutral-on-surface-variant">
                      {getHowToUnlock(selectedBadge)}
                    </Text>

                    {!selectedBadge.isEarned && (
                      <View className="mt-4 border-t border-surface-variant pt-3">
                        <Text className="font-uiBold text-xs text-brand-primary">Cómo conseguirla</Text>
                        <Text className="font-ui mt-1 text-xs text-neutral-on-surface-variant">
                          Completá su objetivo en partidos oficiales para desbloquear esta insignia.
                        </Text>
                      </View>
                    )}

                    <TouchableOpacity
                      activeOpacity={0.9}
                      onPress={() => setSelectedBadge(null)}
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
