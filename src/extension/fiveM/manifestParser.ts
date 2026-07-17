import { FxManifest } from '../../core/fivemTypes';

/**
 * Lightweight fxmanifest.lua / __resource.lua parser. It does not
 * evaluate Lua — it extracts the declarative directives with regexes,
 * which covers the overwhelming majority of real-world manifests.
 */

function emptyManifest(): FxManifest {
  return {
    clientScripts: [],
    serverScripts: [],
    sharedScripts: [],
    dependencies: [],
    provides: [],
    files: [],
    exports: [],
    serverExports: [],
  };
}

/** Extract every quoted string from a Lua value (single item or table). */
function extractStrings(luaValue: string): string[] {
  const out: string[] = [];
  const re = /['"]([^'"]+)['"]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(luaValue)) !== null) out.push(m[1]);
  return out;
}

/**
 * Capture `directive 'value'` and `directive { ... }` forms, including
 * multi-line tables.
 */
function captureDirective(source: string, directive: string): string[] {
  const out: string[] = [];
  const re = new RegExp(`^\\s*${directive}\\s*(\\{[\\s\\S]*?\\}|\\(?['"][^'"]*['"]\\)?)`, 'gm');
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) out.push(...extractStrings(m[1]));
  return out;
}

export function parseManifest(source: string): FxManifest {
  const manifest = emptyManifest();
  const stripped = source.replace(/--\[\[[\s\S]*?\]\]/g, '').replace(/--[^\n]*/g, '');

  manifest.fxVersion = captureDirective(stripped, 'fx_version')[0];
  manifest.game = captureDirective(stripped, 'games?')[0];
  manifest.author = captureDirective(stripped, 'author')[0];
  manifest.description = captureDirective(stripped, 'description')[0];
  manifest.version = captureDirective(stripped, 'version')[0];
  manifest.uiPage = captureDirective(stripped, 'ui_page')[0];

  manifest.clientScripts = [
    ...captureDirective(stripped, 'client_scripts?'),
  ];
  manifest.serverScripts = [
    ...captureDirective(stripped, 'server_scripts?'),
  ];
  manifest.sharedScripts = [
    ...captureDirective(stripped, 'shared_scripts?'),
  ];
  manifest.dependencies = [
    ...captureDirective(stripped, 'dependency'),
    ...captureDirective(stripped, 'dependencies'),
  ];
  manifest.provides = captureDirective(stripped, 'provides?');
  manifest.files = captureDirective(stripped, 'files?');
  manifest.exports = captureDirective(stripped, 'exports?');
  manifest.serverExports = captureDirective(stripped, 'server_exports?');
  manifest.lua54 = /^\s*lua54\s+['"]yes['"]/m.test(stripped);

  return manifest;
}
