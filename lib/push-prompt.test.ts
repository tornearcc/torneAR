import { beforeEach, describe, expect, it, vi } from 'vitest';
// Los `vi.mock` de abajo se elevan por encima de este import.
import { dismissPushPrompt, getPushPromptState, isPushPromptDismissed } from './push-prompt';

const { storage, env, permissions } = vi.hoisted(() => ({
  storage: new Map<string, string>(),
  env: { IS_PUSH_UNSUPPORTED_ENV: false },
  permissions: vi.fn(),
}));

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(async (key: string) => storage.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => void storage.set(key, value)),
  },
}));
vi.mock('@/lib/push-environment', () => env);
vi.mock('@/lib/logger', () => ({ Logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('expo-notifications', () => ({ getPermissionsAsync: permissions }));

beforeEach(() => storage.clear());

describe('aviso para activar notificaciones (P3-52)', () => {
  it.each([
    [{ granted: true, canAskAgain: true }, 'on'],
    [{ granted: false, canAskAgain: true }, 'ask'],
    [{ granted: false, canAskAgain: false }, 'settings'],
  ])('permiso %o → %s', async (permission, expected) => {
    permissions.mockResolvedValue(permission);
    expect(await getPushPromptState()).toBe(expected);
  });

  it('si no se puede leer el permiso, no molesta', async () => {
    permissions.mockRejectedValue(new Error('sin módulo nativo'));
    expect(await getPushPromptState()).toBe('on');
  });

  it('cerrarlo vale para esa cuenta, no para otra', async () => {
    expect(await isPushPromptDismissed('p1')).toBe(false);
    await dismissPushPrompt('p1');
    expect(await isPushPromptDismissed('p1')).toBe(true);
    expect(await isPushPromptDismissed('p2')).toBe(false);
  });
});
