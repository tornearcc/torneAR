import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import {
  sendChallenge,
  fetchSquadReadiness,
  getChallengeErrorMessage,
  isChallengeRuleRejection,
  type SquadReadiness,
} from '@/lib/challenge-actions';
import { Logger } from '@/lib/logger';
import { missingToConfirm, rivalSquadNote } from '@/lib/squad-rules';

const FORMAT_SHORT: Record<string, string> = {
  FUTBOL_5: 'F5', FUTBOL_6: 'F6', FUTBOL_7: 'F7',
  FUTBOL_8: 'F8', FUTBOL_9: 'F9', FUTBOL_11: 'F11',
};

interface Props {
  challengerTeamId: string;
  opponentTeamId: string;
  matchType: 'RANKING' | 'AMISTOSO';
  showAlert: (title: string, message: string, onClose?: () => void) => void;
  onSuccess?: () => void;
  alreadyChallenged?: boolean;
  /** Si está, el toque la llama en lugar de pedir la confirmación (rival inactivo, P3-73). */
  onIntercept?: () => void;
  /** Arranca pidiendo la confirmación: viene de «Desafiar igual». */
  startConfirming?: boolean;
}

export function ChallengeButton({
  challengerTeamId,
  opponentTeamId,
  matchType,
  showAlert,
  onSuccess,
  alreadyChallenged,
  onIntercept,
  startConfirming = false,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(startConfirming);
  const [readiness, setReadiness] = useState<SquadReadiness | null>(null);

  const [rivalSquad, setRivalSquad] = useState<SquadReadiness | null>(null);

  const isRanking = matchType === 'RANKING';

  // El cupo se consulta al abrir la confirmación, no en cada render: así es una
  // query por tap en vez de una por tarjeta del listado.
  const loadSquads = useCallback(
    () =>
      Promise.all([fetchSquadReadiness(challengerTeamId), fetchSquadReadiness(opponentTeamId)]).then(([mine, rival]) => {
        setReadiness(mine);
        setRivalSquad(rival);
      }),
    [challengerTeamId, opponentTeamId],
  );

  useEffect(() => {
    if (startConfirming) void loadSquads();
  }, [startConfirming, loadSquads]);

  function handleInitiate() {
    if (onIntercept) {
      onIntercept();
      return;
    }
    setConfirming(true);
    void loadSquads();
  }

  async function handleConfirm() {
    setConfirming(false);
    try {
      setLoading(true);
      const result = await sendChallenge(challengerTeamId, opponentTeamId, matchType);
      const extra = result.eloDiffWarning
        ? '\n\nDiferencia de Rating > 400 pts. Bajo impacto en el ranking.'
        : '';
      Logger.info('Desafío enviado', {
        scope: 'ChallengeButton.handleConfirm',
        challengerTeamId,
        opponentTeamId,
        matchType,
        eloDiffWarning: result.eloDiffWarning,
      });
      showAlert('¡Enviado!', `El desafío fue enviado correctamente al rival.${extra}`, onSuccess);
    } catch (error: unknown) {
      const detail = {
        scope: 'ChallengeButton.handleConfirm',
        challengerTeamId,
        opponentTeamId,
        matchType,
        error,
      };

      // Chocar contra una regla (cooldown, partido de ranking sin resolver,
      // tope por temporada) no es un incidente: es el servidor haciendo su
      // trabajo. Va como `info` para que el panel de errores siga midiendo
      // sólo lo que de verdad se rompe — y de paso queda medible cuántas veces
      // se topa la gente con cada regla.
      if (isChallengeRuleRejection(error)) {
        Logger.info('Desafío rechazado por una regla de negocio', detail);
      } else {
        Logger.error('No se pudo enviar el desafío', detail);
      }

      // El traductor del DAL: los rechazos con código (RANKING_MATCH_ACTIVE,
      // TEAM_INACTIVE…) salen con texto propio y el resto conserva el mensaje
      // de la RPC, que ya está escrito para el usuario.
      showAlert('Error', getChallengeErrorMessage(error, 'No se pudo enviar el desafío.'));
    } finally {
      setLoading(false);
    }
  }

  if (alreadyChallenged) {
    return (
      <View
        className={`min-h-[46px] items-center justify-center rounded-lg ${isRanking ? 'bg-surface-high' : 'border border-surface-variant bg-transparent'}`}
      >
        <Text className="font-uiBold text-sm text-neutral-on-surface-variant">
          {isRanking ? 'Desafío enviado' : 'Amistoso enviado'}
        </Text>
      </View>
    );
  }

  if (confirming) {
    return (
      <View
        className={`rounded-lg border border-surface-variant px-4 py-3`}
      >
        <Text className="mb-2 text-center font-ui text-xs text-neutral-on-surface-variant">
          ¿Confirmar desafío {isRanking ? 'por el ranking' : 'amistoso'}?
        </Text>

        {/* P3-62: cuántos son ellos, para no desafiar a ciegas. */}
        {isRanking && rivalSquad && (
          <Text
            className={`mb-2 text-center font-ui text-xs ${missingToConfirm(rivalSquad) > 0 ? 'text-warning-tertiary' : 'text-neutral-on-surface'}`}
          >
            {rivalSquadNote(rivalSquad)}
          </Text>
        )}

        {/* E1: aviso NO bloqueante. El freno duro está en la confirmación de la
            propuesta; acá sólo se adelanta para no llegar a esa pared. */}
        {isRanking && readiness && !readiness.ok && (
          <View className="mb-2 rounded-lg bg-warning-tertiary/10 px-3 py-2">
            <Text className="font-ui text-[11px] leading-4 text-warning-tertiary">
              Tenés {readiness.memberCount} jugador{readiness.memberCount === 1 ? '' : 'es'} en el
              plantel y para {FORMAT_SHORT[readiness.format] ?? readiness.format} necesitás al menos{' '}
              {readiness.minRequired}
              {readiness.guestSlots > 0
                ? ` (el resto lo podés completar con ${readiness.guestSlots === 1 ? 'un invitado' : `${readiness.guestSlots} invitados`})`
                : ''}
              . Podés desafiar igual: si no llegan a sumar gente, van a poder jugarlo como amistoso.
            </Text>
          </View>
        )}

        <View className="flex-row gap-2.5">
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setConfirming(false)}
            className="min-h-[42px] flex-1 items-center justify-center rounded-lg border border-surface-variant"
          >
            <Text className="font-uiBold text-sm text-neutral-on-surface">
              Cancelar
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={handleConfirm}
            className={`min-h-[42px] flex-1 items-center justify-center rounded-lg bg-brand-primary`}
          >
            <Text
              className={`font-uiBold text-sm text-[#003914]`}
            >
              Enviar
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      disabled={loading}
      onPress={handleInitiate}
      className={`min-h-[46px] items-center justify-center rounded-lg ${isRanking ? 'bg-brand-primary' : 'border border-surface-variant bg-transparent'}`}
    >
      {loading ? (
        <ActivityIndicator color={isRanking ? '#141414' : '#8CCDFF'} size="small" />
      ) : (
        <Text
          className={`font-uiBold ${isRanking ? 'text-sm text-[#003914]' : 'text-sm text-neutral-on-surface'}`}
        >
          {isRanking ? 'Desafiar por el ranking' : 'Desafiar amistoso'}
        </Text>
      )}
    </TouchableOpacity>
  );
}
