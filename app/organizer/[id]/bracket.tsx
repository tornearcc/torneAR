import { useCallback, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { GlobalLoader } from '@/components/GlobalLoader';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { AppIcon } from '@/components/ui/AppIcon';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import {
  createBracket,
  getDivisionStandings,
  getDivisionBracket,
  getTournament,
  proposeBracket,
  updateBracketOptions,
  updateTournamentStage,
  type DivisionStandingRow,
} from '@/lib/tournaments-api';
import { bracketLabel, bracketRoundName, lastQualifyingPosition, positionRange, swapBracketSlots, tableTies, tieKey, tiesThatMatter } from '@/lib/tournament-helpers';
import type { BracketProposal, BracketProposalSlot, DivisionBracket, TournamentDetail } from '@/lib/schemas/tournament';
import { BracketView } from '@/components/tournaments/BracketView';
import { TieBreakCard } from '@/components/tournaments/organizer/TieBreakCard';
import { ScoreStepper } from '@/components/tournaments/ScoreStepper';
import { ChipGroup, PrimaryButton, SectionLabel, ToggleRow } from '@/components/tournaments/form';
import { TABLE_WIDTH } from '@/constants/layout';

/** Armar la llave de una división: propuesta con la tabla, ajustar cruces y confirmar. */
export default function OrganizerBracketScreen() {
  const { id, divisionId } = useLocalSearchParams<{ id: string; divisionId: string }>();
  const { showAlert, AlertComponent } = useCustomAlert();
  const bottomInset = useBottomInset({ gap: 16 });
  const [detail, setDetail] = useState<TournamentDetail | null>(null);
  const [bracket, setBracket] = useState<DivisionBracket | null>(null);
  const [proposal, setProposal] = useState<BracketProposal | null>(null);
  const [proposalError, setProposalError] = useState<string | null>(null);
  const [slots, setSlots] = useState<BracketProposalSlot[]>([]);
  const [plata, setPlata] = useState<BracketProposalSlot[]>([]);
  const [standings, setStandings] = useState<DivisionStandingRow[]>([]);
  const [rebuilding, setRebuilding] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const showError = useCallback((m: string) => showAlert('No se pudo', m, undefined, 'error'), [showAlert]);

  const loadProposal = useCallback(async (stageId: string) => {
    const p = await proposeBracket(stageId);
    if (p.error !== null) {
      setProposal(null);
      setSlots([]);
      setPlata([]);
      setProposalError(p.error);
      return;
    }
    setProposal(p.data);
    setSlots(p.data.slots);
    setPlata(p.data.plata ?? []);
    setProposalError(null);
  }, []);

  const load = useCallback(async () => {
    if (!id || !divisionId) return;
    const [t, b, st] = await Promise.all([getTournament(id), getDivisionBracket(divisionId), getDivisionStandings(divisionId)]);
    setStandings(st.data ?? []);
    if (t.error !== null) showError(t.error);
    setDetail(t.data);
    setBracket(b.data ?? null);
    const stage = t.data?.divisions.find((d) => d.id === divisionId)?.stages.find((s) => s.kind === 'LLAVE');
    if (stage && !b.data) await loadProposal(stage.id);
    setLoading(false);
  }, [id, divisionId, showError, loadProposal]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  if (loading) return <GlobalLoader label="Cargando la llave" />;

  const division = detail?.divisions.find((d) => d.id === divisionId);
  const stage = division?.stages.find((s) => s.kind === 'LLAVE');
  const league = division?.stages.find((s) => s.kind === 'LIGA');
  if (!detail || !division || !stage) {
    return (
      <View className="flex-1 bg-surface-base">
        <SecondaryHeader title="Llave" />
        <Text className="p-4 font-ui text-neutral-on-surface-variant">Esta división no tiene llave.</Text>
        {AlertComponent}
      </View>
    );
  }

  const built = !!bracket && !rebuilding;
  const hasResults = !!bracket?.brackets.some((b) => b.rounds.some((r) => r.slots.some((s) => s.winner !== null)));
  const champion = !!bracket?.brackets.some((b) => b.champion);
  const ties = tiesThatMatter(tableTies(standings), lastQualifyingPosition(league));
  const openTies = ties.filter((t) => !t.resolved).length;
  const isSplit = proposal?.split ?? false;
  const size = proposal?.size ?? slots.length;
  const roundsCount = size > 1 ? Math.round(Math.log2(size)) : 0;
  const thirdPlace = proposal?.third_place ?? false;
  const splitAfter = proposal?.split_after_round ?? 1;
  const plataFromTable = isSplit && splitAfter === 0;

  const setQualify = async (value: number) => {
    if (!league) return;
    setBusy(true);
    const r = await updateTournamentStage(league.id, league.legs === 2 ? 2 : 1, league.group_count, value);
    if (r.error !== null) showError(r.error);
    await load();
    setBusy(false);
  };

  const setOptions = async (third: boolean, split: number | null) => {
    setBusy(true);
    const r = await updateBracketOptions(stage.id, third, split);
    if (r.error !== null) showError(r.error);
    await load();
    setBusy(false);
  };

  const confirm = async () => {
    setBusy(true);
    const r = await createBracket(
      stage.id,
      slots.map((s) => s?.team_id ?? null),
      plata.length > 0 ? plata.map((s) => s?.team_id ?? null) : undefined
    );
    setBusy(false);
    if (r.error !== null) return showError(r.error);
    setRebuilding(false);
    showAlert('Llave armada', `Se crearon ${r.data} partidos. Ponéles horario y cancha desde «Horarios y canchas».`);
    await load();
  };

  return (
    <View className="flex-1 bg-surface-base">
      <SecondaryHeader title="Llave" subtitle={`${detail.tournament.name} · ${division.name}`} />
      <ScrollView className="px-4" contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 12, paddingBottom: 24, gap: 18 }}>
        {built ? (
          <>
            {bracket.table_changed && !champion ? (
              <View className="flex-row items-start gap-2 rounded-lg border border-warning-tertiary/40 bg-surface-container p-3">
                <AppIcon name="alert-outline" size={18} color="#FABD32" />
                <Text className="flex-1 font-ui text-[13px] text-neutral-on-surface">
                  {hasResults
                    ? 'La tabla cambió después de armar la llave. Como ya tiene resultados, los cruces quedan como estaban.'
                    : 'La tabla cambió después de armar la llave: los cruces son los de antes. Con «Volver a armar» quedan al día.'}
                </Text>
              </View>
            ) : null}
            <BracketView
              bracket={bracket}
              onPressMatch={(matchId) => router.push(`/organizer/${detail.tournament.id}/result/${matchId}` as never)}
            />
            <Text className="font-ui text-[12px] text-neutral-on-surface-variant">
              Tocá un partido para cargar el resultado. El que gana pasa solo a la ronda siguiente.
            </Text>
            {!hasResults ? (
              <PrimaryButton
                variant="outline"
                icon="refresh"
                label="Volver a armar"
                onPress={() => {
                  setRebuilding(true);
                  void loadProposal(stage.id);
                }}
              />
            ) : null}
          </>
        ) : (
          <>
            {league ? (
              <View className="gap-2">
                <SectionLabel>{isSplit ? 'Van a la Copa de Oro' : 'Clasifican por zona'}</SectionLabel>
                <View className="flex-row items-center justify-between rounded-lg border border-surface-variant px-4 py-2">
                  <Text className="flex-1 font-ui text-[13px] text-neutral-on-surface-variant">
                    {league.group_count > 1 ? `De cada una de las ${league.group_count} zonas` : 'De la tabla'}
                  </Text>
                  <ScoreStepper
                    size="sm"
                    value={league.qualify_per_group ?? 0}
                    min={1}
                    max={16}
                    onChange={(v) => void setQualify(v)}
                    label="Equipos que clasifican por zona"
                  />
                </View>
              </View>
            ) : null}

            <View className="gap-2">
              <SectionLabel>Opciones</SectionLabel>
              <ToggleRow
                label="Partido por el tercer puesto"
                value={thirdPlace}
                onChange={(v) => void setOptions(v, null)}
                hint="Lo juegan los que pierden en semifinales."
              />
              {isSplit && league ? (
                <View className="gap-2 rounded-lg border border-surface-variant p-4">
                  <Text className="font-uiBold text-[13px] text-neutral-on-surface">La Copa de Plata la juegan</Text>
                  <ChipGroup
                    options={[
                      { value: '0', label: 'Los que siguen en la tabla' },
                      ...Array.from({ length: Math.max(0, roundsCount - 1) }, (_, i) => ({
                        value: String(i + 1),
                        label: `Los que pierden en ${bracketRoundName(size / 2 ** (i + 1))}`,
                      })),
                    ]}
                    value={String(splitAfter)}
                    onChange={(v) => void setOptions(thirdPlace, Number(v))}
                    disabled={busy}
                  />
                  {plataFromTable && league.qualify_per_group ? (
                    <Text className="font-ui text-[12px] text-neutral-on-surface-variant">
                      {league.plata_per_group
                        ? `${positionRange(league.qualify_per_group + 1, league.plata_per_group)}${league.group_count > 1 ? ' de cada zona' : ''}.`
                        : 'No quedan equipos en la tabla para la Copa de Plata: bajá los que van a la Oro.'}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>

            {ties.map((tie) => (
              <TieBreakCard
                key={tieKey(tie)}
                divisionId={division.id}
                tie={tie}
                showError={showError}
                onSaved={async () => {
                  await load();
                  await loadProposal(stage.id);
                }}
              />
            ))}

            {proposalError ? (
              <View className="flex-row items-start gap-2 rounded-lg border border-warning-tertiary/40 bg-surface-container p-3">
                <AppIcon name="alert-outline" size={18} color="#FABD32" />
                <Text className="flex-1 font-ui text-[13px] text-neutral-on-surface">{proposalError}</Text>
              </View>
            ) : (
              <>
                <View className="flex-row items-start gap-2 rounded-lg border border-brand-primary/40 bg-brand-primary/10 p-3">
                  <AppIcon name="auto-fix" size={18} color="#50D675" />
                  <Text className="flex-1 font-ui text-[13px] text-neutral-on-surface">
                    {league
                      ? 'Armamos los cruces con la tabla: los mejores contra los últimos que entran. Si las zonas no terminaron, es provisoria.'
                      : 'Armamos la llave por cabeza de serie: los de más puntaje no se cruzan hasta el final.'}
                  </Text>
                </View>

                <Text className="font-ui text-[12px] text-neutral-on-surface-variant">
                  Para cambiar un cruce, tocá un equipo y después otro{plata.length > 0 ? ' de la misma copa' : ''}: se intercambian.
                </Text>
                <SlotPairs key={`oro-${slots.length}`} title={plata.length > 0 ? bracketLabel('ORO') : null} slots={slots} onChange={setSlots} />
                {plata.length > 0 ? <SlotPairs key={`plata-${plata.length}`} title={bracketLabel('PLATA')} slots={plata} onChange={setPlata} /> : null}
              </>
            )}
          </>
        )}
      </ScrollView>

      {!built && !proposalError && slots.length > 0 && (!plataFromTable || plata.length > 0) ? (
        <View className="gap-2 border-t border-surface-variant bg-surface-base px-4 pt-3" style={{ paddingBottom: bottomInset }}>
          <PrimaryButton label="Confirmar llave" loading={busy} onPress={() => setConfirming(true)} />
          {rebuilding ? <PrimaryButton variant="outline" label="Cancelar" onPress={() => setRebuilding(false)} /> : null}
        </View>
      ) : null}

      <ConfirmDialog
        visible={confirming}
        title="Confirmar llave"
        message={(openTies > 0 ? 'Hay un empate sin definir: si seguís, esos equipos quedan por orden alfabético. ' : '') + (bracket ? 'Se borra la llave anterior (no tiene resultados) y se arma esta.' : 'Se crean los partidos de la primera ronda. Los que pasan directo ya quedan en la siguiente.')}
        confirmLabel="Confirmar"
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          void confirm();
        }}
      />
      {AlertComponent}
    </View>
  );
}

/** Los cruces de la primera ronda de una llave: tocar dos equipos los intercambia. */
function SlotPairs({ title, slots, onChange }: { title: string | null; slots: BracketProposalSlot[]; onChange: (slots: BracketProposalSlot[]) => void }) {
  const [selected, setSelected] = useState<number | null>(null);
  const tap = (i: number) => {
    if (selected !== null && selected !== i) onChange(swapBracketSlots(slots, selected, i));
    setSelected(selected === null ? i : null);
  };
  const matches = slots.length / 2;
  return (
    <View className="gap-2">
      <SectionLabel>{`${title ? `${title} · ` : ''}${bracketRoundName(matches)} · ${matches === 1 ? '1 cruce' : `${matches} cruces`}`}</SectionLabel>
      {Array.from({ length: matches }, (_, k) => (
        <View key={k} className="overflow-hidden rounded-lg border border-surface-variant">
          {[2 * k, 2 * k + 1].map((i, j) => (
            <SlotRow key={i} slot={slots[i]} selected={selected === i} onPress={() => tap(i)} divider={j === 1} />
          ))}
        </View>
      ))}
    </View>
  );
}

function SlotRow({ slot, selected, onPress, divider }: { slot: BracketProposalSlot; selected: boolean; onPress: () => void; divider: boolean }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={slot ? `${slot.team_name}, ${slot.label}` : 'Pasa directo'}
      className={`min-h-[52px] flex-row items-center gap-3 px-3 py-2 ${divider ? 'border-t border-surface-variant' : ''} ${selected ? 'bg-brand-primary/15' : ''}`}
    >
      <Text className="w-[64px] font-uiBold text-[11px] uppercase text-neutral-on-surface-variant" numberOfLines={2}>
        {slot?.label ?? ''}
      </Text>
      <Text className={`flex-1 text-[14px] ${slot ? 'font-uiBold text-neutral-on-surface' : 'font-ui italic text-neutral-outline'}`} numberOfLines={1}>
        {slot?.team_name ?? 'Pasa directo'}
      </Text>
      {selected ? <AppIcon name="swap-vertical" size={18} color="#50D675" /> : null}
    </TouchableOpacity>
  );
}
