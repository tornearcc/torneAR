import { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Share, Text, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { GlobalLoader } from '@/components/GlobalLoader';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { TeamShield } from '@/components/ui/TeamShield';
import { AppIcon } from '@/components/ui/AppIcon';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import {
  getEntrySanctions,
  getProfileIdByUsername,
  getTournamentEntry,
  requestTournamentPlayerClaim,
  resolveTournamentPlayerClaim,
  updateTournamentTeam,
  type EntrySanctionRow,
} from '@/lib/tournaments-api';
import type { TournamentEntryDetail } from '@/lib/schemas/tournament';
import { Badge } from '@/components/tournaments/Badge';
import { EntrySanctions } from '@/components/tournaments/EntrySanctions';
import { ReportModal } from '@/components/reports/ReportModal';
import { ShieldEditor } from '@/components/tournaments/ShieldEditor';
import { PrimaryButton, SectionLabel, TextField } from '@/components/tournaments/form';
import { TABLE_WIDTH } from '@/constants/layout';

type Pending = { kind: 'claim'; playerId: string; name: string } | null;

/**
 * Un equipo dentro de un torneo (etapa 4): plantel con goles y figuras, «Soy yo»
 * para unir un nombre a tu cuenta y, para el staff o el capitán, los pedidos por
 * aprobar. El staff ve además el código para que el capitán reclame un equipo
 * sin cuenta, y puede cambiarle el nombre y el escudo.
 */
export default function TournamentTeamScreen() {
  const { entryId } = useLocalSearchParams<{ entryId: string }>();
  const { showAlert, AlertComponent } = useCustomAlert();
  const bottomInset = useBottomInset({ gap: 24 });
  const [detail, setDetail] = useState<TournamentEntryDetail | null>(null);
  const [sanctions, setSanctions] = useState<EntrySanctionRow[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [shield, setShield] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const [reportPlayerId, setReportPlayerId] = useState<string | null>(null);

  const showError = useCallback((m: string) => showAlert('No se pudo', m, undefined, 'error'), [showAlert]);

  const load = useCallback(async () => {
    if (!entryId) return;
    const [r, s] = await Promise.all([getTournamentEntry(entryId), getEntrySanctions(entryId)]);
    if (r.error !== null) {
      setFailed(r.error);
      return;
    }
    setDetail(r.data);
    setSanctions(s.data ?? []);
    setFailed(null);
  }, [entryId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  if (failed && !detail) {
    return (
      <View className="flex-1 bg-surface-base">
        <SecondaryHeader title="Equipo" />
        <EmptyState icon="shield-outline" title="NO PUDIMOS ABRIR EL EQUIPO" description={failed} />
      </View>
    );
  }
  if (!detail) return <GlobalLoader label="Cargando el equipo" />;

  const team = detail.team;
  const isStaffView = detail.claim_code !== null;
  const canClaimPlayer = !detail.my_player_id && !detail.my_pending_player_id;

  const startEdit = () => {
    setName(team.name);
    setShield(team.shield_url);
    setEditing(true);
  };

  const saveEdit = async () => {
    setBusy(true);
    const r = await updateTournamentTeam(detail.entry_id, name.trim(), shield);
    setBusy(false);
    if (r.error !== null) return showError(r.error);
    setEditing(false);
    await load();
  };

  const openPlayer = async (username: string) => {
    const profileId = await getProfileIdByUsername(username);
    if (!profileId) return showError('No pudimos abrir el perfil del jugador. Probá de nuevo.');
    router.push({ pathname: '/profile-stats', params: { profileId } });
  };

  const shareCode = () => {
    if (!detail.claim_code) return;
    void Share.share({
      message:
        `Reclamá «${team.name}» en TorneAR con el código ${detail.claim_code}: ` +
        `tornear://tournament-claim?code=${detail.claim_code}\n` +
        'Así el equipo queda a tu nombre y suma al ranking con todo lo que juega en el torneo.',
    });
  };

  const resolve = async (claimId: string, approve: boolean) => {
    setBusy(true);
    const r = await resolveTournamentPlayerClaim(claimId, approve);
    setBusy(false);
    if (r.error !== null) return showError(r.error);
    await load();
  };

  return (
    <KeyboardAvoidingView className="flex-1 bg-surface-base" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SecondaryHeader title={team.name} subtitle={detail.group_label ? `Zona ${detail.group_label}` : 'Plantel del torneo'} />
      <ScrollView
        className="px-4"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 16, paddingBottom: bottomInset, gap: 20 }}
      >
        {/* Con cuenta, todo el encabezado lleva al perfil del equipo (rediseño de Juani). */}
        <TouchableOpacity
          disabled={team.tournament_only}
          onPress={() => router.push({ pathname: '/team-stats', params: { teamId: team.id } })}
          activeOpacity={0.85}
          accessibilityRole={team.tournament_only ? undefined : 'button'}
          accessibilityLabel={team.tournament_only ? undefined : `Ver el perfil de ${team.name}`}
          className="flex-row items-center gap-3 border-b border-surface-variant pb-4"
        >
          <TeamShield shieldUrl={resolveShieldUrl(team.shield_url)} size={56} name={team.name} />
          <View className="flex-1 gap-1">
            <Text className="font-uiBold text-lg text-neutral-on-surface" numberOfLines={2}>
              {team.name}
            </Text>
            <Badge label={team.tournament_only ? 'Sin cuenta en TorneAR' : 'En TorneAR'} tone={team.tournament_only ? 'muted' : 'primary'} />
          </View>
          {!team.tournament_only ? (
            <AppIcon family="material-icons" name="chevron-right" size={22} color="#869585" />
          ) : null}
        </TouchableOpacity>

        {isStaffView ? (
          <View className="gap-3 rounded-lg border border-brand-primary/30 bg-brand-primary/5 p-4">
            <SectionLabel>Código para reclamar el equipo</SectionLabel>
            <Text selectable className="font-uiBold text-2xl tracking-[4px] text-brand-primary">
              {detail.claim_code}
            </Text>
            <Text className="font-ui text-[13px] text-neutral-on-surface-variant">
              Pasáselo al capitán. Con el código, el equipo queda a su nombre y aparece en el ranking con lo que sumó.
            </Text>
            <PrimaryButton icon="share-variant" label="Compartir el código" onPress={shareCode} />
          </View>
        ) : null}

        {isStaffView && team.tournament_only ? (
          editing ? (
            <View className="gap-3 rounded-lg border border-surface-variant p-4">
              <SectionLabel>Nombre y escudo</SectionLabel>
              <TextField label="Nombre" value={name} onChangeText={setName} maxLength={40} />
              <ShieldEditor value={shield} onChange={setShield} name={name} showError={showError} />
              <PrimaryButton label="Guardar" loading={busy} disabled={name.trim().length < 2} onPress={() => void saveEdit()} />
              <PrimaryButton variant="outline" label="Cancelar" onPress={() => setEditing(false)} />
            </View>
          ) : (
            <PrimaryButton variant="outline" icon="pencil-outline" label="Cambiar nombre o escudo" onPress={startEdit} />
          )
        ) : null}

        {!isStaffView && team.tournament_only ? (
          <TouchableOpacity
            onPress={() => router.push('/tournament-claim')}
            activeOpacity={0.85}
            accessibilityRole="button"
            className="flex-row items-center gap-3 border-b border-surface-variant pb-4"
          >
            <AppIcon name="shield-key-outline" size={22} color="#8CCDFF" />
            <View className="flex-1">
              <Text className="font-uiBold text-[14px] text-neutral-on-surface">¿Es tu equipo?</Text>
              <Text className="font-ui text-[12px] text-neutral-on-surface-variant">
                Pedile el código al organizador y reclamalo: queda a tu nombre y suma al ranking.
              </Text>
            </View>
            <AppIcon family="material-icons" name="chevron-right" size={20} color="#869585" />
          </TouchableOpacity>
        ) : null}

        {detail.can_manage && detail.claims.length > 0 ? (
          <View className="gap-2">
            <SectionLabel>{`Pedidos «Soy yo» (${detail.claims.length})`}</SectionLabel>
            {detail.claims.map((c) => (
              <View key={c.claim_id} className="gap-3 border-b border-surface-variant pb-4">
                <Text className="font-ui text-[14px] text-neutral-on-surface">
                  <Text className="font-uiBold">{c.full_name || c.username || 'Alguien'}</Text>
                  {c.username ? ` (@${c.username})` : ''} dice que es <Text className="font-uiBold">{c.player_name}</Text>.
                </Text>
                <View className="flex-row gap-2">
                  <View className="flex-1">
                    <PrimaryButton label="Aprobar" loading={busy} onPress={() => void resolve(c.claim_id, true)} />
                  </View>
                  <View className="flex-1">
                    <PrimaryButton variant="danger" label="Rechazar" disabled={busy} onPress={() => void resolve(c.claim_id, false)} />
                  </View>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        <EntrySanctions rows={sanctions} />

        <View className="gap-2">
          <SectionLabel>{`Plantel (${detail.players.length})`}</SectionLabel>
          {detail.can_edit_roster ? (
            <PrimaryButton
              variant="outline"
              icon="account-edit-outline"
              label="Editar plantel"
              onPress={() => router.push(`/tournament/roster/${detail.entry_id}` as never)}
            />
          ) : detail.can_manage && !detail.roster_open ? (
            <Text className="font-ui text-[12px] text-neutral-on-surface-variant">
              El plantel está cerrado. Si necesitás un cambio, hablá con el organizador.
            </Text>
          ) : null}
          {canClaimPlayer && detail.players.some((p) => !p.linked) ? (
            <Text className="font-ui text-[12px] text-neutral-on-surface-variant">
              ¿Jugás en este equipo? Tocá «Soy yo» en tu nombre y tus goles pasan a tu perfil cuando lo aprueben.
            </Text>
          ) : null}
          {detail.players.length === 0 ? (
            <Text className="font-ui text-[13px] text-neutral-on-surface-variant">Todavía no hay jugadores en el plantel.</Text>
          ) : (
            <View>
              {detail.players.map((p) => {
                const mine = p.player_id === detail.my_player_id;
                const asked = p.player_id === detail.my_pending_player_id;
                const username = p.linked ? p.username : null;
                return (
                  <View
                    key={p.player_id}
                    className="min-h-[60px] flex-row items-center gap-3 border-b border-surface-variant"
                  >
                    {/* Sin cuenta no hay perfil: la fila no se toca ni lleva flecha. */}
                    <TouchableOpacity
                      disabled={!username}
                      onPress={() => username && void openPlayer(username)}
                      activeOpacity={0.8}
                      accessibilityRole={username ? 'button' : undefined}
                      accessibilityLabel={username ? `Ver el perfil de ${p.display_name}` : undefined}
                      className="min-w-0 flex-1 flex-row items-center gap-3 py-2.5"
                    >
                      <Text className="w-7 text-center font-uiBold text-base text-neutral-on-surface-variant">
                        {p.shirt_number ?? '–'}
                      </Text>
                      <View className="flex-1">
                        <Text className="font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={2}>
                          {p.display_name}
                        </Text>
                        <Text className="font-ui text-[12px] text-neutral-on-surface-variant" numberOfLines={2}>
                          {[
                            p.goals > 0 ? `${p.goals} ${p.goals === 1 ? 'gol' : 'goles'}` : null,
                            p.mvps > 0 ? `${p.mvps} ${p.mvps === 1 ? 'vez figura' : 'veces figura'}` : null,
                            p.username ? `@${p.username}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'Sin goles todavía'}
                        </Text>
                      </View>
                      {username ? <AppIcon family="material-icons" name="chevron-right" size={20} color="#869585" /> : null}
                    </TouchableOpacity>
                    {mine ? (
                      <View>
                        <Badge label="Sos vos" tone="primary" />
                      </View>
                    ) : asked ? (
                      <View>
                        <Badge label="Pedido enviado" tone="warning" />
                      </View>
                    ) : !p.linked && canClaimPlayer ? (
                      <TouchableOpacity
                        onPress={() => setPending({ kind: 'claim', playerId: p.player_id, name: p.display_name })}
                        accessibilityRole="button"
                        accessibilityLabel={`Soy ${p.display_name}`}
                        className="min-h-[36px] justify-center rounded-lg border border-info-secondary/40 px-3"
                      >
                        <Text className="font-uiBold text-[12px] text-info-secondary">Soy yo</Text>
                      </TouchableOpacity>
                    ) : null}
                    {mine ? null : (
                      <TouchableOpacity
                        onPress={() => setReportPlayerId(p.player_id)}
                        hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
                        accessibilityRole="button"
                        accessibilityLabel={`Denunciar a ${p.display_name}`}
                      >
                        <AppIcon family="material-community" name="flag-outline" size={18} color="#869585" />
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {detail.left_players.length > 0 ? (
          <View className="gap-2">
            <SectionLabel>{`Dados de baja (${detail.left_players.length})`}</SectionLabel>
            {detail.left_players.map((p) => (
              <Text key={p.player_id} className="font-ui text-[13px] text-neutral-on-surface-variant">
                {p.display_name}
                {p.goals > 0 ? ` · ${p.goals} ${p.goals === 1 ? 'gol' : 'goles'}` : ''}
              </Text>
            ))}
          </View>
        ) : null}
      </ScrollView>
      <ConfirmDialog
        visible={pending !== null}
        title={pending ? `¿Sos ${pending.name}?` : ''}
        message="Le llega el pedido al organizador y al capitán. Cuando lo aprueben, los goles y partidos de ese nombre pasan a tu perfil."
        confirmLabel="Sí, soy yo"
        onCancel={() => setPending(null)}
        onConfirm={async () => {
          const target = pending;
          setPending(null);
          if (!target) return;
          const r = await requestTournamentPlayerClaim(target.playerId);
          if (r.error !== null) return showError(r.error);
          showAlert('Pedido enviado', 'Te avisamos cuando lo aprueben.');
          await load();
        }}
      />
      <ReportModal
        visible={reportPlayerId !== null}
        onClose={() => setReportPlayerId(null)}
        entityType="TOURNAMENT_PLAYER"
        entityId={reportPlayerId ?? ''}
      />
      {AlertComponent}
    </KeyboardAvoidingView>
  );
}
