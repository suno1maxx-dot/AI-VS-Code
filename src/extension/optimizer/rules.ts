import { FindingSeverity } from '../../core/fivemTypes';

export interface PerformanceRule {
  id: string;
  severity: FindingSeverity;
  title: string;
  category: string;
  side?: 'client' | 'server';
  pattern: RegExp;
  detail: string;
  suggestion: string;
}

/**
 * Static performance rules tuned for FiveM resmon behaviour: thread
 * waits, per-frame natives, event spam, SQL in hot paths, NUI churn.
 */
export const PERFORMANCE_RULES: PerformanceRule[] = [
  {
    id: 'PERF001',
    severity: 'high',
    title: 'Tight loop with Wait(0)',
    category: 'threads',
    pattern: /while\s+true\s+do[\s\S]{0,200}?Wait\s*\(\s*0\s*\)/,
    detail: 'A permanent while-true loop running every frame keeps the resource hot in resmon even when idle.',
    suggestion: 'Use an adaptive sleep (long Wait when far/inactive), or replace polling with events, statebags or ox_lib points/zones.',
  },
  {
    id: 'PERF002',
    severity: 'medium',
    title: 'Blocking Citizen.Wait inside event handler',
    category: 'threads',
    pattern: /AddEventHandler[\s\S]{0,150}?Wait\s*\(\s*\d{4,}\s*\)/,
    detail: 'Long waits inside event handlers hold the handler coroutine and hide logic errors.',
    suggestion: 'Use SetTimeout or a dedicated thread for delayed work.',
  },
  {
    id: 'PERF003',
    severity: 'high',
    title: 'GetPlayers()/for-loop network event fan-out',
    category: 'network',
    side: 'server',
    pattern: /for[\s\S]{0,80}?GetPlayers\s*\(\s*\)[\s\S]{0,150}?TriggerClientEvent/,
    detail: 'Triggering a client event per player in a loop duplicates payloads; large payloads amplify this.',
    suggestion: 'Use TriggerClientEvent(name, -1, …) for broadcasts, or statebags for replicated state.',
  },
  {
    id: 'PERF004',
    severity: 'medium',
    title: 'SQL query inside a loop',
    category: 'sql',
    side: 'server',
    pattern: /(for|while)[\s\S]{0,200}?(MySQL\.(query|scalar|single|insert|update)|exports\.oxmysql)/,
    detail: 'Per-iteration queries multiply round-trips to the database.',
    suggestion: 'Batch with a single query (IN clause, multi-row insert) or MySQL.transaction.',
  },
  {
    id: 'PERF005',
    severity: 'medium',
    title: 'SendNUIMessage in a per-frame loop',
    category: 'nui',
    side: 'client',
    pattern: /while\s+true\s+do[\s\S]{0,250}?SendNUIMessage/,
    detail: 'Flooding the NUI bridge every frame burns CPU on serialization and DOM updates.',
    suggestion: 'Send NUI updates only on change, or throttle to 100-250ms.',
  },
  {
    id: 'PERF006',
    severity: 'medium',
    title: 'Per-frame native scans (GetGamePool / enumeration)',
    category: 'natives',
    side: 'client',
    pattern: /while\s+true\s+do[\s\S]{0,250}?GetGamePool\s*\(/,
    detail: 'Enumerating entity pools every frame is one of the most expensive client patterns.',
    suggestion: 'Cache pool scans on a 1000ms+ interval, or use ox_lib zones / entity events.',
  },
  {
    id: 'PERF007',
    severity: 'low',
    title: 'PlayerPedId() called repeatedly in loop body',
    category: 'natives',
    side: 'client',
    pattern: /while\s+true\s+do[\s\S]{0,300}?PlayerPedId\s*\(\s*\)[\s\S]{0,200}?PlayerPedId\s*\(\s*\)/,
    detail: 'PlayerPedId() has native-call overhead; calling it multiple times per frame adds up.',
    suggestion: 'Cache `local ped = PlayerPedId()` outside the loop and refresh on a slow timer.',
  },
  {
    id: 'PERF008',
    severity: 'medium',
    title: 'Event registered inside a loop or handler',
    category: 'events',
    pattern: /(while|for|AddEventHandler)[\s\S]{0,200}?RegisterNetEvent\s*\(/,
    detail: 'Re-registering events stacks duplicate handlers that all fire on each trigger.',
    suggestion: 'Register events once at file scope.',
  },
];
