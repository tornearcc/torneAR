import { useRef, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import type { EntryPlayerRow } from '@/lib/tournaments-api';
import { parseShirtNumber } from '@/lib/tournament-helpers';
import { SectionLabel } from './form';

interface Props {
  players: EntryPlayerRow[];
  /** DNI por jugador (`player_id`). */
  documents: Record<string, string>;
  /** El torneo usa DNI: si no, el campo no aparece. */
  usesDocuments: boolean;
  minRoster?: number | null;
  onAdd: (name: string, shirt: number | null, document: string) => Promise<boolean>;
  onUpdate: (player: EntryPlayerRow, name: string, shirt: number | null, document: string) => Promise<boolean>;
  onRemove: (player: EntryPlayerRow) => void;
}

/**
 * Plantel de un equipo del torneo. Alta rápida: nombre → «siguiente» salta al
 * número → DNI (opcional) → «listo» agrega y vuelve al nombre, para cargar 10
 * jugadores seguidos sin tocar la pantalla. Los que tienen cuenta en TorneAR
 * llevan una marca. El DNI lo ve solo el staff del torneo.
 */
export function RosterEditor({ players, documents, usesDocuments, minRoster, onAdd, onUpdate, onRemove }: Props) {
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
  const short = !!minRoster && players.length < minRoster;

  return (
    <View className="gap-4">
      <View>
        <SectionLabel>Agregar jugador</SectionLabel>
        <View className="gap-2">
          <TextInput
            ref={nameRef}
            value={name}
            onChangeText={setName}
            placeholder="Nombre y apellido"
            placeholderTextColor="#5E5A58"
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => shirtRef.current?.focus()}
            maxLength={40}
            accessibilityLabel="Nombre del jugador"
            className="min-h-[48px] rounded-xl border border-neutral-outline-variant/15 bg-surface-low px-4 font-ui text-[15px] text-neutral-on-surface"
          />
          <View className="flex-row gap-2">
            <TextInput
              ref={shirtRef}
              value={shirt}
              onChangeText={(v) => setShirt(v.replace(/\D/g, '').slice(0, 3))}
              placeholder="N.°"
              placeholderTextColor="#5E5A58"
              keyboardType="number-pad"
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => (usesDocuments ? documentRef.current?.focus() : void add())}
              accessibilityLabel="Número de camiseta"
              className="min-h-[48px] w-[64px] rounded-xl border border-neutral-outline-variant/15 bg-surface-low text-center font-uiBold text-[15px] text-neutral-on-surface"
            />
            {usesDocuments ? (
              <TextInput
                ref={documentRef}
                value={document}
                onChangeText={(v) => setDocument(v.replace(/\D/g, '').slice(0, 9))}
                placeholder="DNI (opcional)"
                placeholderTextColor="#5E5A58"
                keyboardType="number-pad"
                returnKeyType="done"
                blurOnSubmit={false}
                onSubmitEditing={() => void add()}
                accessibilityLabel="DNI del jugador, opcional"
                className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-neutral-outline-variant/15 bg-surface-low px-4 font-ui text-[15px] text-neutral-on-surface"
              />
            ) : <View className="flex-1" />}
            <TouchableOpacity
              onPress={() => void add()}
              disabled={name.trim().length < 2}
              accessibilityRole="button"
              accessibilityLabel="Agregar jugador"
              className={`h-[48px] w-[48px] items-center justify-center rounded-xl bg-brand-primary ${name.trim().length < 2 ? 'opacity-40' : ''}`}
            >
              <AppIcon name="plus" size={22} color="#003914" />
            </TouchableOpacity>
          </View>
          {usesDocuments ? (
            <Text className="font-ui text-[12px] text-neutral-on-surface-variant">
              El DNI sale en la planilla para imprimir. Lo ven solo vos y tu equipo organizador, nunca el público.
            </Text>
          ) : null}
        </View>
      </View>

      <View>
        <SectionLabel
          right={
            <Text className={`font-uiBold text-[12px] ${short ? 'text-warning-tertiary' : 'text-neutral-on-surface-variant'}`}>
              {minRoster ? `${players.length} de ${minRoster} mínimo` : `${players.length} jugadores`}
            </Text>
          }
        >
          Plantel
        </SectionLabel>
        {sorted.length === 0 ? (
          <Text className="font-ui text-[13px] text-neutral-on-surface-variant">Todavía no hay jugadores. Cargalos arriba, uno atrás de otro.</Text>
        ) : (
          <View className="overflow-hidden rounded-2xl bg-surface-container">
            {sorted.map((p, i) =>
              editing === p.player_id ? (
                <View key={p.player_id} className={`gap-2 px-3 py-2 ${i > 0 ? 'border-t border-neutral-outline/10' : ''}`}>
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
                      editable={!p.profile_id}
                      accessibilityLabel="Nombre"
                      className="min-h-[44px] min-w-0 flex-1 rounded-lg bg-surface-low px-3 font-ui text-neutral-on-surface"
                    />
                  </View>
                  <View className="flex-row items-center gap-2">
                    {usesDocuments ? (
                      <TextInput
                        value={editDocument}
                        onChangeText={(v) => setEditDocument(v.replace(/\D/g, '').slice(0, 9))}
                        placeholder="DNI (opcional)"
                        placeholderTextColor="#5E5A58"
                        keyboardType="number-pad"
                        accessibilityLabel="DNI, opcional"
                        className="min-h-[44px] min-w-0 flex-1 rounded-lg bg-surface-low px-3 font-ui text-neutral-on-surface"
                      />
                    ) : null}
                    <TouchableOpacity
                      onPress={async () => {
                        if (await onUpdate(p, editName.trim() || p.display_name, parseShirtNumber(editShirt), editDocument)) setEditing(null);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Guardar"
                      className="h-11 w-11 items-center justify-center rounded-xl bg-brand-primary"
                    >
                      <AppIcon name="check" size={20} color="#003914" />
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <View key={p.player_id} className={`min-h-[52px] flex-row items-center gap-3 px-3 py-1.5 ${i > 0 ? 'border-t border-neutral-outline/10' : ''}`}>
                  <Text className="w-7 text-center font-displayBlack text-[18px] text-neutral-on-surface-variant">{p.shirt_number ?? '–'}</Text>
                  <View className="flex-1">
                    <Text className="font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={2}>{p.display_name}</Text>
                    <Text className="font-ui text-[11px] text-neutral-on-surface-variant">
                      {p.profile_id ? 'Con cuenta en TorneAR' : 'Sin cuenta'}
                      {documents[p.player_id] ? ` · DNI ${documents[p.player_id]}` : ''}
                      {p.goals > 0 ? ` · ${p.goals} ${p.goals === 1 ? 'gol' : 'goles'}` : ''}
                    </Text>
                  </View>
                  {p.profile_id ? <AppIcon name="account-check" size={18} color="#50D675" /> : null}
                  <TouchableOpacity
                    onPress={() => {
                      setEditing(p.player_id);
                      setEditName(p.display_name);
                      setEditShirt(p.shirt_number?.toString() ?? '');
                      setEditDocument(documents[p.player_id] ?? '');
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Editar a ${p.display_name}`}
                    className="h-11 w-11 items-center justify-center"
                  >
                    <AppIcon name="pencil-outline" size={18} color="#A0AEA3" />
                  </TouchableOpacity>
                  {!p.profile_id ? (
                    <TouchableOpacity
                      onPress={() => onRemove(p)}
                      accessibilityRole="button"
                      accessibilityLabel={`Quitar a ${p.display_name}`}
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
    </View>
  );
}
