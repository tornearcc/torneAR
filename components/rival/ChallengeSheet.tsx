import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { ChallengeButton } from '@/components/ranking/ChallengeButton';
import { SafeAreaBottomSheet } from '@/components/ui/SafeAreaBottomSheet';
import { getActiveChallengeWithTeam } from '@/lib/challenge-actions';
import { Logger } from '@/lib/logger';
import { PLACE_REQUEST_MODAL_CLOSE_DELAY_MS } from '@/lib/place-request';
import type { RivalPost } from '@/lib/rival-posts-api';

interface Props {
  post: Pick<RivalPost, 'teamId' | 'teamName' | 'matchTypePref'>;
  team: { id: string; name: string };
  visible: boolean;
  onClose: () => void;
  showAlert: (title: string, message: string) => void;
}

/**
 * «Desafiar rival» directo desde la lista (rediseño de Juani, 14/12). Usa los
 * mismos botones que la ficha del equipo, así las reglas y avisos son los de
 * siempre; si el rival pidió un solo tipo de partido, aparece solo ese.
 */
export function ChallengeSheet({ post, team, visible, onClose, showAlert }: Props) {
  const [already, setAlready] = useState<boolean | null>(null);

  // `visible` en las deps: al reabrirla después de desafiar, ya figura enviado.
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    getActiveChallengeWithTeam(team.id, post.teamId)
      .catch((error: unknown) => {
        // Si no se puede saber, se deja intentar: el servidor igual rechaza el repetido.
        Logger.warn('No se pudo consultar si ya había un desafío', { scope: 'rival.challengeSheet', error });
        return false;
      })
      .then((value) => {
        if (!cancelled) setAlready(value);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, team.id, post.teamId]);

  // El aviso es otro <Modal>: se muestra con esta hoja ya cerrada.
  const closeAndAlert = (title: string, message: string) => {
    onClose();
    setTimeout(() => showAlert(title, message), PLACE_REQUEST_MODAL_CLOSE_DELAY_MS);
  };

  const types = (['RANKING', 'AMISTOSO'] as const).filter((t) => post.matchTypePref === 'AMBOS' || post.matchTypePref === t);

  return (
    <SafeAreaBottomSheet visible={visible} onClose={onClose} maxHeight="85%" surfaceClassName="bg-surface-low">
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12 }}>
        <View className="mb-4 h-1 w-10 self-center rounded-full bg-surface-variant" />
        <Text className="font-display text-xl uppercase text-neutral-on-surface">{`Desafiar a ${post.teamName}`}</Text>
        <Text className="font-ui mb-4 mt-1 text-[13px] text-neutral-on-surface-variant">
          {`Juegan como ${team.name}. Si aceptan, arreglan día y cancha por el chat.`}
        </Text>
        {already === null ? (
          <ActivityIndicator color="#50D675" />
        ) : (
          <View className="gap-3">
            {(already ? types.slice(0, 1) : types).map((matchType) => (
              <ChallengeButton
                key={matchType}
                challengerTeamId={team.id}
                opponentTeamId={post.teamId}
                matchType={matchType}
                showAlert={closeAndAlert}
                alreadyChallenged={already}
              />
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaBottomSheet>
  );
}
