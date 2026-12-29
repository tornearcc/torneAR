import { forwardRef } from 'react';
import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import { TeamShield } from '@/components/ui/TeamShield';
import { wordmarkWidthFor } from '@/constants/brand';
import { resolveShieldUrl } from '@/lib/supabase-storage';
import { CardBackground } from '@/components/match-share/CardBackground';
import { bracketLabel, CUP_COLOR, cupForPosition } from '@/lib/tournament-helpers';

/**
 * Placa 4:5 para Instagram. Se dibuja a 360 × 450 con medidas fijas (nunca
 * flex-1 ni % en la raíz) y se captura a 1080 × 1350, así sale igual en
 * cualquier celular.
 */
export const SHARE_CARD_W = 360;
export const SHARE_CARD_H = 450;

const WATERMARK_H = 16;

export interface ShareStandingRow {
  position: number;
  name: string;
  shieldUrl: string | null;
  played: number;
  goalDiff: number;
  points: number;
}

export interface ShareMatchRow {
  teamA: string;
  teamB: string;
  score: string;
}

export type ShareCardContent =
  | { kind: 'standings'; title: string; rows: ShareStandingRow[]; qualify: number | null; plata: number | null }
  | { kind: 'round'; title: string; matches: ShareMatchRow[] }
  | {
      kind: 'result';
      title: string;
      teamA: { name: string; shieldUrl: string | null; scorers: string[] };
      teamB: { name: string; shieldUrl: string | null; scorers: string[] };
      score: string;
      note: string | null;
    };

interface Props {
  tournamentName: string;
  tournamentShield: string | null;
  subtitle: string;
  content: ShareCardContent;
}

export const ShareCard = forwardRef<View, Props>(function ShareCard({ tournamentName, tournamentShield, subtitle, content }, ref) {
  return (
    <View ref={ref} collapsable={false} style={{ width: SHARE_CARD_W, height: SHARE_CARD_H }} className="overflow-hidden bg-surface-lowest">
      <View className="absolute inset-0">
        <CardBackground width={SHARE_CARD_W} height={SHARE_CARD_H} outcome="WIN" />
      </View>
      <View className="flex-1 px-5 pb-4 pt-5">
        <View className="flex-row items-center gap-3">
          <TeamShield shieldUrl={resolveShieldUrl(tournamentShield)} size={40} name={tournamentName} />
          <View className="flex-1">
            <Text className="font-displayBlack text-[22px] uppercase leading-6 text-neutral-on-surface" numberOfLines={2}>
              {tournamentName}
            </Text>
            <Text className="font-uiBold text-[11px] uppercase tracking-wider text-brand-primary" numberOfLines={1}>
              {subtitle}
            </Text>
          </View>
        </View>

        <Text className="mt-4 font-displayBlack text-[15px] uppercase tracking-[3px] text-neutral-on-surface-variant" numberOfLines={1}>
          {content.title}
        </Text>

        <View className="mt-2 flex-1">
          {content.kind === 'standings' ? <StandingsBody rows={content.rows} qualify={content.qualify} plata={content.plata} /> : null}
          {content.kind === 'round' ? <RoundBody matches={content.matches} /> : null}
          {content.kind === 'result' ? <ResultBody content={content} /> : null}
        </View>

        <View className="flex-row items-center justify-between border-t border-neutral-outline/20 pt-3">
          <Text className="font-uiBold text-[11px] text-neutral-on-surface-variant">Seguilo en TorneAR</Text>
          <Image
            source={require('@/assets/new-images/logo_nombre_derecha.png')}
            contentFit="contain"
            style={{ height: WATERMARK_H, width: wordmarkWidthFor(WATERMARK_H) }}
          />
        </View>
      </View>
    </View>
  );
});

function StandingsBody({ rows, qualify, plata }: { rows: ShareStandingRow[]; qualify: number | null; plata: number | null }) {
  const shown = rows.slice(0, 10);
  return (
    <View>
      <View className="flex-row items-center px-1 pb-1">
        <Text className="w-6 font-uiBold text-[10px] text-neutral-outline">#</Text>
        <Text className="flex-1 font-uiBold text-[10px] text-neutral-outline">EQUIPO</Text>
        <Text className="w-7 text-center font-uiBold text-[10px] text-neutral-outline">PJ</Text>
        <Text className="w-8 text-center font-uiBold text-[10px] text-neutral-outline">DG</Text>
        <Text className="w-8 text-center font-uiBold text-[10px] text-neutral-outline">PTS</Text>
      </View>
      {shown.map((r) => {
        const cup = cupForPosition(r.position, qualify, plata);
        const q = !cup && !!qualify && r.position <= qualify;
        return (
          <View key={`${r.position}-${r.name}`} className={`h-[27px] flex-row items-center rounded-md px-1 ${q ? 'bg-brand-primary/10' : ''}`} style={cup ? { backgroundColor: `${CUP_COLOR[cup]}1F` } : undefined}>
            <Text className={`w-6 font-displayBlack text-[14px] ${q ? 'text-brand-primary' : 'text-neutral-on-surface-variant'}`} style={cup ? { color: CUP_COLOR[cup] } : undefined}>{r.position}</Text>
            <View className="flex-1 flex-row items-center gap-1.5 pr-1">
              <TeamShield shieldUrl={resolveShieldUrl(r.shieldUrl)} size={18} name={r.name} />
              <Text className="flex-1 font-uiBold text-[12px] text-neutral-on-surface" numberOfLines={1}>
                {r.name}
              </Text>
            </View>
            <Text className="w-7 text-center font-ui text-[12px] text-neutral-on-surface-variant">{r.played}</Text>
            <Text className="w-8 text-center font-ui text-[12px] text-neutral-on-surface-variant">{r.goalDiff > 0 ? `+${r.goalDiff}` : r.goalDiff}</Text>
            <Text className="w-8 text-center font-displayBlack text-[15px] text-neutral-on-surface">{r.points}</Text>
          </View>
        );
      })}
      {qualify && plata ? <CupLegend /> : null}
      {rows.length > shown.length ? (
        <Text className="mt-1 text-center font-ui text-[10px] text-neutral-outline">{`y ${rows.length - shown.length} equipos más`}</Text>
      ) : null}
    </View>
  );
}

function CupLegend() {
  return (
    <View className="mt-2 flex-row justify-center gap-4">
      {(['ORO', 'PLATA'] as const).map((cup) => (
        <View key={cup} className="flex-row items-center gap-1.5">
          <View className="h-2 w-2 rounded-sm" style={{ backgroundColor: CUP_COLOR[cup] }} />
          <Text className="font-uiBold text-[10px] text-neutral-on-surface-variant">{bracketLabel(cup)}</Text>
        </View>
      ))}
    </View>
  );
}

function RoundBody({ matches }: { matches: ShareMatchRow[] }) {
  const shown = matches.slice(0, 8);
  // Con pocos partidos (semifinal, final) las filas son más grandes y van centradas.
  const big = shown.length <= 4;
  return (
    <View className={`flex-1 gap-2 ${big ? 'justify-center' : ''}`}>
      {shown.map((m, i) => (
        <View
          key={i}
          className={`flex-row items-center rounded-xl bg-surface-container/80 px-3 ${big ? 'h-[64px]' : 'h-[30px] rounded-lg px-2'}`}
        >
          <Text className={`flex-1 font-uiBold text-neutral-on-surface ${big ? 'text-[15px] leading-5' : 'text-[12px]'}`} numberOfLines={2}>
            {m.teamA}
          </Text>
          <Text
            className={`text-center font-displayBlack text-brand-primary ${big ? 'w-[104px] text-[22px]' : 'w-[76px] text-[15px]'}`}
            numberOfLines={1}
          >
            {m.score}
          </Text>
          <Text className={`flex-1 text-right font-uiBold text-neutral-on-surface ${big ? 'text-[15px] leading-5' : 'text-[12px]'}`} numberOfLines={2}>
            {m.teamB}
          </Text>
        </View>
      ))}
      {matches.length > shown.length ? (
        <Text className="text-center font-ui text-[10px] text-neutral-outline">{`y ${matches.length - shown.length} partidos más`}</Text>
      ) : null}
    </View>
  );
}

function ResultBody({ content }: { content: Extract<ShareCardContent, { kind: 'result' }> }) {
  return (
    <View className="flex-1 justify-center gap-4">
      <View className="flex-row items-center">
        {[content.teamA, content.teamB].map((team, i) => (
          <View key={i} className="flex-1 items-center gap-2">
            <TeamShield shieldUrl={resolveShieldUrl(team.shieldUrl)} size={60} name={team.name} />
            <Text className="text-center font-uiBold text-[13px] leading-4 text-neutral-on-surface" numberOfLines={2}>
              {team.name}
            </Text>
          </View>
        ))}
      </View>
      <Text className="text-center font-displayBlack text-[46px] leading-[50px] text-neutral-on-surface" numberOfLines={1}>
        {content.score}
      </Text>
      {content.note ? (
        <Text className="-mt-3 text-center font-uiBold text-[11px] uppercase text-warning-tertiary">{content.note}</Text>
      ) : null}
      <View className="flex-row gap-3">
        {[content.teamA, content.teamB].map((team, i) => (
          <Text key={i} className={`flex-1 font-ui text-[11px] leading-4 text-neutral-on-surface-variant ${i === 1 ? 'text-right' : ''}`} numberOfLines={5}>
            {team.scorers.length > 0 ? team.scorers.map((s) => `⚽ ${s}`).join('\n') : ''}
          </Text>
        ))}
      </View>
    </View>
  );
}
