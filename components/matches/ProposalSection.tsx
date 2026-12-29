import { View, Text, TouchableOpacity } from 'react-native';
import type { ProposalEntry } from '@/components/matches/types';
import { InfoRow } from '@/components/ui/InfoRow';

interface Props {
  proposal: ProposalEntry;
  myTeamId: string;
  /**
   * Sólo CAPITAN/SUBCAPITAN pueden responder o cancelar una propuesta: lo exige
   * la RLS de `match_proposals` y la RPC `confirm_match_proposal`. Con `false`
   * la sección queda de sólo lectura — el resto del plantel ve los detalles
   * acordados, que es información útil, pero no botones que van a rebotar.
   */
  canManage: boolean;
  onAccept: () => void;
  onReject: () => void;
  onCounterPropose?: () => void;
  onCancelProposal?: () => void;
  /**
   * Embudo 10/12: por qué todavía no se puede aceptar (algún plantel no llega
   * al mínimo). Con motivo, «Aceptar» queda apagado y el motivo a la vista, en
   * vez de dejar tocar y rebotar con SQUAD_TOO_SMALL.
   */
  blockedReason?: string | null;
  /** El partido es de ranking y esta propuesta lo pasa a amistoso (P3-64). */
  becomesFriendly?: boolean;
  /** Reenvía los mismos datos como amistoso. Sólo se ofrece junto a `blockedReason`. */
  onProposeFriendly?: () => void;
  proposingFriendly?: boolean;
}

// Mismo criterio que el Tile de MatchDetailsSection: el valor de "Lugar" es
// "{complejo} — {dirección}" y necesita poder encoger para que trunque.
function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
}

function formatFormat(fmt: string): string {
  return fmt.replace('FUTBOL_', 'F').replace('_', ' ');
}

export function ProposalSection({ proposal, myTeamId, canManage, onAccept, onReject, onCounterPropose, onCancelProposal, blockedReason, becomesFriendly, onProposeFriendly, proposingFriendly }: Props) {
  const isFromMe = proposal.fromTeamId === myTeamId;

  return (
    <View className="mt-3">
      {/* "por {nombre}" encoge y trunca: es el dato sacrificable de la fila.
          El título "Propuesta" no cede ancho (shrink-0). */}
      <View className="mb-1 flex-row items-baseline gap-2">
        <Text className="font-uiBold shrink-0 text-base text-neutral-on-surface">Propuesta</Text>
        <View className="flex-1" style={{ minWidth: 0 }}>
          <Text
            className="font-ui text-right text-xs text-neutral-on-surface-variant"
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            por {proposal.proposedByName}
          </Text>
        </View>
      </View>

            <View className="mb-3">
        <InfoRow label="Tipo" value={proposal.matchType === 'RANKING' && !becomesFriendly ? 'Por el ranking' : 'Amistoso'} />
        <InfoRow label="Fecha" value={formatDate(proposal.scheduledAt)} />
        <InfoRow label="Hora" value={formatTime(proposal.scheduledAt)} />
        <InfoRow label="Formato" value={`${formatFormat(proposal.format)} · ${proposal.durationMinutes} min`} />
        <InfoRow label="Lugar" value={proposal.venueName ?? proposal.location ?? 'Sin definir'} />
        {proposal.signalAmount !== null && <InfoRow label="Seña" value={`$${proposal.signalAmount}`} />}
        {proposal.totalCost !== null && <InfoRow label="Costo total" value={`$${proposal.totalCost}`} />}
      </View>

      {becomesFriendly && (
        <Text className="font-ui mb-3 text-[13px] leading-5 text-info-secondary">
          Si se acepta, el partido pasa a ser amistoso: no mueve el Rating.
        </Text>
      )}

      {!canManage ? (
        // Mismo criterio que CancellationRequestSection: en vez de esconder la
        // sección entera, se explica quién tiene que responder.
        <View className="rounded-lg bg-surface-low px-4 py-3">
          <Text className="font-ui text-center text-sm text-neutral-on-surface-variant">
            {isFromMe
              ? 'Tu equipo envió esta propuesta. Esperando la respuesta del rival.'
              : 'El rival propuso estos detalles. Tu capitán o subcapitán tiene que responder.'}
          </Text>
        </View>
      ) : isFromMe ? (
        <View className="gap-2">
          <View className="rounded-lg bg-surface-low px-4 py-3">
            <Text className="font-ui text-center text-sm text-neutral-on-surface-variant">
              Propuesta enviada — esperando respuesta del rival
            </Text>
          </View>
          {onCancelProposal && (
            <TouchableOpacity
              onPress={onCancelProposal}
              activeOpacity={0.8}
              className="min-h-[44px] justify-center rounded-lg border border-danger-error/40 py-2"
            >
              <Text className="font-uiBold text-center text-sm text-danger-error">
                Cancelar propuesta
              </Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <View>
        {blockedReason && (
          <Text className="font-ui mb-2 text-center text-[13px] leading-5 text-warning-tertiary">{blockedReason}</Text>
        )}
        {blockedReason && onProposeFriendly && (
          <TouchableOpacity
            onPress={onProposeFriendly}
            disabled={proposingFriendly}
            activeOpacity={0.85}
            className={`mb-2 min-h-[44px] justify-center rounded-lg px-3 py-2 ${proposingFriendly ? 'bg-brand-primary/30' : 'bg-brand-primary'}`}
          >
            <Text className="font-uiBold text-center text-sm text-[#003914]">
              {proposingFriendly ? 'Enviando...' : 'Proponer como amistoso'}
            </Text>
          </TouchableOpacity>
        )}
        <View className="flex-row gap-2">
          <TouchableOpacity
            onPress={onReject}
            activeOpacity={0.8}
            className="min-h-[44px] flex-1 justify-center rounded-lg border border-danger-error/40 px-1 py-2"
          >
            <Text className="font-uiBold text-center text-[13px] text-danger-error">Rechazar</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={onCounterPropose}
            disabled={!onCounterPropose}
            className="min-h-[44px] flex-1 justify-center rounded-lg border border-info-secondary/30 bg-info-secondary/10 px-1 py-2"
          >
            <Text className="font-uiBold text-center text-[13px] text-info-secondary">
              Contraoferta
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onAccept}
            disabled={!!blockedReason}
            activeOpacity={0.8}
            className={`min-h-[44px] flex-1 justify-center rounded-lg px-1 py-2 ${blockedReason ? 'bg-brand-primary/30' : 'bg-brand-primary'}`}
          >
            <Text className="font-uiBold text-center text-[13px] text-[#003914]">Aceptar</Text>
          </TouchableOpacity>
        </View>
        </View>
      )}
    </View>
  );
}
