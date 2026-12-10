import React from 'react';
import { Text, TouchableOpacity } from 'react-native';

export function SectionLabel({ children }: { children: string }) {
  return (
    <Text className="mb-2 font-uiBold text-xs uppercase tracking-wider text-neutral-on-surface-variant">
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
      className={`items-center rounded-xl border px-3 py-2.5 ${grow ? 'flex-1' : ''} ${
        active ? 'border-brand-primary bg-brand-primary/15' : 'border-surface-high bg-transparent'
      }`}
    >
      <Text className={`font-uiBold text-xs ${active ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}
