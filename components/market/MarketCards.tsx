import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Avatar } from '@/components/ui/Avatar';
import { TeamShield } from '@/components/ui/TeamShield';
import { AppIcon } from '@/components/ui/AppIcon';
import {
  isUrgentPost,
  extractPitchTypeMeta,
  sanitizeMarketDescription,
} from '@/lib/market-utils';
import { positionWantedLabel } from '@/lib/position-wanted';
import { getSupabaseStorageUrl } from '@/lib/supabase-storage';

function formatDisplayDate(dateStr: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-');
    return `${d}/${m}/${y}`;
  }
  return dateStr;
}

function getPitchLabel(value: string): string {
  const normalized = value.toUpperCase();
  const map: Record<string, string> = {
    FUTBOL_5: 'Fútbol 5',
    FUTBOL_6: 'Fútbol 6',
    FUTBOL_7: 'Fútbol 7',
    FUTBOL_8: 'Fútbol 8',
    FUTBOL_9: 'Fútbol 9',
    FUTBOL_11: 'Fútbol 11',
  };
  return map[normalized] ?? value;
}

function formatScheduleLabel(matchDate?: string | null, matchTime?: string | null): string | null {
  if (!matchDate && !matchTime) return null;

  const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  let dateLabel = '';

  if (matchDate && /^\d{4}-\d{2}-\d{2}$/.test(matchDate)) {
    const parsed = new Date(`${matchDate}T00:00:00`);
    const dayName = dayNames[parsed.getDay()];
    dateLabel = `${dayName} ${parsed.getDate()}/${parsed.getMonth() + 1}/${parsed.getFullYear()}`;
  } else if (matchDate) {
    dateLabel = formatDisplayDate(matchDate);
  }

  const normalizedTime = matchTime
    ? matchTime.split(':').slice(0, 2).map((part) => part.padStart(2, '0')).join(':')
    : '';

  if (dateLabel && normalizedTime) return `${dateLabel} a las ${normalizedTime}hs`;
  if (dateLabel) return dateLabel;
  if (normalizedTime) return `Hoy a las ${normalizedTime}hs`;
  return null;
}

function resolveShieldUrl(path?: string | null): string | null {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  return getSupabaseStorageUrl('shields', path);
}

function resolveAvatarUrl(path?: string | null): string | null {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  return getSupabaseStorageUrl('avatars', path);
}

/** Los datos llegan como enum en mayúsculas ("MEDIOCAMPISTA"). */
function positionText(position: string): string {
  const text = position.replaceAll('_', ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ─── Piezas comunes ───────────────────────────────────────────────────────────

function CardShell({ index, dimmed, children }: { index: number; dimmed: boolean; children: React.ReactNode }) {
  return (
    <Animated.View entering={FadeInDown.delay(index * 60).springify()}>
      <View className={`border-b border-surface-variant py-4 ${dimmed ? 'opacity-50' : ''}`}>{children}</View>
    </Animated.View>
  );
}

function ModerateButton({ onPress }: { onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      accessibilityRole="button"
      accessibilityLabel="Opciones de la publicación"
    >
      <AppIcon family="material-community" name="dots-vertical" size={20} color="#869585" />
    </TouchableOpacity>
  );
}

function Info({ icon, text, trailing }: { icon: string; text: string; trailing?: string | null }) {
  return (
    <View className="flex-row items-center gap-2">
      <AppIcon family="material-community" name={icon} size={17} color="#A0AEA3" />
      <Text className="font-ui flex-1 text-[13px] text-neutral-on-surface" numberOfLines={2}>
        {text}
      </Text>
      {trailing ? <Text className="font-uiBold shrink-0 text-xs text-brand-primary">{trailing}</Text> : null}
    </View>
  );
}

function CardButton({ label, onPress, tone }: { label: string; onPress?: () => void; tone: 'primary' | 'plain' | 'danger' }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="button"
      className={`min-h-[44px] flex-1 items-center justify-center rounded-lg px-2 ${
        tone === 'primary' ? 'bg-brand-primary' : 'border border-surface-variant bg-surface-low'
      }`}
    >
      <Text
        className={`font-uiBold text-center text-sm ${
          tone === 'primary' ? 'text-[#003914]' : tone === 'danger' ? 'text-danger-error' : 'text-neutral-on-surface'
        }`}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

interface CardActionsProps {
  isOwner: boolean;
  memberStatus?: 'own_team' | 'own_player';
  actionLabel: string;
  statsLabel: string;
  applicationCount?: number;
  onPressAction?: () => void;
  onPressStats?: () => void;
  onDelete: () => void;
  onViewApplications?: () => void;
}

function CardActions({
  isOwner, memberStatus, actionLabel, statsLabel, applicationCount, onPressAction, onPressStats, onDelete, onViewApplications,
}: CardActionsProps) {
  if (!isOwner && memberStatus) {
    return (
      <Text className="font-ui mt-3 text-[13px] text-neutral-on-surface-variant">
        {memberStatus === 'own_team' ? 'Ya sos parte de este equipo' : 'Ya está en tu equipo'}
      </Text>
    );
  }

  return (
    <View className="mt-4 flex-row gap-2.5">
      {isOwner ? (
        <>
          <CardButton label="Cancelar" tone="danger" onPress={onDelete} />
          <CardButton
            label={`Postulaciones${applicationCount ? ` (${applicationCount})` : ''}`}
            tone="plain"
            onPress={onViewApplications}
          />
        </>
      ) : (
        <>
          <CardButton label={statsLabel} tone="plain" onPress={onPressStats} />
          <CardButton label={actionLabel} tone="primary" onPress={onPressAction} />
        </>
      )}
    </View>
  );
}

// ─── Team Card ────────────────────────────────────────────────────────────────

interface MarketTeamCardProps {
  postId: string;
  /** Para abrir el escudo en el visor (y poder denunciarlo). */
  teamId?: string;
  teamName: string;
  teamZone?: string | null;
  matchZone?: string | null;
  logoUrl?: string | null;
  positionWanted: string;
  pitchType?: string | null;
  description?: string | null;
  matchDate?: string | null;
  matchTime?: string | null;
  complex?: string | null;
  isOwner: boolean;
  memberStatus?: 'own_team' | 'own_player';
  index?: number;
   /** Called when the non-owner taps "Postularme". Not called for owners. */
  onPressAction?: () => void;
  /** Called when the user taps "Stats". */
  onPressStats?: () => void;
  onDelete: () => void;
  /** Cantidad de postulaciones recibidas — sólo relevante para isOwner. */
  applicationCount?: number;
  /** Called when the owner taps "Postulaciones". Not called for non-owners. */
  onViewApplications?: () => void;
  /**
   * Abre el menú de moderación: denunciar la publicación o bloquear a quien la
   * publicó. Sólo se pasa para publicaciones ajenas — sobre la propia no hay
   * nada que moderar, así que la ausencia de la prop es lo que oculta el botón.
   */
  onPressModerate?: () => void;
  /**
   * Etiqueta de distancia ya resuelta (`📍 a 2.5 km`), o `null` si no hay dato.
   *
   * Llega calculada desde la pantalla y no se resuelve acá: la tarjeta es un
   * componente de presentación y el índice de complejos es una consulta única
   * para toda la lista — resolverlo por tarjeta sería un N+1.
   */
  distanceLabel?: string | null;
}

export function MarketTeamCard({
  teamId, teamName, teamZone, matchZone, logoUrl, positionWanted, pitchType, description,
  matchDate, matchTime, complex, isOwner, memberStatus, index = 0, onPressAction, onPressStats, onDelete,
  applicationCount, onViewApplications, distanceLabel, onPressModerate,
}: MarketTeamCardProps) {
  const isUrgent = isUrgentPost(matchDate);
  const cleanDescription = sanitizeMarketDescription(description);
  const resolvedPitchType = pitchType ?? extractPitchTypeMeta(description);
  const scheduleLabel = formatScheduleLabel(matchDate, matchTime);
  const shieldImage = resolveShieldUrl(logoUrl);
  const normalizedComplex = complex?.trim();
  const shouldShowComplex = !!normalizedComplex && !/^no$/i.test(normalizedComplex);
  // La etiqueta viene con un emoji de pin; la fila ya tiene su ícono.
  const distance = distanceLabel?.replace(/^📍\s*/u, '') ?? null;

  return (
    <CardShell index={index} dimmed={Boolean(memberStatus) && !isOwner}>
      <View className="flex-row items-center gap-3">
        <TeamShield
          shieldUrl={shieldImage}
          size={48}
          name={teamName}
          {...(shieldImage && teamId ? { teamId, expandable: true } : {})}
        />
        <View className="min-w-0 flex-1">
          <Text className="font-uiBold text-base text-neutral-on-surface" numberOfLines={2}>{teamName}</Text>
          <Text className="font-ui mt-0.5 text-[13px] text-brand-primary" numberOfLines={2}>
            {positionWantedLabel(positionWanted)}
          </Text>
          {teamZone ? (
            <Text className="font-ui mt-0.5 text-xs text-neutral-on-surface-variant" numberOfLines={1}>{teamZone}</Text>
          ) : null}
        </View>
        {isUrgent ? (
          <Text className="font-uiBold shrink-0 rounded bg-danger-error/15 px-2 py-0.5 text-[11px] text-danger-error">Urgente</Text>
        ) : null}
        {onPressModerate ? <ModerateButton onPress={onPressModerate} /> : null}
      </View>

      {scheduleLabel || matchZone || resolvedPitchType || shouldShowComplex ? (
        <View className="mt-3 gap-2">
          {scheduleLabel ? <Info icon="calendar-blank-outline" text={scheduleLabel} /> : null}
          {resolvedPitchType ? <Info icon="soccer" text={getPitchLabel(resolvedPitchType)} /> : null}
          {/* Sin distancia cuando falta la zona del usuario o no hay coordenadas:
              preferimos no mostrar nada antes que un número inventado. */}
          {matchZone ? <Info icon="map-marker-outline" text={`Zona del partido: ${matchZone}`} trailing={distance} /> : null}
          {shouldShowComplex ? <Info icon="soccer-field" text={normalizedComplex} /> : null}
        </View>
      ) : null}

      {cleanDescription ? (
        <Text className="font-ui mt-3 text-[13px] leading-5 text-neutral-on-surface-variant" numberOfLines={3}>
          «{cleanDescription}»
        </Text>
      ) : null}

      <CardActions
        isOwner={isOwner}
        memberStatus={memberStatus}
        actionLabel="Postularme"
        statsLabel="Ver equipo"
        applicationCount={applicationCount}
        onPressAction={onPressAction}
        onPressStats={onPressStats}
        onDelete={onDelete}
        onViewApplications={onViewApplications}
      />
    </CardShell>
  );
}

// ─── Player Card ──────────────────────────────────────────────────────────────

interface MarketPlayerCardProps {
  postId: string;
  /** Para abrir la foto en el visor (bloqueo y "Denunciar"). */
  profileId?: string;
  playerName: string;
  avatarUrl?: string | null;
  username: string;
  position: string;
  postType: string;
  description?: string | null;
  isOwner: boolean;
  memberStatus?: 'own_team' | 'own_player';
  index?: number;
   /** Called when the non-owner taps the contact button. Not called for owners. */
  onPressAction?: () => void;
  /** Called when the user taps "Stats". */
  onPressStats?: () => void;
  onDelete: () => void;
  /** Cantidad de postulaciones recibidas — sólo relevante para isOwner. */
  applicationCount?: number;
  /** Called when the owner taps "Postulaciones". Not called for non-owners. */
  onViewApplications?: () => void;
  /** Ver `MarketTeamCardProps.onPressModerate`. */
  onPressModerate?: () => void;
}

export function MarketPlayerCard({
  profileId, playerName, avatarUrl, username, position, postType,
  description, isOwner, memberStatus, index = 0, onPressAction, onPressStats, onDelete,
  applicationCount, onViewApplications, onPressModerate,
}: MarketPlayerCardProps) {
  const subtitle = postType === 'BUSCA_EQUIPO' ? 'Busca equipo' : 'Busca partido';
  const cleanDescription = sanitizeMarketDescription(description);

  return (
    <CardShell index={index} dimmed={Boolean(memberStatus) && !isOwner}>
      <View className="flex-row items-center gap-3">
        <Avatar uri={resolveAvatarUrl(avatarUrl)} size={48} profileId={profileId} name={playerName} expandable={Boolean(profileId)} />
        <View className="min-w-0 flex-1">
          <Text className="font-uiBold text-base text-neutral-on-surface" numberOfLines={2}>{playerName}</Text>
          <Text className="font-ui mt-0.5 text-[13px] text-brand-primary" numberOfLines={2}>
            {`${subtitle} · ${positionText(position)}`}
          </Text>
          <Text className="font-ui mt-0.5 text-xs text-neutral-on-surface-variant" numberOfLines={1}>
            @{username}
          </Text>
        </View>
        {onPressModerate ? <ModerateButton onPress={onPressModerate} /> : null}
      </View>

      {cleanDescription ? (
        <Text className="font-ui mt-3 text-[13px] leading-5 text-neutral-on-surface-variant" numberOfLines={3}>
          «{cleanDescription}»
        </Text>
      ) : null}

      <CardActions
        isOwner={isOwner}
        memberStatus={memberStatus}
        actionLabel="Contactarme"
        statsLabel="Ver perfil"
        applicationCount={applicationCount}
        onPressAction={onPressAction}
        onPressStats={onPressStats}
        onDelete={onDelete}
        onViewApplications={onViewApplications}
      />
    </CardShell>
  );
}
