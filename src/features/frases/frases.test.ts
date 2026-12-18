import { describe, expect, it } from 'vitest';
import { FRASES, sortearIndice } from './frases';

describe('sortearIndice', () => {
  it('nunca repete a última frase', () => {
    for (let ultimo = 0; ultimo < FRASES.length; ultimo++) {
      for (const a of [0, 0.25, 0.5, 0.999999]) {
        const i = sortearIndice(ultimo, a);
        expect(i).not.toBe(ultimo);
        expect(i).toBeGreaterThanOrEqual(0);
        expect(i).toBeLessThan(FRASES.length);
      }
    }
  });

  it('aceita qualquer frase quando não há última válida', () => {
    expect(sortearIndice(null, 0)).toBe(0);
    expect(sortearIndice(999, 0.999999)).toBe(FRASES.length - 1);
  });

  it('todas as frases têm texto e autor', () => {
    for (const f of FRASES) {
      expect(f.texto.length).toBeGreaterThan(5);
      expect(f.autor.length).toBeGreaterThan(2);
    }
  });
});
