import { useState } from 'react';
import { Text, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { TEAM_CATEGORY_OPTIONS, TEAM_FORMAT_OPTIONS, type TeamCategory, type TeamFormat } from '@/lib/team-options';
import { closeCheckWarning } from '@/lib/tournament-helpers';
import { getTournamentCloseCheck, setTournamentStatus, updateTournament, upsertTournamentDivision, type DivisionTemplate } from '@/lib/tournaments-api';
import type { TournamentDetail, TournamentDivision } from '@/lib/schemas/tournament';
import { Badge } from '../Badge';
import { ChipGroup, PrimaryButton, SectionLabel, TextField } from '../form';
import { ShareLinkButton } from '../ShareLinkButton';
import { ControlRulesCard } from './ControlRulesCard';
import { ShieldEditor } from '../ShieldEditor';
import { CATEGORY_LABEL, DIVISION_TEMPLATE_OPTIONS, TOURNAMENT_STATUS_LABEL } from '../types';

interface Props {
  detail: TournamentDetail;
  /** División elegida arriba: sus reglas de control. */
  division?: TournamentDivision;
  onOpenStaff: () => void;
  onOpenSanctions: () => void;
  matchCount: number;
  acceptedCount: number;
  onChanged: () => void;
  onViewPublic: () => void;
  showError: (message: string) => void;
  confirm: (title: string, message: string, onYes: () => void) => void;
}

/** Panel › Torneo: estado y publicación (lámina 5, «Publicar»), datos y divisiones. */
export function SettingsTab({ detail, division, onOpenStaff, onOpenSanctions, matchCount, acceptedCount, onChanged, onViewPublic, showError, confirm }: Props) {
  const t = detail.tournament;
  const isOwner = detail.my_role === 'ORGANIZADOR';
  const [description, setDescription] = useState(t.description ?? '');
  const [rules, setRules] = useState(t.rules_text ?? '');
  const [prizes, setPrizes] = useState(t.prizes ?? '');
  const [instagram, setInstagram] = useState(t.instagram ?? '');
  const [contact, setContact] = useState(t.contact ?? '');
  const [shield, setShield] = useState<string | null>(t.shield_url ?? null);
  const [saving, setSaving] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [newDiv, setNewDiv] = useState<{ category: TeamCategory; format: TeamFormat; template: DivisionTemplate } | null>(null);

  const status = TOURNAMENT_STATUS_LABEL[t.status];
  const checks = [
    { ok: !!t.description || !!t.rules_text, label: 'Descripción o reglamento' },
    { ok: detail.divisions.length > 0, label: `${detail.divisions.length} ${detail.divisions.length === 1 ? 'división' : 'divisiones'}` },
    { ok: acceptedCount >= 2, label: `${acceptedCount} equipos aceptados` },
    { ok: matchCount > 0, label: matchCount > 0 ? `Fixture armado (${matchCount} partidos)` : 'Fixture sin armar' },
  ];

  const changeStatus = (next: 'INSCRIPCION' | 'EN_CURSO' | 'FINALIZADO' | 'CANCELADO', title: string, message: string) =>
    confirm(title, message, async () => {
      setStatusBusy(true);
      const r = await setTournamentStatus(t.id, next);
      setStatusBusy(false);
      if (r.error !== null) showError(r.error);
      else onChanged();
    });

  /** Antes de terminar, dice qué quedaría sin definir. */
  const finish = async () => {
    setStatusBusy(true);
    const check = await getTournamentCloseCheck(t.id);
    setStatusBusy(false);
    if (check.error !== null) return showError(check.error);
    const warning = closeCheckWarning(check.data);
    changeStatus(
      'FINALIZADO',
      warning ? 'Todavía falta algo' : 'Terminar torneo',
      `${warning ? `${warning}\n\n¿Lo terminás igual? ` : ''}El torneo pasa a «Finalizado» y se definen el campeón y el goleador. Si te equivocaste, después lo podés reabrir.`
    );
  };

  const saveInfo = async () => {
    setSaving(true);
    const r = await updateTournament(t.id, {
      description: description.trim() || null,
      rules_text: rules.trim() || null,
      prizes: prizes.trim() || null,
      instagram: instagram.trim() || null,
      contact: contact.trim() || null,
      shield_url: shield,
    });
    setSaving(false);
    if (r.error !== null) showError(r.error);
    else onChanged();
  };

  const addDivision = async () => {
    if (!newDiv) return;
    const r = await upsertTournamentDivision(
      t.id,
      { name: CATEGORY_LABEL[newDiv.category], category: newDiv.category, format: newDiv.format },
      newDiv.template
    );
    if (r.error !== null) return showError(r.error);
    setNewDiv(null);
    onChanged();
  };

  return (
    <View className="gap-5">
      <View className="gap-3 rounded-lg border border-surface-variant p-4">
        <View className="flex-row items-center justify-between">
          <Text className="font-uiBold text-[14px] text-neutral-on-surface">Estado</Text>
          <Badge label={status.label} tone={status.tone} />
        </View>
        {t.status === 'BORRADOR' ? (
          <>
            {checks.map((c) => (
              <View key={c.label} className="flex-row items-center gap-2">
                <AppIcon name={c.ok ? 'check' : 'alert-outline'} size={16} color={c.ok ? '#50D675' : '#FABD32'} />
                <Text className={`font-ui text-[13px] ${c.ok ? 'text-neutral-on-surface' : 'text-warning-tertiary'}`}>{c.label}</Text>
              </View>
            ))}
            {isOwner ? (
              <>
                <PrimaryButton
                  label="Publicar y abrir inscripción"
                  loading={statusBusy}
                  onPress={() => changeStatus('INSCRIPCION', 'Publicar torneo', 'El torneo aparece en Mercado › Torneos y los equipos pueden pedir entrar con el código.')}
                />
                <PrimaryButton
                  variant="outline"
                  label="Publicar y empezar"
                  onPress={() => changeStatus('EN_CURSO', 'Empezar torneo', 'El torneo queda publicado y en curso: ya podés cargar resultados.')}
                />
              </>
            ) : null}
          </>
        ) : null}
        {isOwner && t.status === 'INSCRIPCION' ? (
          <PrimaryButton label="Empezar el torneo" loading={statusBusy} onPress={() => changeStatus('EN_CURSO', 'Empezar torneo', 'Se cierra la inscripción y el torneo pasa a «En curso».')} />
        ) : null}
        {isOwner && t.status === 'EN_CURSO' ? (
          <PrimaryButton variant="outline" label="Terminar el torneo" loading={statusBusy} onPress={() => void finish()} />
        ) : null}
        {isOwner && t.status === 'FINALIZADO' ? (
          <PrimaryButton
            variant="outline"
            icon="lock-open-variant-outline"
            label="Reabrir el torneo"
            loading={statusBusy}
            onPress={() => changeStatus('EN_CURSO', 'Reabrir torneo', 'El torneo vuelve a «En curso» para cargar o corregir lo que falte. No se pierde ningún resultado.')}
          />
        ) : null}
        {t.status === 'BORRADOR' || t.status === 'CANCELADO' ? null : <ShareLinkButton id={t.id} name={t.name} />}
        <PrimaryButton variant="outline" icon="eye-outline" label="Ver como lo ven los jugadores" onPress={onViewPublic} />
      </View>

      <View className="gap-3">
        <SectionLabel>Control</SectionLabel>
        <PrimaryButton variant="outline" icon="account-tie-outline" label="Equipo de trabajo" onPress={onOpenStaff} />
        <PrimaryButton variant="outline" icon="card-account-details-star-outline" label="Sanciones" onPress={onOpenSanctions} />
      </View>

      {division ? (
        <ControlRulesCard
          key={division.id}
          tournamentId={t.id}
          division={division}
          editable={isOwner && t.status !== 'FINALIZADO' && t.status !== 'CANCELADO'}
          onChanged={onChanged}
          showError={showError}
        />
      ) : null}

      <View className="gap-3">
        <SectionLabel>Datos del torneo</SectionLabel>
        <Text className="font-uiBold text-[13px] text-neutral-on-surface">Logo</Text>
        <ShieldEditor value={shield} onChange={setShield} name={t.name} showError={showError} />
        <TextField label="Descripción" value={description} onChangeText={setDescription} multiline maxLength={400} />
        <TextField label="Reglamento" value={rules} onChangeText={setRules} multiline maxLength={2000} />
        <TextField label="Premios" value={prizes} onChangeText={setPrizes} multiline maxLength={500} />
        <TextField label="Instagram" value={instagram} onChangeText={setInstagram} autoCapitalize="none" placeholder="@tutorneo" />
        <TextField label="Otro contacto" value={contact} onChangeText={setContact} placeholder="Ej: Escribinos por Instagram" />
        <PrimaryButton label="Guardar cambios" loading={saving} onPress={() => void saveInfo()} />
      </View>

      {isOwner && (t.status === 'BORRADOR' || t.status === 'INSCRIPCION') ? (
        <View className="gap-3">
          <SectionLabel>Divisiones</SectionLabel>
          {newDiv ? (
            <View className="gap-3 rounded-lg border border-surface-variant p-4">
              <ChipGroup options={TEAM_CATEGORY_OPTIONS} value={newDiv.category} onChange={(category) => setNewDiv({ ...newDiv, category })} />
              <ChipGroup
                options={TEAM_FORMAT_OPTIONS.map((o) => ({ ...o, label: o.label.replace('Fútbol ', 'F') }))}
                value={newDiv.format}
                onChange={(format) => setNewDiv({ ...newDiv, format })}
              />
              <ChipGroup options={[...DIVISION_TEMPLATE_OPTIONS]} value={newDiv.template} onChange={(template) => setNewDiv({ ...newDiv, template })} />
              <PrimaryButton label="Agregar división" onPress={() => void addDivision()} />
            </View>
          ) : (
            <PrimaryButton variant="outline" icon="plus" label="Sumar otra división" onPress={() => setNewDiv({ category: 'MUJERES', format: 'FUTBOL_5', template: 'LIGA' })} />
          )}
        </View>
      ) : null}

      {isOwner && t.status !== 'CANCELADO' && t.status !== 'FINALIZADO' ? (
        <PrimaryButton
          variant="danger"
          label="Cancelar torneo"
          onPress={() => changeStatus('CANCELADO', 'Cancelar torneo', 'Se cancelan también los partidos que faltan jugar. Los resultados cargados quedan. No se puede deshacer.')}
        />
      ) : null}
    </View>
  );
}
