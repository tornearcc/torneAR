import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { ZoneSelectField } from '@/components/ui/ZoneSelect';
import { AppIcon } from '@/components/ui/AppIcon';
import { useAuth } from '@/context/AuthContext';
import { useBottomInset } from '@/hooks/useBottomInset';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import { useDiscardGuard } from '@/hooks/useDiscardGuard';
import { fetchVenuesByZoneName, type VenueEntry } from '@/lib/venue-data';
import { TEAM_CATEGORY_OPTIONS, TEAM_FORMAT_OPTIONS, type TeamCategory, type TeamFormat } from '@/lib/team-options';
import { createTournament, updateTournament, upsertTournamentDivision, type DivisionTemplate } from '@/lib/tournaments-api';
import { ChipGroup, PrimaryButton, RadioCard, SectionLabel, StepBar, TextField, ToggleRow } from '@/components/tournaments/form';
import { ShieldEditor } from '@/components/tournaments/ShieldEditor';
import { ScoreStepper } from '@/components/tournaments/ScoreStepper';
import { CATEGORY_LABEL } from '@/components/tournaments/types';
import { TABLE_WIDTH } from '@/constants/layout';

const TEMPLATES: { value: DivisionTemplate; title: string; subtitle: string; soon?: boolean }[] = [
  { value: 'LIGA', title: 'Liga', subtitle: 'Todos contra todos' },
  { value: 'LIGA_PLAYOFFS', title: 'Liga con playoffs', subtitle: 'Los primeros pasan a una llave' },
  { value: 'ZONAS_LLAVE', title: 'Zonas con llave', subtitle: 'Grupos y después eliminación' },
  { value: 'ELIMINACION', title: 'Eliminación directa', subtitle: 'Llave desde el primer partido' },
  { value: 'ORO_PLATA', title: 'Copa de Oro y Plata', subtitle: 'Zonas y llave: los que pierden siguen en la Plata' },
];

const STEP_TITLES = ['Perfil', 'División', 'Reglas'];

/** Crear torneo en 3 pasos (lámina 4). Queda en borrador hasta publicarlo desde el panel. */
export default function CreateTournamentScreen() {
  const { profile } = useAuth();
  const { showAlert, AlertComponent } = useCustomAlert();
  const bottomInset = useBottomInset({ gap: 24 });
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);

  // Paso 1
  const [name, setName] = useState('');
  const [shield, setShield] = useState<string | null>(null);
  const [zone, setZone] = useState<string | null>(profile?.zone ?? null);
  const [venues, setVenues] = useState<VenueEntry[]>([]);
  const [venueIds, setVenueIds] = useState<string[]>([]);
  const [instagram, setInstagram] = useState('');
  const [description, setDescription] = useState('');
  // Paso 2
  const [category, setCategory] = useState<TeamCategory>('HOMBRES');
  const [format, setFormat] = useState<TeamFormat>('FUTBOL_5');
  const [divisionName, setDivisionName] = useState('');
  const [template, setTemplate] = useState<DivisionTemplate>('LIGA');
  // Paso 3
  const [pointsWin, setPointsWin] = useState(3);
  const [pointsDraw, setPointsDraw] = useState(1);
  const [pointsLoss, setPointsLoss] = useState(0);
  const [countsForRanking, setCountsForRanking] = useState(true);
  const [minRoster, setMinRoster] = useState(0);
  const [rules, setRules] = useState('');
  const [prizes, setPrizes] = useState('');

  useEffect(() => {
    let active = true;
    if (!zone) return;
    void fetchVenuesByZoneName(zone)
      .then((v) => {
        if (active) setVenues(v);
      })
      .catch(() => {
        if (active) setVenues([]);
      });
    return () => {
      active = false;
    };
  }, [zone]);

  const { allowLeave, DiscardDialog } = useDiscardGuard(name.trim().length > 0);

  const toggleVenue = (id: string) =>
    setVenueIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const next = () => {
    if (step === 1) {
      if (name.trim().length < 3) return showAlert('Falta el nombre', 'Poné un nombre de al menos 3 letras.');
      if (!zone) return showAlert('Falta la zona', 'Elegí la zona donde se juega.');
    }
    setStep((s) => s + 1);
  };

  const save = async () => {
    if (!zone) return;
    setSaving(true);
    const created = await createTournament(name.trim(), zone, description.trim() || undefined);
    if (created.error !== null) {
      setSaving(false);
      return showAlert('No se pudo crear', created.error, undefined, 'error');
    }
    allowLeave();
    const id = created.data;
    const patch = await updateTournament(id, {
      shield_url: shield,
      venue_ids: venueIds,
      instagram: instagram.trim() || null,
      rules_text: rules.trim() || null,
      prizes: prizes.trim() || null,
    });
    const division = await upsertTournamentDivision(
      id,
      {
        name: divisionName.trim() || CATEGORY_LABEL[category],
        category,
        format,
        points_win: pointsWin,
        points_draw: pointsDraw,
        points_loss: pointsLoss,
        counts_for_ranking: countsForRanking,
        min_roster: minRoster > 0 ? minRoster : null,
      },
      template
    );
    setSaving(false);
    const failure = patch.error ?? division.error;
    if (failure) {
      // El torneo ya existe: se sigue en el panel, donde se puede completar.
      showAlert('Creado con un problema', `${failure} Lo podés completar desde el panel.`, () =>
        router.replace(`/organizer/${id}` as never)
      );
      return;
    }
    router.replace(`/organizer/${id}` as never);
  };

  return (
    <KeyboardAvoidingView className="flex-1 bg-surface-base" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SecondaryHeader
        title={step === 1 ? 'Nuevo torneo' : step === 2 ? 'Nueva división' : 'Reglas'}
        subtitle={`Paso ${step} de 3 · ${STEP_TITLES[step - 1]}`}
        onBack={step > 1 ? () => setStep((s) => s - 1) : undefined}
      />
      <ScrollView
        className="px-4"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 16, paddingBottom: bottomInset, gap: 18 }}
      >
        <StepBar step={step} total={3} />

        {step === 1 ? (
          <>
            <TextField label="Nombre" value={name} onChangeText={setName} placeholder="Ej: Copa del Oeste" maxLength={60} />
            <View>
              <SectionLabel>Logo</SectionLabel>
              <ShieldEditor
                value={shield}
                onChange={setShield}
                name={name}
                showError={(m) => showAlert('No se pudo', m, undefined, 'error')}
              />
            </View>
            <ZoneSelectField label="Zona" value={zone} onChange={setZone} suggestedValue={profile?.zone ?? null} hidePlaceRequest />
            <View>
              <SectionLabel>Canchas</SectionLabel>
              {!zone ? (
                <Text className="font-ui text-[13px] text-neutral-on-surface-variant">Elegí la zona para ver sus canchas.</Text>
              ) : venues.length === 0 ? (
                <Text className="font-ui text-[13px] text-neutral-on-surface-variant">No hay canchas cargadas en {zone}. Las podés sumar después.</Text>
              ) : (
                <View className="gap-2">
                  {venues.map((v) => {
                    const selected = venueIds.includes(v.id);
                    return (
                      <TouchableOpacity
                        key={v.id}
                        onPress={() => toggleVenue(v.id)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: selected }}
                        className={`min-h-[52px] flex-row items-center gap-3 rounded-lg border px-3 py-2 ${selected ? 'border-brand-primary bg-brand-primary/10' : 'border-surface-variant bg-surface-container'}`}
                      >
                        <AppIcon name="map-marker-outline" size={18} color={selected ? '#50D675' : '#869585'} />
                        <View className="flex-1">
                          <Text className="font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={2}>{v.name}</Text>
                          {v.address ? <Text className="font-ui text-[12px] text-neutral-on-surface-variant" numberOfLines={2}>{v.address}</Text> : null}
                        </View>
                        {selected ? <AppIcon name="check" size={18} color="#50D675" /> : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>
            <TextField label="Contacto (Instagram)" value={instagram} onChangeText={setInstagram} placeholder="@tutorneo" autoCapitalize="none" />
            <TextField label="Descripción" value={description} onChangeText={setDescription} placeholder="Ej: Fútbol 7 los sábados en Ituzaingó." multiline maxLength={400} />
          </>
        ) : step === 2 ? (
          <>
            <View>
              <SectionLabel>Categoría</SectionLabel>
              <ChipGroup options={TEAM_CATEGORY_OPTIONS} value={category} onChange={setCategory} />
            </View>
            <View>
              <SectionLabel>Formato de juego</SectionLabel>
              <ChipGroup options={TEAM_FORMAT_OPTIONS.map((o) => ({ ...o, label: o.label.replace('Fútbol ', 'F') }))} value={format} onChange={setFormat} />
            </View>
            <TextField label="Nombre de la división (opcional)" value={divisionName} onChangeText={setDivisionName} placeholder={CATEGORY_LABEL[category]} maxLength={40} />
            <View className="gap-2">
              <SectionLabel>Formato de competencia</SectionLabel>
              {TEMPLATES.map((t) => (
                <RadioCard key={t.value} title={t.title} subtitle={t.subtitle} selected={template === t.value} disabled={t.soon} onPress={() => setTemplate(t.value)} />
              ))}
            </View>
            <Text className="font-ui text-[12px] text-neutral-on-surface-variant">Más divisiones (por ejemplo F5 femenino) se suman desde el panel.</Text>
          </>
        ) : (
          <>
            <View>
              <SectionLabel>Puntos</SectionLabel>
              <View className="gap-2 rounded-lg border border-surface-variant p-4">
                {[
                  { label: 'Ganado', value: pointsWin, set: setPointsWin },
                  { label: 'Empate', value: pointsDraw, set: setPointsDraw },
                  { label: 'Perdido', value: pointsLoss, set: setPointsLoss },
                ].map((p) => (
                  <View key={p.label} className="flex-row items-center justify-between">
                    <Text className="font-ui text-[14px] text-neutral-on-surface">{p.label}</Text>
                    <ScoreStepper size="sm" value={p.value} onChange={p.set} label={`Puntos por ${p.label.toLowerCase()}`} max={10} />
                  </View>
                ))}
              </View>
            </View>
            <ToggleRow
              label="Suma al ranking de TorneAR"
              hint="Los partidos mueven el puntaje de los equipos, como un desafío de ranking."
              value={countsForRanking}
              onChange={setCountsForRanking}
            />
            <View className="flex-row items-center justify-between rounded-lg border border-surface-variant px-4 py-2">
              <View className="flex-1">
                <Text className="font-ui text-[14px] text-neutral-on-surface">Plantel mínimo</Text>
                <Text className="font-ui text-[12px] text-neutral-on-surface-variant">{minRoster > 0 ? `${minRoster} jugadores` : 'Sin mínimo'}</Text>
              </View>
              <ScoreStepper size="sm" value={minRoster} onChange={setMinRoster} label="Plantel mínimo" max={30} />
            </View>
            <View>
              <Text className="font-ui text-[13px] leading-5 text-neutral-on-surface-variant">Desempate: diferencia de gol, goles a favor, entre ellos, fair play y sorteo.</Text>
            </View>
            <TextField label="Reglamento" value={rules} onChangeText={setRules} placeholder="Ej: 2 tiempos de 25'. 5 amarillas = 1 fecha." multiline maxLength={2000} />
            <TextField label="Premios" value={prizes} onChangeText={setPrizes} placeholder="Ej: Campeón: camisetas + $200.000" multiline maxLength={500} />
          </>
        )}

        {step < 3 ? (
          <PrimaryButton label={step === 1 ? 'Siguiente: división' : 'Siguiente: reglas'} onPress={next} />
        ) : (
          <PrimaryButton label="Guardar borrador" onPress={() => void save()} loading={saving} />
        )}
        <Text className="text-center font-ui text-[12px] text-neutral-on-surface-variant">
          Queda en borrador: nadie lo ve hasta que lo publiques.
        </Text>
      </ScrollView>
      {DiscardDialog}
      {AlertComponent}
    </KeyboardAvoidingView>
  );
}
