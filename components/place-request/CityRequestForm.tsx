import React, { useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';

import { SectionLabel } from '@/components/place-request/FormParts';
import { AppIcon } from '@/components/ui/AppIcon';
import { OptionPickerDialog } from '@/components/ui/OptionPickerDialog';
import { PROVINCES, type Province, VENUE_REQUEST_NOTES_MAX } from '@/lib/schemas/venueRequestSchema';

interface Props {
  name: string;
  onNameChange: (value: string) => void;
  province: Province | null;
  onProvinceChange: (value: Province) => void;
  notes: string;
  onNotesChange: (value: string) => void;
}

const inputClass = 'rounded-xl bg-surface-low p-3 font-ui text-neutral-on-surface';

function isProvince(value: string): value is Province {
  return (PROVINCES as readonly string[]).includes(value);
}

export function CityRequestForm(props: Props) {
  const [pickerOpen, setPickerOpen] = useState(false);

  return (
    <>
      <View className="mb-6">
        <SectionLabel>Ciudad o localidad</SectionLabel>
        <TextInput
          value={props.name}
          onChangeText={props.onNameChange}
          maxLength={80}
          placeholder="Ej: Recreo"
          placeholderTextColor="#869585"
          className={inputClass}
        />
      </View>

      <View className="mb-6">
        <SectionLabel>Provincia</SectionLabel>
        <TouchableOpacity
          onPress={() => setPickerOpen(true)}
          activeOpacity={0.7}
          accessibilityRole="button"
          className="flex-row items-center justify-between rounded-xl bg-surface-low p-3"
        >
          <Text className={`font-ui ${props.province ? 'text-neutral-on-surface' : 'text-neutral-outline'}`}>
            {props.province ?? 'Elegí la provincia'}
          </Text>
          <AppIcon family="material-community" name="chevron-down" size={18} color="#869585" />
        </TouchableOpacity>
      </View>

      <View className="mb-6">
        <SectionLabel>Notas (opcional)</SectionLabel>
        <TextInput
          value={props.notes}
          onChangeText={props.onNotesChange}
          maxLength={VENUE_REQUEST_NOTES_MAX}
          multiline
          placeholder="Ej: hay 3 complejos de F5 en el centro"
          placeholderTextColor="#869585"
          className={`${inputClass} min-h-[72px]`}
          textAlignVertical="top"
        />
      </View>

      <OptionPickerDialog
        visible={pickerOpen}
        title="Provincia"
        options={PROVINCES}
        searchable
        searchPlaceholder="Buscá la provincia"
        selected={props.province ?? undefined}
        onClose={() => setPickerOpen(false)}
        onSelect={(value) => {
          if (isProvince(value)) props.onProvinceChange(value);
          setPickerOpen(false);
        }}
      />
    </>
  );
}
