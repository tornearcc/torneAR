import React from 'react';
import { ActivityIndicator, Text, TextInput, TouchableOpacity, View } from 'react-native';

import { ChoiceChip, SectionLabel } from '@/components/place-request/FormParts';
import { AppIcon } from '@/components/ui/AppIcon';
import { ZoneSelectField } from '@/components/ui/ZoneSelect';
import { TEAM_FORMATS } from '@/lib/ranking-params';
import { shortFormat } from '@/lib/rival-posts-utils';
import { VENUE_REQUEST_NOTES_MAX } from '@/lib/schemas/venueRequestSchema';

export type TeamFormatValue = (typeof TEAM_FORMATS)[number];
export type LocationMode = 'GPS' | 'MAPS_LINK';

interface Props {
  name: string;
  onNameChange: (value: string) => void;
  formats: TeamFormatValue[];
  onToggleFormat: (format: TeamFormatValue) => void;
  zone: string | null;
  onZoneChange: (zone: string | null) => void;
  suggestedZone: string | null;
  locationMode: LocationMode;
  onLocationModeChange: (mode: LocationMode) => void;
  gpsTaken: boolean;
  gpsLoading: boolean;
  onUseGps: () => void;
  mapsUrl: string;
  onMapsUrlChange: (value: string) => void;
  notes: string;
  onNotesChange: (value: string) => void;
}

const inputClass = 'rounded-xl bg-surface-low p-3 font-ui text-neutral-on-surface';

export function CourtRequestForm(props: Props) {
  const { locationMode } = props;

  return (
    <>
      <View className="mb-6">
        <SectionLabel>Nombre de la cancha</SectionLabel>
        <TextInput
          value={props.name}
          onChangeText={props.onNameChange}
          maxLength={80}
          placeholder="Ej: Complejo El Potrero"
          placeholderTextColor="#869585"
          className={inputClass}
        />
      </View>

      <View className="mb-6">
        <SectionLabel>Formatos</SectionLabel>
        <View className="flex-row flex-wrap gap-2">
          {TEAM_FORMATS.map((format) => (
            <ChoiceChip
              key={format}
              label={shortFormat(format)}
              active={props.formats.includes(format)}
              onPress={() => props.onToggleFormat(format)}
            />
          ))}
        </View>
      </View>

      <View className="mb-6">
        <ZoneSelectField
          value={props.zone}
          onChange={props.onZoneChange}
          label="Zona"
          placeholder="Elegí la zona"
          title="Zona de la cancha"
          suggestedValue={props.suggestedZone}
          hidePlaceRequest
        />
      </View>

      <View className="mb-6">
        <SectionLabel>¿Dónde queda?</SectionLabel>
        <View className="mb-3 flex-row gap-1 rounded-lg bg-surface-low p-1">
          {(['GPS', 'MAPS_LINK'] as const).map((mode) => (
            <TouchableOpacity
              key={mode}
              onPress={() => props.onLocationModeChange(mode)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityState={{ selected: locationMode === mode }}
              className={`flex-1 items-center rounded-lg py-2.5 ${locationMode === mode ? 'bg-brand-primary' : ''}`}
            >
              <Text
                className={`font-uiBold text-xs ${
                  locationMode === mode ? 'text-[#003914]' : 'text-neutral-on-surface-variant'
                }`}
              >
                {mode === 'GPS' ? 'Estoy en la cancha' : 'Link de Google Maps'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {locationMode === 'GPS' ? (
          <TouchableOpacity
            onPress={props.onUseGps}
            disabled={props.gpsLoading}
            activeOpacity={0.8}
            accessibilityRole="button"
            className="flex-row items-center gap-3 rounded-lg bg-surface-low p-3"
          >
            {props.gpsLoading ? (
              <ActivityIndicator size="small" color="#50D675" />
            ) : (
              <AppIcon
                family="material-community"
                name={props.gpsTaken ? 'check-circle' : 'crosshairs-gps'}
                size={20}
                color="#50D675"
              />
            )}
            <Text className="flex-1 font-ui text-sm text-neutral-on-surface">
              {props.gpsTaken ? 'Ubicación tomada ✓' : 'Usar mi ubicación'}
            </Text>
          </TouchableOpacity>
        ) : (
          <>
            <TextInput
              value={props.mapsUrl}
              onChangeText={props.onMapsUrlChange}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              placeholder="https://maps.app.goo.gl/…"
              placeholderTextColor="#869585"
              className={inputClass}
            />
            <Text className="mt-2 font-ui text-xs text-neutral-outline">
              En Google Maps buscá la cancha, tocá «Compartir» y copiá el link.
            </Text>
          </>
        )}
      </View>

      <View className="mb-6">
        <SectionLabel>Notas (opcional)</SectionLabel>
        <TextInput
          value={props.notes}
          onChangeText={props.onNotesChange}
          maxLength={VENUE_REQUEST_NOTES_MAX}
          multiline
          placeholder="Ej: la entrada es por la calle de atrás"
          placeholderTextColor="#869585"
          className={`font-ui ${inputClass} min-h-[72px]`}
          textAlignVertical="top"
        />
      </View>
    </>
  );
}
