import { useState } from 'react';
import { Text, View } from 'react-native';
import { upsertTournamentDivision } from '@/lib/tournaments-api';
import type { TournamentDivision } from '@/lib/schemas/tournament';
import { ChipGroup, PrimaryButton, RadioCard, SectionLabel, ToggleRow } from '../form';
import { ScoreStepper } from '../ScoreStepper';

interface Props {
  tournamentId: string;
  division: TournamentDivision;
  /** Solo el organizador cambia las reglas; el resto las ve. */
  editable: boolean;
  onChanged: () => void;
  showError: (message: string) => void;
}

const YELLOW_OPTIONS = [
  { value: 'OFF', label: 'No suspende' },
  { value: '3', label: '3' },
  { value: '4', label: '4' },
  { value: '5', label: '5' },
  { value: '6', label: '6' },
];
const RED_OPTIONS = [
  { value: '0', label: 'No suspende' },
  { value: '1', label: '1 fecha' },
  { value: '2', label: '2 fechas' },
  { value: '3', label: '3 fechas' },
];

/** Panel › Torneo: plantel, quién carga los resultados, check-in y suspensiones de la división. */
export function ControlRulesCard({ tournamentId, division, editable, onChanged, showError }: Props) {
  const [mode, setMode] = useState(division.result_mode);
  const [checkin, setCheckin] = useState(division.checkin_required);
  const [yellow, setYellow] = useState(division.yellow_limit === null ? 'OFF' : String(division.yellow_limit));
  const [red, setRed] = useState(String(division.red_suspension));
  const [double, setDouble] = useState(String(division.double_yellow_suspension));
  const [rosterOpen, setRosterOpen] = useState(division.roster_open);
  const [maxRoster, setMaxRoster] = useState(division.max_roster ?? 0);
  const [saving, setSaving] = useState(false);

  const dirty =
    rosterOpen !== division.roster_open ||
    maxRoster !== (division.max_roster ?? 0) ||
    mode !== division.result_mode ||
    checkin !== division.checkin_required ||
    yellow !== (division.yellow_limit === null ? 'OFF' : String(division.yellow_limit)) ||
    red !== String(division.red_suspension) ||
    double !== String(division.double_yellow_suspension);

  const save = async () => {
    if (maxRoster > 0 && division.min_roster && maxRoster < division.min_roster) {
      showError(`El máximo no puede ser menor que el mínimo (${division.min_roster} jugadores).`);
      return;
    }
    setSaving(true);
    const r = await upsertTournamentDivision(tournamentId, {
      id: division.id,
      name: division.name,
      category: division.category as never,
      format: division.format as never,
      roster_open: rosterOpen,
      max_roster: maxRoster > 0 ? maxRoster : null,
      result_mode: mode,
      checkin_required: checkin,
      yellow_limit: yellow === 'OFF' ? null : Number(yellow),
      red_suspension: Number(red),
      double_yellow_suspension: Number(double),
    });
    setSaving(false);
    if (r.error !== null) showError(r.error);
    else onChanged();
  };

  return (
    <View className="gap-3">
      <SectionLabel>{`Reglas de ${division.name}`}</SectionLabel>
      <ToggleRow
        label="Plantel abierto"
        hint="Los capitanes cambian su plantel. Cerrado, solo lo cambiás vos."
        value={rosterOpen}
        onChange={(v) => editable && setRosterOpen(v)}
      />
      <View className="min-h-[52px] flex-row items-center justify-between gap-3 border-b border-surface-variant py-2">
        <View className="flex-1">
          <Text className="font-ui text-[14px] text-neutral-on-surface">Máximo por plantel</Text>
          <Text className="font-ui text-[12px] text-neutral-on-surface-variant">
            {maxRoster > 0 ? `${maxRoster} jugadores. Vos podés pasarte.` : 'Sin máximo'}
          </Text>
        </View>
        <ScoreStepper size="sm" value={maxRoster} onChange={(v) => editable && setMaxRoster(v)} label="Máximo por plantel" max={60} />
      </View>
      <Text className="font-uiBold text-[13px] text-neutral-on-surface">¿Quién carga los resultados?</Text>
      <RadioCard
        title="Cargo yo"
        subtitle="Vos, un administrador o un árbitro. Es oficial al guardarlo."
        selected={mode === 'STAFF'}
        disabled={!editable}
        onPress={() => setMode('STAFF')}
      />
      <RadioCard
        title="Cargan los capitanes"
        subtitle="Cada capitán carga el suyo. Si coinciden queda oficial; si no, lo validás vos."
        selected={mode === 'CAPITANES'}
        disabled={!editable}
        onPress={() => setMode('CAPITANES')}
      />
      <ToggleRow
        label="Check-in de los equipos"
        hint="El capitán avisa que llegó, desde 1 hora antes y en la cancha."
        value={checkin}
        onChange={(v) => editable && setCheckin(v)}
      />
      <Text className="font-uiBold text-[13px] text-neutral-on-surface">Amarillas para 1 fecha de suspensión</Text>
      <ChipGroup options={YELLOW_OPTIONS} value={yellow} onChange={setYellow} disabled={!editable} />
      <Text className="font-uiBold text-[13px] text-neutral-on-surface">Roja directa</Text>
      <ChipGroup options={RED_OPTIONS} value={red} onChange={setRed} disabled={!editable} />
      <Text className="font-uiBold text-[13px] text-neutral-on-surface">Roja por doble amarilla</Text>
      <Text className="font-ui text-[12px] text-neutral-on-surface-variant">
        Se carga como 2 amarillas y 1 roja en el mismo partido. Esas amarillas no se acumulan.
      </Text>
      <ChipGroup options={RED_OPTIONS} value={double} onChange={setDouble} disabled={!editable} />
      {editable && dirty ? <PrimaryButton label="Guardar reglas" loading={saving} onPress={() => void save()} /> : null}
    </View>
  );
}
