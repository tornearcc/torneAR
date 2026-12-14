import { useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { TeamShield } from '@/components/ui/TeamShield';
import { AppIcon } from '@/components/ui/AppIcon';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import { resizeForUpload } from '@/lib/image-resize';
import { uploadTournamentShield } from '@/lib/tournaments-api';
import { Logger } from '@/lib/logger';
import { ShieldPresetPicker } from './ShieldPresetPicker';

interface Props {
  value: string | null;
  onChange: (path: string) => void;
  /** Nombre para las iniciales cuando todavía no hay escudo. */
  name: string;
  showError: (message: string) => void;
}

/**
 * Logo del torneo o escudo de un equipo sin cuenta (etapa 4): subir una foto
 * propia o elegir uno de los prediseñados. Devuelve la ruta del archivo; quien
 * lo usa decide cuándo guardarla.
 */
export function ShieldEditor({ value, onChange, name, showError }: Props) {
  const [uploading, setUploading] = useState(false);

  const pick = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        showError('Necesitamos permiso para ver tus fotos.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.9,
      });
      if (result.canceled || !result.assets[0]) return;
      setUploading(true);
      const { uri, mimeType } = await resizeForUpload(result.assets[0]);
      const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
      const r = await uploadTournamentShield(base64, mimeType);
      if (r.error !== null) showError(r.error);
      else onChange(r.data);
    } catch (error) {
      Logger.warn('Torneos: no se pudo subir el logo', { error: String(error) });
      showError('No se pudo subir la foto. Probá con otra.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <View className="gap-3">
      <View className="flex-row items-center gap-3">
        <TeamShield shieldUrl={resolveShieldUrl(value)} size={64} name={name || '?'} />
        <TouchableOpacity
          onPress={() => void pick()}
          disabled={uploading}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Subir una foto"
          className="min-h-[48px] flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-brand-primary/40 bg-brand-primary/10 px-3"
        >
          {uploading ? (
            <ActivityIndicator color="#53E076" />
          ) : (
            <>
              <AppIcon name="image-plus" size={20} color="#53E076" />
              <Text className="font-uiBold text-[14px] text-brand-primary">Subir una foto</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
      <Text className="font-ui text-[12px] text-neutral-on-surface-variant">O elegí uno de estos:</Text>
      <ShieldPresetPicker value={value} onChange={onChange} />
    </View>
  );
}
