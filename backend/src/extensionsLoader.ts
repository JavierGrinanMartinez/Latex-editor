import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_EXTENSIONS_DIR = path.resolve(__dirname, '..', '..', 'extensions');
const DEFAULT_EXTENSION_ORDER = 100;

export type ExtensionCommand = {
  trigger: string;
  label: string;
  snippet: string;
  detail?: string;
  category?: string;
  requiresPackage?: string;
};

export type ExtensionEnvironment = {
  name: string;
  bodyTemplate?: string;
  detail?: string;
  requiresPackage?: string;
};

export type ExtensionToolbarItem = {
  id: string;
  label: string;
  tooltip: string;
  snippet: string;
  shortcut?: string;
};

export type ExtensionToolbarGroup = {
  group: string;
  groupLabel: string;
  display?: 'inline' | 'dropdown';
  items: ExtensionToolbarItem[];
};

export type ExtensionPack = {
  id: string;
  name: string;
  description?: string;
  order: number;
  commands: ExtensionCommand[];
  environments: ExtensionEnvironment[];
  toolbar: ExtensionToolbarGroup[];
};

export type ExtensionsResponse = {
  extensions: ExtensionPack[];
  warnings: string[];
  loadedFrom: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function parseCommand(raw: unknown): ExtensionCommand | null {
  if (!isRecord(raw)) return null;
  if (!isNonEmptyString(raw.trigger) || !isNonEmptyString(raw.label) || !isNonEmptyString(raw.snippet)) {
    return null;
  }

  const command: ExtensionCommand = {
    trigger: raw.trigger,
    label: raw.label,
    snippet: raw.snippet,
  };

  const detail = optionalString(raw.detail);
  const category = optionalString(raw.category);
  const requiresPackage = optionalString(raw.requiresPackage);
  if (detail !== undefined) command.detail = detail;
  if (category !== undefined) command.category = category;
  if (requiresPackage !== undefined) command.requiresPackage = requiresPackage;

  return command;
}

function parseEnvironment(raw: unknown): ExtensionEnvironment | null {
  if (!isRecord(raw) || !isNonEmptyString(raw.name)) return null;

  const env: ExtensionEnvironment = {
    name: raw.name,
  };

  const bodyTemplate = optionalString(raw.bodyTemplate);
  const detail = optionalString(raw.detail);
  const requiresPackage = optionalString(raw.requiresPackage);
  if (bodyTemplate !== undefined) env.bodyTemplate = bodyTemplate;
  if (detail !== undefined) env.detail = detail;
  if (requiresPackage !== undefined) env.requiresPackage = requiresPackage;

  return env;
}

function parseToolbarItem(raw: unknown): ExtensionToolbarItem | null {
  if (!isRecord(raw)) return null;
  if (
    !isNonEmptyString(raw.id) ||
    !isNonEmptyString(raw.label) ||
    !isNonEmptyString(raw.tooltip) ||
    !isNonEmptyString(raw.snippet)
  ) {
    return null;
  }

  const item: ExtensionToolbarItem = {
    id: raw.id,
    label: raw.label,
    tooltip: raw.tooltip,
    snippet: raw.snippet,
  };

  const shortcut = optionalString(raw.shortcut);
  if (shortcut !== undefined) item.shortcut = shortcut;

  return item;
}

function parseToolbarGroup(raw: unknown): ExtensionToolbarGroup | null {
  if (!isRecord(raw)) return null;
  if (!isNonEmptyString(raw.group) || !isNonEmptyString(raw.groupLabel) || !Array.isArray(raw.items)) {
    return null;
  }

  const items = raw.items
    .map(parseToolbarItem)
    .filter((item): item is ExtensionToolbarItem => item !== null);

  if (items.length === 0) return null;

  const group: ExtensionToolbarGroup = {
    group: raw.group,
    groupLabel: raw.groupLabel,
    items,
  };

  if (raw.display === 'inline' || raw.display === 'dropdown') {
    group.display = raw.display;
  }

  return group;
}

function parseArrayItems<T>(raw: unknown, parser: (entry: unknown) => T | null): T[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(parser).filter((entry): entry is T => entry !== null);
}

/**
 * Resolves the extensions directory, allowing override via argument or LATEX_EXTENSIONS_DIR.
 */
export function getExtensionsDir(override?: string): string {
  if (override && override.trim().length > 0) {
    return path.resolve(override.trim());
  }
  const envDir = process.env.LATEX_EXTENSIONS_DIR;
  if (envDir && envDir.trim().length > 0) {
    return path.resolve(envDir.trim());
  }
  return DEFAULT_EXTENSIONS_DIR;
}

/**
 * Dynamically reads, validates, and sorts all JSON extension packs from the extensions directory.
 */
export async function loadExtensions(extensionsDir?: string): Promise<ExtensionsResponse> {
  const dir = getExtensionsDir(extensionsDir);
  const warnings: string[] = [];
  const extensions: ExtensionPack[] = [];

  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    warnings.push(`No se pudo leer el directorio de extensiones (${dir}): ${message}`);
    return { extensions, warnings, loadedFrom: dir };
  }

  const jsonFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  for (const fileName of jsonFiles) {
    const filePath = path.join(dir, fileName);
    let rawContent: string;
    try {
      rawContent = await fs.readFile(filePath, 'utf8');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      warnings.push(`${fileName}: no se pudo leer el archivo (${message})`);
      continue;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawContent);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      warnings.push(`${fileName}: JSON inválido (${message})`);
      continue;
    }

    if (!isRecord(parsed)) {
      warnings.push(`${fileName}: la raíz del archivo debe ser un objeto JSON`);
      continue;
    }

    if (!isNonEmptyString(parsed.id) || !isNonEmptyString(parsed.name)) {
      warnings.push(`${fileName}: los campos "id" y "name" son obligatorios`);
      continue;
    }

    const order =
      typeof parsed.order === 'number' && Number.isFinite(parsed.order)
        ? parsed.order
        : DEFAULT_EXTENSION_ORDER;

    const pack: ExtensionPack = {
      id: parsed.id.trim(),
      name: parsed.name.trim(),
      order,
      commands: parseArrayItems(parsed.commands, parseCommand),
      environments: parseArrayItems(parsed.environments, parseEnvironment),
      toolbar: parseArrayItems(parsed.toolbar, parseToolbarGroup),
    };

    const description = optionalString(parsed.description);
    if (description !== undefined) {
      pack.description = description;
    }

    extensions.push(pack);
  }

  extensions.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.id.localeCompare(b.id);
  });

  return {
    extensions,
    warnings,
    loadedFrom: dir,
  };
}
