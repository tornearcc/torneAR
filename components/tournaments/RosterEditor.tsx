import { useRef, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import type { EntryPlayerRow } from '@/lib/tournaments-api';
import { SectionLabel } from './form';

interface Props {
  players: EntryPlayerRow[];
  minRoster?: number | null;
  onAdd: (name: string, shirt: number | null) => Promise<boolean>;
  onUpdate: (player: EntryPlayerRow, name: string, shirt: number | null) => Promise<boolean>;
  onRemove: (player: EntryPlayerRow) => void;
}

function parseShirt(value: string): number | null {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n >= 0 && n <= 99 ? n : null;
}

/**
 * Plantel de un equipo del torneo. Alta rápida: nombre → «siguiente» salta al
 * número → «listo» agrega y vuelve al nombre, para cargar 10 jugadores seguidos
 * sin tocar la pantalla. Los que tienen cuenta en TorneAR llevan una marca.
 */
export function RosterEditor({ players, minRoster, onAdd, onUpdate, onRemove }: Props) {
  const [name, setName] = useState('');
  const [shirt, setShirt] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editShirt, setEditShirt] = useState('');
  const nameRef = useRef<TextInput>(null);
  const shirtRef = useRef<TextInput>(null);

  const add = async () => {
    if (name.trim().length < 2) return;
    const ok = await onAdd(name.trim(), parseShirt(shirt));
    if (ok) {
      setName('');
      setShirt('');
      nameRef.current?.focus();
    }
  };

  const sorted = [...players].sort((a, b) => (a.shirt_number ?? 999) - (b.shirt_number ?? 999) || a.display_name.localeCompare(b.display_name));
  const short = !!minRoster && players.length < minRoster;

  return (
    <View className="gap-4">
      <View>
        <SectionLabel>Agregar jugador</SectionLabel>
        <View className="flex-row gap-2">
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
            className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-neutral-outline-variant/15 bg-surface-low px-4 font-ui text-[15px] text-neutral-on-surface"
          />
          <TextInput
            ref={shirtRef}
            value={shirt}
            onChangeText={(v) => setShirt(v.replace(/\D/g, '').slice(0, 2))}
            placeholder="N.°"
            placeholderTextColor="#5E5A58"
            keyboardType="number-pad"
            returnKeyType="done"
            blurOnSubmit={false}
            onSubmitEditing={() => void add()}
            accessibilityLabel="Número de camiseta"
            className="min-h-[48px] w-[60px] rounded-xl border border-neutral-outline-variant/15 bg-surface-low text-center font-uiBold text-[15px] text-neutral-on-surface"
          />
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
                <View key={p.player_id} className={`flex-row items-center gap-2 px-3 py-2 ${i > 0 ? 'border-t border-neutral-outline/10' : ''}`}>
                  <TextInput
                    value={editShirt}
                    onChangeText={(v) => setEditShirt(v.replace(/\D/g, '').slice(0, 2))}
                    keyboardType="number-pad"
                    accessibilityLabel="Número de camiseta"
                    className="min-h-[44px] w-[48px] rounded-lg bg-surface-low text-center font-uiBold text-neutral-on-surface"
                  />
                  <TextInput
                    value={editName}
                    onChangeText={setEditName}
                    editable={!p.profile_id}
                    accessibilityLabel="Nombre"
                    className="min-h-[44px] flex-1 rounded-lg bg-surface-low px-3 font-ui text-neutral-on-surface"
                  />
                  <TouchableOpacity
                    onPress={async () => {
                      if (await onUpdate(p, editName.trim() || p.display_name, parseShirt(editShirt))) setEditing(null);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Guardar"
                    className="h-11 w-11 items-center justify-center rounded-xl bg-brand-primary"
                  >
                    <AppIcon name="check" size={20} color="#003914" />
                  </TouchableOpacity>
                </View>
              ) : (
                <View key={p.player_id} className={`min-h-[52px] flex-row items-center gap-3 px-3 py-1.5 ${i > 0 ? 'border-t border-neutral-outline/10' : ''}`}>
                  <Text className="w-7 text-center font-displayBlack text-[18px] text-neutral-on-surface-variant">{p.shirt_number ?? '–'}</Text>
                  <View className="flex-1">
                    <Text className="font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={1}>{p.display_name}</Text>
                    <Text className="font-ui text-[11px] text-neutral-on-surface-variant">
                      {p.profile_id ? 'Con cuenta en TorneAR' : 'Sin cuenta'}
                      {p.goals > 0 ? ` · ${p.goals} ${p.goals === 1 ? 'gol' : 'goles'}` : ''}
                    </Text>
                  </View>
                  {p.profile_id ? <AppIcon name="account-check" size={18} color="#53E076" /> : null}
                  <TouchableOpacity
                    onPress={() => {
                      setEditing(p.player_id);
                      setEditName(p.display_name);
                      setEditShirt(p.shirt_number?.toString() ?? '');
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Editar a ${p.display_name}`}
                    className="h-11 w-11 items-center justify-center"
                  >
                    <AppIcon name="pencil-outline" size={18} color="#BCCBB9" />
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
