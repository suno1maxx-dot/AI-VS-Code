import { FrameworkId, ResourceGenerationOptions } from '../../../core/fivemTypes';

/**
 * Framework-aware file templates for the resource generator. Each
 * template produces a complete, runnable skeleton the AI can then
 * flesh out for the specific feature.
 */

export interface GeneratedFile {
  relPath: string;
  content: string;
}

function frameworkBootstrap(fw: FrameworkId): { shared: string; getPlayerServer: string } {
  switch (fw) {
    case 'esx':
      return {
        shared: `ESX = exports['es_extended']:getSharedObject()`,
        getPlayerServer: `local xPlayer = ESX.GetPlayerFromId(source)
    if not xPlayer then return end`,
      };
    case 'qbcore':
      return {
        shared: `local QBCore = exports['qb-core']:GetCoreObject()`,
        getPlayerServer: `local Player = QBCore.Functions.GetPlayer(source)
    if not Player then return end`,
      };
    case 'qbox':
      return {
        shared: `-- Qbox: use exports.qbx_core directly, no core object needed`,
        getPlayerServer: `local player = exports.qbx_core:GetPlayer(source)
    if not player then return end`,
      };
    default:
      return {
        shared: `-- Custom framework bootstrap: adapt to your core resource`,
        getPlayerServer: `local src = source
    -- TODO(framework): resolve your player object from src`,
      };
  }
}

export function buildManifest(opts: ResourceGenerationOptions): string {
  const lines = [
    `fx_version 'cerulean'`,
    `game 'gta5'`,
    `lua54 'yes'`,
    ``,
    `name '${opts.name}'`,
    `description '${opts.description.replace(/'/g, "\\'")}'`,
    `author 'FiveM Architect AI'`,
    `version '1.0.0'`,
    ``,
    `shared_scripts {`,
    `    '@ox_lib/init.lua',`,
    `    'config/config.lua',`,
    `    'shared/*.lua',`,
    `}`,
    ``,
    `client_scripts {`,
    `    'client/*.lua',`,
    `}`,
    ``,
    `server_scripts {`,
    `    '@oxmysql/lib/MySQL.lua',`,
    `    'server/*.lua',`,
    `}`,
  ];
  if (opts.withNui) {
    lines.push(
      ``,
      `ui_page 'web/index.html'`,
      ``,
      `files {`,
      `    'web/index.html',`,
      `    'web/style.css',`,
      `    'web/app.js',`,
      `    'locales/*.json',`,
      `}`,
    );
  } else if (opts.withLocales) {
    lines.push(``, `files {`, `    'locales/*.json',`, `}`);
  }
  return lines.join('\n') + '\n';
}

export function buildFiles(opts: ResourceGenerationOptions): GeneratedFile[] {
  const fw = frameworkBootstrap(opts.framework);
  const ev = (scope: string) => `${opts.name}:${scope}`;
  const files: GeneratedFile[] = [];

  files.push({ relPath: 'fxmanifest.lua', content: buildManifest(opts) });

  files.push({
    relPath: 'config/config.lua',
    content: `Config = {}

Config.Debug = false
Config.Locale = 'fr'

-- ${opts.description}
Config.Interaction = {
    distance = 2.0,
    key = 38, -- E
}
`,
  });

  files.push({
    relPath: 'shared/main.lua',
    content: `${fw.shared}
`,
  });

  files.push({
    relPath: 'client/main.lua',
    content: `local isBusy = false

--- Open the ${opts.kind} interaction. Server stays authoritative:
--- the client only *requests*, the server validates and decides.
local function requestOpen()
    if isBusy then return end
    isBusy = true
    TriggerServerEvent('${ev('server:requestOpen')}')
end

RegisterNetEvent('${ev('client:opened')}', function(payload)
    isBusy = false
${opts.withNui ? `    SetNuiFocus(true, true)
    SendNUIMessage({ action = 'open', data = payload })` : `    lib.notify({ title = '${opts.name}', description = 'Ouvert', type = 'success' })`}
end)

RegisterNetEvent('${ev('client:denied')}', function(reason)
    isBusy = false
    lib.notify({ title = '${opts.name}', description = reason, type = 'error' })
end)
${opts.withNui ? `
RegisterNUICallback('close', function(_, cb)
    SetNuiFocus(false, false)
    cb({ ok = true })
end)
` : ''}
CreateThread(function()
    while true do
        local sleep = 1000
        -- Adaptive wait: only tighten the loop near the interaction point.
        -- Replace with your zone/target logic (ox_target recommended).
        Wait(sleep)
    end
end)

exports('IsBusy', function()
    return isBusy
end)
`,
  });

  files.push({
    relPath: 'server/main.lua',
    content: `${fw.shared}

local RATE_LIMIT_MS = 1000
local lastRequest = {}

--- Basic per-player rate limiting for net events.
local function isRateLimited(src)
    local now = os.clock() * 1000
    if lastRequest[src] and (now - lastRequest[src]) < RATE_LIMIT_MS then
        return true
    end
    lastRequest[src] = now
    return false
end

RegisterNetEvent('${ev('server:requestOpen')}', function()
    local src = source
    if isRateLimited(src) then return end
    ${fw.getPlayerServer}

    -- Server-side validation belongs here (job, distance, state…).
    -- Never trust anything sent by the client.
    TriggerClientEvent('${ev('client:opened')}', src, {
        label = '${opts.name}',
    })
end)

AddEventHandler('playerDropped', function()
    lastRequest[source] = nil
end)
${opts.withSql ? `
--- Example parameterised query — never concatenate user input into SQL.
local function fetchEntries(identifier)
    return MySQL.query.await('SELECT * FROM ${opts.name.replace(/-/g, '_')} WHERE identifier = ?', { identifier })
end
` : ''}`,
  });

  if (opts.withNui) {
    files.push({
      relPath: 'web/index.html',
      content: `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>${opts.name}</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <div id="app" class="hidden">
    <main class="panel glass">
      <header>
        <h1>${opts.name}</h1>
        <button id="close" aria-label="Fermer">✕</button>
      </header>
      <section id="content"></section>
    </main>
  </div>
  <script src="app.js"></script>
</body>
</html>
`,
    });
    files.push({
      relPath: 'web/style.css',
      content: `:root {
  --bg: rgba(10, 12, 20, 0.82);
  --accent: #22d3ee;
  --text: #e8ecf4;
}
* { margin: 0; padding: 0; box-sizing: border-box; }
body { font-family: 'Inter', sans-serif; color: var(--text); }
.hidden { display: none; }
#app { position: fixed; inset: 0; display: grid; place-items: center; }
.glass {
  background: var(--bg);
  backdrop-filter: blur(14px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.45);
}
.panel { width: 520px; min-height: 320px; padding: 24px; }
.panel header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.panel h1 { font-size: 18px; letter-spacing: 0.04em; text-transform: uppercase; color: var(--accent); }
#close { background: none; border: none; color: var(--text); cursor: pointer; font-size: 16px; }
`,
    });
    files.push({
      relPath: 'web/app.js',
      content: `const app = document.getElementById('app');

window.addEventListener('message', ({ data }) => {
  if (data.action === 'open') {
    app.classList.remove('hidden');
    document.getElementById('content').textContent = data.data?.label ?? '';
  }
});

function close() {
  app.classList.add('hidden');
  fetch(\`https://\${GetParentResourceName()}/close\`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
}

document.getElementById('close').addEventListener('click', close);
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') close();
});
`,
    });
  }

  if (opts.withSql) {
    const table = opts.name.replace(/-/g, '_');
    files.push({
      relPath: `sql/${table}.sql`,
      content: `CREATE TABLE IF NOT EXISTS \`${table}\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`identifier\` VARCHAR(64) NOT NULL,
  \`data\` LONGTEXT NOT NULL DEFAULT '{}',
  \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_identifier\` (\`identifier\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
`,
    });
  }

  if (opts.withLocales) {
    files.push({
      relPath: 'locales/fr.json',
      content: `{
  "opened": "Ouvert",
  "denied": "Action refusée",
  "not_allowed": "Vous n'avez pas la permission"
}
`,
    });
    files.push({
      relPath: 'locales/en.json',
      content: `{
  "opened": "Opened",
  "denied": "Action denied",
  "not_allowed": "You don't have permission"
}
`,
    });
  }

  files.push({
    relPath: 'README.md',
    content: `# ${opts.name}

${opts.description}

Généré par **FiveM Architect AI** — type: \`${opts.kind}\`, framework: \`${opts.framework}\`.

## Installation

1. Placer la ressource dans \`resources/\`.
2. ${opts.withSql ? `Importer \`sql/${opts.name.replace(/-/g, '_')}.sql\` dans la base de données.\n3. ` : ''}Ajouter \`ensure ${opts.name}\` dans \`server.cfg\` (après ox_lib${opts.withSql ? ' et oxmysql' : ''}).

## Dépendances

- ox_lib${opts.withSql ? '\n- oxmysql' : ''}

## Architecture

- \`client/\` — interaction, NUI, rendu.
- \`server/\` — logique autoritaire, validation, persistance.
- \`shared/\` — bootstrap framework.
- \`config/\` — configuration.
`,
  });

  return files;
}
