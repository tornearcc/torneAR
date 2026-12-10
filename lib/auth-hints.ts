/**
 * Ayudas del formulario de login y registro (10/12/2026).
 *
 * Del 03/12 al 10/12 hubo 292 logins rechazados por «datos incorrectos» y 80
 * registros rechazados por contraseña fácil (app_logs). Supabase no dice si el
 * correo existía, así que se ataca lo que se puede ver desde el cliente: el
 * dominio del correo mal escrito y las contraseñas que la protección de
 * contraseñas filtradas va a rechazar seguro.
 */

const KNOWN_DOMAINS = [
  'gmail.com',
  'hotmail.com',
  'hotmail.com.ar',
  'outlook.com',
  'outlook.com.ar',
  'live.com',
  'live.com.ar',
  'yahoo.com',
  'yahoo.com.ar',
  'icloud.com',
];

/** Errores que la distancia no resuelve bien porque cambian el largo. */
const DIRECT_FIXES: Record<string, string> = {
  'gmail.com.ar': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail': 'gmail.com',
  'hotmail': 'hotmail.com',
  'outlook': 'outlook.com',
  'icloud.com.ar': 'icloud.com',
};

function distance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return dp[a.length][b.length];
}

/**
 * Si el dominio del correo parece un error de tipeo de uno conocido, devuelve
 * el correo corregido («juan@gmial.com» → «juan@gmail.com»). Si no, `null`.
 */
export function suggestEmailFix(email: string): string | null {
  const value = email.trim().toLowerCase();
  const at = value.lastIndexOf('@');
  if (at <= 0 || at === value.length - 1) return null;

  const user = value.slice(0, at);
  const domain = value.slice(at + 1);
  if (KNOWN_DOMAINS.includes(domain)) return null;

  const direct = DIRECT_FIXES[domain];
  if (direct) return `${user}@${direct}`;

  let best: string | null = null;
  let bestDistance = Infinity;
  for (const known of KNOWN_DOMAINS) {
    const d = distance(domain, known);
    if (d < bestDistance) {
      best = known;
      bestDistance = d;
    }
  }
  return best && bestDistance <= 2 ? `${user}@${best}` : null;
}

/** Dominio del correo, para medir en los logs sin guardar el correo entero. */
export function emailDomain(email: string): string | null {
  const value = email.trim().toLowerCase();
  const at = value.lastIndexOf('@');
  return at > 0 && at < value.length - 1 ? value.slice(at + 1) : null;
}

const COMMON_PASSWORDS = new Set([
  'password', 'password1', 'contraseña', 'contrasena', 'qwertyui', 'qwerty123', 'asdfghjk',
  'abcdefgh', 'abcd1234', 'abc12345', 'iloveyou', 'futbol123', 'futbol10', 'boca1234',
  'river1234', 'messi123', 'messi10', 'argentina', 'tornear1', 'tornear123',
]);

/**
 * `true` si la contraseña es de las que Supabase rechaza por fácil: sólo
 * números, un mismo carácter repetido, secuencias o de la lista de comunes.
 * Es una aproximación: el server puede rechazar otras, pero estas son seguras.
 */
export function isWeakPassword(password: string): boolean {
  const value = password.toLowerCase();
  if (!value) return false;
  if (COMMON_PASSWORDS.has(value)) return true;
  if (/^(.)\1+$/.test(value)) return true;
  if (/^\d+$/.test(value) && value.length < 12) return true;
  if ('abcdefghijklmnopqrstuvwxyz'.includes(value) || 'qwertyuiopasdfghjklzxcvbnm'.includes(value)) return true;
  return false;
}
