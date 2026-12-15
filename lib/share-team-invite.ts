import { Linking, Share } from 'react-native';
import { shareActivityType, trackShareIntent } from '@/lib/share-analytics';
import { buildTeamInviteMessage } from '@/lib/team-invite-link';

export type TeamInviteSurface = 'team_manage' | 'home_next_step' | 'match_squad_short' | 'team_create' | 'team_create_whatsapp';

interface ShareTeamInviteInput {
  team: { id: string; name: string; inviteCode: string };
  profile: { id: string; username: string | null; full_name: string | null } | null;
  surface: TeamInviteSurface;
}

function inviteMessage({ team, profile }: Pick<ShareTeamInviteInput, 'team' | 'profile'>): string {
  return buildTeamInviteMessage({
    username: profile?.username ?? null,
    fullName: profile?.full_name ?? null,
    inviteCode: team.inviteCode,
    teamName: team.name,
  });
}

/**
 * Abre WhatsApp con la invitación escrita, para elegir el grupo (P3-52). Por
 * `https://wa.me` y no `whatsapp://`: no necesita permisos nativos y, sin
 * WhatsApp instalado, abre el navegador en vez de fallar.
 */
export async function shareTeamInviteByWhatsApp({ team, profile, surface }: ShareTeamInviteInput): Promise<void> {
  await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(inviteMessage({ team, profile }))}`);
  trackShareIntent({ target: 'generic', contentType: 'team_invite', profileId: profile?.id ?? null, teamId: team.id, surface });
}

/**
 * Abre la hoja de compartir con la invitación al equipo (link + código) y
 * registra el intento. Lo usan la gestión del equipo y la tarjeta de Inicio
 * del equipo de un solo integrante (Tanda 7).
 *
 * Si `Share.share` falla, tira: el aviso lo muestra cada pantalla con su
 * `showAlert`. El registro va en el `finally`, al cerrarse la hoja, que es
 * cuando iOS informa el destino (mismo criterio que ProfileInviteCard, ver
 * `lib/share-analytics.ts`).
 */
export async function shareTeamInvite({ team, profile, surface }: ShareTeamInviteInput): Promise<void> {
  let activityType: string | undefined;
  try {
    const result = await Share.share({ message: inviteMessage({ team, profile }) });
    activityType = shareActivityType(result);
  } finally {
    trackShareIntent({
      target: 'generic',
      contentType: 'team_invite',
      profileId: profile?.id ?? null,
      teamId: team.id,
      activityType,
      surface,
    });
  }
}
