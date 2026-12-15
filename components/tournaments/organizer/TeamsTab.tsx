import { useState } from 'react';
import { Modal, ScrollView, Share, Text, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { buildTournamentJoinMessage } from '@/lib/tournament-link';
import { TeamShield } from '@/components/ui/TeamShield';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import {
  createTournamentTeam,
  inviteTeamToTournament,
  respondTournamentEntry,
  searchTeamsToInvite,
  setEntryGroup,
  type DivisionEntryRow,
  type InviteCandidateRow,
} from '@/lib/tournaments-api';
import type { TournamentDivision } from '@/lib/schemas/tournament';
import { PrimaryButton, SectionLabel, TextField } from '../form';

interface Props {
  tournamentId: string;
  tournamentName: string;
  joinCode: string | null;
  division: TournamentDivision;
  entries: DivisionEntryRow[];
  onChanged: () => void;
  onOpenEntry: (entry: DivisionEntryRow) => void;
  showError: (message: string) => void;
}

const GROUP_LETTERS = 'ABCDEFGH';

/** Panel › Equipos (lámina 5, primera pantalla). */
export function TeamsTab({ tournamentId, tournamentName, joinCode, division, entries, onChanged, onOpenEntry, showError }: Props) {
  const [newTeam, setNewTeam] = useState('');
  const [creating, setCreating] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const league = division.stages.find((s) => s.kind === 'LIGA');
  const groups = GROUP_LETTERS.slice(0, Math.max(1, league?.group_count ?? 1)).split('');
  const requests = entries.filter((e) => e.status === 'SOLICITADO');
  const invited = entries.filter((e) => e.status === 'INVITADO');
  const accepted = entries.filter((e) => e.status === 'ACEPTADO');
  const gone = entries.filter((e) => e.status === 'RETIRADO' || e.status === 'REEMPLAZADO');

  const share = () => {
    if (!joinCode) return;
    void Share.share({
      message: buildTournamentJoinMessage({ id: tournamentId, name: tournamentName, joinCode }),
    }).catch(() => undefined);
  };

  const create = async () => {
    if (newTeam.trim().length < 2) return;
    setCreating(true);
    const r = await createTournamentTeam(division.id, newTeam.trim());
    setCreating(false);
    if (r.error !== null) return showError(r.error);
    setNewTeam('');
    onChanged();
  };

  const act = async (key: string, fn: () => Promise<{ error: string | null }>) => {
    setBusy(key);
    const r = await fn();
    setBusy(null);
    if (r.error !== null) showError(r.error);
    else onChanged();
  };

  const nextGroup = (current: string | null) => groups[(groups.indexOf(current ?? groups[0]) + 1) % groups.length];

  return (
    <View className="gap-5">
      {joinCode ? (
        <View className="flex-row flex-wrap items-center gap-3 rounded-2xl border border-brand-primary/30 bg-surface-container p-3">
          <View className="min-w-[150px] flex-1">
            <Text className="font-ui text-[11px] uppercase tracking-wider text-neutral-on-surface-variant">Código del torneo</Text>
            <Text className="font-displayBlack text-[28px] tracking-widest text-brand-primary" numberOfLines={1} adjustsFontSizeToFit selectable>{joinCode}</Text>
          </View>
          <TouchableOpacity
            onPress={share}
            accessibilityRole="button"
            className="min-h-[44px] flex-row items-center gap-1.5 rounded-xl bg-brand-primary px-3"
          >
            <AppIcon name="share-variant" size={16} color="#003914" />
            <Text className="font-displayBlack text-[14px] uppercase text-[#003914]">Compartir</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View className="gap-2">
        <SectionLabel>Sumar equipo sin cuenta</SectionLabel>
        <View className="flex-row items-end gap-2">
          <View className="flex-1">
            <TextField value={newTeam} onChangeText={setNewTeam} placeholder="Nombre del equipo" maxLength={36} returnKeyType="done" onSubmitEditing={() => void create()} />
          </View>
          <TouchableOpacity
            onPress={() => void create()}
            disabled={creating || newTeam.trim().length < 2}
            accessibilityRole="button"
            accessibilityLabel="Agregar equipo"
            className={`h-[48px] w-[48px] items-center justify-center rounded-xl bg-brand-primary ${newTeam.trim().length < 2 ? 'opacity-40' : ''}`}
          >
            <AppIcon name="plus" size={22} color="#003914" />
          </TouchableOpacity>
        </View>
        <PrimaryButton variant="outline" icon="magnify" label="Invitar equipo de la app" onPress={() => setInviteOpen(true)} />
      </View>

      {requests.length > 0 ? (
        <View>
          <SectionLabel>{`Pedidos (${requests.length})`}</SectionLabel>
          <View className="gap-2">
            {requests.map((e) => (
              <View key={e.entry_id} className="flex-row items-center gap-3 rounded-2xl bg-surface-container p-3">
                <TeamShield shieldUrl={resolveShieldUrl(e.shield_url)} size={36} name={e.team_name} />
                <View className="flex-1">
                  <Text className="font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={2}>{e.team_name}</Text>
                  <Text className="font-ui text-[12px] text-neutral-on-surface-variant">{e.player_count} jugadores</Text>
                </View>
                <TouchableOpacity
                  disabled={busy !== null}
                  onPress={() => void act(e.entry_id, () => respondTournamentEntry(e.entry_id, true))}
                  accessibilityRole="button"
                  accessibilityLabel={`Aceptar a ${e.team_name}`}
                  className="h-11 w-11 items-center justify-center rounded-xl bg-brand-primary"
                >
                  <AppIcon name="check" size={20} color="#003914" />
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={busy !== null}
                  onPress={() => void act(e.entry_id, () => respondTournamentEntry(e.entry_id, false))}
                  accessibilityRole="button"
                  accessibilityLabel={`Rechazar a ${e.team_name}`}
                  className="h-11 w-11 items-center justify-center rounded-xl border border-neutral-outline/40"
                >
                  <AppIcon name="close" size={20} color="#A0AEA3" />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {invited.length > 0 ? (
        <View>
          <SectionLabel>Invitados (esperando respuesta)</SectionLabel>
          <Text className="font-ui text-[13px] text-neutral-on-surface-variant">{invited.map((e) => e.team_name).join(', ')}</Text>
        </View>
      ) : null}

      <View>
        <SectionLabel>{`Equipos (${accepted.length})`}</SectionLabel>
        {accepted.length === 0 ? (
          <Text className="font-ui text-[13px] text-neutral-on-surface-variant">Todavía no hay equipos. Sumalos sin cuenta, invitalos o compartí el código.</Text>
        ) : (
          <View className="overflow-hidden rounded-2xl bg-surface-container">
            {accepted.map((e, i) => (
              <View key={e.entry_id} className={`min-h-[60px] flex-row flex-wrap items-center gap-2 px-3 py-2 ${i > 0 ? 'border-t border-neutral-outline/10' : ''}`}>
                <TouchableOpacity onPress={() => onOpenEntry(e)} accessibilityRole="button" className="min-w-[170px] flex-1 flex-row items-center gap-3">
                  <TeamShield shieldUrl={resolveShieldUrl(e.shield_url)} size={34} name={e.team_name} />
                  <View className="flex-1">
                    <Text className="font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={2}>{e.team_name}</Text>
                    <Text
                      className={`font-ui text-[12px] ${division.min_roster && e.player_count < division.min_roster ? 'text-warning-tertiary' : 'text-neutral-on-surface-variant'}`}
                      numberOfLines={2}
                    >
                      {`${e.player_count} jugadores${e.players_with_account > 0 ? ` · ${e.players_with_account} con cuenta` : ''}${e.tournament_only ? '' : ' · En TorneAR'}`}
                    </Text>
                  </View>
                </TouchableOpacity>
                {groups.length > 1 ? (
                  <TouchableOpacity
                    disabled={busy !== null}
                    onPress={() => void act(e.entry_id, () => setEntryGroup(e.entry_id, nextGroup(e.group_label)))}
                    accessibilityRole="button"
                    accessibilityLabel={`Zona ${e.group_label ?? groups[0]}. Tocar para pasar a la zona ${nextGroup(e.group_label)}`}
                    className="min-h-[40px] flex-row items-center gap-1 rounded-xl border border-neutral-outline/30 px-2.5"
                  >
                    <Text className="font-uiBold text-[12px] text-neutral-on-surface">Zona {e.group_label ?? groups[0]}</Text>
                    <AppIcon name="swap-horizontal" size={14} color="#869585" />
                  </TouchableOpacity>
                ) : null}
              </View>
            ))}
          </View>
        )}
      </View>

      {gone.length > 0 ? (
        <View>
          <SectionLabel>{`Dados de baja (${gone.length})`}</SectionLabel>
          <Text className="font-ui text-[13px] text-neutral-on-surface-variant">
            {gone.map((e) => `${e.team_name}${e.status === 'REEMPLAZADO' ? ' (reemplazado)' : ''}`).join(', ')}
          </Text>
        </View>
      ) : null}

      <InviteSheet
        visible={inviteOpen}
        division={division}
        alreadyIn={entries.map((e) => e.team_id)}
        onClose={() => setInviteOpen(false)}
        onInvite={async (team) => {
          const r = await inviteTeamToTournament(division.id, team.team_id);
          if (r.error !== null) showError(r.error);
          else onChanged();
          return r.error === null;
        }}
      />
    </View>
  );
}

function InviteSheet({
  visible,
  division,
  alreadyIn,
  onClose,
  onInvite,
}: {
  visible: boolean;
  division: TournamentDivision;
  alreadyIn: string[];
  onClose: () => void;
  onInvite: (team: InviteCandidateRow) => Promise<boolean>;
}) {
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<InviteCandidateRow[]>([]);
  const [searched, setSearched] = useState(false);
  const [sent, setSent] = useState<string[]>([]);

  const search = async () => {
    const r = await searchTeamsToInvite(query, division.category as InviteCandidateRow['category']);
    setRows((r.data ?? []).slice(0, 30));
    setSearched(true);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/60">
        <View className="max-h-[85%] rounded-t-3xl bg-surface-base px-4 pb-8 pt-4">
          <View className="mb-3 flex-row items-center justify-between">
            <Text className="font-displayBlack text-[22px] uppercase text-neutral-on-surface">Invitar equipo</Text>
            <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar" className="h-11 w-11 items-center justify-center">
              <AppIcon name="close" size={22} />
            </TouchableOpacity>
          </View>
          <View className="flex-row items-end gap-2">
            <View className="flex-1">
              <TextField value={query} onChangeText={setQuery} placeholder="Nombre del equipo" returnKeyType="search" onSubmitEditing={() => void search()} autoFocus />
            </View>
            <TouchableOpacity onPress={() => void search()} accessibilityRole="button" accessibilityLabel="Buscar" className="h-[48px] w-[48px] items-center justify-center rounded-xl bg-brand-primary">
              <AppIcon name="magnify" size={22} color="#003914" />
            </TouchableOpacity>
          </View>
          <Text className="mt-2 font-ui text-[12px] text-neutral-on-surface-variant">
            Solo equipos de la categoría de la división. Al capitán le llega un aviso para aceptar.
          </Text>
          <ScrollView className="mt-3" keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
            {searched && rows.length === 0 ? (
              <Text className="font-ui text-[13px] text-neutral-on-surface-variant">No encontramos equipos con ese nombre.</Text>
            ) : null}
            {rows.map((t) => {
              const done = alreadyIn.includes(t.team_id) || sent.includes(t.team_id);
              return (
                <View key={t.team_id} className="flex-row items-center gap-3 rounded-2xl bg-surface-container p-3">
                  <TeamShield shieldUrl={resolveShieldUrl(t.shield_url)} size={36} name={t.team_name} />
                  <View className="flex-1">
                    <Text className="font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={2}>{t.team_name}</Text>
                    <Text className="font-ui text-[12px] text-neutral-on-surface-variant" numberOfLines={2}>{t.zone}</Text>
                  </View>
                  <TouchableOpacity
                    disabled={done}
                    onPress={async () => {
                      if (await onInvite(t)) setSent((s) => [...s, t.team_id]);
                    }}
                    accessibilityRole="button"
                    className={`min-h-[40px] justify-center rounded-xl px-3 ${done ? 'bg-surface-high' : 'bg-brand-primary'}`}
                  >
                    <Text className={`font-uiBold text-[13px] ${done ? 'text-neutral-on-surface-variant' : 'text-[#003914]'}`}>{done ? 'Invitado' : 'Invitar'}</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
