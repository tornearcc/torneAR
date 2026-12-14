import { ResultEntryScreen } from '@/components/tournaments/ResultEntryScreen';

/** Cargar o corregir el resultado oficial (organizador, administrador o árbitro). */
export default function OrganizerResultScreen() {
  return <ResultEntryScreen mode="STAFF" />;
}
