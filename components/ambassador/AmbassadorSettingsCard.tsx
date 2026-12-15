import { useState } from 'react';
import { ActivityIndicator, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { normalizeInstagramHandle } from '@/lib/ambassador-data';

type AmbassadorSettingsCardProps = {
  instagram: string;
  showInRanking: boolean;
  payoutAlias: string | null;
  /** false mientras la tarjeta de «¿Adónde te pagamos?» ya pide el alias. */
  showAliasField: boolean;
  saving: boolean;
  onSaveProfile: (input: { instagram: string; showInRanking: boolean }) => void;
  onSaveAlias: (alias: string) => void;
};

const MIN_ALIAS = 6;

/** Datos del embajador ya inscripto: ranking público, Instagram y alias de cobro. */
export function AmbassadorSettingsCard({
  instagram,
  showInRanking,
  payoutAlias,
  showAliasField,
  saving,
  onSaveProfile,
  onSaveAlias,
}: AmbassadorSettingsCardProps) {
  const [instagramDraft, setInstagramDraft] = useState(instagram);
  const [rankingDraft, setRankingDraft] = useState(showInRanking);
  const [aliasDraft, setAliasDraft] = useState(payoutAlias ?? '');

  const handle = normalizeInstagramHandle(instagramDraft);
  const instagramChanged = handle !== instagram;
  const profileChanged = instagramChanged || rankingDraft !== showInRanking;
  const canSaveProfile = handle.length > 0 && profileChanged && !saving;

  const alias = aliasDraft.trim();
  const canSaveAlias = alias.length >= MIN_ALIAS && alias !== (payoutAlias ?? '') && !saving;

  return (
    <View className="border-b border-surface-variant py-4">
      <Text className="font-displayBlack text-lg uppercase text-neutral-on-surface">Tus datos</Text>

      <View className="mt-3 flex-row items-center justify-between gap-3">
        <Text className="font-ui flex-1 text-sm text-neutral-on-surface">Quiero aparecer en el ranking de la web</Text>
        <Switch
          value={rankingDraft}
          onValueChange={setRankingDraft}
          trackColor={{ false: '#303030', true: '#1DB954' }}
          thumbColor="#F2F2F2"
          accessibilityLabel="Quiero aparecer en el ranking de la web"
        />
      </View>

      <Text className="font-uiBold mt-4 text-sm text-neutral-on-surface">Tu Instagram</Text>
      <View className="mt-2 min-h-[50px] flex-row items-center rounded-lg border border-surface-variant bg-surface-low px-4">
        <Text className="font-uiBold text-sm text-neutral-outline">@</Text>
        <TextInput
          value={instagramDraft}
          onChangeText={setInstagramDraft}
          placeholder="tu.usuario"
          placeholderTextColor="#869585"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={31}
          accessibilityLabel="Tu usuario de Instagram"
          className="font-ui min-w-0 flex-1 px-2 py-3 text-[15px] text-neutral-on-surface"
        />
      </View>
      {instagramChanged && (
        <Text className="font-ui mt-2 text-xs leading-5 text-warning-tertiary">
          Si cambiás tu Instagram, tenemos que volver a verificar que nos seguís.
        </Text>
      )}

      <TouchableOpacity
        activeOpacity={0.85}
        disabled={!canSaveProfile}
        onPress={() => onSaveProfile({ instagram: handle, showInRanking: rankingDraft })}
        accessibilityRole="button"
        accessibilityState={{ disabled: !canSaveProfile }}
        className={`mt-3 min-h-[44px] flex-row items-center justify-center gap-2 rounded-lg border border-surface-variant ${
          canSaveProfile ? '' : 'opacity-40'
        }`}
      >
        {saving && <ActivityIndicator size="small" color="#50D675" />}
        <Text className="font-uiBold text-sm text-neutral-on-surface">Guardar cambios</Text>
      </TouchableOpacity>

      {showAliasField && (
        <>
          <Text className="font-uiBold mt-5 text-sm text-neutral-on-surface">
            Alias o CBU para cobrar
          </Text>
          <TextInput
            value={aliasDraft}
            onChangeText={setAliasDraft}
            placeholder="alias.o.cbu"
            placeholderTextColor="#869585"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={40}
            accessibilityLabel="Alias o CBU para cobrar"
            className="font-ui mt-2 rounded-lg border border-surface-variant bg-surface-low px-4 py-3.5 text-[15px] text-neutral-on-surface"
          />
          <TouchableOpacity
            activeOpacity={0.85}
            disabled={!canSaveAlias}
            onPress={() => onSaveAlias(alias)}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSaveAlias }}
            className={`mt-3 min-h-[44px] flex-row items-center justify-center gap-2 rounded-lg border border-surface-variant ${
              canSaveAlias ? '' : 'opacity-40'
            }`}
          >
            {saving && <ActivityIndicator size="small" color="#50D675" />}
            <Text className="font-uiBold text-sm text-neutral-on-surface">Guardar alias</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}
