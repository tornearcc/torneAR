import { useLocalSearchParams } from 'expo-router';
import { RosterScreen } from '@/components/tournaments/RosterScreen';

/** El capitán arma el plantel de su equipo en el torneo (D-88). */
export default function CaptainRosterScreen() {
  const { entryId } = useLocalSearchParams<{ entryId: string }>();
  return <RosterScreen entryId={entryId} />;
}
