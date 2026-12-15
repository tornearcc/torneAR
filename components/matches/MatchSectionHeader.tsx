import { View, Text, TouchableOpacity } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';

interface Props {
  title: string;
  count?: number;
  /**
   * Convierte el encabezado en un control de plegado.
   *
   * Se pasa junto con `expanded`. Sin `onToggle` el encabezado sigue siendo el
   * separador estatico de siempre — que es lo correcto para "Proximos", la
   * seccion accionable: esconderla detras de un tap seria esconder lo unico
   * que el usuario entra a hacer.
   */
  onToggle?: () => void;
  expanded?: boolean;
}

export function MatchSectionHeader({ title, count, onToggle, expanded = true }: Props) {
  const content = (
    <>
      {onToggle && (
        <AppIcon
          family="material-community"
          name={expanded ? 'chevron-down' : 'chevron-right'}
          size={18}
          color="#A0AEA3"
        />
      )}
      <Text className="font-displayBlack text-lg uppercase text-neutral-on-surface">
        {title}
      </Text>
      {count !== undefined && count > 0 && (
        <Text className="font-uiBold text-[13px] text-neutral-on-surface-variant">{count}</Text>
      )}
    </>
  );

  if (!onToggle) {
    return <View className="mt-5 flex-row items-baseline gap-2">{content}</View>;
  }

  return (
    <TouchableOpacity
      onPress={onToggle}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      accessibilityLabel={`${title}, ${expanded ? 'contraer' : 'expandir'}`}
      // `py-1` + `-my-1`: agranda el area tactil sin mover el separador de
      // sitio, que quedaria desalineado respecto de las secciones estaticas.
      className="mt-3 min-h-[44px] flex-row items-center gap-1.5"
    >
      {content}
    </TouchableOpacity>
  );
}
