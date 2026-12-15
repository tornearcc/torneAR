import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Platform, KeyboardAvoidingView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useForm, Controller, useWatch, type DefaultValues } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';

import { useAuth } from '@/context/AuthContext';
import { AppIcon } from '@/components/ui/AppIcon';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { Avatar } from '@/components/ui/Avatar';
import { useAvatarUpload } from '@/hooks/useAvatarUpload';
import { resolveAvatarUrl } from '@/lib/supabase-storage';
import { HeroButton } from '@/components/ui/HeroButton';
import { PitchSelector } from '@/components/ui/PitchSelector';
import { getGenericSupabaseErrorMessage } from '@/lib/auth-error-messages';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import { GlobalLoader } from '@/components/GlobalLoader';
import { updateProfile } from '@/lib/profile-edit-data';
import { useUsernameAvailability } from '@/hooks/useUsernameAvailability';
import { ZoneSelectField } from '@/components/ui/ZoneSelect';
import { OptionPickerDialog } from '@/components/ui/OptionPickerDialog';
import { ProfileFormFields } from '@/components/profile/ProfileFormFields';
import { FAVORITE_TEAM_OPTIONS } from '@/lib/favorite-teams';
import { toDisplayDate } from '@/lib/date-mask';
import { userProfileSchema, UserProfileFormData } from '@/lib/schemas/userSchema';
import { Logger } from '@/lib/logger';
import type { Database } from '@/types/supabase';
import { TABLE_WIDTH } from '@/constants/layout';

type ProfilePos = UserProfileFormData['position'];
type ProfileRow = Database['public']['Tables']['profiles']['Row'];

/**
 * Hidrata el formulario desde el perfil de la sesion.
 *
 * ⚠️ Debe cubrir TODOS los campos de userProfileSchema. Cuando faltaban
 * dateOfBirth / gender / strongFoot / favoriteTeam, el resolver los evaluaba
 * como undefined, handleSubmit abortaba antes de llamar a onSubmit y — como
 * esos campos ni siquiera se renderizaban — no habia ningun mensaje de error
 * visible: el boton "Guardar cambios" simplemente no hacia nada. Ese era el
 * bug 2 real, mas grave que "faltan campos".
 */
/*
 * DefaultValues<T> y no T: gender/strongFoot pueden faltar en un perfil viejo y
 * el form debe poder arrancar sin ellos para que el usuario los complete. El
 * schema sigue exigiéndolos al guardar.
 */
function buildDefaultValues(profile: ProfileRow | null): DefaultValues<UserProfileFormData> {
  return {
    fullName: profile?.full_name ?? '',
    username: profile?.username ?? '',
    zone: profile?.zone ?? '',
    position: (profile?.preferred_position as ProfilePos | null) ?? 'CUALQUIERA',
    dateOfBirth: toDisplayDate(profile?.date_of_birth),
    gender: (profile?.gender as UserProfileFormData['gender'] | null) ?? undefined,
    strongFoot: (profile?.strong_foot as UserProfileFormData['strongFoot'] | null) ?? undefined,
    // Los perfiles viejos traen texto libre ('Boca'). Se hidrata igual: el
    // schema lo rechaza recien al guardar y el usuario elige del select.
    favoriteTeam: profile?.favorite_team ?? '',
  };
}

export default function ProfileEditScreen() {
  const router = useRouter();
  const { profile, refreshProfile } = useAuth();

  const [loading, setLoading] = useState(false);
  const [showFavoriteTeamPicker, setShowFavoriteTeamPicker] = useState(false);

  const { showAlert, AlertComponent } = useCustomAlert();

  // La foto se sube al elegirla, aparte del formulario: igual que en la
  // pestaña Perfil, no espera al "Guardar". `refreshProfile` (adentro del
  // hook) actualiza `profile.avatar_url` y con eso la vista previa.
  const { uploading: uploadingAvatar, pickAndUpload: pickAvatar } = useAvatarUpload({
    profileId: profile?.id ?? '',
    authUserId: profile?.auth_user_id ?? '',
    showAlert,
    scope: 'ProfileEdit',
  });

  const {
    control,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<UserProfileFormData>({
    resolver: zodResolver(userProfileSchema),
    // Ver onboarding: revalida en cada tecla una vez tocado el campo, así el
    // error inline se va apenas se corrige.
    mode: 'onTouched',
    defaultValues: buildDefaultValues(profile),
  });

  // defaultValues se congela en el primer render. Si la pantalla monta antes de
  // que AuthContext termine de cargar el perfil, el form quedaria vacio y el
  // usuario pisaria sus propios datos con strings vacios al guardar.
  useEffect(() => {
    if (profile) reset(buildDefaultValues(profile));
  }, [profile, reset]);

  // useWatch y no `watch`: el reset() de arriba vacia `control._names.watch` y
  // deja al `watch` de useForm sin poder re-renderizar. Detalle en
  // components/profile/ProfileFormFields.tsx.
  const selectedZone = useWatch({ control, name: 'zone' });
  const selectedPosition = useWatch({ control, name: 'position' });
  const selectedFavoriteTeam = useWatch({ control, name: 'favoriteTeam' });

  // Validez sobre los valores en vivo. `formState.isValid` acá sí serviría (es
  // un formulario de un solo paso), pero arrancaría en `false` hasta la primera
  // validación y el botón se vería deshabilitado con el perfil ya cargado.
  const values = useWatch({ control });
  const usernameAvailability = useUsernameAvailability(values.username ?? '', {
    // El usuario ya "ocupa" su propio username: sin esta exclusión, abrir la
    // pantalla y no tocar nada lo marcaría como tomado.
    currentUsername: profile?.username ?? undefined,
    excludeProfileId: profile?.id,
  });
  const canSubmit =
    userProfileSchema.safeParse(values).success &&
    usernameAvailability !== 'taken' &&
    usernameAvailability !== 'checking';

  const onSubmit = useCallback(
    async (data: UserProfileFormData) => {
      if (!profile) return;
      setLoading(true);

      try {
        await updateProfile(profile.id, data);
        await refreshProfile();
        Logger.info('Perfil actualizado', {
          scope: 'profile-edit.onSubmit',
          profileId: profile.id,
        });
        showAlert('Éxito', 'Tu perfil se ha actualizado correctamente.');

        // Navigate back after a short delay so user sees the success message
        setTimeout(() => {
          router.back();
        }, 1500);
      } catch (error: unknown) {
        const code =
          typeof error === 'object' && error !== null && 'code' in error
            ? (error as { code?: string }).code
            : undefined;

        if (code === '23505') {
          Logger.warn('Actualización de perfil rechazada por nombre de usuario duplicado', {
            scope: 'profile-edit.onSubmit',
            profileId: profile.id,
          });
          showAlert('Error al actualizar', 'Ese nombre de usuario ya está en uso. Por favor, elige otro.');
        } else {
          Logger.error('No se pudo actualizar el perfil', {
            scope: 'profile-edit.onSubmit',
            profileId: profile.id,
            error,
          });
          showAlert('Error al actualizar', getGenericSupabaseErrorMessage(error, 'No pudimos guardar los cambios.'));
        }
      } finally {
        setLoading(false);
      }
    },
    [profile, refreshProfile, router, showAlert],
  );

  if (loading) {
    return <GlobalLoader label="Guardando cambios..." />;
  }

  return (
    // `edges={['bottom']}`: el inset superior ya lo aplica SecondaryHeader.
    <SafeAreaView edges={['bottom']} className="flex-1 bg-surface-base">
      {/* El header queda FUERA del KeyboardAvoidingView: adentro, al abrirse el
          teclado la cabecera se comprimia junto con el formulario y el boton de
          retroceso se iba debajo de la barra de estado. */}
      <SecondaryHeader
        title="Editar perfil"
        subtitle="Tus datos personales y tu posición en la cancha."
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView
          className="px-4"
          contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 18, paddingBottom: 36 }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="gap-5">
            {/* FOTO DE PERFIL */}
            {profile ? (
              <View className="flex-row items-center gap-4">
                <Avatar
                  uri={resolveAvatarUrl(profile.avatar_url)}
                  size={72}
                  profileId={profile.id}
                  name={profile.full_name}
                  expandable
                  onChangePhoto={() => void pickAvatar()}
                />
                <TouchableOpacity
                  onPress={() => void pickAvatar()}
                  disabled={uploadingAvatar}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  className="min-h-[44px] flex-row items-center gap-2 rounded-lg border border-surface-variant px-4"
                >
                  {uploadingAvatar ? (
                    <ActivityIndicator size="small" color="#50D675" />
                  ) : (
                    <AppIcon family="material-community" name="camera-outline" size={18} color="#50D675" />
                  )}
                  <Text className="font-uiBold text-sm text-neutral-on-surface">
                    {profile.avatar_url ? 'Cambiar foto' : 'Agregar foto'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}

            {/* FULL NAME */}
            <View>
              <Text className="font-uiBold text-sm mb-2 text-neutral-on-surface">Nombre y apellido</Text>
              <Controller
                control={control}
                name="fullName"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    className={`font-ui w-full rounded-lg border px-4 py-3.5 text-[15px] text-neutral-on-surface ${errors.fullName ? 'border-danger-error' : 'border-surface-variant'} bg-surface-low`}
                    placeholder="Ej. Lionel Messi"
                    placeholderTextColor="#869585"
                    onBlur={onBlur}
                    onChangeText={onChange}
                    value={value}
                    autoCapitalize="words"
                  />
                )}
              />
              {errors.fullName && <Text className="font-ui mt-1 text-xs text-danger-error">{errors.fullName.message}</Text>}
            </View>

            {/* USERNAME */}
            <View>
              <Text className="font-uiBold text-sm mb-2 text-neutral-on-surface">Nombre de usuario</Text>
              <Controller
                control={control}
                name="username"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    className={`font-ui w-full rounded-lg border px-4 py-3.5 text-[15px] text-neutral-on-surface ${errors.username || usernameAvailability === 'taken' ? 'border-danger-error' : 'border-surface-variant'} bg-surface-low`}
                    placeholder="usuario_123"
                    placeholderTextColor="#869585"
                    autoCapitalize="none"
                    autoCorrect={false}
                    onBlur={onBlur}
                    onChangeText={(text) => onChange(text.toLowerCase())}
                    value={value}
                  />
                )}
              />
              {errors.username ? (
                <Text className="font-ui mt-1 text-xs text-danger-error">{errors.username.message}</Text>
              ) : usernameAvailability === 'checking' ? (
                <Text className="font-ui text-xs mt-1 text-neutral-on-surface-variant">
                  Verificando disponibilidad...
                </Text>
              ) : usernameAvailability === 'taken' ? (
                <Text className="font-ui mt-1 text-xs text-danger-error">
                  Ese usuario ya está en uso, probá con otro.
                </Text>
              ) : usernameAvailability === 'available' ? (
                <Text className="font-ui text-xs mt-1 text-brand-primary">¡Disponible!</Text>
              ) : null}
            </View>

            {/* ZONE */}
            <ZoneSelectField
              label="Zona de juego principal"
              value={selectedZone || null}
              onChange={(zone) => setValue('zone', zone ?? '', { shouldValidate: true })}
              error={errors.zone?.message}
              /* La zona actual del perfil arriba de todo: en "editar" el caso más
                 común es abrir, mirar lo que hay y cerrar sin cambiar nada. */
              suggestedValue={profile?.zone ?? null}
            />

            {/* DATOS PERSONALES — mismo bloque que exige el onboarding (bug 2) */}
            <ProfileFormFields
              control={control}
              errors={errors}
              setValue={setValue}
              onOpenFavoriteTeamPicker={() => setShowFavoriteTeamPicker(true)}
              // F3: un perfil viejo sin género lo elige acá; con género, queda fijo.
              genderLocked={Boolean(profile?.gender)}
            />

            {/* POSITION */}
            <View>
              <Text className="font-uiBold mb-3 text-sm text-neutral-on-surface">Tu posición preferida</Text>
              <Controller
                control={control}
                name="position"
                render={({ field: { onChange, value } }) => (
                  <PitchSelector value={value} onChange={onChange} />
                )}
              />

              {/* Opción Flexible como lo pide el diseño */}
              <View className="flex-row items-center justify-center">
                <TouchableOpacity
                  activeOpacity={0.9}
                  onPress={() => setValue('position', 'CUALQUIERA', { shouldValidate: true })}
                  className={`min-h-[44px] justify-center rounded-lg border px-6 ${selectedPosition === 'CUALQUIERA' ? 'border-brand-primary bg-brand-primary/15' : 'bg-surface-low border-surface-variant'}`}
                >
                  <Text className={`font-uiBold text-sm ${selectedPosition === 'CUALQUIERA' ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`}>
                    {selectedPosition === 'CUALQUIERA' && <AppIcon family="material-community" name="check-circle" size={14} color="#50D675" />}
                    {selectedPosition === 'CUALQUIERA' ? ' Soy flexible' : 'Soy flexible'}
                  </Text>
                </TouchableOpacity>
              </View>

              {errors.position && <Text className="font-ui mt-1 text-xs text-danger-error text-center">{errors.position.message}</Text>}
            </View>
          </View>

          <View className="mt-6">
            {/* SAVE BUTTON */}
            <HeroButton
              onPress={handleSubmit(onSubmit)}
              label={loading ? 'Guardando...' : 'Guardar cambios'}
              isLoading={loading}
              disabled={!canSubmit}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <OptionPickerDialog
        visible={showFavoriteTeamPicker}
        title="Cuadro favorito"
        options={FAVORITE_TEAM_OPTIONS}
        searchable
        searchPlaceholder="Buscá tu club"
        noResultsLabel="No encontramos ese club. Elegí «Otro / No tengo»."
        selected={selectedFavoriteTeam}
        onClose={() => setShowFavoriteTeamPicker(false)}
        onSelect={(val) => setValue('favoriteTeam', val, { shouldValidate: true })}
      />

      {AlertComponent}
    </SafeAreaView>
  );
}
