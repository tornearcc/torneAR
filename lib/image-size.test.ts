import { describe, expect, it } from 'vitest';

import { fitWithin } from './image-size';

describe('fitWithin', () => {
  it('achica una foto cuadrada grande a 512 x 512', () => {
    expect(fitWithin(3000, 3000, 512)).toEqual({ width: 512, height: 512 });
  });

  it('respeta la proporción y redondea el lado corto', () => {
    expect(fitWithin(4032, 3024, 512)).toEqual({ width: 512, height: 384 });
    expect(fitWithin(1000, 3000, 512)).toEqual({ width: 171, height: 512 });
  });

  it('no agranda una foto que ya entra', () => {
    expect(fitWithin(400, 300, 512)).toBeNull();
    expect(fitWithin(512, 512, 512)).toBeNull();
  });

  it('no achica si no conoce el tamaño', () => {
    expect(fitWithin(0, 0, 512)).toBeNull();
    expect(fitWithin(Number.NaN, 800, 512)).toBeNull();
  });
});
