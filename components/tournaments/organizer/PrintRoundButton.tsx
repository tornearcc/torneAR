import { useState } from 'react';
import { shareMatchSheets } from '@/lib/match-sheet-share';
import { isMatchClosed, type DivisionFixtureRow } from '@/lib/tournament-helpers';
import { PrimaryButton } from '../form';

/** Planillas de los partidos de una fecha que todavía no se jugaron. Sin ninguno, no aparece. */
export function PrintRoundButton({ matches, showError }: { matches: DivisionFixtureRow[]; showError: (message: string) => void }) {
  const [printing, setPrinting] = useState(false);
  const toPrint = matches.filter((m) => !isMatchClosed(m.status));
  if (toPrint.length === 0) return null;

  const print = async () => {
    setPrinting(true);
    const error = await shareMatchSheets(toPrint.map((m) => m.match_id));
    setPrinting(false);
    if (error) showError(error);
  };

  return (
    <PrimaryButton
      variant="outline"
      icon="printer-outline"
      label={toPrint.length === 1 ? 'Imprimir planilla' : `Imprimir ${toPrint.length} planillas`}
      loading={printing}
      onPress={() => void print()}
    />
  );
}
