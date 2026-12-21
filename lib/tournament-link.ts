/**
 * Link web de un torneo: `https://tornear.vercel.app/i/torneo/<id>?n=<nombre>[&c=<código>]`.
 *
 * Va por `/i/` porque es el único path que el SO abre en la app (ver
 * `lib/team-invite-link.ts`). Con la app, `normalizeUniversalLink`
 * (`lib/deep-linking.ts`) abre la ficha; si trae `c`, «Anotar mi equipo» con el
 * código cargado. Sin la app, la página `/i/torneo/[id]` de torneAR/dashboard
 * muestra el nombre y las tiendas.
 *
 * El nombre viaja en la URL porque la zona pública de la web no consulta la
 * base: es solo el texto de la página y de la vista previa de WhatsApp.
 */
const TOURNAMENT_LINK_BASE_URL = 'https://tornear.vercel.app/i/torneo';

export interface TournamentLinkInput {
  id: string;
  name: string;
  joinCode?: string | null;
}

export function buildTournamentLink({ id, name, joinCode }: TournamentLinkInput): string {
  const code = joinCode ? `&c=${encodeURIComponent(joinCode)}` : '';
  return `${TOURNAMENT_LINK_BASE_URL}/${id}?n=${encodeURIComponent(name.trim())}${code}`;
}

/**
 * Para el capitán de un equipo cargado sin cuenta: abre «Reclamar mi equipo»
 * con el código cargado (`?r=`). El equipo viaja en `t` para la página web.
 * El código va también en texto y con dónde pegarlo, por si el link no abre la app.
 */
export function buildTeamClaimLink({ tournamentId, teamName, claimCode }: { tournamentId: string; teamName: string; claimCode: string }): string {
  return `${TOURNAMENT_LINK_BASE_URL}/${tournamentId}?t=${encodeURIComponent(teamName.trim())}&r=${encodeURIComponent(claimCode)}`;
}

export function buildTeamClaimMessage(input: { tournamentId: string; teamName: string; claimCode: string }): string {
  return (
    `Reclamá «${input.teamName.trim()}» en TorneAR: así el equipo queda a tu nombre y suma al ranking con todo lo que juega en el torneo.\n` +
    `Tocá este link: ${buildTeamClaimLink(input)}\n` +
    `Si no se abre, en la app entrá a Equipo › Unirme a un equipo y pegá el código ${input.claimCode}`
  );
}

/** Para jugadores e hinchas: abre la ficha. */
export function buildTournamentShareMessage({ id, name }: { id: string; name: string }): string {
  return `${name.trim()}: mirá el fixture, la tabla y los goleadores en TorneAR.\n${buildTournamentLink({ id, name })}`;
}

/** Para capitanes: abre «Anotar mi equipo». El código va también en texto, por si el link no abre la app. */
export function buildTournamentJoinMessage({ id, name, joinCode }: { id: string; name: string; joinCode: string }): string {
  return `Anotá tu equipo en «${name.trim()}» desde TorneAR con el código ${joinCode}:\n${buildTournamentLink({ id, name, joinCode })}`;
}
