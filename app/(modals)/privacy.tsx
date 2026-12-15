import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import {
  PRIVACY_INTRO,
  PRIVACY_LAST_UPDATED,
  PRIVACY_SECTIONS,
} from '@/components/legal/privacyContent';
import { PADDED_WIDTH } from '@/constants/layout';

/**
 * Pantalla de Política de Privacidad.
 *
 * Sólo presenta: el texto vive en `components/legal/privacyContent.ts`, igual
 * que Términos, así que actualizarlo es editar datos y no JSX.
 */
export default function PrivacyScreen() {
  return (
    // `edges={['bottom']}`: el inset superior ya lo aplica SecondaryHeader.
    <SafeAreaView edges={['bottom']} className="flex-1 bg-surface-base">
      <SecondaryHeader title="Política de Privacidad" />

      <ScrollView contentContainerStyle={{ ...PADDED_WIDTH, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 60 }}>
        <Text className="font-displayBlack mb-1 text-xl uppercase text-neutral-on-surface">
          Política de Privacidad
        </Text>

        <Text className="font-ui mb-5 text-xs text-neutral-on-surface-variant">
          Última actualización: {PRIVACY_LAST_UPDATED}
        </Text>

        <Text className="font-ui mb-6 text-sm leading-6 text-neutral-on-surface-variant">
          {PRIVACY_INTRO}
        </Text>

        {/* La numeración viene DENTRO de `section.title` ("1. Identidad de los
            Responsables y Contacto"), no de un `index + 1` acá: es parte del
            texto legal —las cláusulas se citan por número— y tiene que
            coincidir con la web (/legal/privacidad), que renderiza el título
            tal cual. Mismo criterio que la pantalla de Términos. */}
        {PRIVACY_SECTIONS.map((section) => (
          <View key={section.title} className="mb-6">
            <Text className="mb-1.5 font-uiBold text-base text-neutral-on-surface">
              {section.title}
            </Text>
            {section.paragraphs.map((paragraph) => (
              <Text
                key={paragraph.slice(0, 40)}
                className="font-ui mb-2 text-sm leading-6 text-neutral-on-surface-variant"
              >
                {paragraph}
              </Text>
            ))}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
