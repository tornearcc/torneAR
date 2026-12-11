import { ScrollTabs } from './ScrollTabs';
import { CATEGORY_LABEL, shortFormat } from './types';

interface DivisionOption {
  id: string;
  name: string;
  format: string;
  category: string;
}

/** Con más de una división, chips para cambiar de división. Con una sola no se muestra. */
export function DivisionSelector({
  divisions,
  active,
  onChange,
}: {
  divisions: DivisionOption[];
  active: string;
  onChange: (id: string) => void;
}) {
  if (divisions.length < 2) return null;
  return (
    <ScrollTabs
      variant="pill"
      tabs={divisions.map((d) => ({ key: d.id, label: `${shortFormat(d.format)} · ${d.name || CATEGORY_LABEL[d.category] || ''}` }))}
      active={active}
      onChange={onChange}
    />
  );
}
