import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

/**
 * Dato de estadistica en una fila: **un** numero y su etiqueta, nada mas.
 *
 * Vive en `components/ui` y no dentro de una carpeta de dominio porque la
 * grilla de stats del jugador y la de temporada del equipo tienen que verse
 * identicas: cuando cada pantalla tenia su propia copia, la del equipo derivo
 * en cards con subtitulo ("15" + "Prom. 7.50 / PJ" en la misma caja) y dejo de
 * leerse como la del jugador. Si hace falta un dato secundario, va en su propia
 * card — no como renglon extra de esta.
 */
type StatCardProps = {
  label: string;
  value: string;
  colorClass?: string;
  /**
   * `lg` para las grillas cortas que son el foco de la pantalla (los 4 numeros
   * del resumen en la tab de Perfil); `md` para las grillas largas de detalle,
   * donde el mismo cuerpo tipografico obligaria a scrollear de mas.
   */
  size?: 'md' | 'lg';
};

export function StatCard({
  label,
  value,
  colorClass = 'text-neutral-on-surface',
  size = 'md',
}: StatCardProps) {
  const isLarge = size === 'lg';

  return (
    <View
      style={{ width: '47.5%' }}
      className={`flex-row items-center justify-between gap-2 border-b border-surface-variant ${isLarge ? 'min-h-[56px]' : 'min-h-[44px]'}`}
    >
      <Text className="font-ui min-w-0 flex-1 text-[13px] text-neutral-on-surface-variant">{label}</Text>
      <Text
        className={`shrink-0 font-uiBold ${isLarge ? 'text-xl' : 'text-base'} ${colorClass}`}
        style={{ fontVariant: ['tabular-nums'] }}
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  );
}

/**
 * Contenedor de las `StatCard`. El ancho (47.5%) lo define cada fila: la
 * grilla las reparte en dos columnas parejas, con lineas finas en vez de cajas.
 */
export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <View className={className} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
      {children}
    </View>
  );
}
