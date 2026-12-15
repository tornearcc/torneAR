import React, { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CityRequestForm } from '@/components/place-request/CityRequestForm';
import {
  CourtRequestForm,
  type LocationMode,
  type TeamFormatValue,
} from '@/components/place-request/CourtRequestForm';
import { MyRequestsList } from '@/components/place-request/MyRequestsList';
import { HeroButton } from '@/components/ui/HeroButton';
import { OptionPickerDialog } from '@/components/ui/OptionPickerDialog';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { useAuth } from '@/context/AuthContext';
import { useUI } from '@/context/UIContext';
import { getCheckinLocation } from '@/lib/checkin-location';
import { Logger } from '@/lib/logger';
import { PROVINCES, type Province, venueRequestSchema } from '@/lib/schemas/venueRequestSchema';
import { createVenueRequest, fetchMyVenueRequests, type MyVenueRequest } from '@/lib/venue-requests-api';
import { TABLE_WIDTH } from '@/constants/layout';

type Kind = 'CANCHA' | 'CIUDAD';

function isProvince(value: string): value is Province {
  return (PROVINCES as readonly string[]).includes(value);
}

/**
 * «Sumar una cancha o ciudad» (10/12). Llega desde `MissingPlaceLink` con
 * `kind` (`cancha` | `zona`) y, si los hay, la zona elegida y lo que buscó.
 * El pedido queda en `venue_requests`; lo resolvemos desde el panel y la
 * persona se entera por notificación.
 */
export default function PlaceRequestModal() {
  const params = useLocalSearchParams<{ kind?: string; zone?: string; query?: string }>();
  const { profile } = useAuth();
  const { showAlert, showLoader, hideLoader } = useUI();

  const [kind, setKind] = useState<Kind>(params.kind === 'zona' ? 'CIUDAD' : 'CANCHA');
  const [courtName, setCourtName] = useState(params.kind === 'cancha' ? params.query ?? '' : '');
  const [cityName, setCityName] = useState(params.kind === 'zona' ? params.query ?? '' : '');
  const [formats, setFormats] = useState<TeamFormatValue[]>([]);
  const [zone, setZone] = useState<string | null>(params.zone ?? profile?.zone ?? null);
  const [locationMode, setLocationMode] = useState<LocationMode>('GPS');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [mapsUrl, setMapsUrl] = useState('');
  const [province, setProvince] = useState<Province | null>(null);
  const [provincePickerOpen, setProvincePickerOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [myRequests, setMyRequests] = useState<MyVenueRequest[]>([]);

  const loadMyRequests = useCallback(async () => {
    try {
      setMyRequests(await fetchMyVenueRequests());
    } catch (error) {
      Logger.warn('No se pudieron cargar los pedidos propios', { scope: 'place-request.load', error });
    }
  }, []);

  // Al volver a la pantalla (por ejemplo desde la notificación de que se
  // resolvió un pedido) se recarga, así «Mis pedidos» no queda viejo.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      fetchMyVenueRequests()
        .then((rows) => {
          if (!cancelled) setMyRequests(rows);
        })
        .catch((error) => {
          Logger.warn('No se pudieron cargar los pedidos propios', { scope: 'place-request.load', error });
        });
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const toggleFormat = (format: TeamFormatValue) =>
    setFormats((prev) => (prev.includes(format) ? prev.filter((f) => f !== format) : [...prev, format]));

  const handleUseGps = async () => {
    setGpsLoading(true);
    const result = await getCheckinLocation();
    setGpsLoading(false);
    if (result.ok) {
      setCoords(result.coords);
    } else {
      showAlert('No pudimos tomar tu ubicación', result.message);
    }
  };

  const buildDraft = () =>
    kind === 'CIUDAD'
      ? { kind, name: cityName, province: province ?? undefined, notes }
      : {
          kind,
          name: courtName,
          formats,
          zone: zone ?? '',
          location:
            locationMode === 'GPS'
              ? coords
                ? { source: 'GPS' as const, lat: coords.lat, lng: coords.lng }
                : undefined
              : { source: 'MAPS_LINK' as const, mapsUrl },
          notes,
        };

  const handleSubmit = async () => {
    const parsed = venueRequestSchema.safeParse(buildDraft());
    if (!parsed.success) {
      const missingLocation = kind === 'CANCHA' && locationMode === 'GPS' && !coords;
      showAlert(
        'Falta un dato',
        missingLocation
          ? 'Tocá «Usar mi ubicación» estando en la cancha, o pegá el link de Google Maps.'
          : parsed.error.issues[0]?.message ?? 'Revisá los datos.',
      );
      return;
    }

    setSubmitting(true);
    showLoader('Enviando pedido...');
    const result = await createVenueRequest(parsed.data);
    hideLoader();
    setSubmitting(false);

    if (!result.ok) {
      showAlert('No pudimos enviarlo', result.message);
      return;
    }

    showAlert(
      'Listo',
      'Lo revisamos y te avisamos por notificación. Mientras tanto podés arreglar un amistoso escribiendo el lugar a mano.',
    );
    setCourtName('');
    setCityName('');
    setFormats([]);
    setCoords(null);
    setMapsUrl('');
    setNotes('');
    loadMyRequests();
  };

  return (
    <SafeAreaView className="flex-1 bg-surface-base" edges={['bottom']}>
      <SecondaryHeader title={kind === 'CANCHA' ? 'Sumar una cancha' : 'Sumar una ciudad'} />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
        <ScrollView
          className="flex-1 px-5 pt-5"
          contentContainerStyle={{ ...TABLE_WIDTH, paddingBottom: 48 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View className="mb-5 flex-row gap-1 rounded-lg bg-surface-low p-1">
            {(['CANCHA', 'CIUDAD'] as const).map((value) => (
              <TouchableOpacity
                key={value}
                onPress={() => setKind(value)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityState={{ selected: kind === value }}
                className={`flex-1 items-center rounded-lg py-2.5 ${kind === value ? 'bg-brand-primary' : ''}`}
              >
                <Text
                  className={`font-uiBold text-xs ${kind === value ? 'text-[#003914]' : 'text-neutral-on-surface-variant'}`}
                >
                  {value === 'CANCHA' ? 'Falta una cancha' : 'Falta mi ciudad'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text className="mb-6 font-ui text-sm leading-5 text-neutral-on-surface-variant">
            {kind === 'CANCHA'
              ? 'Contanos cuál es y dónde queda. La revisamos y, cuando esté, te avisamos para que la elijas en tus partidos.'
              : 'Decinos tu ciudad y la provincia. Cuando la sumemos con sus canchas te avisamos.'}
          </Text>

          {kind === 'CANCHA' ? (
            <CourtRequestForm
              name={courtName}
              onNameChange={setCourtName}
              formats={formats}
              onToggleFormat={toggleFormat}
              zone={zone}
              onZoneChange={setZone}
              suggestedZone={profile?.zone ?? null}
              locationMode={locationMode}
              onLocationModeChange={setLocationMode}
              gpsTaken={coords !== null}
              gpsLoading={gpsLoading}
              onUseGps={handleUseGps}
              mapsUrl={mapsUrl}
              onMapsUrlChange={setMapsUrl}
              notes={notes}
              onNotesChange={setNotes}
            />
          ) : (
            <CityRequestForm
              name={cityName}
              onNameChange={setCityName}
              province={province}
              onOpenProvincePicker={() => setProvincePickerOpen(true)}
              notes={notes}
              onNotesChange={setNotes}
            />
          )}

          <HeroButton label="Enviar pedido" onPress={handleSubmit} isLoading={submitting} />

          <View className="mt-8">
            <MyRequestsList requests={myRequests} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <OptionPickerDialog
        visible={provincePickerOpen}
        title="Provincia"
        options={PROVINCES}
        searchable
        searchPlaceholder="Buscá la provincia"
        selected={province ?? undefined}
        onClose={() => setProvincePickerOpen(false)}
        onSelect={(value) => {
          if (isProvince(value)) setProvince(value);
          setProvincePickerOpen(false);
        }}
      />
    </SafeAreaView>
  );
}
