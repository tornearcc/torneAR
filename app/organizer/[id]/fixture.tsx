import { useCallback, useMemo, useState } from 'react';
import { Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { GlobalLoader } from '@/components/GlobalLoader';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { AppDateTimePicker } from '@/components/ui/AppDateTimePicker';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { AppIcon } from '@/components/ui/AppIcon';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import {
  createTournamentMatch,
  createTournamentRound,
  deleteTournamentMatch,
  generateLeagueFixture,
  getDivisionEntries,
  getDivisionFixture,
  getTournament,
  updateTournamentMatch,
  type DivisionEntryRow,
} from '@/lib/tournaments-api';
import {
  combineDateAndTime,
  fixturePreview,
  formatMatchDay,
  formatMatchTime,
  groupFixtureByRound,
  isMatchClosed,
  type DivisionFixtureRow,
} from '@/lib/tournament-helpers';
import { shareMatchSheets } from '@/lib/match-sheet-share';
import type { TournamentDetail } from '@/lib/schemas/tournament';
import { ChipGroup, PrimaryButton, SectionLabel } from '@/components/tournaments/form';
import { ScrollTabs } from '@/components/tournaments/ScrollTabs';

const WEEKDAYS = [
  { value: 1, label: 'L' },
  { value: 2, label: 'M' },
  { value: 3, label: 'M' },
  { value: 4, label: 'J' },
  { value: 5, label: 'V' },
  { value: 6, label: 'S' },
  { value: 0, label: 'D' },
];

function nextSaturday(): Date {
  const d = new Date();
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7));
  d.setHours(0, 0, 0, 0);
  return d;
}

function toDateOnly(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

type PickerTarget = 'start' | 'time' | 'skip' | 'matchDate' | 'matchTime' | null;

/** Armar y editar el fixture de una división (lámina 5, segunda y tercera pantalla). */
export default function OrganizerFixtureScreen() {
  const { id, divisionId } = useLocalSearchParams<{ id: string; divisionId: string }>();
  const { showAlert, AlertComponent } = useCustomAlert();
  const bottomInset = useBottomInset({ gap: 24 });
  const [detail, setDetail] = useState<TournamentDetail | null>(null);
  const [fixture, setFixture] = useState<DivisionFixtureRow[]>([]);
  const [entries, setEntries] = useState<DivisionEntryRow[]>([]);
  const [loading, setLoading] = useState(true);
  // null = todavía no eligió: abre en «Editar» si ya hay fixture, si no en «Automático».
  const [chosenMode, setMode] = useState<'auto' | 'edit' | null>(null);

  // Automático
  const [legs, setLegs] = useState<'1' | '2'>('1');
  const [startDate, setStartDate] = useState(nextSaturday());
  const [weekdays, setWeekdays] = useState<number[]>([6]);
  const [startTime, setStartTime] = useState(() => {
    const t = new Date();
    t.setHours(14, 0, 0, 0);
    return t;
  });
  const [minutes, setMinutes] = useState(60);
  const [venueIds, setVenueIds] = useState<string[] | null>(null);
  const [skipDates, setSkipDates] = useState<Date[]>([]);
  const [generating, setGenerating] = useState(false);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);

  // Edición
  const [roundId, setRoundId] = useState<string | null>(null);
  const [editing, setEditing] = useState<DivisionFixtureRow | null>(null);
  const [editDate, setEditDate] = useState(new Date());
  const [editVenue, setEditVenue] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ a: string | null; b: string | null } | null>(null);
  const [picker, setPicker] = useState<PickerTarget>(null);
  const [printing, setPrinting] = useState(false);

  const showError = useCallback((m: string) => showAlert('No se pudo', m, undefined, 'error'), [showAlert]);

  const load = useCallback(async () => {
    if (!id || !divisionId) return;
    const [t, f, e] = await Promise.all([getTournament(id), getDivisionFixture(divisionId), getDivisionEntries(divisionId)]);
    if (t.error !== null) showError(t.error);
    setDetail(t.data);
    setFixture(f.data ?? []);
    setEntries(e.data ?? []);
    setLoading(false);
  }, [id, divisionId, showError]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const division = detail?.divisions.find((d) => d.id === divisionId);
  const stage = division?.stages.find((s) => s.kind === 'LIGA');
  const venues = detail?.tournament.venues ?? [];
  const selectedVenues = venueIds ?? venues.map((v) => v.id);
  const preview = useMemo(() => fixturePreview(entries, legs === '2' ? 2 : 1), [entries, legs]);
  const rounds = useMemo(() => groupFixtureByRound(fixture), [fixture]);
  const round = rounds.find((r) => r.roundId === roundId) ?? rounds[0];
  const hasResults = fixture.some((m) => isMatchClosed(m.status) && m.status !== 'CANCELADO');
  const accepted = entries.filter((e) => e.status === 'ACEPTADO');
  // Sin fase de liga (eliminación directa) solo se editan horarios y canchas de la llave.
  const mode = !stage ? 'edit' : chosenMode ?? (fixture.length > 0 ? 'edit' : 'auto');
  const toPrint = round?.matches.filter((m) => !isMatchClosed(m.status)) ?? [];
  const isBracketRound = round?.matches[0]?.stage_kind === 'LLAVE';

  if (loading) return <GlobalLoader label="Cargando el fixture" />;
  if (!division) {
    return (
      <View className="flex-1 bg-surface-base">
        <SecondaryHeader title="Fixture" />
        <Text className="p-4 font-ui text-neutral-on-surface-variant">No encontramos esa división.</Text>
      </View>
    );
  }

  const generate = async () => {
    if (!stage) return;
    setGenerating(true);
    const r = await generateLeagueFixture(stage.id, {
      legs: legs === '2' ? 2 : 1,
      start_date: toDateOnly(startDate),
      weekdays,
      start_time: `${String(startTime.getHours()).padStart(2, '0')}:${String(startTime.getMinutes()).padStart(2, '0')}`,
      match_minutes: minutes,
      venue_ids: selectedVenues,
      skip_dates: skipDates.map(toDateOnly),
    });
    setGenerating(false);
    if (r.error !== null) return showError(r.error);
    showAlert('Fixture armado', `Se armaron ${r.data} partidos. Podés mover cualquiera tocándolo.`);
    setMode('edit');
    await load();
  };

  const printSheets = async () => {
    setPrinting(true);
    const error = await shareMatchSheets(toPrint.map((m) => m.match_id));
    setPrinting(false);
    if (error) showError(error);
  };

  const openEdit = (m: DivisionFixtureRow) => {
    setEditing(m);
    setEditDate(m.scheduled_at ? new Date(m.scheduled_at) : startDate);
    setEditVenue(venues.find((v) => v.name === m.venue_name)?.id ?? null);
  };

  const saveEdit = async () => {
    if (!editing) return;
    const r = await updateTournamentMatch(editing.match_id, editDate.toISOString(), editVenue, editing.match_type);
    if (r.error !== null) return showError(r.error);
    setEditing(null);
    await load();
  };

  const removeMatch = async () => {
    if (!editing) return;
    const r = await deleteTournamentMatch(editing.match_id);
    if (r.error !== null) return showError(r.error);
    setEditing(null);
    await load();
  };

  const addMatch = async () => {
    if (!adding?.a || !adding.b) return;
    let targetRound = round?.roundId;
    if (!targetRound) {
      if (!stage) return;
      const created = await createTournamentRound(stage.id);
      if (created.error !== null) return showError(created.error);
      targetRound = created.data;
    }
    const r = await createTournamentMatch(targetRound, adding.a, adding.b, undefined, selectedVenues[0]);
    if (r.error !== null) return showError(r.error);
    setAdding(null);
    await load();
  };

  return (
    <View className="flex-1 bg-surface-base">
      <SecondaryHeader title={mode === 'auto' ? 'Armar fixture' : 'Fixture'} subtitle={`${detail?.tournament.name ?? ''} · ${division.name}`} />
      <ScrollView className="px-4" contentContainerStyle={{ paddingTop: 12, paddingBottom: bottomInset, gap: 18 }}>
        {stage ? (
          <ScrollTabs
            variant="pill"
            tabs={[
              { key: 'auto', label: 'Automático' },
              { key: 'edit', label: `Editar (${fixture.length})` },
            ]}
            active={mode}
            onChange={(k) => setMode(k as 'auto' | 'edit')}
          />
        ) : null}

        {mode === 'auto' ? (
          <>
            <View>
              <SectionLabel>Ruedas</SectionLabel>
              <ChipGroup options={[{ value: '1', label: 'Solo ida' }, { value: '2', label: 'Ida y vuelta' }]} value={legs} onChange={setLegs} />
            </View>
            <View>
              <SectionLabel>Días que se juega</SectionLabel>
              <View className="flex-row gap-1.5">
                {WEEKDAYS.map((d) => {
                  const on = weekdays.includes(d.value);
                  return (
                    <TouchableOpacity
                      key={d.value}
                      onPress={() => setWeekdays((w) => (on ? w.filter((x) => x !== d.value) : [...w, d.value]))}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      className={`h-11 max-w-[48px] flex-1 items-center justify-center rounded-full border ${on ? 'border-brand-primary bg-brand-primary/15' : 'border-neutral-outline/30'}`}
                    >
                      <Text className={`font-uiBold ${on ? 'text-brand-primary' : 'text-neutral-on-surface'}`}>{d.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
            <View className="flex-row gap-2">
              <FieldButton label="Primer día" value={formatMatchDay(startDate.toISOString())} onPress={() => setPicker('start')} />
              <FieldButton label="Desde" value={formatMatchTime(startTime.toISOString())} onPress={() => setPicker('time')} />
            </View>
            <View className="flex-row items-center gap-2 rounded-2xl bg-surface-container px-3 py-2">
              <View className="min-w-0 flex-1">
                <Text className="font-ui text-[14px] text-neutral-on-surface">Duración del turno</Text>
                <Text className="font-ui text-[12px] text-neutral-on-surface-variant">Entre un partido y el siguiente</Text>
              </View>
              <View className="flex-row items-center gap-2">
                <StepButton icon="minus" label="Diez minutos menos" disabled={minutes <= 20} onPress={() => setMinutes((m) => Math.max(20, m - 10))} />
                <Text className="w-[56px] text-center font-displayBlack text-[18px] text-neutral-on-surface">{minutes} min</Text>
                <StepButton icon="plus" label="Diez minutos más" disabled={minutes >= 240} onPress={() => setMinutes((m) => Math.min(240, m + 10))} />
              </View>
            </View>
            <View>
              <SectionLabel>Canchas</SectionLabel>
              {venues.length === 0 ? (
                <Text className="font-ui text-[13px] text-warning-tertiary">El torneo no tiene canchas. Si suma al ranking, hace falta al menos una.</Text>
              ) : (
                <View className="gap-2">
                  {venues.map((v) => {
                    const on = selectedVenues.includes(v.id);
                    return (
                      <TouchableOpacity
                        key={v.id}
                        onPress={() => setVenueIds(on ? selectedVenues.filter((x) => x !== v.id) : [...selectedVenues, v.id])}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        className={`min-h-[48px] flex-row items-center gap-3 rounded-2xl border px-3 ${on ? 'border-brand-primary bg-brand-primary/10' : 'border-transparent bg-surface-container'}`}
                      >
                        <AppIcon name="map-marker-outline" size={18} color={on ? '#53E076' : '#869585'} />
                        <Text className="flex-1 font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={1}>{v.name}</Text>
                        {on ? <AppIcon name="check" size={18} color="#53E076" /> : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>
            <View>
              <SectionLabel right={<TouchableOpacity onPress={() => setPicker('skip')} accessibilityRole="button"><Text className="font-uiBold text-[13px] text-brand-primary">+ Agregar</Text></TouchableOpacity>}>
                Fechas sin partidos
              </SectionLabel>
              <View className="flex-row flex-wrap gap-2">
                {skipDates.length === 0 ? <Text className="font-ui text-[13px] text-neutral-on-surface-variant">Ninguna (feriados, fiestas…)</Text> : null}
                {skipDates.map((d) => (
                  <TouchableOpacity
                    key={d.toISOString()}
                    onPress={() => setSkipDates((s) => s.filter((x) => x.getTime() !== d.getTime()))}
                    accessibilityRole="button"
                    accessibilityLabel={`Quitar ${formatMatchDay(d.toISOString())}`}
                    className="min-h-[36px] flex-row items-center gap-1 rounded-xl border border-brand-primary/40 px-3"
                  >
                    <Text className="font-uiBold text-[12px] text-brand-primary">{formatMatchDay(d.toISOString())}</Text>
                    <AppIcon name="close" size={14} color="#53E076" />
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            <View className="flex-row items-center gap-2 rounded-2xl border border-brand-primary/30 bg-brand-primary/10 p-3">
              <AppIcon name="check-circle-outline" size={18} color="#53E076" />
              <Text className="flex-1 font-ui text-[13px] text-neutral-on-surface">
                {preview.teams < 2
                  ? 'Hacen falta al menos 2 equipos aceptados para armar el fixture.'
                  : `Con ${preview.teams} equipos quedan ${preview.rounds} fechas y ${preview.matches} partidos.`}
              </Text>
            </View>
            {hasResults ? (
              <Text className="font-ui text-[13px] text-warning-tertiary">Ya hay resultados cargados: el fixture no se puede volver a generar. Editalo partido por partido.</Text>
            ) : (
              <PrimaryButton
                label="Generar fixture"
                loading={generating}
                disabled={preview.teams < 2 || weekdays.length === 0}
                onPress={() => (fixture.length > 0 ? setConfirmRegenerate(true) : void generate())}
              />
            )}
          </>
        ) : (
          <>
            {rounds.length > 0 ? (
              <ScrollTabs
                variant="pill"
                tabs={rounds.map((r) => ({ key: r.roundId, label: r.matches[0]?.stage_kind === 'LLAVE' ? r.name : `F${r.number}` }))}
                active={round?.roundId ?? ''}
                onChange={setRoundId}
              />
            ) : (
              <Text className="font-ui text-[13px] text-neutral-on-surface-variant">Todavía no hay partidos. Generalos en «Automático» o sumá uno a mano.</Text>
            )}
            {round ? <Text className="font-uiBold text-[12px] uppercase tracking-wider text-neutral-on-surface-variant">{round.name}</Text> : null}
            <View className="gap-2">
              {round?.matches.map((m) => (
                <TouchableOpacity
                  key={m.match_id}
                  onPress={() => (isMatchClosed(m.status) ? undefined : openEdit(m))}
                  disabled={isMatchClosed(m.status)}
                  accessibilityRole="button"
                  className="rounded-2xl bg-surface-container px-3 py-2.5"
                >
                  <View className="mb-1 flex-row items-center justify-between">
                    <Text className="font-ui text-[11px] text-neutral-on-surface-variant" numberOfLines={1}>
                      {[formatMatchDay(m.scheduled_at), m.venue_name, m.group_label ? `Zona ${m.group_label}` : null].filter(Boolean).join(' · ')}
                    </Text>
                    {!isMatchClosed(m.status) ? (
                      <View className="flex-row items-center gap-1">
                        <AppIcon name="pencil-outline" size={13} color="#53E076" />
                        <Text className="font-uiBold text-[12px] text-brand-primary">Editar</Text>
                      </View>
                    ) : (
                      <Text className="font-ui text-[11px] text-neutral-on-surface-variant">Jugado</Text>
                    )}
                  </View>
                  <View className="flex-row items-center">
                    <Text className="flex-1 font-uiBold text-[13px] text-neutral-on-surface" numberOfLines={2}>{m.team_a_name}</Text>
                    <Text className="w-[64px] text-center font-displayBlack text-[18px] text-brand-primary">{formatMatchTime(m.scheduled_at)}</Text>
                    <Text className="flex-1 text-right font-uiBold text-[13px] text-neutral-on-surface" numberOfLines={2}>{m.team_b_name}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
            {toPrint.length > 0 ? (
              <PrimaryButton
                variant="outline"
                icon="printer-outline"
                label={toPrint.length === 1 ? 'Imprimir planilla' : `Imprimir ${toPrint.length} planillas`}
                loading={printing}
                onPress={() => void printSheets()}
              />
            ) : null}
            {stage && !isBracketRound ? (
              <PrimaryButton variant="outline" icon="plus" label="Sumar partido a esta fecha" onPress={() => setAdding({ a: null, b: null })} />
            ) : null}
          </>
        )}
      </ScrollView>

      <AppDateTimePicker
        visible={picker === 'start' || picker === 'skip' || picker === 'matchDate'}
        mode="date"
        value={picker === 'matchDate' ? editDate : startDate}
        onCancel={() => setPicker(null)}
        onConfirm={(d) => {
          if (picker === 'start') setStartDate(d);
          else if (picker === 'skip') setSkipDates((s) => [...s, new Date(d.getFullYear(), d.getMonth(), d.getDate())]);
          else setEditDate(new Date(combineDateAndTime(d, editDate)));
          setPicker(null);
        }}
      />
      <AppDateTimePicker
        visible={picker === 'time' || picker === 'matchTime'}
        mode="time"
        minuteInterval={5}
        value={picker === 'matchTime' ? editDate : startTime}
        onCancel={() => setPicker(null)}
        onConfirm={(d) => {
          if (picker === 'time') setStartTime(d);
          else setEditDate(new Date(combineDateAndTime(editDate, d)));
          setPicker(null);
        }}
      />

      <Modal visible={editing !== null && picker === null} transparent animationType="slide" onRequestClose={() => setEditing(null)}>
        <View className="flex-1 justify-end bg-black/60">
          <View className="gap-4 rounded-t-3xl bg-surface-base px-4 pb-10 pt-4">
            <Text className="font-displayBlack text-[20px] uppercase text-neutral-on-surface">Mover partido</Text>
            <Text className="font-ui text-[13px] text-neutral-on-surface-variant">{editing ? `${editing.team_a_name} vs ${editing.team_b_name}` : ''}</Text>
            <View className="flex-row gap-2">
              <FieldButton label="Día" value={formatMatchDay(editDate.toISOString())} onPress={() => setPicker('matchDate')} />
              <FieldButton label="Hora" value={formatMatchTime(editDate.toISOString())} onPress={() => setPicker('matchTime')} />
            </View>
            {venues.length > 0 ? (
              <ChipGroup options={venues.map((v) => ({ value: v.id, label: v.name }))} value={editVenue ?? ''} onChange={setEditVenue} />
            ) : null}
            <PrimaryButton label="Guardar y avisar" onPress={() => void saveEdit()} />
            <View className="flex-row gap-2">
              <View className="flex-1"><PrimaryButton variant="outline" label="Cancelar" onPress={() => setEditing(null)} /></View>
              <View className="flex-1"><PrimaryButton variant="danger" label="Borrar" onPress={() => void removeMatch()} /></View>
            </View>
            <Text className="font-ui text-[12px] text-neutral-on-surface-variant">A los jugadores de los dos equipos les llega un aviso con el horario nuevo.</Text>
          </View>
        </View>
      </Modal>

      <Modal visible={adding !== null} transparent animationType="slide" onRequestClose={() => setAdding(null)}>
        <View className="flex-1 justify-end bg-black/60">
          <ScrollView className="max-h-[85%] rounded-t-3xl bg-surface-base" contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 14 }}>
            <Text className="font-displayBlack text-[20px] uppercase text-neutral-on-surface">Sumar partido</Text>
            <SectionLabel>Local</SectionLabel>
            <ChipGroup options={accepted.map((e) => ({ value: e.team_id, label: e.team_name }))} value={adding?.a ?? ''} onChange={(a) => setAdding((s) => ({ a, b: s?.b ?? null }))} />
            <SectionLabel>Visitante</SectionLabel>
            <ChipGroup
              options={accepted.filter((e) => e.team_id !== adding?.a).map((e) => ({ value: e.team_id, label: e.team_name }))}
              value={adding?.b ?? ''}
              onChange={(b) => setAdding((s) => ({ a: s?.a ?? null, b }))}
            />
            <PrimaryButton label="Sumar" disabled={!adding?.a || !adding.b} onPress={() => void addMatch()} />
            <PrimaryButton variant="outline" label="Cancelar" onPress={() => setAdding(null)} />
            <Text className="font-ui text-[12px] text-neutral-on-surface-variant">El horario se pone después, tocando el partido.</Text>
          </ScrollView>
        </View>
      </Modal>

      <ConfirmDialog
        visible={confirmRegenerate}
        title="Volver a generar"
        message="Se borra el fixture actual (todavía sin resultados) y se arma de nuevo con estas opciones."
        onCancel={() => setConfirmRegenerate(false)}
        onConfirm={() => {
          setConfirmRegenerate(false);
          void generate();
        }}
      />
      {AlertComponent}
    </View>
  );
}

function StepButton({ icon, label, disabled, onPress }: { icon: string; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      className={`h-10 w-10 items-center justify-center rounded-xl ${disabled ? 'bg-surface-high/40' : 'bg-brand-primary/20'}`}
    >
      <AppIcon name={icon} size={18} color={disabled ? '#5E5A58' : '#53E076'} />
    </TouchableOpacity>
  );
}

function FieldButton({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} className="min-h-[56px] flex-1 justify-center rounded-2xl bg-surface-container px-3">
      <Text className="font-ui text-[11px] text-neutral-on-surface-variant">{label}</Text>
      <Text className="font-displayBlack text-[18px] text-neutral-on-surface">{value}</Text>
    </TouchableOpacity>
  );
}
