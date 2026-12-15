import { useEffect, useRef, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActivityIndicator, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppIcon } from '@/components/ui/AppIcon';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { useAuth } from '@/context/AuthContext';
import { useTeamStore } from '@/stores/teamStore';
import { getGenericSupabaseErrorMessage } from '@/lib/auth-error-messages';
import { TEAM_CATEGORY_OPTIONS, TEAM_FORMAT_OPTIONS, TeamCategory, TeamFormat } from '@/lib/team-options';
import { createTeam, type CreatedTeam } from '@/lib/team-create-data';
import { TeamCreatedInvite } from '@/components/team-create/TeamCreatedInvite';
import { ZoneSelectField } from '@/components/ui/ZoneSelect';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import { Logger } from '@/lib/logger';
import {
  fetchAmbassadorProgramEnabled,
  fetchTeamCreateAmbassadorPrefill,
  setTeamAmbassador,
  teamAmbassadorOutcomeMessage,
} from '@/lib/ambassador-data';
import { TABLE_WIDTH } from '@/constants/layout';

export default function TeamCreateScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const { fetchMyTeams } = useTeamStore();
  const { showAlert, AlertComponent } = useCustomAlert();

  const [name, setName] = useState('');
  const [zone, setZone] = useState(profile?.zone ?? '');
  const [category, setCategory] = useState<TeamCategory>('MIXTO');
  const [format, setFormat] = useState<TeamFormat>('FUTBOL_7');
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Con el equipo creado, la pantalla pasa a «invitá a tus amigos» (P3-52).
  const [created, setCreated] = useState<{ team: CreatedTeam; note: string | null } | null>(null);
  const [ambassadorEnabled, setAmbassadorEnabled] = useState(false);
  const [ambassadorUsername, setAmbassadorUsername] = useState('');
  // Si el usuario ya escribió algo, el prefill (que llega async) no lo pisa.
  const ambassadorTouched = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const enabled = await fetchAmbassadorProgramEnabled();
      if (cancelled || !enabled) return;
      setAmbassadorEnabled(true);
      const prefill = await fetchTeamCreateAmbassadorPrefill();
      if (!cancelled && prefill && !ambassadorTouched.current) {
        setAmbassadorUsername(prefill);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /*
   * `useState(profile?.zone ?? '')` solo se evalua en el primer render. Si esta
   * pantalla monta antes de que AuthContext termine de hidratar el perfil —
   * escenario real en cold start o al entrar rapido desde HomeOnboardingState —
   * `zone` quedaba en '' para siempre y el usuario veia "Selecciona una zona"
   * aunque su perfil ya tuviera una.
   *
   * Hidratamos una sola vez y nunca pisamos una eleccion del usuario: si ya
   * eligio zona antes de que llegara el perfil, el updater funcional la respeta.
   * Sin ese guard, un refreshProfile() posterior le revertiria la seleccion.
   */
  // El flag va en estado y no en una ref porque se lee durante el render: la
  // hidratacion se resuelve en el mismo commit en que llega el perfil, sin un
  // frame con el campo de zona todavia vacio.
  const [zoneHydrated, setZoneHydrated] = useState(false);

  const profileZone = profile?.zone;
  if (!zoneHydrated && profileZone) {
    setZoneHydrated(true);
    setZone((current) => (current.trim() ? current : profileZone));
  }

  const handleCreateTeam = async () => {
    if (!profile) {
      showAlert('Perfil no disponible', 'Necesitás completar tu perfil para crear un equipo.');
      return;
    }

    const sanitizedName = name.trim();
    const sanitizedZone = zone.trim();

    if (sanitizedName.length < 3) {
      showAlert('Nombre inválido', 'El nombre del equipo debe tener al menos 3 caracteres.');
      return;
    }
    if (!sanitizedZone) {
      showAlert('Zona requerida', 'Ingresá una zona para el equipo.');
      return;
    }

    try {
      setIsSubmitting(true);
      const teamData = await createTeam(profile.id, sanitizedName, sanitizedZone, category, format);

      Logger.info('Equipo creado', {
        scope: 'team-create.handleCreateTeam',
        teamId: teamData.id,
        captainProfileId: profile.id,
        zone: sanitizedZone,
        category,
        format,
      });

      // El equipo ya existe: si el embajador no se puede vincular, sólo se avisa.
      let ambassadorNote: string | null = null;
      if (ambassadorEnabled && ambassadorUsername.trim()) {
        const outcome = await setTeamAmbassador(teamData.id, ambassadorUsername);
        ambassadorNote = teamAmbassadorOutcomeMessage(outcome) || null;
      }

      // Invitar se ofrece acá, en el momento: 835 de 996 equipos tienen un solo
      // jugador. Al salir va a Inicio, donde sigue «Completá tu equipo».
      setCreated({ team: teamData, note: ambassadorNote });
      void fetchMyTeams(profile.id);
    } catch (error: unknown) {
      Logger.error('No se pudo crear el equipo', {
        scope: 'team-create.handleCreateTeam',
        captainProfileId: profile.id,
        zone: sanitizedZone,
        category,
        format,
        code: (error as { code?: string }).code,
        error,
      });
      const fallbackMessage = (error as { code?: string }).code === '42501'
        ? 'No tenés permisos para crear equipos. Cerrá sesión, volvé a entrar e intentá de nuevo.'
        : 'No se pudo crear el equipo. Intentá de nuevo.';
      showAlert('Error al crear equipo', getGenericSupabaseErrorMessage(error, fallbackMessage));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (created) {
    return <TeamCreatedInvite team={created.team} note={created.note} profile={profile ?? null} onDone={() => router.replace('/(tabs)')} />;
  }

  return (
    // `edges={['bottom']}`: el inset superior ya lo aplica SecondaryHeader.
    <SafeAreaView edges={['bottom']} className="flex-1 bg-surface-base">
      <SecondaryHeader
        title="Crear equipo"
        subtitle="Definí la identidad de tu equipo y empezá a competir."
      />

      <ScrollView className="px-4" contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 18, paddingBottom: 36 }}>
        <View className="gap-5">
          <View>
            <Text className="font-uiBold mb-2 text-sm text-neutral-on-surface">Nombre del equipo</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Ej: Barrio FC"
              placeholderTextColor="#869585"
              className="font-ui rounded-lg border border-surface-variant bg-surface-low px-4 py-3.5 text-[15px] text-neutral-on-surface"
              maxLength={36}
            />
          </View>

          <ZoneSelectField
            label="Zona"
            value={zone || null}
            onChange={(selected) => setZone(selected ?? '')}
            title="Zona del equipo"
            suggestedValue={profile?.zone ?? null}
          />

          <View>
            <Text className="font-uiBold mb-2 text-sm text-neutral-on-surface">Categoría</Text>
            <View className="flex-row flex-wrap gap-2">
              {TEAM_CATEGORY_OPTIONS.map((option) => {
                const active = category === option.value;
                return (
                  <TouchableOpacity
                    key={option.value}
                    onPress={() => setCategory(option.value)}
                    activeOpacity={0.9}
                    className={`min-h-[40px] justify-center rounded-lg border px-3.5 ${active ? 'border-brand-primary bg-brand-primary/15' : 'border-transparent bg-surface-high'}`}
                  >
                    <Text className={`font-uiBold text-[13px] ${active ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`}>{option.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View>
            <Text className="font-uiBold mb-2 text-sm text-neutral-on-surface">Formato principal</Text>
            <View className="flex-row flex-wrap gap-2">
              {TEAM_FORMAT_OPTIONS.map((option) => {
                const active = format === option.value;
                return (
                  <TouchableOpacity
                    key={option.value}
                    onPress={() => setFormat(option.value)}
                    activeOpacity={0.9}
                    className={`min-h-[40px] justify-center rounded-lg border px-3.5 ${active ? 'border-brand-primary bg-brand-primary/15' : 'border-transparent bg-surface-high'}`}
                  >
                    <Text className={`font-uiBold text-[13px] ${active ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`}>{option.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {ambassadorEnabled ? (
            <View>
              <Text className="font-uiBold mb-2 text-sm text-neutral-on-surface">¿Quién los invitó? (opcional)</Text>
              <TextInput
                value={ambassadorUsername}
                onChangeText={(text) => {
                  ambassadorTouched.current = true;
                  setAmbassadorUsername(text);
                }}
                placeholder="Usuario del embajador"
                placeholderTextColor="#869585"
                autoCapitalize="none"
                autoCorrect={false}
                className="font-ui rounded-lg border border-surface-variant bg-surface-low px-4 py-3.5 text-[15px] text-neutral-on-surface"
                maxLength={40}
              />
              <Text className="font-ui mt-2 text-xs text-neutral-on-surface-variant">Si un embajador te pasó TorneAR, poné su usuario. Podés cargarlo ahora o en las próximas 24 horas desde la gestión del equipo, si todavía no jugaron.</Text>
            </View>
          ) : null}
        </View>

        <TouchableOpacity
          disabled={isSubmitting}
          onPress={handleCreateTeam}
          activeOpacity={0.9}
          className={`mt-7 min-h-[50px] flex-row items-center justify-center rounded-lg ${isSubmitting ? 'bg-brand-primary/45' : 'bg-brand-primary'}`}
        >
          {isSubmitting ? (
            <ActivityIndicator size="small" color="#003914" />
          ) : (
            <>
              <AppIcon family="material-community" name="shield-plus" size={18} color="#003914" />
              <Text className="font-uiBold ml-2 text-base text-[#003914]">Crear equipo</Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>

      {AlertComponent}
    </SafeAreaView>
  );
}