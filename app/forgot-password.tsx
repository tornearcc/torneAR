import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppIcon } from '@/components/ui/AppIcon';
import { HeroButton } from '@/components/ui/HeroButton';
import { getGenericSupabaseErrorMessage } from '@/lib/auth-error-messages';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import { GlobalLoader } from '@/components/GlobalLoader';
import { sendPasswordReset } from '@/lib/auth-data';
import { Logger } from '@/lib/logger';
import { useMinimumVisible } from '@/hooks/useMinimumVisible';
import { FORM_WIDTH } from '@/constants/layout';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  // Viene precargado desde el login cuando la persona no pudo entrar.
  const { email: emailParam } = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(typeof emailParam === 'string' ? emailParam : '');
  const [loading, setLoading] = useState(false);
  const { showAlert, AlertComponent } = useCustomAlert();
  // Flag de presentación; el guard de reentrada sigue siendo `loading`.
  const showLoader = useMinimumVisible(loading);

  const handleResetPassword = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      showAlert('Error', 'Por favor, ingresá tu correo electrónico.');
      return;
    }

    setLoading(true);
    try {
      const { error } = await sendPasswordReset(trimmedEmail);

      if (error) throw error;

      Logger.info('Correo de recuperación de contraseña enviado', {
        scope: 'forgot-password.handleResetPassword',
      });

      // Supabase responde igual exista o no la cuenta: no se puede afirmar que el
      // correo salió. Casi todos los que llegan acá nunca se registraron con ese mail.
      showAlert(
        'Revisá tu correo',
        'Si ese correo tiene una cuenta, en unos minutos te llegan las instrucciones. Mirá también en spam.\n\nSi no te llega, puede que te hayas registrado con Google o Apple, o que todavía no tengas cuenta: volvé y entrá con ese botón o tocá «Registrate».',
        () => router.back()
      );
    } catch (error) {
      Logger.error('No se pudo enviar el correo de recuperación de contraseña', {
        scope: 'forgot-password.handleResetPassword',
        error,
      });
      showAlert('Error al enviar', getGenericSupabaseErrorMessage(error, 'No pudimos procesar la solicitud. Inténtalo nuevamente.'));
    } finally {
      setLoading(false);
    }
  };

  if (showLoader) {
    return <GlobalLoader label="Enviando correo..." />;
  }

  return (
    <SafeAreaView className="flex-1 bg-surface-base">
      <View className="px-4 pb-1 pt-2">
        <TouchableOpacity className="h-11 w-11 justify-center" activeOpacity={0.8} onPress={() => router.back()}>
          <AppIcon family="material-icons" name="arrow-back-ios-new" size={22} color="#A0AEA3" />
        </TouchableOpacity>
      </View>

      <View className="flex-1 px-4 pt-3" style={FORM_WIDTH}>
        <Text className="font-displayBlack text-[28px] leading-[32px] uppercase text-neutral-on-surface mb-2">Recuperar Acceso</Text>
        <Text className="font-ui mb-6 text-[15px] leading-[22px] text-neutral-on-surface-variant">
          Ingresá el correo con el que te registraste y te mandamos las instrucciones para cambiar la contraseña. Si entrabas con Google o Apple, no
          hace falta: volvé y usá ese botón.
        </Text>

        <View className="mb-6 gap-2">
          <Text className="font-uiBold text-sm text-neutral-on-surface">Correo electrónico</Text>
          <View className="relative justify-center">
            <View className="absolute left-4 z-10">
              <AppIcon family="material-community" name="email-outline" size={20} color="#A0AEA3" />
            </View>
            <TextInput
              className="pl-12 pr-4 py-3.5 rounded-lg border border-surface-variant bg-surface-low font-ui text-[15px] text-neutral-on-surface"
              placeholder="tu@correo.com"
              placeholderTextColor="#869585"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              value={email}
              onChangeText={setEmail}
            />
          </View>
        </View>

        <HeroButton
          onPress={handleResetPassword}
          label="Enviar instrucciones"
          isLoading={loading}
        />
      </View>

      {AlertComponent}
    </SafeAreaView>
  );
}
