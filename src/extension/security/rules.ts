import { FindingSeverity } from '../../core/fivemTypes';

export interface SecurityRule {
  id: string;
  severity: FindingSeverity;
  title: string;
  category: string;
  /** Applies to files on this side only (undefined = all). */
  side?: 'client' | 'server';
  pattern: RegExp;
  detail: string;
  suggestion: string;
}

/**
 * Static detection rules for the FiveM Security Auditor. These flag
 * insecure patterns commonly abused by cheaters on RP servers so the
 * developer can harden them.
 */
export const SECURITY_RULES: SecurityRule[] = [
  {
    id: 'SEC001',
    severity: 'critical',
    title: 'SQL built by string concatenation',
    category: 'sql-injection',
    pattern: /(SELECT|INSERT|UPDATE|DELETE)[^\n]*['"]\s*\.\.\s*/i,
    detail: 'A SQL query is assembled by concatenating values into the string, allowing SQL injection.',
    suggestion: "Use parameterised queries: MySQL.query('SELECT … WHERE id = ?', { id }).",
  },
  {
    id: 'SEC002',
    severity: 'critical',
    title: 'Dynamic code execution (load/assert on remote data)',
    category: 'backdoor',
    pattern: /\b(load|loadstring|assert\s*\(\s*load)\s*\(/,
    detail: 'load()/loadstring() executes arbitrary code and is the standard building block of backdoors.',
    suggestion: 'Remove dynamic code execution. If found in a paid resource, treat it as a potential backdoor.',
  },
  {
    id: 'SEC003',
    severity: 'critical',
    title: 'PerformHttpRequest feeding executable code',
    category: 'backdoor',
    pattern: /PerformHttpRequest[\s\S]{0,200}?(load|loadstring|RunString)/,
    detail: 'Remote content is downloaded and executed — classic remote-controlled backdoor.',
    suggestion: 'Delete this code path and audit the resource origin.',
  },
  {
    id: 'SEC004',
    severity: 'high',
    title: 'Money/item event without server validation',
    category: 'event-abuse',
    side: 'server',
    pattern: /RegisterNetEvent\s*\(?\s*['"][^'"]*(givemoney|addmoney|giveitem|additem|reward)[^'"]*['"]/i,
    detail: 'A net event that grants money or items can be triggered directly by cheat menus.',
    suggestion: 'Never grant value from a raw net event. Derive amounts server-side and verify the player state (job, distance, cooldown).',
  },
  {
    id: 'SEC005',
    severity: 'high',
    title: 'TriggerClientEvent(-1) broadcasting sensitive data',
    category: 'data-exposure',
    side: 'server',
    pattern: /TriggerClientEvent\s*\(\s*['"][^'"]+['"]\s*,\s*-1[\s\S]{0,120}?(identifier|license|steam|password|coords)/i,
    detail: 'Sensitive player data is broadcast to every client.',
    suggestion: 'Send only the minimum data to the specific client that needs it.',
  },
  {
    id: 'SEC006',
    severity: 'high',
    title: 'Net event trusting client-provided amount',
    category: 'event-abuse',
    side: 'server',
    pattern: /RegisterNetEvent[\s\S]{0,300}?function\s*\(([^)]*amount[^)]*)\)[\s\S]{0,200}?(addMoney|AddMoney|addAccountMoney|AddItem|addItem)/,
    detail: 'The handler passes a client-supplied amount straight into an economy function.',
    suggestion: 'Clamp and validate the amount server-side, or better, compute it from server state.',
  },
  {
    id: 'SEC007',
    severity: 'medium',
    title: 'ExecuteCommand called with player input',
    category: 'code-injection',
    pattern: /ExecuteCommand\s*\([^)]*\.\./,
    detail: 'Building console commands from concatenated input enables command injection.',
    suggestion: 'Avoid ExecuteCommand with dynamic input; call the underlying API directly.',
  },
  {
    id: 'SEC008',
    severity: 'medium',
    title: 'Weapon/ammo given from client code',
    category: 'client-authority',
    side: 'client',
    pattern: /\b(GiveWeaponToPed|AddAmmoToPed)\s*\(/,
    detail: 'Client-side weapon grants desync with the server and are easily abused.',
    suggestion: 'Gate weapon grants behind a validated server event.',
  },
  {
    id: 'SEC009',
    severity: 'medium',
    title: 'Event handler missing source capture',
    category: 'event-abuse',
    side: 'server',
    pattern: /RegisterNetEvent\s*\(?\s*['"][^'"]+['"]\)?\s*\n?\s*AddEventHandler|RegisterNetEvent[\s\S]{0,80}function\s*\(\)\s*\n[\s\S]{0,80}?TriggerClientEvent\s*\(\s*['"][^'"]+['"]\s*,\s*source/,
    detail: 'Using `source` deep inside async code without capturing `local src = source` first can target the wrong player.',
    suggestion: 'Capture `local src = source` on the first line of the handler.',
  },
  {
    id: 'SEC010',
    severity: 'high',
    title: 'Hardcoded credentials',
    category: 'secrets',
    pattern: /(password|passwd|api[_-]?key|secret|token)\s*=\s*['"][A-Za-z0-9+/=_-]{12,}['"]/i,
    detail: 'A credential appears to be hardcoded in the source.',
    suggestion: 'Move secrets to server convars or environment variables; never commit them.',
  },
  {
    id: 'SEC011',
    severity: 'info',
    title: 'Webhook URL in code',
    category: 'secrets',
    pattern: /discord(app)?\.com\/api\/webhooks\//,
    detail: 'Discord webhook URLs in code leak with the resource and can be spammed.',
    suggestion: 'Load webhook URLs from a server convar and keep them out of version control.',
  },
];
