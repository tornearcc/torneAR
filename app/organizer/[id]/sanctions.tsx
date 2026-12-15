import { useCallback, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { GlobalLoader } from '@/components/GlobalLoader';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { AppIcon } from '@/components/ui/AppIcon';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import {
  addTournamentSanction,
  deleteTournamentSanction,
  setAutoSanctionMatches,
  getDivisionEntries,
  getDivisionSanctions,
  getEntryPlayers,
  type DivisionEntryRow,
  type DivisionSanctionRow,
  type EntryPlayerRow,
} from '@/lib/tournaments-api';
import { sanctionText } from '@/lib/tournament-helpers';
import { ChipGroup, PrimaryButton, SectionLabel, TextField } from '@/components/tournaments/form';
import { ScoreStepper } from '@/components/tournaments/ScoreStepper';
import { Badge } from '@/components/tournaments/Badge';
import { TABLE_WIDTH } from '@/constants/layout';

type Kind = 'SUSPENSION' | 'PUNTOS';

/** Panel › Torneo › Sanciones: automáticas (tarjetas) y manuales. */
export default function SanctionsScreen() {
  const { divisionId, role } = useLocalSearchParams<{ id: string; divisionId: string; role?: string }>();
  // El árbitro ve las sanciones; las cargan el organizador y los administradores.
  const canEdit = role !== 'ARBITRO';
  const { showAlert, AlertComponent } = useCustomAlert();
  const bottomInset = useBottomInset({ gap: 24 });
  const [rows, setRows] = useState<DivisionSanctionRow[] | null>(null);
  const [entries, setEntries] = useState<DivisionEntryRow[]>([]);
  const [adding, setAdding] = useState<Kind | null>(null);
  const [entryId, setEntryId] = useState<string | null>(null);
  const [players, setPlayers] = useState<EntryPlayerRow[]>([]);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [amount, setAmount] = useState(1);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<DivisionSanctionRow | null>(null);
  const [adjusting, setAdjusting] = useState<DivisionSanctionRow | null>(null);
  const [adjustValue, setAdjustValue] = useState('1');

  const showError = useCallback((m: string) => showAlert('No se pudo', m, undefined, 'error'), [showAlert]);

  const load = useCallback(async () => {
    if (!divisionId) return;
    const [s, e] = await Promise.all([getDivisionSanctions(divisionId), getDivisionEntries(divisionId)]);
    if (s.error ?? e.error) showError((s.error ?? e.error) as string);
    setRows(s.data ?? []);
    setEntries((e.data ?? []).filter((x) => x.status === 'ACEPTADO'));
  }, [divisionId, showError]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const active = useMemo(() => (rows ?? []).filter((r) => r.kind === 'SUSPENSION' && (r.remaining ?? 0) > 0), [rows]);

  if (rows === null) return <GlobalLoader label="Cargando las sanciones" />;

  const pickTeam = async (id: string) => {
    setEntryId(id);
    setPlayerId(null);
    if (adding !== 'SUSPENSION') return;
    const r = await getEntryPlayers(id);
    if (r.error !== null) showError(r.error);
    setPlayers(r.data ?? []);
  };

  const startAdding = (kind: Kind) => {
    setAdding(kind);
    setEntryId(null);
    setPlayerId(null);
    setPlayers([]);
    setAmount(kind === 'PUNTOS' ? 3 : 1);
    setReason('');
  };

  const team = entries.find((e) => e.entry_id === entryId);
  const ready = adding === 'PUNTOS' ? !!team : !!playerId;

  const save = async () => {
    if (!adding || !team) return;
    setBusy(true);
    const r = await addTournamentSanction({
      divisionId,
      kind: adding,
      teamId: team.team_id,
      playerId: playerId ?? undefined,
      matches: adding === 'SUSPENSION' ? amount : undefined,
      points: adding === 'PUNTOS' ? amount : undefined,
      reason: reason.trim() || undefined,
    });
    setBusy(false);
    if (r.error !== null) return showError(r.error);
    setAdding(null);
    await load();
  };

  return (
    <KeyboardAvoidingView className="flex-1 bg-surface-base" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SecondaryHeader title="Sanciones" subtitle={`${active.length} ${active.length === 1 ? 'jugador suspendido' : 'jugadores suspendidos'}`} />
      <ScrollView className="px-4" keyboardShouldPersistTaps="handled" contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 16, paddingBottom: bottomInset, gap: 20 }}>
        {!canEdit ? null : adding ? (
          <View className="gap-3 rounded-lg border border-surface-variant p-4">
            <SectionLabel>{adding === 'SUSPENSION' ? 'Nueva suspensión' : 'Nueva quita de puntos'}</SectionLabel>
            <Text className="font-uiBold text-[13px] text-neutral-on-surface">Equipo</Text>
            <ChipGroup options={entries.map((e) => ({ value: e.entry_id, label: e.team_name }))} value={entryId ?? ''} onChange={(v) => void pickTeam(v)} />
            {adding === 'SUSPENSION' && team ? (
              <>
                <Text className="font-uiBold text-[13px] text-neutral-on-surface">Jugador</Text>
                {players.length === 0 ? (
                  <Text className="font-ui text-[13px] text-neutral-on-surface-variant">Este equipo no tiene jugadores cargados.</Text>
                ) : (
                  <ChipGroup options={players.map((p) => ({ value: p.player_id, label: p.display_name }))} value={playerId ?? ''} onChange={setPlayerId} />
                )}
              </>
            ) : null}
            <View className="flex-row items-center justify-between gap-3">
              <Text className="flex-1 font-uiBold text-[13px] text-neutral-on-surface">{adding === 'SUSPENSION' ? 'Fechas' : 'Puntos'}</Text>
              <ScoreStepper value={amount} onChange={setAmount} min={1} max={adding === 'SUSPENSION' ? 20 : 30} label={adding === 'SUSPENSION' ? 'Fechas' : 'Puntos'} size="sm" />
            </View>
            <TextField label="Motivo (opcional)" value={reason} onChangeText={setReason} maxLength={200} />
            <PrimaryButton label="Guardar sanción" loading={busy} disabled={!ready} onPress={() => void save()} />
            <PrimaryButton variant="outline" label="Cancelar" onPress={() => setAdding(null)} />
          </View>
        ) : (
          <View className="gap-2">
            <PrimaryButton icon="account-cancel-outline" label="Suspender a un jugador" onPress={() => startAdding('SUSPENSION')} />
            <PrimaryButton variant="outline" icon="minus-circle-outline" label="Quitar puntos a un equipo" onPress={() => startAdding('PUNTOS')} />
            <Text className="font-ui text-[12px] leading-4 text-neutral-on-surface-variant">
              Las suspensiones por tarjetas se cargan solas con cada resultado. Para expulsar a un equipo, andá a Equipos › el equipo › Dar de baja.
            </Text>
          </View>
        )}

        {adjusting ? (
          <View className="gap-3 rounded-lg border border-surface-variant p-4">
            <SectionLabel>{`Fechas para ${adjusting.player_name ?? adjusting.team_name}`}</SectionLabel>
            <Text className="font-ui text-[13px] text-neutral-on-surface-variant">
              {`${adjusting.reason ?? 'Sanción automática'}. «Sin sanción» la saca. El cambio se mantiene aunque se corrija el partido.`}
            </Text>
            <ChipGroup
              options={[
                { value: '0', label: 'Sin sanción' },
                { value: '1', label: '1' },
                { value: '2', label: '2' },
                { value: '3', label: '3' },
                { value: '4', label: '4' },
                { value: '5', label: '5' },
              ]}
              value={adjustValue}
              onChange={setAdjustValue}
            />
            <PrimaryButton
              label="Guardar"
              loading={busy}
              onPress={async () => {
                setBusy(true);
                const r = await setAutoSanctionMatches(adjusting.id, Number(adjustValue));
                setBusy(false);
                if (r.error !== null) return showError(r.error);
                setAdjusting(null);
                await load();
              }}
            />
            <PrimaryButton variant="outline" label="Cancelar" onPress={() => setAdjusting(null)} />
          </View>
        ) : null}
        <View className="gap-2">
          <SectionLabel>{`Todas (${rows.length})`}</SectionLabel>
          {rows.length === 0 ? (
            <Text className="font-ui text-[13px] text-neutral-on-surface-variant">Todavía no hay sanciones.</Text>
          ) : (
            rows.map((r) => (
              <View key={r.id} className="min-h-[60px] flex-row items-center gap-3 border-b border-surface-variant pb-3 pt-1">
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text className="font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={2}>
                    {r.player_name ?? r.team_name}
                  </Text>
                  {r.player_name ? (
                    <Text className="font-ui text-[12px] text-neutral-on-surface-variant" numberOfLines={2}>{r.team_name}</Text>
                  ) : null}
                  <Text className={`font-ui text-[13px] ${(r.remaining ?? 0) > 0 || r.kind !== 'SUSPENSION' ? 'text-warning-tertiary' : 'text-neutral-on-surface-variant'}`}>
                    {sanctionText(r)}
                  </Text>
                  {r.reason ? <Text className="font-ui text-[12px] text-neutral-on-surface-variant" numberOfLines={2}>{r.reason}</Text> : null}
                  <Badge label={r.source === 'AUTO' ? 'Automática' : 'Manual'} tone={r.source === 'AUTO' ? 'info' : 'muted'} />
                </View>
                {canEdit && r.source === 'AUTO' && r.kind === 'SUSPENSION' ? (
                  <TouchableOpacity
                    onPress={() => {
                      setAdjusting(r);
                      setAdjustValue(String(r.matches ?? 1));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Cambiar las fechas"
                    className="h-11 w-11 items-center justify-center rounded-lg bg-surface-high"
                  >
                    <AppIcon name="pencil-outline" size={20} color="#8CCDFF" />
                  </TouchableOpacity>
                ) : null}
                {canEdit && r.source === 'MANUAL' && r.kind !== 'EXPULSION' ? (
                  <TouchableOpacity
                    onPress={() => setRemoving(r)}
                    accessibilityRole="button"
                    accessibilityLabel="Borrar sanción"
                    className="h-11 w-11 items-center justify-center rounded-lg bg-surface-high"
                  >
                    <AppIcon name="trash-can-outline" size={20} color="#FFB4AB" />
                  </TouchableOpacity>
                ) : null}
              </View>
            ))
          )}
        </View>
      </ScrollView>
      <ConfirmDialog
        visible={removing !== null}
        title="Borrar sanción"
        message="La sanción deja de contar (y la tabla se recalcula si era una quita de puntos)."
        confirmTone="danger"
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          const target = removing;
          setRemoving(null);
          if (!target) return;
          const r = await deleteTournamentSanction(target.id);
          if (r.error !== null) return showError(r.error);
          await load();
        }}
      />
      {AlertComponent}
    </KeyboardAvoidingView>
  );
}
