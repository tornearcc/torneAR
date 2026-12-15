import type { ReactNode, Ref } from 'react';
import { ActivityIndicator, Switch, Text, TextInput, TouchableOpacity, View, type TextInputProps } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';

/**
 * Piezas de formulario de las pantallas del organizador. Todas con 44–48 dp
 * de alto mínimo para tocar con el dedo, y que se acomodan en 360 dp.
 */

export function SectionLabel({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <View className="mb-2 flex-row items-center justify-between gap-2">
      <Text className="min-w-0 flex-1 font-uiBold text-[12px] uppercase tracking-wider text-neutral-on-surface-variant">{children}</Text>
      {right}
    </View>
  );
}

export function TextField({
  label,
  inputRef,
  ...props
}: TextInputProps & { label?: string; inputRef?: Ref<TextInput> }) {
  return (
    <View>
      {label ? <SectionLabel>{label}</SectionLabel> : null}
      <TextInput
        ref={inputRef}
        placeholderTextColor="#5E5A58"
        className="min-h-[48px] rounded-xl border border-neutral-outline-variant/15 bg-surface-low px-4 py-3 font-ui text-[15px] text-neutral-on-surface"
        {...props}
      />
    </View>
  );
}

export function ChipGroup<T extends string>({
  options,
  value,
  onChange,
  disabled,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <TouchableOpacity
            key={o.value}
            disabled={disabled}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            className={`min-h-[40px] max-w-full justify-center rounded-xl border px-3.5 py-1.5 ${selected ? 'border-brand-primary bg-brand-primary/15' : 'border-neutral-outline/25 bg-surface-container'}`}
          >
            <Text className={`font-uiBold text-[13px] ${selected ? 'text-brand-primary' : 'text-neutral-on-surface'}`}>{o.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function RadioCard({
  title,
  subtitle,
  selected,
  onPress,
  disabled,
}: {
  title: string;
  subtitle?: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <TouchableOpacity
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      activeOpacity={0.85}
      className={`min-h-[56px] flex-row items-center gap-3 rounded-2xl border px-3 py-2.5 ${selected ? 'border-brand-primary bg-brand-primary/10' : 'border-transparent bg-surface-container'} ${disabled ? 'opacity-50' : ''}`}
    >
      <View className={`h-5 w-5 items-center justify-center rounded-full border-2 ${selected ? 'border-brand-primary' : 'border-neutral-outline'}`}>
        {selected ? <View className="h-2.5 w-2.5 rounded-full bg-brand-primary" /> : null}
      </View>
      <View className="flex-1">
        <Text className="font-uiBold text-[14px] text-neutral-on-surface">{title}</Text>
        {subtitle ? <Text className="font-ui text-[12px] text-neutral-on-surface-variant">{subtitle}</Text> : null}
      </View>
    </TouchableOpacity>
  );
}

export function ToggleRow({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <View className="min-h-[52px] flex-row items-center gap-3 rounded-2xl bg-surface-container px-3 py-2">
      <View className="flex-1">
        <Text className="font-ui text-[14px] text-neutral-on-surface">{label}</Text>
        {hint ? <Text className="font-ui text-[12px] text-neutral-on-surface-variant">{hint}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: '#303030', true: '#1DB954' }}
        thumbColor="#F2F2F2"
        accessibilityLabel={label}
      />
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  loading,
  disabled,
  icon,
  variant = 'solid',
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  icon?: string;
  variant?: 'solid' | 'outline' | 'danger';
}) {
  const box =
    variant === 'solid'
      ? 'bg-brand-primary'
      : variant === 'danger'
        ? 'border border-danger-error/50 bg-danger-error/10'
        : 'border border-brand-primary/50';
  const color = variant === 'solid' ? '#003914' : variant === 'danger' ? '#FFB4AB' : '#50D675';
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading }}
      className={`min-h-[52px] flex-row items-center justify-center gap-2 rounded-xl px-4 py-2 ${box} ${disabled ? 'opacity-50' : ''}`}
    >
      {loading ? (
        <ActivityIndicator color={color} />
      ) : (
        <>
          {icon ? <AppIcon name={icon} size={18} color={color} /> : null}
          <Text className="shrink text-center font-displayBlack text-[15px] uppercase leading-[18px]" style={{ color }} numberOfLines={2}>
            {label}
          </Text>
        </>
      )}
    </TouchableOpacity>
  );
}

/** Barra de pasos (lámina 4: «Paso 2 de 3»). */
export function StepBar({ step, total }: { step: number; total: number }) {
  return (
    <View className="flex-row gap-1.5" accessibilityLabel={`Paso ${step} de ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} className={`h-1 flex-1 rounded-full ${i < step ? 'bg-brand-primary' : 'bg-surface-high'}`} />
      ))}
    </View>
  );
}

/** Contador con número grande (Resumen del panel, lámina 6). */
export function CounterTile({ value, label, tone = 'primary', onPress }: { value: number; label: string; tone?: 'primary' | 'warning' | 'danger'; onPress?: () => void }) {
  const color = tone === 'primary' ? 'text-brand-primary' : tone === 'warning' ? 'text-warning-tertiary' : 'text-danger-error';
  const border = tone === 'primary' ? 'border-brand-primary/30' : tone === 'warning' ? 'border-warning-tertiary/30' : 'border-danger-error/30';
  return (
    <TouchableOpacity
      disabled={!onPress}
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${value} ${label}`}
      className={`min-h-[64px] flex-1 items-center justify-center rounded-2xl border bg-surface-container px-1 ${border}`}
    >
      <Text className={`font-displayBlack text-[24px] ${color}`}>{value}</Text>
      <Text className="text-center font-ui text-[11px] leading-[13px] text-neutral-on-surface-variant" numberOfLines={2}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}
