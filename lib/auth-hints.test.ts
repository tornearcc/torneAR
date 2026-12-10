import { describe, expect, it } from 'vitest';
import { emailDomain, isWeakPassword, suggestEmailFix } from './auth-hints';

describe('suggestEmailFix', () => {
  it('corrige dominios mal escritos', () => {
    expect(suggestEmailFix('juan@gmial.com')).toBe('juan@gmail.com');
    expect(suggestEmailFix('juan@gmail.con')).toBe('juan@gmail.com');
    expect(suggestEmailFix('juan@hotmal.com')).toBe('juan@hotmail.com');
    expect(suggestEmailFix(' Juan@GMAIL.COM.AR ')).toBe('juan@gmail.com');
  });

  it('no toca dominios conocidos ni desconocidos lejanos', () => {
    expect(suggestEmailFix('juan@gmail.com')).toBeNull();
    expect(suggestEmailFix('juan@empresa.com.ar')).toBeNull();
    expect(suggestEmailFix('juan')).toBeNull();
    expect(suggestEmailFix('juan@')).toBeNull();
  });
});

describe('emailDomain', () => {
  it('devuelve sólo el dominio', () => {
    expect(emailDomain('Juan@Gmail.com')).toBe('gmail.com');
    expect(emailDomain('sin-arroba')).toBeNull();
  });
});

describe('isWeakPassword', () => {
  it('marca las que el server rechaza seguro', () => {
    expect(isWeakPassword('12345678')).toBe(true);
    expect(isWeakPassword('11111111')).toBe(true);
    expect(isWeakPassword('aaaaaaaa')).toBe(true);
    expect(isWeakPassword('abcdefgh')).toBe(true);
    expect(isWeakPassword('Boca1234')).toBe(true);
    expect(isWeakPassword('20051998')).toBe(true);
  });

  it('deja pasar las razonables', () => {
    expect(isWeakPassword('pibes de boedo 7')).toBe(false);
    expect(isWeakPassword('Tralala91x')).toBe(false);
    expect(isWeakPassword('')).toBe(false);
  });
});
