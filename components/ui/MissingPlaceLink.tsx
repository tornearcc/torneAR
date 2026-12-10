import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { AppIcon } from '@/components/ui/AppIcon';
import { useAuth } from '@/context/AuthContext';
import { isProfileComplete } from '@/lib/auth-utils';
import {
  openPlaceRequest,
  type PlaceKind,
  type PlaceRequestSurface,
} from '@/lib/place-request';

interface Props {
  kind: PlaceKind;
  surface: PlaceRequestSurface;
  /** Lo que buscó (selector de zonas) o el nombre que escribió. */
  query?: string | null;
  /** Zona elegida, para los pedidos de cancha. */
  zone?: string | null;
  /** `card`: recuadro (estados vacíos, perfil). `inline`: una línea al pie de una lista. */
  variant?: 'card' | 'inline';
  /** Reemplaza el título y la bajada (p. ej. el Perfil, que pide ciudad o cancha). */
  title?: string;
  detail?: string;
  /**
   * Cierra el modal o sheet que contiene el atajo antes de abrir el formulario.
   * Hace falta adentro de un `<Modal>` nativo: si no, la pantalla nueva queda abajo.
   */
  onBeforeNavigate?: () => void;
}

/** Con perfil completo: formulario («Sumar una cancha», 10/12). */
const COPY: Record<PlaceKind, { title: string; detail: string }> = {
  zona: { title: '¿No está tu ciudad?', detail: 'Pedila y te avisamos cuando esté.' },
  cancha: { title: '¿Falta tu cancha?', detail: 'Pedila y la sumamos.' },
};

/** En el registro (sin perfil todavía) sigue el DM de Instagram. */
const COPY_INSTAGRAM: Record<PlaceKind, { title: string; detail: string }> = {
  zona: { title: '¿No está tu ciudad?', detail: 'Escribinos por Instagram y la sumamos.' },
  cancha: { title: '¿Falta tu cancha?', detail: 'Avisanos por Instagram y la cargamos.' },
};

/**
 * Botón «¿No está tu ciudad / tu cancha?». Abre el formulario de pedido
 * (`app/(modals)/place-request.tsx`). En el registro, sin perfil, copia un
 * mensaje y abre el chat de @tornear.app, y deja el aviso «pegalo en el chat».
 * Ver `lib/place-request.ts`.
 */
export function MissingPlaceLink({
  kind,
  surface,
  query,
  zone,
  variant = 'inline',
  title,
  detail,
  onBeforeNavigate,
}: Props) {
  const { profile } = useAuth();
  const profileComplete = isProfileComplete(profile);
  const [copied, setCopied] = useState(false);
  const copy = profileComplete ? COPY[kind] : COPY_INSTAGRAM[kind];
  const text = { title: title ?? copy.title, detail: detail ?? copy.detail };
  const trailingIcon = profileComplete ? 'chevron-right' : 'instagram';

  const handlePress = async () => {
    const result = await openPlaceRequest({
      input: { kind, surface, query, zone },
      profileComplete,
      push: (route) => router.push(route),
      onBeforeNavigate,
    });
    setCopied(result === 'instagram_copied');
  };

  const hint = copied ? 'Copiamos el mensaje: pegalo en el chat.' : text.detail;

  if (variant === 'card') {
    return (
      <TouchableOpacity
        onPress={handlePress}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={`${text.title} ${text.detail}`}
        className="flex-row items-center gap-3 rounded-2xl border border-brand-primary/30 bg-brand-primary/10 p-3.5"
      >
        <View className="h-10 w-10 items-center justify-center rounded-full bg-brand-primary/15">
          <AppIcon
            family="material-community"
            name={kind === 'zona' ? 'map-marker-plus-outline' : 'soccer-field'}
            size={20}
            color="#53E076"
          />
        </View>
        <View className="flex-1">
          <Text className="font-uiBold text-sm text-neutral-on-surface">{text.title}</Text>
          <Text className="mt-0.5 font-ui text-xs text-neutral-on-surface-variant">{hint}</Text>
        </View>
        <AppIcon family="material-community" name={trailingIcon} size={20} color="#53E076" />
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      onPress={handlePress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${text.title} ${text.detail}`}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      className="flex-row items-center gap-2 py-2"
    >
      <AppIcon
        family="material-community"
        name={profileComplete ? 'plus-circle-outline' : 'instagram'}
        size={16}
        color="#53E076"
      />
      <Text className="flex-1 font-ui text-xs text-neutral-on-surface-variant">
        <Text className="font-uiBold text-brand-primary">{text.title} </Text>
        {hint}
      </Text>
    </TouchableOpacity>
  );
}
