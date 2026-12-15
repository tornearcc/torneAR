import { useCallback, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { TeamShield } from '@/components/ui/TeamShield';
import { AppIcon } from '@/components/ui/AppIcon';
import { useAuth } from '@/context/AuthContext';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import {
  findTournamentByCode,
  getMyCaptainTeams,
  getMyTournamentInvites,
  requestTournamentEntry,
  respondTournamentEntry,
  type CaptainTeam,
  type TournamentInviteRow,
} from '@/lib/tournaments-api';
import type { TournamentByCode } from '@/lib/schemas/tournament';
import { CATEGORY_LABEL, shortFormat } from '@/components/tournaments/types';
import { PrimaryButton, SectionLabel, TextField } from '@/components/tournaments/form';
import { TABLE_WIDTH } from '@/constants/layout';

/**
 * Anotar un equipo en un torneo (P3-20, etapa 1).
 * - `?code=` (link que compartió el organizador): busca el torneo directo.
 * - `?tournamentId=` (botón «Anotar mi equipo» de la ficha): pide el código.
 * Arriba muestra las invitaciones pendientes de mis equipos, para aceptarlas o rechazarlas.
 */
export default function TournamentJoinScreen() {
  const params = useLocalSearchParams<{ code?: string; tournamentId?: string }>();
  const router = useRouter();
  const { profile } = useAuth();
  const { showAlert, AlertComponent } = useCustomAlert();
  const bottomInset = useBottomInset({ gap: 24 });

  const [code, setCode] = useState(params.code ?? '');
  const [tournament, setTournament] = useState<TournamentByCode | null>(null);
  const [searching, setSearching] = useState(false);
  const [teams, setTeams] = useState<CaptainTeam[]>([]);
  const [invites, setInvites] = useState<TournamentInviteRow[]>([]);
  const [divisionId, setDivisionId] = useState<string | null>(null);
  const [teamId, setTeamId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [answering, setAnswering] = useState<string | null>(null);

  const showError = useCallback((m: string) => showAlert('No se pudo', m, undefined, 'error'), [showAlert]);

  const loadSide = useCallback(async () => {
    if (!profile) return;
    const [t, inv] = await Promise.all([getMyCaptainTeams(profile.id), getMyTournamentInvites(params.tournamentId)]);
    setTeams(t.data ?? []);
    setInvites(inv.data ?? []);
  }, [profile, params.tournamentId]);

  useFocusEffect(
    useCallback(() => {
      void loadSide();
    }, [loadSide])
  );

  const search = useCallback(
    async (value: string) => {
      if (value.trim().length < 4) return;
      setSearching(true);
      const r = await findTournamentByCode(value);
      setSearching(false);
      if (r.error !== null) {
        setTournament(null);
        showError(r.error);
        return;
      }
      setTournament(r.data);
      setDivisionId(r.data.divisions.length === 1 ? r.data.divisions[0].id : null);
      setTeamId(null);
    },
    [showError]
  );

  // Con el link del organizador, el torneo se busca solo al abrir (una vez).
  const [autoSearched, setAutoSearched] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (params.code && !autoSearched) {
        setAutoSearched(true);
        void search(params.code);
      }
    }, [params.code, autoSearched, search])
  );

  const division = tournament?.divisions.find((d) => d.id === divisionId);
  const fitting = division ? teams.filter((t) => t.category === division.category) : [];

  const send = async () => {
    if (!tournament || !divisionId || !teamId) return;
    setSending(true);
    const r = await requestTournamentEntry(code, divisionId, teamId);
    setSending(false);
    if (r.error !== null) return showError(r.error);
    showAlert('Pedido enviado', `El organizador de ${tournament.name} tiene que aceptarlo. Te avisamos cuando responda.`, () => router.back());
  };

  const answer = async (invite: TournamentInviteRow, accept: boolean) => {
    setAnswering(invite.entry_id);
    const r = await respondTournamentEntry(invite.entry_id, accept);
    setAnswering(null);
    if (r.error !== null) return showError(r.error);
    await loadSide();
    if (accept) {
      showAlert('¡Adentro!', `${invite.team_name} ya juega ${invite.tournament_name}. Revisá el plantel del torneo: elegís quiénes juegan.`, () =>
        router.replace(`/tournament/${invite.tournament_id}` as never)
      );
    }
  };

  return (
    <View className="flex-1 bg-surface-base">
      <SecondaryHeader title="Anotar mi equipo" />
      <ScrollView className="px-4" contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 12, paddingBottom: bottomInset, gap: 18 }} keyboardShouldPersistTaps="handled">
        {invites.length > 0 ? (
          <View className="gap-2">
            <SectionLabel>Te invitaron</SectionLabel>
            {invites.map((inv) => (
              <View key={inv.entry_id} className="gap-3 rounded-lg border border-brand-primary/30 bg-brand-primary/10 p-3">
                <Text className="font-ui text-[14px] text-neutral-on-surface">
                  <Text className="font-uiBold">{inv.tournament_name}</Text> invitó a <Text className="font-uiBold">{inv.team_name}</Text> a{' '}
                  {inv.division_name}.
                </Text>
                <View className="flex-row gap-2">
                  <View className="flex-1">
                    <PrimaryButton variant="outline" label="Rechazar" disabled={answering !== null} onPress={() => void answer(inv, false)} />
                  </View>
                  <View className="flex-1">
                    <PrimaryButton label="Aceptar" loading={answering === inv.entry_id} onPress={() => void answer(inv, true)} />
                  </View>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        <View className="gap-2">
          <SectionLabel>Código del torneo</SectionLabel>
          <Text className="font-ui text-[13px] text-neutral-on-surface-variant">Te lo pasa el organizador. Son 6 letras y números.</Text>
          <View className="flex-row items-end gap-2">
            <View className="flex-1">
              <TextField
                value={code}
                onChangeText={(v) => setCode(v.toUpperCase())}
                placeholder="EQR84G"
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={8}
                returnKeyType="search"
                onSubmitEditing={() => void search(code)}
              />
            </View>
            <View className="w-[110px]">
              <PrimaryButton label="Buscar" loading={searching} disabled={code.trim().length < 4} onPress={() => void search(code)} />
            </View>
          </View>
        </View>

        {tournament ? (
          <>
            <View className="flex-row items-center gap-3 border-b border-surface-variant pb-4">
              <TeamShield shieldUrl={resolveShieldUrl(tournament.shield_url)} size={48} name={tournament.name} />
              <View className="flex-1">
                <Text className="font-displayBlack text-xl uppercase text-neutral-on-surface" numberOfLines={2}>
                  {tournament.name}
                </Text>
                <Text className="font-ui text-[12px] text-neutral-on-surface-variant" numberOfLines={2}>
                  {[tournament.owner_name ? `Organiza ${tournament.owner_name}` : null, tournament.zone].filter(Boolean).join(' · ')}
                </Text>
              </View>
            </View>

            <View className="gap-2">
              <SectionLabel>División</SectionLabel>
              {tournament.divisions.map((d) => {
                const on = d.id === divisionId;
                return (
                  <TouchableOpacity
                    key={d.id}
                    onPress={() => {
                      setDivisionId(d.id);
                      setTeamId(null);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    className={`min-h-[52px] flex-row items-center gap-3 rounded-lg border px-3 ${on ? 'border-brand-primary bg-brand-primary/10' : 'border-surface-variant'}`}
                  >
                    <AppIcon name={on ? 'radiobox-marked' : 'radiobox-blank'} size={20} color={on ? '#50D675' : '#869585'} />
                    <View className="flex-1">
                      <Text className="font-uiBold text-[14px] text-neutral-on-surface">{d.name}</Text>
                      <Text className="font-ui text-[12px] text-neutral-on-surface-variant">
                        {[CATEGORY_LABEL[d.category] ?? d.category, shortFormat(d.format), d.min_roster ? `mínimo ${d.min_roster} jugadores` : null]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {division ? (
              <View className="gap-2">
                <SectionLabel>Tu equipo</SectionLabel>
                {fitting.length === 0 ? (
                  <Text className="font-ui text-[13px] text-neutral-on-surface-variant">
                    {teams.length === 0
                      ? 'Solo el capitán o el subcapitán puede anotar al equipo.'
                      : `Ninguno de tus equipos es de la categoría ${CATEGORY_LABEL[division.category] ?? division.category}.`}
                  </Text>
                ) : (
                  fitting.map((t) => {
                    const on = t.id === teamId;
                    return (
                      <TouchableOpacity
                        key={t.id}
                        onPress={() => setTeamId(t.id)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on }}
                        className={`min-h-[56px] flex-row items-center gap-3 rounded-lg border px-3 ${on ? 'border-brand-primary bg-brand-primary/10' : 'border-surface-variant'}`}
                      >
                        <TeamShield shieldUrl={resolveShieldUrl(t.shield_url)} size={36} name={t.name} />
                        <Text className="flex-1 font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={2}>
                          {t.name}
                        </Text>
                        {on ? <AppIcon name="check" size={18} color="#50D675" /> : null}
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>
            ) : null}

            <PrimaryButton label="Pedir lugar" loading={sending} disabled={!teamId} onPress={() => void send()} />
            <Text className="font-ui text-[12px] text-neutral-on-surface-variant">
              El organizador acepta el pedido. Cuando entre, vos elegís quiénes de tu equipo juegan el torneo.
            </Text>
          </>
        ) : null}
      </ScrollView>
      {AlertComponent}
    </View>
  );
}
