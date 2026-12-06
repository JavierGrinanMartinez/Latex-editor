import { describe, expect, it } from 'vitest';
import { prepareToolbarSnippet } from './snippetInsert';

describe('prepareToolbarSnippet', () => {
  it('devuelve el template sin cambios cuando no hay texto seleccionado', () => {
    const template = '\\textbf{${1:texto}}${0}';
    expect(prepareToolbarSnippet(template, '')).toBe(template);
  });

  it('envuelve la selección dentro del primer placeholder de \\textbf', () => {
    const template = '\\textbf{${1:texto}}${0}';
    expect(prepareToolbarSnippet(template, 'importante')).toBe(
      '\\textbf{importante}${0}'
    );
  });

  it('envuelve la selección únicamente en el primer campo de \\frac y preserva ${2}', () => {
    const template = '\\frac{${1:numerador}}{${2:denominador}}${0}';
    expect(prepareToolbarSnippet(template, 'x + 1')).toBe(
      '\\frac{x + 1}{${2:denominador}}${0}'
    );
  });

  it('devuelve el template intacto si no contiene ${1...} aunque exista selección', () => {
    const template = '\\alpha';
    expect(prepareToolbarSnippet(template, 'texto seleccionado')).toBe(
      '\\alpha'
    );
  });

  it('preserva llaves literales escapadas \\{ \\} y secuencias con $ en la selección', () => {
    const template = '\\textbf{${1:texto}}';
    const selection = '\\{a\\} + $$x$$ $&';
    expect(prepareToolbarSnippet(template, selection)).toBe(
      '\\textbf{\\\\{a\\\\} + $$x$$ $&}'
    );
  });
});
