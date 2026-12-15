import { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { GlobalLoader } from '@/components/GlobalLoader';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Avatar } from '@/components/ui/Avatar';
import { AppIcon } from '@/components/ui/AppIcon';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import { useAuth } from '@/context/AuthContext';
import { addTournamentStaff, getTournamentStaff, removeTournamentStaff, type TournamentStaffRow } from '@/lib/tournaments-api';
import { ChipGroup, PrimaryButton, SectionLabel, TextField } from '@/components/tournaments/form';
import { STAFF_ROLE_LABEL } from '@/components/tournaments/types';
import { TABLE_WIDTH } from '@/constants/layout';

type NewRole = 'ADMINISTRADOR' | 'ARBITRO';

const ROLE_HINT: Record<NewRole, string> = {
  ADMINISTRADOR: 'Arma el fixture, carga resultados, maneja equipos y sanciones.',
  ARBITRO: 'Carga y valida resultados (menos los de su propio equipo).',
};

/** Panel › Torneo › Equipo de trabajo: administradores y árbitros. */
export default function TournamentStaffScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useAuth();
  const { showAlert, AlertComponent } = useCustomAlert();
  const bottomInset = useBottomInset({ gap: 24 });
  const [rows, setRows] = useState<TournamentStaffRow[] | null>(null);
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<NewRole>('ADMINISTRADOR');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<TournamentStaffRow | null>(null);

  const showError = useCallback((m: string) => showAlert('No se pudo', m, undefined, 'error'), [showAlert]);

  const load = useCallback(async () => {
    if (!id) return;
    const r = await getTournamentStaff(id);
    if (r.error !== null) showError(r.error);
    setRows(r.data ?? []);
  }, [id, showError]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  if (rows === null) return <GlobalLoader label="Cargando el equipo de trabajo" />;
  const isOwner = rows.some((r) => r.role === 'ORGANIZADOR' && r.profile_id === profile?.id);

  const add = async () => {
    if (!username.trim()) return;
    setBusy(true);
    const r = await addTournamentStaff(id, username, role);
    setBusy(false);
    if (r.error !== null) return showError(r.error);
    setUsername('');
    showAlert('Listo', `Ya es ${STAFF_ROLE_LABEL[role].toLowerCase()}. Va a ver el torneo en Perfil › Mis torneos.`, undefined, 'success');
    await load();
  };

  return (
    <KeyboardAvoidingView className="flex-1 bg-surface-base" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SecondaryHeader title="Equipo de trabajo" subtitle="Administradores y árbitros" />
      <ScrollView className="px-4" keyboardShouldPersistTaps="handled" contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 16, paddingBottom: bottomInset, gap: 20 }}>
        <View className="gap-2">
          <SectionLabel>{`En el torneo (${rows.length})`}</SectionLabel>
          {rows.map((r) => (
            <View key={r.profile_id} className="min-h-[60px] flex-row items-center gap-3 border-b border-surface-variant pb-3 pt-1">
              <Avatar uri={r.avatar_url} size={40} name={r.full_name ?? r.username} />
              <View className="flex-1">
                <Text className="font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={2}>
                  {r.full_name || r.username}
                </Text>
                <Text className="font-ui text-[12px] text-neutral-on-surface-variant" numberOfLines={2}>
                  {`@${r.username} · ${STAFF_ROLE_LABEL[r.role] ?? r.role}`}
                </Text>
              </View>
              {isOwner && r.role !== 'ORGANIZADOR' ? (
                <TouchableOpacity
                  onPress={() => setRemoving(r)}
                  accessibilityRole="button"
                  accessibilityLabel={`Sacar a ${r.username}`}
                  className="h-11 w-11 items-center justify-center rounded-lg bg-surface-high"
                >
                  <AppIcon name="account-remove-outline" size={20} color="#FFB4AB" />
                </TouchableOpacity>
              ) : null}
            </View>
          ))}
        </View>

        {isOwner ? (
          <View className="gap-3 rounded-lg border border-surface-variant p-4">
            <SectionLabel>Sumar a alguien</SectionLabel>
            <TextField
              label="Usuario de TorneAR"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="@usuario"
            />
            <ChipGroup
              options={[
                { value: 'ADMINISTRADOR', label: 'Administrador' },
                { value: 'ARBITRO', label: 'Árbitro' },
              ]}
              value={role}
              onChange={setRole}
            />
            <Text className="font-ui text-[12px] text-neutral-on-surface-variant">{ROLE_HINT[role]}</Text>
            <PrimaryButton label="Sumar" icon="account-plus-outline" loading={busy} disabled={!username.trim()} onPress={() => void add()} />
          </View>
        ) : (
          <Text className="font-ui text-[13px] text-neutral-on-surface-variant">Solo el organizador suma o saca gente del equipo de trabajo.</Text>
        )}
      </ScrollView>
      <ConfirmDialog
        visible={removing !== null}
        title="Sacar del equipo de trabajo"
        message={`¿Sacar a @${removing?.username ?? ''}? Deja de ver el panel de este torneo.`}
        confirmTone="danger"
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          const target = removing;
          setRemoving(null);
          if (!target) return;
          const r = await removeTournamentStaff(id, target.profile_id);
          if (r.error !== null) return showError(r.error);
          await load();
        }}
      />
      {AlertComponent}
    </KeyboardAvoidingView>
  );
}
