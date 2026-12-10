import { describe, it, expect, vi, beforeEach } from 'vitest';

const { clipboardMock, linkingMock, loggerMock } = vi.hoisted(() => ({
  clipboardMock: { setStringAsync: vi.fn() },
  linkingMock: { openURL: vi.fn() },
  loggerMock: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock('expo-clipboard', () => clipboardMock);
vi.mock('react-native', () => ({ Linking: linkingMock }));
vi.mock('@/lib/logger', () => ({ Logger: loggerMock }));

import {
  buildPlaceRequestMessage,
  buildPlaceRequestRoute,
  openPlaceRequest,
  PLACE_REQUEST_MODAL_CLOSE_DELAY_MS,
  requestMissingPlace,
  TORNEAR_INSTAGRAM_DM_URL,
} from './place-request';

beforeEach(() => {
  vi.clearAllMocks();
  clipboardMock.setStringAsync.mockResolvedValue(true);
  linkingMock.openURL.mockResolvedValue(true);
});

describe('buildPlaceRequestMessage', () => {
  it('zona con lo que buscó', () => {
    expect(buildPlaceRequestMessage({ kind: 'zona', query: '  Villa Gesell ' }))
      .toBe('¡Hola! Mi ciudad, Villa Gesell, no está en TorneAR. ¿La pueden sumar? Somos de la provincia de: ');
  });

  it('zona sin búsqueda', () => {
    expect(buildPlaceRequestMessage({ kind: 'zona' })).toMatch(/La ciudad es: $/);
  });

  it('cancha con zona', () => {
    expect(buildPlaceRequestMessage({ kind: 'cancha', zone: 'Tandil' }))
      .toBe('¡Hola! Falta una cancha de Tandil en TorneAR. Se llama: ');
  });
});

describe('requestMissingPlace', () => {
  it('registra el pedido, copia el mensaje y abre el chat', async () => {
    const copied = await requestMissingPlace({ kind: 'zona', query: 'Villa Gesell', surface: 'zone_select' });

    expect(copied).toBe(true);
    expect(loggerMock.info).toHaveBeenCalledWith('Pedido de zona o cancha', {
      event: 'place_request', kind: 'zona', query: 'Villa Gesell', zone: null, surface: 'zone_select',
    });
    expect(clipboardMock.setStringAsync).toHaveBeenCalledWith(expect.stringContaining('Villa Gesell'));
    expect(linkingMock.openURL).toHaveBeenCalledWith(TORNEAR_INSTAGRAM_DM_URL);
  });

  it('si no abre el chat, cae al perfil; si no copia, lo avisa con false', async () => {
    clipboardMock.setStringAsync.mockRejectedValueOnce(new Error('sin portapapeles'));
    linkingMock.openURL.mockRejectedValueOnce(new Error('no ig.me')).mockResolvedValueOnce(true);

    const copied = await requestMissingPlace({ kind: 'cancha', zone: 'Tandil', surface: 'proposal' });

    expect(copied).toBe(false);
    expect(linkingMock.openURL).toHaveBeenLastCalledWith('https://www.instagram.com/tornear.app');
  });
});

describe('buildPlaceRequestRoute', () => {
  it('lleva tipo, zona, búsqueda y origen', () => {
    expect(
      buildPlaceRequestRoute({ kind: 'cancha', zone: ' Palermo ', query: 'El Predio', surface: 'proposal' }),
    ).toEqual({
      pathname: '/(modals)/place-request',
      params: { kind: 'cancha', zone: 'Palermo', query: 'El Predio', surface: 'proposal' },
    });
  });

  it('omite zona y búsqueda vacías', () => {
    expect(buildPlaceRequestRoute({ kind: 'zona', zone: null, query: '  ', surface: 'zone_select' })).toEqual({
      pathname: '/(modals)/place-request',
      params: { kind: 'zona', surface: 'zone_select' },
    });
  });
});

describe('openPlaceRequest', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('con el perfil completo registra y abre el formulario', async () => {
    const push = vi.fn();
    const result = await openPlaceRequest({
      input: { kind: 'cancha', zone: 'Tandil', surface: 'market_create' },
      profileComplete: true,
      push,
    });

    expect(result).toBe('form');
    expect(loggerMock.info).toHaveBeenCalledWith('Pedido de zona o cancha', expect.objectContaining({
      event: 'place_request', kind: 'cancha', zone: 'Tandil', surface: 'market_create', channel: 'form',
    }));
    expect(push).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/(modals)/place-request' }));
    expect(linkingMock.openURL).not.toHaveBeenCalled();
  });

  it('desde un modal: primero lo cierra y navega después de la animación', async () => {
    const push = vi.fn();
    const close = vi.fn();
    await openPlaceRequest({
      input: { kind: 'zona', query: 'Recreo', surface: 'proposal' },
      profileComplete: true,
      push,
      onBeforeNavigate: close,
    });

    expect(close).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
    vi.advanceTimersByTime(PLACE_REQUEST_MODAL_CLOSE_DELAY_MS);
    expect(push).toHaveBeenCalledTimes(1);
  });

  it('en el registro (perfil incompleto) sigue por Instagram', async () => {
    const push = vi.fn();
    const result = await openPlaceRequest({
      input: { kind: 'zona', query: 'Recreo', surface: 'zone_select' },
      profileComplete: false,
      push,
    });

    expect(result).toBe('instagram_copied');
    expect(push).not.toHaveBeenCalled();
    expect(linkingMock.openURL).toHaveBeenCalledWith(TORNEAR_INSTAGRAM_DM_URL);
  });
});
