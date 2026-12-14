import { PASSWORD_MIN_LENGTH } from '@/lib/schemas/authSchema';

type ErrorLike = {
  message?: string;
  status?: number;
  code?: string;
};

function normalizeMessage(error: unknown): string {
  if (!error) return '';
  if (typeof error === 'string') return error.toLowerCase();
  if (typeof error === 'object' && error !== null) {
    const maybeError = error as ErrorLike;
    return (maybeError.message ?? '').toLowerCase();
  }
  return '';
}

export function getAuthErrorMessage(error: unknown, mode: 'login' | 'signup' = 'login'): string {
  const msg = normalizeMessage(error);

  if (!msg) {
    return mode === 'login'
      ? 'No se pudo iniciar sesion. Intentalo nuevamente.'
      : 'No se pudo crear la cuenta. Intentalo nuevamente.';
  }

  if (msg.includes('invalid login credentials')) {
    // La pantalla abre en modo login: quien recién baja la app suele cargar sus
    // datos ahí sin tener cuenta (72 rechazos entre el 02 y el 03/12/2026).
    return 'Correo o contraseña incorrectos. Si todavía no tenés cuenta, tocá «Regístrate» abajo. Si te registraste con Google o Apple, entrá con ese botón.';
  }

  // Protección de contraseñas filtradas de Supabase. Sin este caso caía en el
  // genérico y la persona no sabía qué corregir.
  if (msg.includes('known to be weak')) {
    return 'Esa contraseña es muy fácil de adivinar. Elegí otra, más larga o menos común.';
  }

  if (msg.includes('email not confirmed')) {
    return 'Tu correo aun no fue confirmado. Revisa tu bandeja de entrada.';
  }

  if (msg.includes('user already registered') || msg.includes('already been registered')) {
    return 'Ese correo ya esta registrado. Proba iniciar sesion.';
  }

  // El minimo viaja desde la constante compartida: hardcodear 6 aca hacia que
  // la UI reportara un limite distinto al que aplica el server (config.toml).
  if (msg.includes('password should be at least')) {
    return `La contrasena debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`;
  }

  if (msg.includes('unable to validate email address') || msg.includes('invalid email')) {
    return 'El formato del correo no es valido.';
  }

  if (msg.includes('signup is disabled')) {
    return 'El registro de nuevas cuentas esta deshabilitado temporalmente.';
  }

  if (msg.includes('email rate limit exceeded') || msg.includes('too many requests')) {
    return 'Hiciste demasiados intentos. Espera unos minutos y volve a intentar.';
  }

  if (msg.includes('network request failed') || msg.includes('failed to fetch')) {
    return 'No hay conexion con el servidor. Verifica internet e intentalo nuevamente.';
  }

  // ── Login federado (Google) ────────────────────────────────────────────────
  // El proveedor no esta habilitado en el panel de Supabase (Auth > Providers).
  if (msg.includes('provider is not enabled') || msg.includes('unsupported provider')) {
    return 'El acceso con Google no esta disponible por ahora. Entra con tu correo.';
  }

  // El usuario rechazo el consentimiento en la pantalla de Google.
  if (msg.includes('access_denied') || msg.includes('access denied')) {
    return 'Cancelaste el acceso con Google.';
  }

  // Mismo correo ya registrado con otro metodo y sin verificar: Supabase se
  // niega a vincular las identidades en silencio.
  if (msg.includes('identity is already linked') || msg.includes('email address is already')) {
    return 'Ese correo ya tiene una cuenta. Entra con tu contrasena y despues vincula Google.';
  }

  // redirect_uri / client_id mal configurados en Google Cloud o en Supabase.
  if (msg.includes('redirect_uri_mismatch') || msg.includes('invalid_client')) {
    return 'El acceso con Google esta mal configurado. Avisanos e intenta con tu correo.';
  }

  return mode === 'login'
    ? 'No se pudo iniciar sesion. Verifica tus datos e intentalo otra vez.'
    : 'No se pudo crear la cuenta. Revisa los datos e intentalo otra vez.';
}

/**
 * Traduce el fallo del canje del link de recuperación.
 *
 * Separado de `getAuthErrorMessage` porque los errores no llegan como códigos
 * de una excepción sino como texto que Supabase cuelga de la URL de vuelta
 * (`error_description`), y porque acá el mensaje tiene que terminar SIEMPRE en
 * una instrucción: quien está leyendo esto se quedó afuera de su cuenta y
 * necesita saber que el próximo paso es pedir otro mail, no reintentar.
 */
export function getRecoveryLinkErrorMessage(error: unknown): string {
  const msg = normalizeMessage(error);

  if (msg.includes('network request failed') || msg.includes('failed to fetch')) {
    return 'No hay conexion con el servidor. Verifica internet y volve a abrir el enlace del correo.';
  }

  // `otp_expired` es el caso dominante: el link dura una hora y es de un solo
  // uso, asi que tambien cae aca el usuario que lo abrio dos veces.
  if (msg.includes('expired') || msg.includes('invalid') || msg.includes('access_denied')) {
    return 'Este enlace ya se uso o expiro. Pedi uno nuevo desde «Olvide mi contrasena».';
  }

  return 'No pudimos validar el enlace. Pedi uno nuevo desde «Olvide mi contrasena».';
}

export function getGenericSupabaseErrorMessage(
  error: unknown,
  fallback = 'No se pudo completar la operacion. Intentalo nuevamente.'
): string {
  const msg = normalizeMessage(error);

  if (!msg) return fallback;

  if (msg.includes('network request failed') || msg.includes('failed to fetch')) {
    return 'No hay conexion con el servidor. Verifica internet e intentalo nuevamente.';
  }

  // Partido de torneo tocado por el flujo común (20261214160000).
  if (msg.includes('tournament_match:')) {
    return 'Este partido es de un torneo: lo maneja el organizador.';
  }

  // Storage: la foto supera el límite del bucket.
  if (msg.includes('exceeded the maximum allowed size')) {
    return 'La imagen es muy pesada. Elegí una más liviana.';
  }

  if (msg.includes('duplicate key value') || msg.includes('unique constraint')) {
    return 'Ya existe un registro con esos datos. Revisa e intentalo nuevamente.';
  }

  if (msg.includes('permission denied') || msg.includes('row-level security')) {
    return 'No tienes permisos para realizar esta accion.';
  }

  // Códigos que levantan las RPCs de moderación (submit_content_report,
  // block_user) y los triggers de bloqueo. Se mapean acá y no en cada pantalla
  // porque son los mismos tres mensajes en las cinco superficies donde se puede
  // denunciar o bloquear. Sin esto el usuario ve el texto crudo de Postgres.
  if (msg.includes('content_blocked')) {
    return 'Ese texto tiene lenguaje que no permitimos. Editalo y volvé a intentar.';
  }

  if (msg.includes('user_blocked')) {
    return 'No podés interactuar con este usuario porque hay un bloqueo entre ustedes.';
  }

  if (msg.includes('entity_not_found')) {
    return 'Ese contenido ya no está disponible.';
  }

  if (msg.includes('invalid_target')) {
    return 'No podés hacer eso sobre tu propio contenido.';
  }

  if (msg.includes('invalid_reason')) {
    return 'Elegí un motivo para la denuncia.';
  }

  // D-55: el trigger de teams.zone (20260928240000). Se mapean acá porque la
  // zona se edita con un UPDATE directo a `teams`, no con una RPC propia.
  if (msg.includes('zone_locked')) {
    return 'Tu equipo ya cambió de zona esta temporada. Vas a poder cambiarla de nuevo cuando empiece la próxima.';
  }

  if (msg.includes('zone_unknown')) {
    return 'Esa zona no está en la lista. Elegí una de las opciones.';
  }

  // D-61: respuesta del equipo acusado a un reclamo de WO (respond_wo_claim,
  // 20260929140000).
  if (msg.includes('response_window_closed')) {
    return 'Ya venció el plazo para responder este reclamo. Lo resuelve un administrador.';
  }

  if (msg.includes('already_responded')) {
    return 'Tu equipo ya dio su versión de este reclamo.';
  }

  if (msg.includes('claim_already_resolved')) {
    return 'Este reclamo ya fue resuelto.';
  }

  return fallback;
}

/**
 * Detalle de un error de login para `app_logs`, sin perder el motivo.
 *
 * Los rechazos de Apple quedaban como `reason: "[object Object]"` (9 de 10 al
 * 27/09): `oauthError()` devuelve un objeto plano, no una instancia de `Error`,
 * y `String(error)` tiraba el mensaje. Esto saca los campos que sí sirven para
 * diagnosticar (mensaje, nombre, status y código de Supabase o del SDK nativo)
 * de cualquier forma de error. Sólo para logs: no cambia qué ve el usuario.
 */
export function describeAuthFailure(error: unknown): {
  reason: string;
  errorName?: string;
  status?: number;
  code?: string;
} {
  if (typeof error === 'string') return { reason: error };
  if (typeof error !== 'object' || error === null) return { reason: String(error) };

  const e = error as { message?: unknown; name?: unknown; status?: unknown; code?: unknown };
  return {
    reason: typeof e.message === 'string' && e.message ? e.message : JSON.stringify(error),
    ...(typeof e.name === 'string' ? { errorName: e.name } : {}),
    ...(typeof e.status === 'number' ? { status: e.status } : {}),
    ...(typeof e.code === 'string' ? { code: e.code } : {}),
  };
}
