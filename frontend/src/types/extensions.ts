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
