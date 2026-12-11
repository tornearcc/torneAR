import type { ReactNode } from 'react';
import { Linking, Text, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import type { TournamentDivision, TournamentInfo as TournamentInfoData } from '@/lib/schemas/tournament';

const TIEBREAKER_LABEL: Record<string, string> = {
  DG: 'DG',
  GF: 'GF',
  ENTRE_ELLOS: 'entre ellos',
  FAIR_PLAY: 'fair play',
  SORTEO: 'sorteo',
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <Text className="font-uiBold text-[12px] uppercase tracking-wider text-neutral-on-surface-variant">{title}</Text>
      {children}
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-start justify-between gap-3 border-t border-neutral-outline/10 px-3 py-2.5 first:border-t-0">
      <Text className="font-ui text-[13px] text-neutral-on-surface-variant">{label}</Text>
      <Text className="flex-1 text-right font-uiBold text-[13px] text-neutral-on-surface">{value}</Text>
    </View>
  );
}

function LinkRow({ icon, title, subtitle, onPress }: { icon: string; title: string; subtitle?: string | null; onPress?: () => void }) {
  return (
    <TouchableOpacity
      disabled={!onPress}
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole={onPress ? 'link' : undefined}
      className="min-h-[56px] flex-row items-center gap-3 rounded-2xl bg-surface-container px-3 py-2.5"
    >
      <View className="h-9 w-9 items-center justify-center rounded-xl bg-brand-primary/15">
        <AppIcon name={icon} size={18} color="#53E076" />
      </View>
      <View className="flex-1">
        <Text className="font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text className="font-ui text-[12px] text-neutral-on-surface-variant" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {onPress ? <AppIcon family="material-icons" name="chevron-right" size={20} color="#869585" /> : null}
    </TouchableOpacity>
  );
}

/** Reglamento, sistema, premios, sponsors y contacto (lámina 1, «Información del torneo»). */
export function TournamentInfo({ tournament, division }: { tournament: TournamentInfoData; division?: TournamentDivision }) {
  const league = division?.stages.find((s) => s.kind === 'LIGA');
  const instagram = tournament.instagram?.replace(/^@/, '');
  return (
    <View className="gap-5">
      {tournament.description ? (
        <Text className="font-ui text-[14px] leading-5 text-neutral-on-surface">{tournament.description}</Text>
      ) : null}

      {tournament.rules_text ? (
        <Section title="Reglamento">
          <View className="rounded-2xl bg-surface-container p-3">
            <Text className="font-ui text-[13px] leading-5 text-neutral-on-surface">{tournament.rules_text}</Text>
          </View>
        </Section>
      ) : null}

      {division ? (
        <Section title="Sistema">
          <View className="overflow-hidden rounded-2xl bg-surface-container">
            <Row label="Puntos" value={`${division.points_win} · ${division.points_draw} · ${division.points_loss}`} />
            <Row label="Desempate" value={division.tiebreakers.map((t) => TIEBREAKER_LABEL[t] ?? t).join(', ')} />
            {league ? <Row label="Ruedas" value={league.legs === 2 ? 'Ida y vuelta' : 'Solo ida'} /> : null}
            {league?.qualify_per_group ? (
              <Row label="Clasifican" value={`${league.qualify_per_group} por zona`} />
            ) : null}
            <Row label="Ranking de TorneAR" value={division.counts_for_ranking ? 'Suma al puntaje' : 'No suma'} />
            <Row label="Carga de resultados" value="El organizador" />
          </View>
        </Section>
      ) : null}

      {tournament.prizes ? (
        <Section title="Premios">
          <View className="flex-row gap-2 rounded-2xl bg-surface-container p-3">
            <AppIcon name="trophy-outline" size={18} color="#FABD32" />
            <Text className="flex-1 font-ui text-[13px] leading-5 text-neutral-on-surface">{tournament.prizes}</Text>
          </View>
        </Section>
      ) : null}

      {tournament.sponsors.length > 0 ? (
        <Section title="Sponsors">
          <View className="flex-row flex-wrap gap-2">
            {tournament.sponsors.map((s) => (
              <TouchableOpacity
                key={s.name}
                disabled={!s.url}
                onPress={() => s.url && void Linking.openURL(s.url)}
                className="min-h-[40px] justify-center rounded-xl border border-neutral-outline/30 px-3"
              >
                <Text className="font-uiBold text-[12px] uppercase text-neutral-on-surface">{s.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </Section>
      ) : null}

      {instagram || tournament.contact || tournament.venues.length > 0 ? (
        <Section title="Contacto y canchas">
          <View className="gap-2">
            {instagram ? (
              <LinkRow
                icon="instagram"
                title={`@${instagram}`}
                subtitle={tournament.contact}
                onPress={() => void Linking.openURL(`https://instagram.com/${instagram}`)}
              />
            ) : tournament.contact ? (
              <LinkRow icon="message-text-outline" title={tournament.contact} />
            ) : null}
            {tournament.venues.map((v) => (
              <LinkRow
                key={v.id}
                icon="map-marker-outline"
                title={v.name}
                subtitle={v.address}
                onPress={() =>
                  void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${v.name} ${v.address ?? ''}`)}`)
                }
              />
            ))}
          </View>
        </Section>
      ) : null}

      {tournament.owner_name ? (
        <Text className="font-ui text-[12px] text-neutral-on-surface-variant">Organiza {tournament.owner_name}</Text>
      ) : null}
    </View>
  );
}
