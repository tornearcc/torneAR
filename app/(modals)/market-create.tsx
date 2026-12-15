import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, TextInput, ScrollView, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/ui/AppIcon';
import { AppDateTimePicker } from '@/components/ui/AppDateTimePicker';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { HeroButton } from '@/components/ui/HeroButton';
import { PitchSelector } from '@/components/ui/PitchSelector';
import { ZoneSelectSheet } from '@/components/ui/ZoneSelect';
import { MissingPlaceLink } from '@/components/ui/MissingPlaceLink';
import { ActiveTeamSelector } from '@/components/ui/ActiveTeamSelector';
import { useAuth } from '@/context/AuthContext';
import { useUI } from '@/context/UIContext';
import { useTeamStore } from '@/stores/teamStore';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';

import { Logger } from '@/lib/logger';
import { createTeamPost, createPlayerPost, fetchUserManagedTeams, ManagedTeam } from '@/lib/market-api';
import { TEAM_FORMAT_OPTIONS, TeamFormat } from '@/lib/team-options';
import { fetchVenuesByZoneName, VenueEntry } from '@/lib/venue-data';
import { useDistanceResolver } from '@/hooks/useDistanceResolver';
import {
  createTeamPostSchema,
  createPlayerPostSchema,
  MARKET_DESCRIPTION_MAX_LENGTH,
} from '@/lib/schemas/marketSchema';
import { TABLE_WIDTH } from '@/constants/layout';

type PostType = 'BUSCA_EQUIPO' | 'BUSCA_PARTIDO';

export default function MarketCreateModal() {
  const { type } = useLocalSearchParams<{ type: string }>();
  const creationType = type === 'PLAYER' ? 'PLAYER' : 'TEAM';

  const { user, profile } = useAuth();
  const { showAlert, showLoader, hideLoader } = useUI();
  const { activeTeamId, fetchMyTeams } = useTeamStore();

  const [managedTeams, setManagedTeams] = useState<ManagedTeam[]>([]);
  const [isLoadingTeams, setIsLoadingTeams] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Compartidos
  const [position, setPosition] = useState<string>('CUALQUIERA');
  const [description, setDescription] = useState('');

  // Específicos de Equipo
  const [matchDate, setMatchDate] = useState<Date | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [matchTime, setMatchTime] = useState<Date | null>(null);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [zone, setZone] = useState('');
  const [showZonePicker, setShowZonePicker] = useState(false);
  const [selectedVenue, setSelectedVenue] = useState<VenueEntry | null>(null);
  // Canchas de la última zona resuelta. Guardar la zona junto al resultado deja
  // derivar `venues` y `loadingVenues` en el render, sin encenderlos a mano al
  // arrancar cada carga (eso sería un setState síncrono dentro del efecto).
  const [venuesByZone, setVenuesByZone] = useState<{ zone: string; venues: VenueEntry[] } | null>(
    null,
  );
  const { label: distanceLabel } = useDistanceResolver();
  const [pitchType, setPitchType] = useState<TeamFormat | null>(null);

  // Específicos de Jugador
  const [playerPostType, setPlayerPostType] = useState<PostType>('BUSCA_EQUIPO');

  // ── Teclado vs. campo «Descripción» ──────────────────────────────────────
  // La descripción es el último campo del formulario y en Android el teclado la
  // tapaba mientras se escribía. Con edge-to-edge la ventana no se redimensiona,
  // así que el ScrollView conserva su alto completo: el teclado se dibuja encima
  // y no hay recorrido extra por el que desplazarse. El `padding` del KAV tampoco
  // aplica en Android (ver `useKeyboardAwareBottomInset`).
  //
  // El padding le da al ScrollView el recorrido que le falta, y el scroll acerca
  // el campo enfocado. Se scrollea al abrirse el teclado y no en el `onFocus`
  // porque en Android el alto recién se conoce con `keyboardDidShow`: antes de
  // eso el recorrido todavía no existe.
  const scrollRef = useRef<ScrollView>(null);
  const [isDescriptionFocused, setIsDescriptionFocused] = useState(false);
  const keyboardHeight = useKeyboardHeight();

  useEffect(() => {
    if (keyboardHeight === 0 || !isDescriptionFocused) return;
    const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(timer);
  }, [keyboardHeight, isDescriptionFocused]);

  // En iOS el KeyboardAvoidingView ya achica el contenedor; sumar el alto acá
  // abriría un hueco del tamaño del teclado.
  const scrollBottomPadding =
    Platform.OS === 'android' && keyboardHeight > 0 ? keyboardHeight + 24 : 100;

  useEffect(() => {
    if (!user) return;
    fetchUserManagedTeams(user.id)
      .then((teams) => {
        setManagedTeams(teams);
      })
      .catch((err: unknown) => {
        // Sin equipos gestionados el formulario sólo deja publicar como
        // jugador. Un fallo acá se ve igual que "no sos capitán de nadie".
        Logger.error('No se pudieron cargar los equipos que gestiona el usuario', {
          scope: 'market-create',
          authUserId: user.id,
          error: err,
        });
      })
      .finally(() => setIsLoadingTeams(false));
  }, [user]);

  useEffect(() => {
    if (profile?.id) {
      void fetchMyTeams(profile.id);
    }
  }, [profile?.id, fetchMyTeams]);

  const venues = venuesByZone?.zone === zone ? venuesByZone.venues : [];
  const loadingVenues = Boolean(zone) && venuesByZone?.zone !== zone;
  // `complex` era un estado que sólo se copiaba desde `selectedVenue`. Derivarlo
  // además arregla un caso: al deseleccionar la cancha el estado se quedaba con
  // el nombre viejo y el payload viajaba con `complex` cargado y `venueId`
  // vacío.
  const complex = selectedVenue?.name ?? '';

  // Cambiar de zona invalida la cancha elegida. Se ajusta durante el render y no
  // en un efecto para que no exista un frame con una cancha de la zona anterior
  // todavía seleccionada.
  const [venueZone, setVenueZone] = useState(zone);
  if (zone !== venueZone) {
    setVenueZone(zone);
    setSelectedVenue(null);
  }

  // Fetch venues when zone changes
  useEffect(() => {
    if (!zone) return;

    // El flag descarta la respuesta de una zona que ya no es la elegida: sin
    // esto una respuesta lenta pisaría la caché con la zona vieja y la lista
    // quedaría cargando para siempre.
    let cancelled = false;
    fetchVenuesByZoneName(zone)
      .then((list) => {
        if (!cancelled) setVenuesByZone({ zone, venues: list });
      })
      .catch((err: unknown) => {
        // Vaciar la lista es indistinguible de "esta zona no tiene canchas":
        // el usuario publica sin sede y nadie se entera de que la carga falló.
        Logger.warn('No se pudieron cargar las canchas de la zona; se muestra la lista vacía', {
          scope: 'market-create.fetchVenues',
          zone,
          error: err,
        });
        if (!cancelled) setVenuesByZone({ zone, venues: [] });
      });

    return () => {
      cancelled = true;
    };
  }, [zone]);

  const formatDate = (date: Date): string => {
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yyyy = date.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  };

  const formatLocalIsoDate = (date: Date): string => {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;

    setIsSubmitting(true);
    showLoader('Creando publicación...');
    try {
      if (creationType === 'TEAM') {
        const selectedTeamId = activeTeamId ?? managedTeams[0]?.id;
        const canPostWithSelectedTeam = !!selectedTeamId && managedTeams.some((team) => team.id === selectedTeamId);

        if (!canPostWithSelectedTeam || !selectedTeamId) {
          Logger.warn('No se pudo resolver un equipo gestionado para publicar', {
            scope: 'market-create',
            activeTeamId,
            selectedTeamId: selectedTeamId ?? null,
            managedTeamsCount: managedTeams.length,
          });
          showAlert('Error', 'Seleccioná en el header un equipo donde seas Capitán o Subcapitán.');
          setIsSubmitting(false);
          hideLoader();
          return;
        }

        const teamPostPayload = {
          teamId: selectedTeamId,
          positionWanted: position as any,
          pitchType: pitchType ?? undefined,
          matchDate: matchDate ? formatLocalIsoDate(matchDate) : '',
          matchTime: matchTime ? matchTime.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false }) : '',
          zone,
          complex,
          // Enlace al catálogo: es de donde salen las coordenadas del badge de
          // distancia. `undefined` si la cancha se escribió a mano.
          venueId: selectedVenue?.id,
          description,
        };
        const validation = createTeamPostSchema.safeParse(teamPostPayload);
        if (!validation.success) {
          showAlert('Error de validación', validation.error.issues[0].message);
          setIsSubmitting(false);
          hideLoader();
          return;
        }

        await createTeamPost(teamPostPayload);
        Logger.info('Publicación de equipo creada en el mercado', {
          scope: 'market-create',
          teamId: teamPostPayload.teamId,
          zone,
        });
        showAlert('¡Éxito!', 'La publicación del equipo ha sido creada.');
        router.back();
      } else {
        const playerPostPayload = {
          postType: playerPostType,
          position: position as any,
          description,
        };
        const validation = createPlayerPostSchema.safeParse(playerPostPayload);
        if (!validation.success) {
          showAlert('Error de validación', validation.error.issues[0].message);
          setIsSubmitting(false);
          hideLoader();
          return;
        }

        await createPlayerPost(playerPostPayload);
        Logger.info('Publicación de jugador creada en el mercado', {
          scope: 'market-create',
          postType: playerPostType,
          profileId: profile?.id,
        });
        showAlert('¡Éxito!', 'Has publicado tu búsqueda correctamente.');
        router.back();
      }

    } catch (err) {
      // El alert genérico no dice nada: sin log, un fallo de RLS y uno de red
      // producen el mismo mensaje y no hay forma de saber cuál fue.
      Logger.error('No se pudo crear la publicación del mercado', {
        scope: 'market-create',
        creationType,
        error: err,
      });
      showAlert('Error', 'Hubo un problema al crear la publicación.');
    } finally {
      setIsSubmitting(false);
      hideLoader();
    }
  };

  return (
    // Sin `edges={['top']}`: el inset superior ya lo aplica SecondaryHeader.
    <SafeAreaView className="flex-1 bg-surface-base" edges={['bottom']}>
      <SecondaryHeader
        title={creationType === 'TEAM' ? 'Buscar jugador' : 'Buscar equipo o partido'}
        rightSlot={creationType === 'TEAM' ? <ActiveTeamSelector /> : null}
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
      <ScrollView
        ref={scrollRef}
        className="flex-1 px-4 pt-[18px]"
        contentContainerStyle={{ ...TABLE_WIDTH, paddingBottom: scrollBottomPadding }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >

        {/* --- CAMPOS EXCLUSIVOS DE EQUIPO --- */}
        {creationType === 'TEAM' && (
          <View>
            {isLoadingTeams ? (
              <ActivityIndicator size="large" color="#50D675" className="mb-6" />
            ) : managedTeams.length === 0 ? (
              <View className="mb-6 rounded-lg bg-danger-error/10 p-4">
                <Text className="mb-1 font-uiBold text-sm text-danger-error">Acceso restringido</Text>
                <Text className="font-ui text-[13px] leading-5 text-neutral-on-surface-variant">
                  Debés ser Capitán o Subcapitán de un equipo para crear esta publicación.
                </Text>
              </View>
            ) : null}

            <View className="mb-6">
              <Text className="mb-0.5 font-displayBlack text-lg uppercase text-neutral-on-surface">¿Es para un partido específico?</Text>
              <Text className="text-neutral-on-surface-variant font-ui mb-4 text-[13px] leading-5">Completá estos datos si les falta 1 para jugar pronto. Dejalo en blanco si buscan fijo.</Text>

              <View className="mb-4">
                <Text className="mb-2 font-uiBold text-sm text-neutral-on-surface">Día</Text>
                <View className="min-h-[48px] flex-row items-center rounded-lg border border-surface-variant bg-surface-low">
                  <TouchableOpacity
                    onPress={() => setShowDatePicker(true)}
                    activeOpacity={0.7}
                    className="flex-1 px-4 py-3"
                  >
                    <Text className={`font-ui text-[15px] ${matchDate ? 'text-neutral-on-surface' : 'text-neutral-outline'}`}>
                      {matchDate ? formatDate(matchDate) : 'Seleccionar fecha'}
                    </Text>
                  </TouchableOpacity>
                  {matchDate && (
                    <TouchableOpacity
                      onPress={() => setMatchDate(null)}
                      activeOpacity={0.7}
                      className="px-3 py-3"
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <AppIcon family="material-icons" name="close" size={16} color="#869585" />
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              <View className="mb-4">
                <Text className="mb-2 font-uiBold text-sm text-neutral-on-surface">Hora</Text>
                <View className="min-h-[48px] flex-row items-center rounded-lg border border-surface-variant bg-surface-low">
                  <TouchableOpacity
                    onPress={() => setShowTimePicker(true)}
                    activeOpacity={0.7}
                    className="flex-1 px-4 py-3"
                  >
                    <Text className={`font-ui text-[15px] ${matchTime ? 'text-neutral-on-surface' : 'text-neutral-outline'}`}>
                      {matchTime
                        ? `${matchTime.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })} hs`
                        : 'Seleccionar hora'}
                    </Text>
                  </TouchableOpacity>
                  {matchTime && (
                    <TouchableOpacity
                      onPress={() => setMatchTime(null)}
                      activeOpacity={0.7}
                      className="px-3 py-3"
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <AppIcon family="material-icons" name="close" size={16} color="#869585" />
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              <View>
                <Text className="mb-2 font-uiBold text-sm text-neutral-on-surface">Zona</Text>
                <TouchableOpacity
                  onPress={() => setShowZonePicker(true)}
                  activeOpacity={0.7}
                  className="min-h-[48px] flex-row items-center justify-between rounded-lg border border-surface-variant bg-surface-low px-4"
                >
                  <Text className={`font-ui text-[15px] ${zone ? 'text-neutral-on-surface' : 'text-neutral-outline'}`}>
                    {zone || 'Seleccionar zona'}
                  </Text>
                  <AppIcon family="material-icons" name="arrow-drop-down" size={20} color="#869585" />
                </TouchableOpacity>
              </View>

              <View className="mt-4">
                <Text className="mb-2 font-uiBold text-sm text-neutral-on-surface">Complejo (opcional)</Text>
                {zone ? (
                  loadingVenues ? (
                    <ActivityIndicator size="small" color="#50D675" style={{ alignSelf: 'flex-start', marginTop: 4 }} />
                  ) : venues.length === 0 ? (
                    <View className="gap-2">
                      <View>
                        <Text className="font-ui text-[13px] text-neutral-on-surface-variant">Sin complejos registrados en esta zona</Text>
                      </View>
                      <MissingPlaceLink kind="cancha" surface="market_create" zone={zone} variant="card" />
                    </View>
                  ) : (
                    <View className="gap-2">
                      {venues.map((v) => (
                        <TouchableOpacity
                          key={v.id}
                          onPress={() => setSelectedVenue(selectedVenue?.id === v.id ? null : v)}
                          activeOpacity={0.8}
                          className={`min-h-[52px] justify-center rounded-lg border px-4 py-2.5 ${selectedVenue?.id === v.id ? 'border-brand-primary bg-brand-primary/10' : 'border-surface-variant'}`}
                        >
                          <View className="flex-row items-center gap-3">
                            <View className={`h-5 w-5 items-center justify-center rounded-full border-2 ${selectedVenue?.id === v.id ? 'border-brand-primary' : 'border-neutral-outline'}`}>
                              {selectedVenue?.id === v.id && (
                                <View className="h-2.5 w-2.5 rounded-full bg-brand-primary" />
                              )}
                            </View>
                            <View className="flex-1">
                              <View className="flex-row items-center justify-between gap-2">
                                <Text className="font-uiBold flex-1 text-sm text-neutral-on-surface">{v.name}</Text>
                                {/* Misma resolución que el Mercado y la propuesta
                                    de partido: sin esto el usuario elegía a ciegas
                                    y recién veía la distancia con el aviso ya
                                    publicado. */}
                                {(() => {
                                  const distance = distanceLabel({
                                    coords: v.lat != null && v.lng != null ? { lat: v.lat, lng: v.lng } : null,
                                    zone,
                                    complex: v.name,
                                  });
                                  return distance ? (
                                    <Text className="font-ui text-[11px] text-brand-primary">{distance}</Text>
                                  ) : null;
                                })()}
                              </View>
                              {v.address && (
                                <Text className="font-ui text-xs text-neutral-on-surface-variant">{v.address}</Text>
                              )}
                            </View>
                          </View>
                        </TouchableOpacity>
                      ))}
                      <MissingPlaceLink kind="cancha" surface="market_create" zone={zone} />
                    </View>
                  )
                ) : (
                  /* Sin texto libre: el complejo sale sólo del catálogo `venues`.
                     Escribirlo a mano generaba predios fantasma que no matchean
                     con ninguna cancha real ni tienen coordenadas. */
                  <View>
                    <Text className="font-ui text-[13px] text-neutral-on-surface-variant">
                      Elegí una zona para ver sus complejos
                    </Text>
                  </View>
                )}
              </View>

              <View className="mt-4">
                <Text className="mb-2 font-uiBold text-sm text-neutral-on-surface">Tipo de cancha (opcional)</Text>
                <View className="flex-row flex-wrap gap-2">
                  {TEAM_FORMAT_OPTIONS.map((item) => {
                    const active = pitchType === item.value;
                    return (
                      <TouchableOpacity
                        key={item.value}
                        onPress={() => setPitchType(active ? null : item.value)}
                        activeOpacity={0.75}
                        className={`min-h-[40px] justify-center rounded-lg border px-3.5 ${active ? 'border-brand-primary bg-brand-primary/15' : 'border-transparent bg-surface-high'}`}
                      >
                        <Text className={`font-uiBold text-[13px] ${active ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`}>
                          {item.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </View>
          </View>
        )}

        {/* --- CAMPOS EXCLUSIVOS DE JUGADOR --- */}
        {creationType === 'PLAYER' && (
          <View className="mb-6">
            <Text className="mb-2 font-uiBold text-sm text-neutral-on-surface">¿Qué estás buscando?</Text>
            <View className="flex-row gap-2.5">
              <TouchableOpacity
                onPress={() => setPlayerPostType('BUSCA_EQUIPO')}
                activeOpacity={0.8}
                className={`min-h-[48px] flex-1 items-center justify-center rounded-lg border px-2 ${playerPostType === 'BUSCA_EQUIPO' ? 'border-brand-primary bg-brand-primary/10' : 'border-surface-variant'}`}
              >
                <Text className={`font-uiBold text-center text-sm ${playerPostType === 'BUSCA_EQUIPO' ? 'text-brand-primary' : 'text-neutral-on-surface'}`}>
                  Un equipo
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setPlayerPostType('BUSCA_PARTIDO')}
                activeOpacity={0.8}
                className={`min-h-[48px] flex-1 items-center justify-center rounded-lg border px-2 ${playerPostType === 'BUSCA_PARTIDO' ? 'border-brand-primary bg-brand-primary/10' : 'border-surface-variant'}`}
              >
                <Text className={`font-uiBold text-center text-sm ${playerPostType === 'BUSCA_PARTIDO' ? 'text-brand-primary' : 'text-neutral-on-surface'}`}>
                  Un partido
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* --- CAMPOS COMPARTIDOS --- */}
        <View className="mb-6">
          <Text className="mb-3 font-uiBold text-sm text-neutral-on-surface">
            {creationType === 'TEAM' ? 'Posición buscada' : 'Mi posición'}
          </Text>
          {/* @ts-ignore */}
          <PitchSelector value={position} onChange={(val) => setPosition(val)} />
          <TouchableOpacity
            className={`min-h-[44px] items-center justify-center self-center rounded-lg border px-5 ${position === 'CUALQUIERA' ? 'border-brand-primary bg-brand-primary/15' : 'border-surface-variant bg-surface-low'}`}
            onPress={() => setPosition('CUALQUIERA')}
            activeOpacity={0.7}
          >
            <Text className={`font-uiBold text-center text-sm ${position === 'CUALQUIERA' ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`}>
              {creationType === 'TEAM' ? 'Cualquier posición' : 'Soy flexible'}
            </Text>
          </TouchableOpacity>
        </View>

        <View className="mb-6">
          <View className="flex-row items-center justify-between mb-2">
            <Text className="font-uiBold text-sm text-neutral-on-surface">Descripción (opcional)</Text>
            <Text className="text-neutral-on-surface-variant font-ui text-xs">
              {description.length}/{MARKET_DESCRIPTION_MAX_LENGTH}
            </Text>
          </View>
          <TextInput
            value={description}
            onChangeText={setDescription}
            onFocus={() => setIsDescriptionFocused(true)}
            onBlur={() => setIsDescriptionFocused(false)}
            multiline
            numberOfLines={4}
            maxLength={MARKET_DESCRIPTION_MAX_LENGTH}
            placeholder={creationType === 'TEAM' ? "Ej: Buscamos arquero con experiencia para torneo los sábados..." : "Ej: Juego de 5, tengo disponibilidad por la noche..."}
            placeholderTextColor="#869585"
            className="font-ui min-h-[100px] rounded-lg border border-surface-variant bg-surface-low p-4 text-[15px] text-neutral-on-surface"
            textAlignVertical="top"
          />
        </View>

        <HeroButton
          label="Crear publicación"
          onPress={handleSubmit}
          disabled={isSubmitting || (creationType === 'TEAM' && managedTeams.length === 0)}
        />

      </ScrollView>
      </KeyboardAvoidingView>

      <ZoneSelectSheet
        visible={showZonePicker}
        onClose={() => setShowZonePicker(false)}
        selectedValue={zone || null}
        onSelect={(selected) => setZone(selected.value)}
        title="Zona del partido"
        suggestedValue={profile?.zone ?? null}
      />

      <AppDateTimePicker
        visible={showDatePicker}
        value={matchDate ?? new Date()}
        mode="date"
        title="Día del partido"
        minimumDate={new Date()}
        onCancel={() => setShowDatePicker(false)}
        onConfirm={(date) => {
          setShowDatePicker(false);
          setMatchDate(date);
        }}
      />

      <AppDateTimePicker
        visible={showTimePicker}
        value={matchTime ?? new Date()}
        mode="time"
        title="Hora del partido"
        onCancel={() => setShowTimePicker(false)}
        onConfirm={(date) => {
          setShowTimePicker(false);
          setMatchTime(date);
        }}
      />
    </SafeAreaView>
  );
}
