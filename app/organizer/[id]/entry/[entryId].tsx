import { router, useLocalSearchParams } from 'expo-router';
import { RosterScreen } from '@/components/tournaments/RosterScreen';
import { PrimaryButton } from '@/components/tournaments/form';

/** Plantel de un equipo del torneo (organizador). */
export default function EntryRosterScreen() {
  const { id, entryId, teamName, divisionId } = useLocalSearchParams<{
    id: string;
    entryId: string;
    teamName?: string;
    divisionId?: string;
  }>();

  return (
    <RosterScreen
      entryId={entryId}
      top={
        <PrimaryButton
          variant="outline"
          icon="shield-key-outline"
          label="Escudo, código y pedidos «Soy yo»"
          onPress={() => router.push(`/tournament/team/${entryId}` as never)}
        />
      }
      bottom={
        <PrimaryButton
          variant="danger"
          label="Dar de baja al equipo"
          onPress={() =>
            router.push({ pathname: `/organizer/${id}/withdraw/${entryId}` as never, params: { divisionId: divisionId ?? '', teamName: teamName ?? '' } })
          }
        />
      }
    />
  );
}
