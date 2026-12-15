import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppIcon } from '@/components/ui/AppIcon';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { FaqAccordion } from '@/components/faq/FaqAccordion';
import { FAQ_CATEGORIES, TOURNAMENTS_FAQ_ID } from '@/components/faq/faqContent';
import { useTournamentsAccess } from '@/hooks/useTournamentsAccess';
import { TABLE_WIDTH } from '@/constants/layout';

/**
 * "Reglas del Juego" — la cara visible de `docs/TRANSPARENCY_GUIDE.md`.
 *
 * Contenido estático a propósito: son las reglas del sistema, no datos del
 * usuario. La pantalla abre sin red, sin loader y sin estado de error.
 *
 * Un solo acordeón abierto por vez: con siete categorías de respuestas largas,
 * permitir varias abiertas convierte la pantalla en un muro de texto donde se
 * pierde la referencia de dónde estás parado. Como efecto secundario, sólo una
 * categoría tiene su cuerpo montado a la vez.
 */
export default function FaqScreen() {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const { canSee: canSeeTournaments } = useTournamentsAccess();
  const categories = FAQ_CATEGORIES.filter((c) => c.id !== TOURNAMENTS_FAQ_ID || canSeeTournaments);

  const handleToggle = useCallback((id: string) => {
    setExpandedId((current) => (current === id ? null : id));
  }, []);

  return (
    // `edges={['bottom']}`: el inset superior ya lo aplica SecondaryHeader.
    <SafeAreaView edges={['bottom']} className="flex-1 bg-surface-base">
      <SecondaryHeader
        title="Reglas del juego"
        subtitle="Todo lo que el sistema decide solo, con los números exactos. Sin letra chica."
      />

      <ScrollView
        className="px-4"
        contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 18, paddingBottom: 48 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Nota de honestidad: los números ajustables pueden cambiar sin que se
            actualice la app, y el usuario tiene que saber cuál manda. */}
        <View className="flex-row items-start gap-2.5">
          <AppIcon
            family="material-community"
            name="information-outline"
            size={16}
            color="#A0AEA3"
          />
          <Text className="font-ui flex-1 text-xs leading-[18px] text-neutral-on-surface-variant">
            Algunos valores (radio del check-in, plazos, multas) los podemos ajustar sin
            actualizar la app. Si alguno no coincide, el que manda es el que ves en el partido.
          </Text>
        </View>

        <View className="mt-4 border-t border-surface-variant">
          {categories.map((category) => (
            <FaqAccordion
              key={category.id}
              category={category}
              expanded={expandedId === category.id}
              onToggle={() => handleToggle(category.id)}
            />
          ))}
        </View>

        <Text className="font-ui mt-5 text-center text-xs leading-[18px] text-neutral-on-surface-variant">
          ¿Encontraste algo que no coincide con lo que pasó en tu partido?{'\n'}
          Escribinos desde Perfil → Enviar comentarios.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
