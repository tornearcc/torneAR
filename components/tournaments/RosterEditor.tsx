import { useRef, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import type { EntryRoster, RosterPlayer } from '@/lib/schemas/tournament';
import { parseShirtNumber } from '@/lib/tournament-helpers';
import { SectionLabel } from './form';

interface Props {
  roster: EntryRoster;
  onAdd: (name: string, shirt: number | null, document: string) => Promise<boolean>;
  onAddMember: (profileId: string) => Promise<boolean>;
  onUpdate: (player: RosterPlayer, name: string, shirt: number | null, document: string) => Promise<boolean>;
  onRemove: (player: RosterPlayer) => void;
  onRestore: (player: RosterPlayer) => Promise<boolean>;
}

/**
 * Plantel de un equipo del torneo. Alta rápida: nombre → «siguiente» salta al
 * número → DNI (opcional) → «listo» agrega y vuelve al nombre, para cargar 10
 * jugadores seguidos sin tocar la pantalla. Los que tienen cuenta en TorneAR
 * llevan una marca. El número de DNI lo ve solo el staff: al capitán la base le
 * manda nada más que está cargado. Con el plantel cerrado, el capitán solo mira.
 */
export function RosterEditor({ roster, onAdd, onAddMember, onUpdate, onRemove, onRestore }: Props) {
  const [name, setName] = useState('');
  const [shirt, setShirt] = useState('');
  const [document, setDocument] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editShirt, setEditShirt] = useState('');
  const [editDocument, setEditDocument] = useState('');
  const nameRef = useRef<TextInput>(null);
  const shirtRef = useRef<TextInput>(null);
  const documentRef = useRef<TextInput>(null);
  const [adding, setAdding] = useState<string | null>(null);

  const { uses_documents: usesDocuments, min_roster: min, max_roster: max, members } = roster;
  const isStaff = roster.access === 'STAFF';
  const canEdit = roster.access !== 'CERRADO';
  const players = roster.players.filter((p) => !p.left);
  const left = roster.players.filter((p) => p.left);
  const full = max !== null && players.length >= max;
  const canAdd = canEdit && (isStaff || !full);
  const nameLocked = (p: RosterPlayer) => !!p.profile_id || (!isStaff && p.has_history);

  /** Un toque por vez: la fila queda ocupada hasta que responde. */
  const once = async (id: string, action: () => Promise<boolean>) => {
    if (adding) return;
    setAdding(id);
    await action();
    setAdding(null);
  };

  const add = async () => {
    if (name.trim().length < 2) return;
    const ok = await onAdd(name.trim(), parseShirtNumber(shirt), document);
    if (ok) {
      setName('');
      setShirt('');
      setDocument('');
      nameRef.current?.focus();
    }
  };

  const sorted = [...players].sort((a, b) => (a.shirt_number ?? 999) - (b.shirt_number ?? 999) || a.display_name.localeCompare(b.display_name));
  const short = min !== null && players.length < min;
  const over = max !== null && players.length > max;
  const count =
    max !== null ? `${players.length} de ${max}` : short ? `${players.length} de ${min} mínimo` : `${players.length} ${players.length === 1 ? 'jugador' : 'jugadores'}`;

  const addButton = (
    <TouchableOpacity
      onPress={() => void add()}
      disabled={name.trim().length < 2}
      accessibilityRole="button"
      accessibilityLabel="Agregar jugador"
      className={`h-[48px] w-[48px] items-center justify-center rounded-lg bg-brand-primary ${name.trim().length < 2 ? 'opacity-40' : ''}`}
    >
      <AppIcon name="plus" size={22} color="#003914" />
    </TouchableOpacity>
  );

  return (
    <View className="gap-4">
      {canEdit && !canAdd ? (
        <Text className="font-ui text-[13px] text-neutral-on-surface-variant">
          {`Ya tenés ${players.length} jugadores, el máximo del torneo. Para sumar a otro, quitá a uno.`}
        </Text>
      ) : null}

      {canAdd && members.length > 0 ? (
        <View>
          <SectionLabel>Integrantes del equipo</SectionLabel>
          {members.map((m, i) => (
            <View key={m.profile_id} className={`min-h-[52px] flex-row items-center gap-3 py-1.5 ${i > 0 ? 'border-t border-surface-variant' : ''}`}>
              <View className="min-w-0 flex-1">
                <Text className="font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={2}>{m.name}</Text>
                {m.username ? <Text className="font-ui text-[11px] text-neutral-on-surface-variant">{`@${m.username}`}</Text> : null}
              </View>
              <TouchableOpacity
                onPress={() => void once(m.profile_id, () => onAddMember(m.profile_id))}
                disabled={adding !== null}
                accessibilityRole="button"
                accessibilityLabel={`Sumar a ${m.name} al plantel`}
                className={`min-h-[44px] justify-center rounded-lg border border-brand-primary/40 px-4 ${adding !== null ? 'opacity-40' : ''}`}
              >
                <Text className="font-uiBold text-[13px] text-brand-primary">Sumar</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      ) : null}

      {canAdd ? (
      <View>
        <SectionLabel>{members.length > 0 ? 'Agregar a alguien sin cuenta' : 'Agregar jugador'}</SectionLabel>
        <View className="gap-2">
          <View className="flex-row gap-2">
            <TextInput
              ref={nameRef}
              value={name}
              onChangeText={setName}
              placeholder="Nombre y apellido"
              placeholderTextColor="#869585"
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => shirtRef.current?.focus()}
              maxLength={40}
              accessibilityLabel="Nombre del jugador"
              className="min-h-[48px] min-w-0 flex-1 rounded-lg border border-surface-variant bg-surface-low px-4 font-ui text-[15px] text-neutral-on-surface"
            />
            <TextInput
              ref={shirtRef}
              value={shirt}
              onChangeText={(v) => setShirt(v.replace(/\D/g, '').slice(0, 3))}
              placeholder="N.°"
              placeholderTextColor="#869585"
              keyboardType="number-pad"
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => (usesDocuments ? documentRef.current?.focus() : void add())}
              accessibilityLabel="Número de camiseta"
              className="min-h-[48px] w-[64px] rounded-lg border border-surface-variant bg-surface-low text-center font-uiBold text-[15px] text-neutral-on-surface"
            />
            {usesDocuments ? null : addButton}
          </View>
          {usesDocuments ? (
            <View className="flex-row gap-2">
              <TextInput
                ref={documentRef}
                value={document}
                onChangeText={(v) => setDocument(v.replace(/\D/g, '').slice(0, 9))}
                placeholder="DNI (opcional)"
                placeholderTextColor="#869585"
                keyboardType="number-pad"
                returnKeyType="done"
                blurOnSubmit={false}
                onSubmitEditing={() => void add()}
                accessibilityLabel="DNI del jugador, opcional"
                className="min-h-[48px] min-w-0 flex-1 rounded-lg border border-surface-variant bg-surface-low px-4 font-ui text-[15px] text-neutral-on-surface"
              />
              {addButton}
            </View>
          ) : null}
          {usesDocuments ? (
            <Text className="font-ui text-[12px] text-neutral-on-surface-variant">
              {isStaff
                ? 'El DNI sale en la planilla para imprimir. Lo ven solo vos y tu equipo organizador, nunca el público.'
                : 'Cargalo solo si la persona está de acuerdo. Después el número lo ve el organizador; vos vas a ver que está cargado.'}
            </Text>
          ) : null}
        </View>
      </View>
      ) : null}

      <View>
        <SectionLabel
          right={
            <Text className={`font-uiBold text-[12px] ${short || over ? 'text-warning-tertiary' : 'text-neutral-on-surface-variant'}`}>
              {count}
            </Text>
          }
        >
          Plantel
        </SectionLabel>
        {sorted.length === 0 ? (
          <Text className="font-ui text-[13px] text-neutral-on-surface-variant">{canAdd ? 'Todavía no hay jugadores. Sumalos arriba.' : 'Todavía no hay jugadores.'}</Text>
        ) : (
          <View>
            {sorted.map((p, i) =>
              editing === p.player_id ? (
                <View key={p.player_id} className={`gap-2 py-2 ${i > 0 ? 'border-t border-surface-variant' : ''}`}>
                  <View className="flex-row items-center gap-2">
                    <TextInput
                      value={editShirt}
                      onChangeText={(v) => setEditShirt(v.replace(/\D/g, '').slice(0, 3))}
                      keyboardType="number-pad"
                      accessibilityLabel="Número de camiseta"
                      className="min-h-[44px] w-[56px] rounded-lg bg-surface-low text-center font-uiBold text-neutral-on-surface"
                    />
                    <TextInput
                      value={editName}
                      onChangeText={setEditName}
                      editable={!nameLocked(p)}
                      accessibilityLabel="Nombre"
                      className="min-h-[44px] min-w-0 flex-1 rounded-lg bg-surface-low px-3 font-ui text-neutral-on-surface"
                    />
                  </View>
                  {nameLocked(p) ? (
                    <Text className="font-ui text-[11px] text-neutral-on-surface-variant">
                      {p.profile_id ? 'El nombre sale de su cuenta.' : 'Ya tiene partidos o sanciones: el nombre no se cambia.'}
                    </Text>
                  ) : null}
                  <View className="flex-row items-center gap-2">
                    {usesDocuments ? (
                      <TextInput
                        value={editDocument}
                        onChangeText={(v) => setEditDocument(v.replace(/\D/g, '').slice(0, 9))}
                        placeholder={!isStaff && p.has_document ? 'DNI cargado · escribí otro para cambiarlo' : 'DNI (opcional)'}
                        placeholderTextColor="#869585"
                        keyboardType="number-pad"
                        accessibilityLabel={!isStaff && p.has_document ? 'DNI cargado. Escribí otro para cambiarlo' : 'DNI, opcional'}
                        className="min-h-[44px] min-w-0 flex-1 rounded-lg bg-surface-low px-3 font-ui text-neutral-on-surface"
                      />
                    ) : null}
                    <TouchableOpacity
                      onPress={async () => {
                        if (await onUpdate(p, editName.trim() || p.display_name, parseShirtNumber(editShirt), editDocument)) setEditing(null);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Guardar"
                      className="h-11 w-11 items-center justify-center rounded-lg bg-brand-primary"
                    >
                      <AppIcon name="check" size={20} color="#003914" />
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <View key={p.player_id} className={`min-h-[52px] flex-row items-center gap-3 py-1.5 ${i > 0 ? 'border-t border-surface-variant' : ''}`}>
                  <Text className="w-7 text-center font-uiBold text-base text-neutral-on-surface-variant">{p.shirt_number ?? '–'}</Text>
                  <View className="flex-1">
                    <Text className="font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={2}>{p.display_name}</Text>
                    <Text className="font-ui text-[11px] text-neutral-on-surface-variant">
                      {p.profile_id ? 'Con cuenta en TorneAR' : 'Sin cuenta'}
                      {p.document ? ` · DNI ${p.document}` : p.has_document ? ' · DNI cargado' : ''}
                      {p.goals > 0 ? ` · ${p.goals} ${p.goals === 1 ? 'gol' : 'goles'}` : ''}
                    </Text>
                  </View>
                  {p.profile_id ? <AppIcon name="account-check" size={18} color="#50D675" /> : null}
                  {canEdit ? (
                  <TouchableOpacity
                    onPress={() => {
                      setEditing(p.player_id);
                      setEditName(p.display_name);
                      setEditShirt(p.shirt_number?.toString() ?? '');
                      setEditDocument(p.document ?? '');
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Editar a ${p.display_name}`}
                    className="h-11 w-11 items-center justify-center"
                  >
                    <AppIcon name="pencil-outline" size={18} color="#A0AEA3" />
                  </TouchableOpacity>
                  ) : null}
                  {canEdit ? (
                    <TouchableOpacity
                      onPress={() => onRemove(p)}
                      accessibilityRole="button"
                      accessibilityLabel={`${p.has_history ? 'Dar de baja' : 'Quitar'} a ${p.display_name}`}
                      className="h-11 w-11 items-center justify-center"
                    >
                      <AppIcon name="trash-can-outline" size={18} color="#FFB4AB" />
                    </TouchableOpacity>
                  ) : null}
                </View>
              )
            )}
          </View>
        )}
      </View>

      {left.length > 0 ? (
        <View>
          <SectionLabel>{`Dados de baja (${left.length})`}</SectionLabel>
          {left.map((p, i) => (
            <View key={p.player_id} className={`min-h-[52px] flex-row items-center gap-3 py-1.5 ${i > 0 ? 'border-t border-surface-variant' : ''}`}>
              <View className="min-w-0 flex-1">
                <Text className="font-uiBold text-[14px] text-neutral-on-surface-variant" numberOfLines={2}>{p.display_name}</Text>
                <Text className="font-ui text-[11px] text-neutral-on-surface-variant">
                  {p.goals > 0 ? `${p.goals} ${p.goals === 1 ? 'gol' : 'goles'}` : 'Conserva su historial'}
                </Text>
              </View>
              {canAdd ? (
                <TouchableOpacity
                  onPress={() => void once(p.player_id, () => onRestore(p))}
                  disabled={adding !== null}
                  accessibilityRole="button"
                  accessibilityLabel={`Volver a sumar a ${p.display_name}`}
                  className={`min-h-[44px] justify-center rounded-lg border border-surface-variant px-4 ${adding !== null ? 'opacity-40' : ''}`}
                >
                  <Text className="font-uiBold text-[13px] text-neutral-on-surface">Volver a sumar</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
