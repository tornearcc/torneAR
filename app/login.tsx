import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { AuthError } from '@supabase/supabase-js';
import {
  buildLegalAcceptance,
  isAppleSignInAvailable,
  signIn,
  signInWithApple,
  signInWithGoogle,
  signUp,
} from '@/lib/auth-data';
import { useForm, Controller, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { GlobalLoader } from '@/components/GlobalLoader';
import { describeAuthFailure, getAuthErrorMessage } from '@/lib/auth-error-messages';
import { getCurrentAppVersion } from '@/lib/app-version';
import { HeroButton } from '@/components/ui/HeroButton';
import { GoogleAuthButton } from '@/components/ui/GoogleAuthButton';
import { AppleAuthButton } from '@/components/ui/AppleAuthButton';
import { router, useLocalSearchParams } from 'expo-router';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import { Logger } from '@/lib/logger';
import { useSignupGateStore } from '@/stores/signupGateStore';
import { useReferralStore } from '@/stores/referralStore';
import { useMinimumVisible } from '@/hooks/useMinimumVisible';
import {
  signInSchema,
  signUpSchema,
  PASSWORD_MIN_LENGTH,
  type AuthFormData,
} from '@/lib/schemas/authSchema';
import { LegalConsentCheckbox } from '@/components/ui/LegalConsentCheckbox';
import { LegalLinksNotice } from '@/components/ui/LegalLinksNotice';
import { AppIcon } from '@/components/ui/AppIcon';
import { emailDomain, suggestEmailFix } from '@/lib/auth-hints';
import { FORM_WIDTH } from '@/constants/layout';

export default function LoginScreen() {
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [appleLoading, setAppleLoading] = useState(false);
  const [isLogin, setIsLogin] = useState(true);
  // Arranca en `false` y no en `null`: el botón de Apple aparece recién cuando
  // el módulo nativo confirma que puede atender. Pintarlo optimistamente y
  // retirarlo si no está haría saltar el layout del bloque de login.
  const [appleAvailable, setAppleAvailable] = useState(false);
  // Consentimiento legal. Sólo aplica al registro: una cuenta que ya existe
  // aceptó al crearse y volver a pedírselo en cada login no aporta nada.
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // Logins rechazados por credenciales en esta visita. Con uno ya se ofrecen
  // los atajos a «Crear cuenta» y «Recuperar contraseña» (292 rechazos del
  // 03/12 al 10/12: mucha gente nueva carga sus datos en «Iniciar sesión»).
  const [failedLogins, setFailedLogins] = useState(0);

  const { showAlert, AlertComponent } = useCustomAlert();

  // Captura del código de referido (`tornear://login?ref=<username>`) y de
  // los UTM de campaña que puedan venir en el mismo link (Fase 3 de
  // Marketing & Growth — `deepLinkToHref`/`normalizeUniversalLink` en
  // lib/deep-linking.ts ya los preservan). Acá sólo se leen y se guardan
  // para el onboarding: `profiles` no tiene grant para `anon`, recién se
  // puede escribir con sesión activa (ver stores/referralStore.ts).
  const { ref: referralUsername, utm_source, utm_medium, utm_campaign } = useLocalSearchParams<{
    ref?: string;
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
  }>();

  useEffect(() => {
    if (referralUsername) {
      useReferralStore.getState().setPendingReferralUsername(referralUsername);
    }
  }, [referralUsername]);

  useEffect(() => {
    if (utm_source || utm_medium || utm_campaign) {
      useReferralStore.getState().setPendingUtm({
        source: utm_source ?? null,
        medium: utm_medium ?? null,
        campaign: utm_campaign ?? null,
      });
    }
  }, [utm_source, utm_medium, utm_campaign]);

  // Disponibilidad de Sign in with Apple. Se resuelve una vez al montar: en
  // Android y en web el módulo devuelve `false` y el bloque no se pinta.
  useEffect(() => {
    let active = true;
    void isAppleSignInAvailable().then((available) => {
      if (active) setAppleAvailable(available);
    });
    return () => {
      active = false;
    };
  }, []);

  // Flags de PRESENTACIÓN. Los guards de reentrada de abajo siguen mirando
  // `loading` / `googleLoading` / `appleLoading` reales: si usaran estos, el
  // formulario quedaría bloqueado más tiempo del que dura la operación.
  const showAuthLoader = useMinimumVisible(loading);
  const showGoogleLoader = useMinimumVisible(googleLoading);
  const showAppleLoader = useMinimumVisible(appleLoading);

  // Cualquier proveedor federado en vuelo bloquea al otro y al formulario: son
  // tres caminos al mismo `onAuthStateChange` y dejarlos correr en paralelo
  // dejaría dos sesiones compitiendo por el guard de `app/_layout.tsx`.
  const anyOAuthLoading = showGoogleLoader || showAppleLoader;

  // El schema depende del modo: login no revalida el largo (cuentas viejas con
  // 6 caracteres deben poder entrar), registro exige PASSWORD_MIN_LENGTH.
  // RHF reasigna control._options en cada render, asi que cambiar el resolver
  // al alternar de modo toma efecto en la validacion siguiente.
  const { control, handleSubmit, clearErrors, setValue, getValues, formState: { errors } } = useForm<AuthFormData>({
    resolver: zodResolver(isLogin ? signInSchema : signUpSchema),
    // `onTouched`: el error de contraseña corta desaparece apenas se corrige, en
    // vez de quedar colgado hasta el próximo envío.
    mode: 'onTouched',
    defaultValues: {
      email: '',
      password: '',
    },
  });

  // Validez calculada contra el schema ACTIVO y no con `formState.isValid`.
  // El resolver cambia al alternar login/registro y `isValid` queda con el
  // veredicto del schema anterior hasta la siguiente validación; parsear los
  // valores en vivo no tiene ese desfasaje. Habilita el botón —antes se podía
  // tocar «Crear cuenta» indefinidamente con la contraseña corta y no pasaba
  // nada (auditoría E2E, módulo 1.1).
  const values = useWatch({ control });
  const schemaValid = (isLogin ? signInSchema : signUpSchema).safeParse(values).success;
  // En registro el consentimiento es parte de la validez del formulario: sin él
  // no hay alta posible, así que gatea el botón igual que un campo incompleto.
  const canSubmit = schemaValid && (isLogin || acceptedLegal);
  const emailFix = suggestEmailFix(values.email ?? '');

  // Red de seguridad: la retención del guard se suelta al cerrar el modal, pero
  // si la pantalla se desmonta antes por cualquier vía, dejarla puesta bloquearía
  // la redirección a /onboarding de ahí en adelante.
  useEffect(() => () => useSignupGateStore.getState().releaseOnboardingRedirect(), []);

  // Al alternar limpiamos los errores del schema anterior: si no, el mensaje
  // "debe tener al menos 8 caracteres" queda colgado despues de volver a login.
  const toggleMode = () => {
    clearErrors();
    setFailedLogins(0);
    setIsLogin((prev) => !prev);
  };

  // Atajos después de un login rechazado. «Crear cuenta» conserva el correo y
  // la contraseña cargados: quien no tenía cuenta no tiene que tipear de nuevo.
  const goToSignup = () => {
    clearErrors();
    setFailedLogins(0);
    setIsLogin(false);
  };
  const goToRecovery = () => {
    router.push({ pathname: '/forgot-password', params: { email: getValues('email') } });
  };

  // 3. La función onSubmit recibe directamente los datos validados
  const onSubmit = async (data: AuthFormData) => {
    if (loading) return;
    // Segunda barrera, además del botón deshabilitado: `handleSubmit` puede
    // dispararse por otras vías (submit del teclado, un test) y crear una cuenta
    // sin consentimiento sería un incumplimiento legal, no un bug de UI.
    if (!isLogin && !acceptedLegal) return;

    setLoading(true);
    let error: AuthError | null = null;

    try {
      if (isLogin) {
        const { error: signInError } = await signIn(data.email, data.password);
        if (!signInError) {
          Logger.info('Login con email exitoso', { scope: 'login.onSubmit' });
        }
        error = signInError;
      } else {
        const { error: signUpError } = await signUp(
          data.email,
          data.password,
          buildLegalAcceptance(),
        );

        if (!signUpError) {
          Logger.info('Cuenta creada con email', { scope: 'login.onSubmit' });
          // El copy anterior mandaba a revisar el correo, pero la confirmación
          // por email está desactivada en Supabase: la sesión queda activa en el
          // acto y el usuario sigue derecho al onboarding. Se retiene el guard
          // para que ese salto sea consecuencia de tocar «Aceptar» y no algo que
          // pasa por detrás del modal. Ver stores/signupGateStore.ts.
          useSignupGateStore.getState().holdOnboardingRedirect();
          showAlert(
            '¡Ya sos parte!',
            'Tu cuenta está creada. Ahora completá tu perfil de jugador para salir a la cancha.',
            () => useSignupGateStore.getState().releaseOnboardingRedirect(),
            'success',
          );
        }

        error = signUpError;
      }
    } catch (unexpectedError) {
      Logger.error('Excepción inesperada en el formulario de autenticación', {
        scope: 'login.onSubmit',
        mode: isLogin ? 'login' : 'signup',
        error: unexpectedError,
      });
      error = {
        name: 'AuthError',
        message: String(unexpectedError),
        status: 0,
      } as AuthError;
    } finally {
      setLoading(false);
    }

    if (error) {
      // Supabase devuelve el fallo de credenciales como valor, no como throw: sin
      // esto, un login rechazado no dejaría ninguna huella en telemetría.
      const invalidCredentials = isLogin && (error.message ?? '').toLowerCase().includes('invalid login credentials');
      if (invalidCredentials) setFailedLogins((n) => n + 1);
      Logger.warn('Autenticación rechazada', {
        scope: 'login.onSubmit',
        mode: isLogin ? 'login' : 'signup',
        status: error.status,
        reason: error.message,
        // Sólo el dominio, para ver si son errores de tipeo (gmial.com…).
        emailDomain: emailDomain(data.email),
        attempt: invalidCredentials ? failedLogins + 1 : undefined,
      });
      showAlert('No pudimos ingresarte', getAuthErrorMessage(error, isLogin ? 'login' : 'signup'));
    }
    // NOTA: No hacemos router.replace aca. El guard de app/_layout.tsx atrapa el
    // cambio de sesion y decide el destino de forma centralizada: si hay un
    // pendingDeepLink guardado (deep link que llego mientras estabamos deslogueados)
    // lo consume y navega ahi; si no, cae en /(tabs) — respetando siempre el gate
    // de onboarding. Redirigir aca competiria con ese guard y podria saltear onboarding.
  };

  // Google no distingue entre "entrar" y "registrarse": el proveedor crea la
  // cuenta en el primer consentimiento. Por eso el boton es el mismo en los dos
  // modos, y el gate de onboarding (app/_layout.tsx) es el que pide los datos
  // del perfil que Google no aporta (zona, posicion, pie habil, nacimiento).
  const onGooglePress = async () => {
    if (loading || googleLoading || appleLoading) return;

    setGoogleLoading(true);
    try {
      const { error, cancelled } = await signInWithGoogle();

      // Cerrar la ventana de Google es una decision del usuario, no un fallo:
      // volvemos al formulario sin alerta.
      if (!cancelled && error) {
        Logger.warn('Autenticación con Google rechazada', {
          scope: 'login.onGooglePress',
          ...describeAuthFailure(error),
          platform: Platform.OS,
          appVersion: getCurrentAppVersion(),
        });
        showAlert('No pudimos ingresarte', getAuthErrorMessage(error, 'login'));
      } else if (cancelled) {
        Logger.info('El usuario canceló el consentimiento de Google', {
          scope: 'login.onGooglePress',
        });
      } else {
        Logger.info('Login con Google exitoso', { scope: 'login.onGooglePress' });
      }
    } catch (unexpectedError) {
      Logger.error('Excepción inesperada en el login con Google', {
        scope: 'login.onGooglePress',
        error: unexpectedError,
      });
      showAlert('No pudimos ingresarte', getAuthErrorMessage(unexpectedError, 'login'));
    } finally {
      setGoogleLoading(false);
    }
    // Igual que arriba: no navegamos, el guard de _layout atrapa la sesion nueva.
  };

  // Apple, como Google, no distingue entre entrar y registrarse: el sistema crea
  // la cuenta en el primer consentimiento. Mismo tratamiento, entonces — un solo
  // handler para los dos modos y el checkbox legal gateándolo en registro.
  const onApplePress = async () => {
    if (loading || googleLoading || appleLoading) return;

    setAppleLoading(true);
    try {
      const { error, cancelled } = await signInWithApple();

      if (!cancelled && error) {
        Logger.warn('Autenticación con Apple rechazada', {
          scope: 'login.onApplePress',
          // Antes `String(error)`: con el objeto plano de `oauthError()` quedaba
          // "[object Object]" y se perdía el motivo (9 de 10 rechazos al 27/09).
          ...describeAuthFailure(error),
          platform: Platform.OS,
          appVersion: getCurrentAppVersion(),
        });
        showAlert('No pudimos ingresarte', getAuthErrorMessage(error, 'login'));
      } else if (cancelled) {
        Logger.info('El usuario canceló la hoja de Apple', { scope: 'login.onApplePress' });
      } else {
        Logger.info('Login con Apple exitoso', { scope: 'login.onApplePress' });
      }
    } catch (unexpectedError) {
      Logger.error('Excepción inesperada en el login con Apple', {
        scope: 'login.onApplePress',
        error: unexpectedError,
      });
      showAlert('No pudimos ingresarte', getAuthErrorMessage(unexpectedError, 'login'));
    } finally {
      setAppleLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      className="flex-1 bg-surface-base"
    >
      <ScrollView className="px-4" contentContainerStyle={{ ...FORM_WIDTH, flexGrow: 1, justifyContent: 'center', paddingVertical: 24 }} keyboardShouldPersistTaps="handled">
        <View className="mb-8 items-center">
          <Text className="font-displayBlack mb-2 text-4xl italic tracking-tighter text-[#80F329]">TorneAR</Text>
          <Text className="font-ui text-center text-[15px] text-neutral-on-surface-variant">
            {isLogin ? 'Bienvenido de vuelta a la cancha' : 'Creá tu cuenta y salí a jugar'}
          </Text>
        </View>

        <View className="mb-6 gap-4">
          <View>
            <Text className="font-uiBold mb-2 text-sm text-neutral-on-surface">Correo electrónico</Text>
            {/* 4. Usamos Controller para el input */}
            <Controller
              control={control}
              name="email"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextInput
                  className={`font-ui w-full rounded-lg border px-4 py-3.5 text-[15px] text-neutral-on-surface ${errors.email ? 'border-danger-error' : 'border-surface-variant'} bg-surface-low`}
                  placeholder="jugador@tornear.com"
                  placeholderTextColor="#869585"
                  onBlur={onBlur}
                  onChangeText={onChange}
                  value={value}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              )}
            />
            {errors.email && <Text className="font-ui mt-1 text-xs text-danger-error">{errors.email.message}</Text>}
            {emailFix && (
              <TouchableOpacity
                onPress={() => setValue('email', emailFix, { shouldValidate: true })}
                className="mt-2"
                accessibilityRole="button"
              >
                <Text className="font-ui text-xs text-warning-tertiary">
                  ¿Quisiste decir <Text className="font-uiBold">{emailFix}</Text>? Tocá para corregirlo.
                </Text>
              </TouchableOpacity>
            )}
          </View>

          <View>
            <Text className="font-uiBold mb-2 text-sm text-neutral-on-surface">Contraseña</Text>
            <Controller
              control={control}
              name="password"
              render={({ field: { onChange, onBlur, value } }) => (
                <View className="justify-center">
                  <TextInput
                    className={`font-ui w-full rounded-lg border py-3.5 pl-4 pr-12 text-[15px] text-neutral-on-surface ${errors.password ? 'border-danger-error' : 'border-surface-variant'} bg-surface-low`}
                    placeholder="••••••••"
                    placeholderTextColor="#869585"
                    onBlur={onBlur}
                    onChangeText={onChange}
                    value={value}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  {/* Ver la contraseña: en el celular un error de tipeo no se ve
                      y termina en «Correo o contraseña incorrectos». */}
                  <TouchableOpacity
                    onPress={() => setShowPassword((v) => !v)}
                    className="absolute right-3 p-1"
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    <AppIcon name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color="#A0AEA3" />
                  </TouchableOpacity>
                </View>
              )}
            />
            {errors.password && <Text className="font-ui mt-1 text-xs text-danger-error">{errors.password.message}</Text>}

            {/* Hint proactivo solo en registro: el usuario conoce la regla ANTES
                de que el server rechace la contrasena. */}
            {!isLogin && !errors.password && (
              <Text className="font-ui mt-1 text-xs text-neutral-outline">
                Mínimo {PASSWORD_MIN_LENGTH} caracteres, con letras y números. Evitá cosas como 12345678 o boca1234.
              </Text>
            )}

            {isLogin && failedLogins === 0 && (
              <TouchableOpacity onPress={goToRecovery} className="mt-2 items-end">
                <Text className="font-uiBold text-xs text-brand-primary">¿Olvidaste tu contraseña?</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {isLogin && failedLogins > 0 && (
          <View className="mb-6 rounded-lg border border-warning-tertiary/30 bg-surface-container p-4">
            <Text className="font-uiBold mb-1 text-sm text-neutral-on-surface">¿No podés entrar?</Text>
            <Text className="font-ui mb-3 text-xs text-neutral-on-surface-variant">
              Si es tu primera vez, todavía no tenés cuenta: creala con estos mismos datos.
            </Text>
            <View className="flex-row gap-2.5">
              <TouchableOpacity onPress={goToSignup} className="min-h-[44px] flex-1 items-center justify-center rounded-lg bg-brand-primary px-2 py-2">
                <Text className="font-uiBold text-center text-sm text-surface-lowest">Crear cuenta</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={goToRecovery} className="min-h-[44px] flex-1 items-center justify-center rounded-lg border border-surface-variant px-2 py-2">
                <Text className="font-uiBold text-center text-sm text-neutral-on-surface">Recuperar contraseña</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {!isLogin && (
          <LegalConsentCheckbox
            checked={acceptedLegal}
            onToggle={setAcceptedLegal}
            disabled={showAuthLoader || anyOAuthLoading}
          />
        )}

        <HeroButton
          onPress={handleSubmit(onSubmit)}
          isLoading={showAuthLoader}
          disabled={anyOAuthLoading || !canSubmit}
          label={isLogin ? 'Iniciar sesión' : 'Crear cuenta'}
          style={{ marginBottom: 20, width: '100%' }}
        />

        <View className="mb-5 flex-row items-center gap-4">
          <View className="h-px flex-1 bg-surface-variant" />
          <Text className="font-ui text-xs text-neutral-on-surface-variant">o</Text>
          <View className="h-px flex-1 bg-surface-variant" />
        </View>

        {/* Apple va PRIMERO y con el mismo ancho y alto que Google. La guideline
            4.8 pide una opción equivalente a la de terceros, y el reviewer lee
            "equivalente" como "igual de visible": dejarlo debajo, más chico o
            detrás de un "más opciones" es motivo de rechazo por sí solo.
            Sólo se pinta si el módulo nativo confirmó disponibilidad — en
            Android y web no existe. */}
        {appleAvailable && (
          <View className="mb-3">
            <AppleAuthButton
              onPress={onApplePress}
              isLoading={showAppleLoader}
              disabled={showAuthLoader || showGoogleLoader || (!isLogin && !acceptedLegal)}
              isSignUp={!isLogin}
            />
          </View>
        )}

        {/* Google da de alta la cuenta en el primer consentimiento, así que en
            modo registro queda sujeto al mismo checkbox: si sólo gateáramos el
            botón de email, registrarse con Google saltearía la aceptación. */}
        <GoogleAuthButton
          onPress={onGooglePress}
          isLoading={showGoogleLoader}
          disabled={showAuthLoader || showAppleLoader || (!isLogin && !acceptedLegal)}
          label={isLogin ? 'Continuar con Google' : 'Registrarme con Google'}
        />

        {/* En registro los documentos ya están enlazados desde el checkbox de
            arriba; repetirlos acá sería el mismo párrafo dos veces en la misma
            pantalla. En login no hay checkbox —la cuenta que ya existe aceptó
            al crearse— pero los botones de OAuth sí pueden dar de alta una
            cuenta nueva desde esta pestaña, así que los documentos tienen que
            estar a la vista igual. */}
        {isLogin && (
          <View className="mt-4">
            <LegalLinksNotice />
          </View>
        )}

        <TouchableOpacity onPress={toggleMode} className="mt-1 min-h-[44px] items-center justify-center">
          <Text className="font-ui text-sm text-neutral-on-surface-variant">
            {isLogin ? "¿No tenés una cuenta? " : "¿Ya tenés una cuenta? "}
            <Text className="font-uiBold text-brand-primary">{isLogin ? 'Registrate' : 'Iniciá sesión'}</Text>
          </Text>
        </TouchableOpacity>
      </ScrollView>

      {AlertComponent}

      {showAuthLoader && <GlobalLoader label={isLogin ? 'Iniciando sesión' : 'Creando cuenta'} />}
    </KeyboardAvoidingView>
  );
}