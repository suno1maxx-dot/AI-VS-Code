export const EXTENSION_ID = 'fivem-architect-ai';
export const CONFIG_NAMESPACE = 'fivemArchitect';
export const STUDIO_PANEL_VIEW_TYPE = 'fivemArchitect.studio';
export const SIDEBAR_VIEW_ID = 'fivemArchitect.sidebar';
export const PROJECT_MAP_VIEW_ID = 'fivemArchitect.projectMap';

/** Secret Storage key prefix for provider API keys. */
export const SECRET_KEY_PREFIX = 'fivemArchitect.apiKey.';

/** Well-known FiveM ecosystem dependencies the scanner recognises. */
export const KNOWN_DEPENDENCIES = [
  'ox_lib',
  'ox_inventory',
  'ox_target',
  'oxmysql',
  'pma-voice',
  'es_extended',
  'qb-core',
  'qbx_core',
  'mysql-async',
  'ghmattimysql',
] as const;
