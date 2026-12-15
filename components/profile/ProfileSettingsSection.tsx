import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { useRouter } from 'expo-router';
type ProfileSettingsSectionProps = {
  isSigningOut: boolean;
  onSignOut: () => void;
};

function Row({
  icon,
  title,
  family = 'material-community',
  onPress,
}: {
  icon: string;
  title: string;
  family?: 'ionicons' | 'material-community' | 'material-icons';
  onPress?: () => void;
}) {
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress} className={"min-h-[52px] w-full flex-row items-center justify-between gap-3 border-b border-surface-variant py-3"}>
      <View className="flex-1 flex-row items-center gap-3">
        <AppIcon family={family} name={icon} size={18} color="#A0AEA3" />
        <Text className="font-ui text-sm text-neutral-on-surface">{title}</Text>
      </View>
      <AppIcon family="material-icons" name="chevron-right" size={18} color="#A0AEA3" />
    </TouchableOpacity>
  );
}

export function ProfileSettingsSection({ isSigningOut, onSignOut }: ProfileSettingsSectionProps) {
  const router = useRouter();

  return (
    <View className="mt-6">
      <Text className="mb-1 font-displayBlack text-lg uppercase text-neutral-on-surface">Ajustes</Text>
      <View>
        <Row icon="account-edit-outline" title="Editar perfil" onPress={() => router.push('/profile-edit')} />
        <Row
          family="material-community"
          icon="cog-outline"
          title="Preferencias"
          onPress={() => router.push('/profile/settings' as any)}
        />
        <Row
          family="material-community"
          icon="book-open-variant"
          title="Reglas del juego"
          onPress={() => router.push('/faq')}
        />

        <TouchableOpacity
          disabled={isSigningOut}
          onPress={onSignOut}
          activeOpacity={0.9}
          className="min-h-[52px] w-full flex-row items-center justify-between gap-3 py-3"
        >
          <View className="flex-1 flex-row items-center gap-3">
            <AppIcon family="material-community" name="logout" size={18} color="#FFB4AB" />
            <Text className="font-uiBold text-sm text-danger-error">Cerrar sesión</Text>
          </View>
          {isSigningOut && <ActivityIndicator color="#FFB4AB" size="small" />}
        </TouchableOpacity>
      </View>
    </View>
  );
}
