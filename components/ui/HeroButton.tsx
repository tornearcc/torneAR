import * as Haptics from 'expo-haptics';
import React from 'react';
import { Text, TouchableOpacity, TouchableOpacityProps, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

interface HeroButtonProps extends TouchableOpacityProps {
  label: string;
  onPress: () => void;
  isLoading?: boolean;
}

/*
 * Verde pleno activo, gris apagado deshabilitado. Sin el gris, `disabled` sólo
 * bloqueaba el press: el botón seguía viéndose verde y llamando a tocarlo, que
 * es como se leía el botón «Crear cuenta» con el formulario inválido
 * (auditoría E2E, módulo 1.1).
 */

export function HeroButton({ label, onPress, isLoading, style, ...props }: HeroButtonProps) {
  const scale = useSharedValue(1);
  const isDisabled = isLoading === true || props.disabled === true;

  // Los handlers van antes de `useAnimatedStyle` a propósito: el worklet que
  // recibe ese hook captura `scale`, y el React Compiler trata todo lo que
  // captura un worklet como congelado a partir de ese punto. Declarados antes,
  // las escrituras a `scale.value` quedan fuera de ese rango y `react-hooks/
  // immutability` no las marca. No cambia el comportamiento: son sólo
  // declaraciones, y el orden de llamada a los hooks se mantiene.
  const handlePressIn = () => {
    // Sin rebote cuando está deshabilitado: la animación se lee como "te
    // escuché" y acá justamente no pasa nada.
    if (isDisabled) return;
    scale.value = withSpring(0.96, { damping: 15, stiffness: 300 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15, stiffness: 300 });
  };

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onPress();
  };

  return (
    <Animated.View style={[animatedStyle, style]}>
      <TouchableOpacity
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={isDisabled}
        activeOpacity={1}
        {...props}
      >
        <View
          className={`min-h-[50px] items-center justify-center rounded-lg px-4 py-3 ${isDisabled && !isLoading ? 'bg-surface-high' : 'bg-brand-primary'}`}
        >
          <Text className={`text-center font-uiBold text-base ${isDisabled && !isLoading ? 'text-neutral-outline' : 'text-[#003914]'}`}>
            {isLoading ? 'Cargando...' : label}
          </Text>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}
