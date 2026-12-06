import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchExtensions } from '../services/api';
import type {
  ExtensionCommand,
  ExtensionEnvironment,
  ExtensionPack,
  ExtensionToolbarGroup,
} from '../types/extensions';

export interface UseExtensionsResult {
  extensions: ExtensionPack[];
  commands: ExtensionCommand[];
  environments: ExtensionEnvironment[];
  toolbarGroups: ExtensionToolbarGroup[];
  warnings: string[];
  isLoading: boolean;
  reload: () => Promise<void>;
}

/**
 * Fusiona grupos de barra de herramientas de todos los packs por `group.group`,
 * deduplicando ítems por `item.id` y conservando el primer `groupLabel` y `display`.
 */
export function mergeToolbarGroups(
  extensions: ExtensionPack[]
): ExtensionToolbarGroup[] {
  const groupsByKey = new Map<
    string,
    { group: ExtensionToolbarGroup; seenItemIds: Set<string> }
  >();

  for (const pack of extensions) {
    for (const rawGroup of pack.toolbar ?? []) {
      if (!rawGroup.group) {
        continue;
      }

      let entry = groupsByKey.get(rawGroup.group);
      if (!entry) {
        entry = {
          group: {
            group: rawGroup.group,
            groupLabel: rawGroup.groupLabel,
            display: rawGroup.display,
            items: [],
          },
          seenItemIds: new Set<string>(),
        };
        groupsByKey.set(rawGroup.group, entry);
      }

      for (const item of rawGroup.items ?? []) {
        if (!item.id || entry.seenItemIds.has(item.id)) {
          continue;
        }
        entry.seenItemIds.add(item.id);
        entry.group.items.push(item);
      }
    }
  }

  return Array.from(groupsByKey.values(), (entry) => entry.group);
}

/**
 * Combina comandos de todos los packs conservando el primero visto por cada `trigger`.
 */
function mergeUniqueCommands(extensions: ExtensionPack[]): ExtensionCommand[] {
  const seen = new Set<string>();
  const merged: ExtensionCommand[] = [];

  for (const pack of extensions) {
    for (const cmd of pack.commands ?? []) {
      if (!cmd.trigger || seen.has(cmd.trigger)) {
        continue;
      }
      seen.add(cmd.trigger);
      merged.push(cmd);
    }
  }

  return merged;
}

/**
 * Combina entornos de todos los packs conservando el primero visto por cada `name`.
 */
function mergeUniqueEnvironments(
  extensions: ExtensionPack[]
): ExtensionEnvironment[] {
  const seen = new Set<string>();
  const merged: ExtensionEnvironment[] = [];

  for (const pack of extensions) {
    for (const env of pack.environments ?? []) {
      if (!env.name || seen.has(env.name)) {
        continue;
      }
      seen.add(env.name);
      merged.push(env);
    }
  }

  return merged;
}

/**
 * Hook que carga dinámicamente los packs de `/api/extensions` al montar y permite recargarlos.
 */
export function useExtensions(): UseExtensionsResult {
  const [extensions, setExtensions] = useState<ExtensionPack[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);

  const reload = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setIsLoading(true);

    try {
      const data = await fetchExtensions();
      if (!mountedRef.current || requestId !== requestIdRef.current) {
        return;
      }
      setExtensions(data.extensions);
      setWarnings(data.warnings);
    } catch (err: unknown) {
      if (!mountedRef.current || requestId !== requestIdRef.current) {
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar las extensiones LaTeX.';
      setWarnings([message]);
    } finally {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void reload();
    return () => {
      mountedRef.current = false;
    };
  }, [reload]);

  const commands = useMemo(
    () => mergeUniqueCommands(extensions),
    [extensions]
  );
  const environments = useMemo(
    () => mergeUniqueEnvironments(extensions),
    [extensions]
  );
  const toolbarGroups = useMemo(
    () => mergeToolbarGroups(extensions),
    [extensions]
  );

  return {
    extensions,
    commands,
    environments,
    toolbarGroups,
    warnings,
    isLoading,
    reload,
  };
}
