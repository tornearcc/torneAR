import { useCallback, useRef, useState } from 'react';
import { useNavigation } from 'expo-router';
import { usePreventRemove, type NavigationAction, type NavigationProp, type ParamListBase } from 'expo-router/react-navigation';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';

type PendingAction = NavigationAction;

/**
 * Pregunta antes de salir de una pantalla con cambios sin guardar: flecha,
 * botón de Android o gesto. Después de guardar hay que llamar a `allowLeave`
 * antes de navegar.
 */
export function useDiscardGuard(dirty: boolean) {
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  const allowed = useRef(false);
  const [pending, setPending] = useState<PendingAction | null>(null);

  usePreventRemove(dirty, ({ data }) => {
    if (allowed.current) navigation.dispatch(data.action);
    else setPending(data.action);
  });

  const allowLeave = useCallback(() => {
    allowed.current = true;
  }, []);

  const DiscardDialog = (
    <ConfirmDialog
      visible={pending !== null}
      title="¿Salir sin guardar?"
      message="Se pierde lo que cargaste en esta pantalla."
      confirmLabel="Salir"
      cancelLabel="Seguir acá"
      confirmTone="danger"
      onCancel={() => setPending(null)}
      onConfirm={() => {
        const action = pending;
        setPending(null);
        if (action) navigation.dispatch(action);
      }}
    />
  );
  return { allowLeave, DiscardDialog };
}
