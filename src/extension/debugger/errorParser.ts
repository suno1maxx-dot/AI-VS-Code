import { ParsedServerError } from '../../core/fivemTypes';

/**
 * Parses FXServer console output lines into structured errors the
 * debugger can explain and fix.
 */

interface Matcher {
  kind: ParsedServerError['kind'];
  re: RegExp;
  build: (m: RegExpMatchArray, raw: string) => ParsedServerError;
}

const MATCHERS: Matcher[] = [
  {
    kind: 'lua',
    re: /SCRIPT ERROR:\s*@([^/]+)\/([^:]+):(\d+):\s*(.+)/,
    build: (m, raw) => ({
      kind: 'lua',
      resource: m[1],
      file: m[2],
      line: Number(m[3]),
      message: m[4].trim(),
      raw,
    }),
  },
  {
    kind: 'lua',
    re: /@([\w-]+)\/([\w./-]+):(\d+):\s*(attempt to .+|bad argument .+|'.+' expected.*)/,
    build: (m, raw) => ({
      kind: 'lua',
      resource: m[1],
      file: m[2],
      line: Number(m[3]),
      message: m[4].trim(),
      raw,
    }),
  },
  {
    kind: 'js',
    re: /(?:Error|TypeError|ReferenceError|SyntaxError):\s*(.+?)\s+at\s+.*?\(?@([\w-]+)\/([\w./-]+):(\d+)/,
    build: (m, raw) => ({
      kind: 'js',
      message: m[1].trim(),
      resource: m[2],
      file: m[3],
      line: Number(m[4]),
      raw,
    }),
  },
  {
    kind: 'sql',
    re: /(ER_[A-Z_]+|SQLSTATE\[\w+\]|Unknown column|Table '.+?' doesn't exist|Duplicate entry)[:\s]*(.*)/,
    build: (m, raw) => ({
      kind: 'sql',
      message: `${m[1]} ${m[2] ?? ''}`.trim(),
      raw,
    }),
  },
  {
    kind: 'export',
    re: /No such export (\S+) in resource ([\w-]+)/,
    build: (m, raw) => ({
      kind: 'export',
      message: `Export "${m[1]}" does not exist in resource "${m[2]}"`,
      resource: m[2],
      raw,
    }),
  },
  {
    kind: 'event',
    re: /event of type (\S+) .*? was not safe for net/i,
    build: (m, raw) => ({
      kind: 'event',
      message: `Event "${m[1]}" triggered over the network but not registered with RegisterNetEvent`,
      raw,
    }),
  },
  {
    kind: 'dependency',
    re: /Could not find dependency ([\w-]+) for resource ([\w-]+)/,
    build: (m, raw) => ({
      kind: 'dependency',
      message: `Resource "${m[2]}" is missing dependency "${m[1]}"`,
      resource: m[2],
      raw,
    }),
  },
  {
    kind: 'dependency',
    re: /Couldn't start resource ([\w-]+)/,
    build: (m, raw) => ({
      kind: 'dependency',
      message: `Resource "${m[1]}" failed to start`,
      resource: m[1],
      raw,
    }),
  },
];

export function parseServerLine(line: string): ParsedServerError | undefined {
  for (const matcher of MATCHERS) {
    const m = line.match(matcher.re);
    if (m) return matcher.build(m, line);
  }
  return undefined;
}

/** Parse a whole log buffer, deduplicating identical errors. */
export function parseServerLog(log: string): ParsedServerError[] {
  const seen = new Set<string>();
  const out: ParsedServerError[] = [];
  for (const line of log.split('\n')) {
    const parsed = parseServerLine(line);
    if (!parsed) continue;
    const key = `${parsed.kind}:${parsed.resource}:${parsed.file}:${parsed.line}:${parsed.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(parsed);
  }
  return out;
}
