import React from 'react';
import { Text, TouchableOpacity } from 'react-native';

export function SectionLabel({ children }: { children: string }) {
  return (
    <Text className="mb-2 font-uiBold text-sm text-neutral-on-surface">
      {children}
    </Text>
  );
}

export function ChoiceChip({
  label,
  active,
  onPress,
  grow = false,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  grow?: boolean;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      className={`min-h-[44px] items-center justify-center rounded-lg border px-3 py-2 ${grow ? 'flex-1' : ''} ${
        active ? 'border-brand-primary bg-brand-primary/15' : 'border-surface-variant'
      }`}
    >
      <Text className={`text-center font-uiBold text-[13px] ${active ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}
