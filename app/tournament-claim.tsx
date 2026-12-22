import { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { TeamShield } from '@/components/ui/TeamShield';
import { AppIcon } from '@/components/ui/AppIcon';
import { useAuth } from '@/context/AuthContext';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import { claimTournamentTeam, findTeamByClaimCode, findUsedClaimCode } from '@/lib/tournaments-api';
import { usedClaimCodeAlert } from '@/lib/tournament-helpers';
import type { TeamByClaimCode } from '@/lib/schemas/tournament';
import { useTeamStore } from '@/stores/teamStore';
import { PrimaryButton, SectionLabel, TextField } from '@/components/tournaments/form';
import { TABLE_WIDTH } from '@/constants/layout';

const NOT_LISTED = 'NOT_LISTED';

/**
 * Reclamar un equipo «solo torneo» con el código que pasó el organizador
 * (etapa 4). Quien reclama queda de capitán y el equipo aparece en el ranking
 * con lo que sumó. Puede decir cuál del plantel es él.
 * `?code=` viene del link que compartió el organizador.
 */
export default function TournamentClaimScreen() {
  const params = useLocalSearchParams<{ code?: string }>();
  const router = useRouter();
  const { profile } = useAuth();
  const fetchMyTeams = useTeamStore((s) => s.fetchMyTeams);
  const { showAlert, AlertComponent } = useCustomAlert();
  const bottomInset = useBottomInset({ gap: 24 });
  const [code, setCode] = useState(params.code ?? '');
  const [found, setFound] = useState<TeamByClaimCode | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const showError = useCallback((m: string) => showAlert('No se pudo', m, undefined, 'error'), [showAlert]);

  const search = useCallback(
    async (value: string) => {
      if (value.trim().length < 6) return;
      setBusy(true);
      const r = await findTeamByClaimCode(value);
      if (r.error !== null) {
        // El caso real: el capitán vuelve a poner el código que ya usó y cree que perdió el equipo.
        const used = await findUsedClaimCode(value);
        setBusy(false);
        setFound(null);
        if (!used) return showError(r.error);
        const { title, message } = usedClaimCodeAlert(used);
        return showAlert(
          title,
          message,
          used.is_member ? () => router.replace({ pathname: '/team-manage', params: { teamId: used.team_id } }) : undefined
        );
      }
      setBusy(false);
      setFound(r.data);
      setMe(null);
    },
    [showError, showAlert, router]
  );

  // Con el link del organizador (?code=) busca solo, una vez.
  const [autoSearched, setAutoSearched] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (params.code && !autoSearched) {
        setAutoSearched(true);
        void search(params.code);
      }
    }, [params.code, autoSearched, search])
  );

  const claim = async () => {
    if (!found || !me) return;
    setBusy(true);
    const r = await claimTournamentTeam(code, me === NOT_LISTED ? null : me);
    setBusy(false);
    if (r.error !== null) return showError(r.error);
    if (profile?.id) void fetchMyTeams(profile.id);
    showAlert('¡El equipo es tuyo!', `Ya sos el capitán de ${found.team.name}. Invitá a tus compañeros desde el equipo.`, () =>
      router.replace({ pathname: '/team-manage', params: { teamId: r.data } })
    );
  };

  return (
    <KeyboardAvoidingView className="flex-1 bg-surface-base" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SecondaryHeader title="Reclamar mi equipo" subtitle="Con el código del organizador" />
      <ScrollView
        className="px-4"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 16, paddingBottom: bottomInset, gap: 20 }}
      >
        <Text className="font-ui text-[14px] leading-5 text-neutral-on-surface-variant">
          Si tu equipo juega un torneo en TorneAR pero todavía no tiene cuenta, el organizador te pasa un código. Con él, el equipo queda a tu
          nombre y aparece en el ranking con todo lo que sumó.
        </Text>
        <View className="gap-3">
          <TextField
            label="Código"
            value={code}
            onChangeText={(v) => setCode(v.toUpperCase())}
            autoCapitalize="characters"
            placeholder="Ej: K3ZPM8QX"
            maxLength={8}
          />
          <PrimaryButton label="Buscar" loading={busy && !found} disabled={code.trim().length < 6} onPress={() => void search(code)} />
        </View>

        {found ? (
          <View className="gap-4">
            <View className="flex-row items-center gap-3 border-b border-surface-variant pb-4">
              <TeamShield shieldUrl={resolveShieldUrl(found.team.shield_url)} size={52} name={found.team.name} />
              <View className="flex-1">
                <Text className="font-uiBold text-[16px] text-neutral-on-surface" numberOfLines={2}>
                  {found.team.name}
                </Text>
                <Text className="font-ui text-[12px] text-neutral-on-surface-variant" numberOfLines={2}>
                  {found.tournaments.map((t) => `${t.name} · ${t.division}`).join('\n')}
                </Text>
              </View>
            </View>

            <View className="gap-2">
              <SectionLabel>¿Cuál sos vos?</SectionLabel>
              <View>
                {[...found.players.map((p) => ({ id: p.player_id, label: p.display_name, number: p.shirt_number })),
                  { id: NOT_LISTED, label: 'No estoy en la lista', number: null }].map((p) => {
                  const selected = me === p.id;
                  return (
                    <TouchableOpacity
                      key={p.id}
                      onPress={() => setMe(p.id)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      className={`min-h-[52px] flex-row items-center gap-3 border-b border-surface-variant px-2 ${selected ? 'bg-brand-primary/10' : ''}`}
                    >
                      <Text className="w-7 text-center font-uiBold text-sm text-neutral-on-surface-variant">{p.number ?? ''}</Text>
                      <Text className="flex-1 font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={2}>
                        {p.label}
                      </Text>
                      <AppIcon
                        name={selected ? 'radiobox-marked' : 'radiobox-blank'}
                        size={20}
                        color={selected ? '#50D675' : '#869585'}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <PrimaryButton label={`Reclamar ${found.team.name}`} loading={busy} disabled={!me} onPress={() => void claim()} />
          </View>
        ) : null}
      </ScrollView>
      {AlertComponent}
    </KeyboardAvoidingView>
  );
}
