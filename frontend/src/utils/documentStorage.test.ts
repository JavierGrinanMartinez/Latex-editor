import { describe, expect, it } from 'vitest';
import { mergeToolbarGroups } from '../hooks/useExtensions';
import type { ExtensionPack } from '../types/extensions';
import {
  clearSavedDocument,
  DEFAULT_FILENAME,
  loadSavedDocument,
  normalizeTexFilename,
  saveDocumentToStorage,
  toPdfFilename,
} from './documentStorage';

function createMockStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('documentStorage', () => {
  it('normaliza nombres de archivo .tex limpiando caracteres inválidos y vacíos', () => {
    expect(normalizeTexFilename('')).toBe(DEFAULT_FILENAME);
    expect(normalizeTexFilename('   ')).toBe(DEFAULT_FILENAME);
    expect(normalizeTexFilename('  tesis  ')).toBe('tesis.tex');
    expect(normalizeTexFilename('cap:1/intro*?.tex')).toBe(
      'cap_1_intro__.tex'
    );
    expect(normalizeTexFilename('Articulo.TEX')).toBe('Articulo.TEX');
  });

  it('convierte nombres .tex a .pdf manteniendo la normalización', () => {
    expect(toPdfFilename('informe')).toBe('informe.pdf');
    expect(toPdfFilename('articulo.tex')).toBe('articulo.pdf');
    expect(toPdfFilename('MEMORIA.TEX')).toBe('MEMORIA.pdf');
    expect(toPdfFilename('')).toBe('documento.pdf');
  });

  it('realiza round-trip de guardado, carga y borrado usando Storage', () => {
    const storage = createMockStorage();

    expect(loadSavedDocument(storage)).toEqual({
      source: null,
      filename: DEFAULT_FILENAME,
    });

    const saved = saveDocumentToStorage(
      '\\documentclass{article}',
      'apuntes',
      storage
    );
    expect(saved).toBe(true);

    expect(loadSavedDocument(storage)).toEqual({
      source: '\\documentclass{article}',
      filename: 'apuntes.tex',
    });

    clearSavedDocument(storage);
    expect(loadSavedDocument(storage)).toEqual({
      source: null,
      filename: DEFAULT_FILENAME,
    });
  });

  it('tolera errores de Storage sin lanzar excepciones', () => {
    const failingStorage: Storage = {
      length: 0,
      clear() {
        throw new Error('denied');
      },
      getItem() {
        throw new Error('denied');
      },
      key() {
        return null;
      },
      removeItem() {
        throw new Error('denied');
      },
      setItem() {
        throw new Error('quota exceeded');
      },
    };

    expect(saveDocumentToStorage('abc', 'doc.tex', failingStorage)).toBe(false);
    expect(loadSavedDocument(failingStorage)).toEqual({
      source: null,
      filename: DEFAULT_FILENAME,
    });
    expect(() => clearSavedDocument(failingStorage)).not.toThrow();
  });
});

describe('mergeToolbarGroups', () => {
  it('fusiona grupos compartidos conservando orden, primer groupLabel/display y deduplicando por item.id', () => {
    const packs: ExtensionPack[] = [
      {
        id: 'base',
        name: 'Base',
        order: 1,
        commands: [],
        environments: [],
        toolbar: [
          {
            group: 'format',
            groupLabel: 'Formato',
            display: 'inline',
            items: [
              {
                id: 'bold',
                label: 'B',
                tooltip: 'Negrita',
                snippet: '\\textbf{${1}}',
              },
              {
                id: 'italic',
                label: 'I',
                tooltip: 'Cursiva',
                snippet: '\\textit{${1}}',
              },
            ],
          },
          {
            group: 'symbols',
            groupLabel: 'Símbolos',
            display: 'dropdown',
            items: [
              {
                id: 'alpha',
                label: 'α',
                tooltip: 'Alpha',
                snippet: '\\alpha',
              },
            ],
          },
        ],
      },
      {
        id: 'extra',
        name: 'Extra',
        order: 2,
        commands: [],
        environments: [],
        toolbar: [
          {
            group: 'format',
            groupLabel: 'Formato Extendido (ignorado)',
            display: 'dropdown',
            items: [
              {
                id: 'bold',
                label: 'B2',
                tooltip: 'Duplicado',
                snippet: '\\mathbf{${1}}',
              },
              {
                id: 'underline',
                label: 'U',
                tooltip: 'Subrayado',
                snippet: '\\underline{${1}}',
              },
            ],
          },
          {
            group: 'symbols',
            groupLabel: 'Más símbolos',
            display: 'inline',
            items: [
              {
                id: 'beta',
                label: 'β',
                tooltip: 'Beta',
                snippet: '\\beta',
              },
            ],
          },
        ],
      },
    ];

    const merged = mergeToolbarGroups(packs);

    expect(merged).toHaveLength(2);
    expect(merged[0]).toEqual({
      group: 'format',
      groupLabel: 'Formato',
      display: 'inline',
      items: [
        {
          id: 'bold',
          label: 'B',
          tooltip: 'Negrita',
          snippet: '\\textbf{${1}}',
        },
        {
          id: 'italic',
          label: 'I',
          tooltip: 'Cursiva',
          snippet: '\\textit{${1}}',
        },
        {
          id: 'underline',
          label: 'U',
          tooltip: 'Subrayado',
          snippet: '\\underline{${1}}',
        },
      ],
    });
    expect(merged[1]).toEqual({
      group: 'symbols',
      groupLabel: 'Símbolos',
      display: 'dropdown',
      items: [
        {
          id: 'alpha',
          label: 'α',
          tooltip: 'Alpha',
          snippet: '\\alpha',
        },
        {
          id: 'beta',
          label: 'β',
          tooltip: 'Beta',
          snippet: '\\beta',
        },
      ],
    });
  });
});
