import { useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Text, View, TouchableOpacity, ActivityIndicator } from 'react-native';
import { ProfileRow } from './types';
import { calculateAge, formatAge } from '@/lib/age';
import { resolveAvatarUrl } from '@/lib/supabase-storage';
import { Avatar } from '@/components/ui/Avatar';
import { ExpandablePhoto } from '@/components/ui/image-viewer/ExpandablePhoto';
import { useAvatarUpload } from '@/hooks/useAvatarUpload';
import CustomAlert from '@/components/ui/CustomAlert';
import { firstLetterUpper } from '@/lib/team-helpers';

type ProfileHeaderProps = {
  profile: ProfileRow;
  onAvatarUpdate?: (newAvatarUrl: string) => void;
  /**
   * Recompensa de estatus del sistema de referidos: `true` cuando la insignia
   * "embajador" está ganada (`get_player_badges`, slug `embajador`). Se
   * deriva del array de insignias que la pantalla ya carga — no dispara
   * ninguna query nueva acá.
   */
  isEmbajador?: boolean;
};

function positionLabel(position: string): string {
  return position.replaceAll('_', ' ');
}

export function ProfileHeader({ profile, onAvatarUpdate, isEmbajador = false }: ProfileHeaderProps) {
  const [avatarPath, setAvatarPath] = useState(profile.avatar_url);
  const [alertVisible, setAlertVisible] = useState(false);
  const [alertTitle, setAlertTitle] = useState('');
  const [alertMessage, setAlertMessage] = useState('');

  const showAlert = (title: string, message: string) => {
    setAlertTitle(title);
    setAlertMessage(message);
    setAlertVisible(true);
  };

  const avatarUrl = resolveAvatarUrl(avatarPath);

  const ageLabel = formatAge(calculateAge(profile.date_of_birth));

  const { uploading, pickAndUpload: pickAndUploadImage } = useAvatarUpload({
    profileId: profile.id,
    authUserId: profile.auth_user_id,
    showAlert,
    scope: 'ProfileHeader',
    onUploaded: (filePath) => {
      setAvatarPath(filePath);
      onAvatarUpdate?.(filePath);
    },
  });

  const avatarRing = (
    <View className="relative">
      <View
        className={`rounded-full border-2 bg-surface-lowest p-0.5 ${
          isEmbajador ? 'border-brand-gold' : 'border-surface-variant'
        }`}
        style={{ height: 88, width: 88 }}
      >
        {uploading ? (
          <View
            className="items-center justify-center rounded-full bg-surface-high"
            style={{ height: '100%', width: '100%' }}
          >
            <ActivityIndicator size="small" color="#50D675" />
          </View>
        ) : (
          // 80 = 88 − aro (2 × 2) − padding (2 × 2).
          <Avatar uri={avatarUrl} size={80} />
        )}
      </View>
      {/* Badge: + si no hay foto, ✓ si hay foto. */}
      <View className="absolute -bottom-0.5 -right-0.5 rounded-md border-2 border-surface-base bg-brand-primary p-1">
        <AppIcon
          family="material-icons"
          name={avatarUrl ? "verified" : "add"}
          size={12}
          color="#003914"
        />
      </View>
    </View>
  );

  return (
    <View className="flex-row items-center gap-4">
      {/* Con foto, tocarla la abre en el visor, que ofrece "Cambiar foto" (el
          mismo patrón que WhatsApp). Sin foto no hay nada que ver: el toque va
          directo al selector, como antes. */}
      {avatarUrl && !uploading ? (
        <ExpandablePhoto
          uri={avatarUrl}
          subject={{ kind: 'avatar', profileId: profile.id }}
          title={profile.full_name}
          onChangePhoto={() => void pickAndUploadImage()}
        >
          {avatarRing}
        </ExpandablePhoto>
      ) : (
        <TouchableOpacity
          onPress={pickAndUploadImage}
          disabled={uploading}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Elegir foto de perfil"
        >
          {avatarRing}
        </TouchableOpacity>
      )}

      {/* min-w-0: un nombre largo sin espacios desbordaba la fila. La edad se
          omite entera si no hay fecha cargada (perfiles viejos). */}
      <View className="min-w-0 flex-1">
        <Text className="font-displayBlack text-[26px] uppercase leading-7 text-neutral-on-surface" numberOfLines={3}>
          {profile.full_name}
        </Text>
        <Text className="font-ui mt-0.5 text-sm text-neutral-on-surface-variant" numberOfLines={1}>
          @{profile.username}
        </Text>
        <Text className="font-ui mt-1.5 text-[13px] leading-[18px] text-neutral-on-surface-variant">
          {[profile.zone ?? 'Sin zona', firstLetterUpper(positionLabel(profile.preferred_position)), ageLabel]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>

      <CustomAlert
        visible={alertVisible}
        title={alertTitle}
        message={alertMessage}
        onClose={() => setAlertVisible(false)}
      />
    </View>
  );
}
