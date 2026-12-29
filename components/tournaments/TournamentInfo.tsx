import type { ReactNode } from 'react';
import { Linking, Text, TouchableOpacity, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { GOLD } from '@/constants/podium';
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
      <Text className="font-displayBlack text-lg uppercase text-neutral-on-surface">{title}</Text>
      {children}
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-start justify-between gap-3 px-3 py-2.5">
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
      className="min-h-[56px] flex-row items-center gap-3 px-3 py-2.5"
    >
      <View className="h-9 w-9 items-center justify-center rounded-lg bg-brand-primary/15">
        <AppIcon name={icon} size={18} color="#50D675" />
      </View>
      <View className="flex-1">
        <Text className="font-uiBold text-[14px] text-neutral-on-surface" numberOfLines={2}>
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

/** Recuadro de una sección: borde verde, o dorado para los premios (rediseño de Juani). */
function Box({ gold = false, children }: { gold?: boolean; children: ReactNode }) {
  return (
    <View className={`overflow-hidden rounded-lg border bg-surface-container ${gold ? 'border-brand-gold/60' : 'border-brand-primary/40'}`}>
      {children}
    </View>
  );
}

/**
 * Descripción, reglamento, sistema, premios y contacto. Los patrocinadores no se
 * muestran (decisión comercial, 14/12): lo cargado sigue en la base.
 */
export function TournamentInfo({ tournament, division }: { tournament: TournamentInfoData; division?: TournamentDivision }) {
  const league = division?.stages.find((s) => s.kind === 'LIGA');
  const instagram = tournament.instagram?.replace(/^@/, '');
  return (
    <View className="gap-5">
      {tournament.description ? (
        <Section title="Descripción">
          <Box>
            <Text className="p-3 font-ui text-sm leading-5 text-neutral-on-surface">{tournament.description}</Text>
          </Box>
        </Section>
      ) : null}

      {tournament.rules_text ? (
        <Section title="Reglamento">
          <Box>
            <Text className="p-3 font-ui text-sm leading-5 text-neutral-on-surface">{tournament.rules_text}</Text>
          </Box>
        </Section>
      ) : null}

      {division ? (
        <Section title="Sistema">
          <Box>
            <Row label="Puntos" value={`${division.points_win} · ${division.points_draw} · ${division.points_loss}`} />
            <Row label="Desempate" value={division.tiebreakers.map((t) => TIEBREAKER_LABEL[t] ?? t).join(', ')} />
            {league ? <Row label="Ruedas" value={league.legs === 2 ? 'Ida y vuelta' : 'Solo ida'} /> : null}
            {league?.qualify_per_group ? (
              <Row label="Clasifican" value={league.plata_per_group ? `Por zona: ${league.qualify_per_group} a la Copa de Oro y ${league.plata_per_group} a la de Plata` : `${league.qualify_per_group} por zona`} />
            ) : null}
            <Row label="Ranking de TorneAR" value={division.counts_for_ranking ? 'Suma al puntaje' : 'No suma'} />
            <Row label="Carga de resultados" value="El organizador" />
          </Box>
        </Section>
      ) : null}

      {tournament.prizes ? (
        <Section title="Premios">
          <Box gold>
            <View className="flex-row gap-2 p-3">
              <AppIcon name="trophy-outline" size={18} color={GOLD} />
              <Text className="flex-1 font-ui text-sm leading-5 text-neutral-on-surface">{tournament.prizes}</Text>
            </View>
          </Box>
        </Section>
      ) : null}

      {instagram || tournament.contact || tournament.venues.length > 0 ? (
        <Section title="Contacto y canchas">
          <Box>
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
          </Box>
        </Section>
      ) : null}

      {tournament.owner_name ? (
        <Text className="font-ui text-[12px] text-neutral-on-surface-variant">Organiza {tournament.owner_name}</Text>
      ) : null}
    </View>
  );
}
