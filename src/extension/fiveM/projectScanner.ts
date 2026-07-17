import * as fs from 'fs/promises';
import * as path from 'path';
import { KNOWN_DEPENDENCIES } from '../../core/constants';
import { EventRef, ExportRef, ProjectMap, ResourceInfo } from '../../core/fivemTypes';
import { detectFramework } from './frameworkDetector';
import { parseManifest } from './manifestParser';

const SCRIPT_EXTENSIONS = new Set(['.lua', '.js', '.ts']);
const IGNORED_DIRS = new Set(['node_modules', '.git', 'cache', 'dist', 'out', '.vscode']);
const MAX_FILE_BYTES = 1_500_000;

interface ScriptFile {
  relPath: string;
  side: 'client' | 'server' | 'shared';
  content: string;
}

function sideOf(relPath: string): 'client' | 'server' | 'shared' {
  const p = relPath.replace(/\\/g, '/').toLowerCase();
  if (/(^|\/)server(\/|_|\.|$)/.test(p) || p.includes('sv_')) return 'server';
  if (/(^|\/)client(\/|_|\.|$)/.test(p) || p.includes('cl_')) return 'client';
  return 'shared';
}

function lineOfIndex(content: string, index: number): number {
  return content.slice(0, index).split('\n').length;
}

/** Extract event registrations/triggers and exports from one script. */
function extractRefs(file: ScriptFile): { events: EventRef[]; exports: ExportRef[] } {
  const events: EventRef[] = [];
  const exports: ExportRef[] = [];

  const eventPatterns: Array<{ re: RegExp; kind: 'register' | 'trigger' }> = [
    { re: /RegisterNetEvent\s*\(?\s*['"]([^'"]+)['"]/g, kind: 'register' },
    { re: /RegisterServerEvent\s*\(?\s*['"]([^'"]+)['"]/g, kind: 'register' },
    { re: /AddEventHandler\s*\(\s*['"]([^'"]+)['"]/g, kind: 'register' },
    { re: /onNet\s*\(\s*['"]([^'"]+)['"]/g, kind: 'register' },
    { re: /TriggerEvent\s*\(\s*['"]([^'"]+)['"]/g, kind: 'trigger' },
    { re: /TriggerServerEvent\s*\(\s*['"]([^'"]+)['"]/g, kind: 'trigger' },
    { re: /TriggerClientEvent\s*\(\s*['"]([^'"]+)['"]/g, kind: 'trigger' },
    { re: /emitNet\s*\(\s*['"]([^'"]+)['"]/g, kind: 'trigger' },
  ];
  for (const { re, kind } of eventPatterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(file.content)) !== null) {
      events.push({
        name: m[1],
        side: file.side,
        file: file.relPath,
        line: lineOfIndex(file.content, m.index),
        kind,
      });
    }
  }

  const exportRe = /exports\s*\(\s*['"]([^'"]+)['"]/g;
  let m: RegExpExecArray | null;
  while ((m = exportRe.exec(file.content)) !== null) {
    exports.push({
      name: m[1],
      side: file.side,
      file: file.relPath,
      line: lineOfIndex(file.content, m.index),
    });
  }
  return { events, exports };
}

async function walk(dir: string, out: string[], depth = 0): Promise<void> {
  if (depth > 8) return;
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) await walk(path.join(dir, entry.name), out, depth + 1);
    } else {
      out.push(path.join(dir, entry.name));
    }
  }
}

async function scanResource(resourceDir: string, manifestFile: string): Promise<ResourceInfo> {
  const manifestSource = await fs.readFile(manifestFile, 'utf8');
  const manifest = parseManifest(manifestSource);

  const allFiles: string[] = [];
  await walk(resourceDir, allFiles);

  const registeredEvents: EventRef[] = [];
  const triggeredEvents: EventRef[] = [];
  const exportRefs: ExportRef[] = [];
  const sqlFiles: string[] = [];
  const nuiFiles: string[] = [];
  let lineCount = 0;

  for (const filePath of allFiles) {
    const ext = path.extname(filePath).toLowerCase();
    const relPath = path.relative(resourceDir, filePath);
    if (ext === '.sql') sqlFiles.push(relPath);
    if (['.html', '.css'].includes(ext) || relPath.replace(/\\/g, '/').startsWith('web/')) {
      nuiFiles.push(relPath);
    }
    if (!SCRIPT_EXTENSIONS.has(ext)) continue;
    let stat;
    try {
      stat = await fs.stat(filePath);
    } catch {
      continue;
    }
    if (stat.size > MAX_FILE_BYTES) continue;
    const content = await fs.readFile(filePath, 'utf8');
    lineCount += content.split('\n').length;
    const script: ScriptFile = { relPath, side: sideOf(relPath), content };
    const refs = extractRefs(script);
    for (const ev of refs.events) {
      (ev.kind === 'register' ? registeredEvents : triggeredEvents).push(ev);
    }
    exportRefs.push(...refs.exports);
  }

  return {
    name: path.basename(resourceDir),
    path: resourceDir,
    manifest,
    registeredEvents,
    triggeredEvents,
    exports: exportRefs,
    sqlFiles,
    nuiFiles,
    lineCount,
  };
}

/** Find every directory containing an fxmanifest.lua / __resource.lua. */
async function findResourceDirs(root: string, out: string[] = [], depth = 0): Promise<string[]> {
  if (depth > 6) return out;
  let entries;
  try {
    entries = await fs.readdir(root, { withFileTypes: true });
  } catch {
    return out;
  }
  const names = entries.filter((e) => e.isFile()).map((e) => e.name);
  if (names.includes('fxmanifest.lua') || names.includes('__resource.lua')) {
    out.push(root);
    return out;
  }
  for (const entry of entries) {
    if (entry.isDirectory() && !IGNORED_DIRS.has(entry.name)) {
      await findResourceDirs(path.join(root, entry.name), out, depth + 1);
    }
  }
  return out;
}

export async function scanProject(root: string): Promise<ProjectMap> {
  const resourceDirs = await findResourceDirs(root);
  const resources: ResourceInfo[] = [];
  const codeSamples: string[] = [];

  for (const dir of resourceDirs) {
    try {
      const manifestFile = await Promise.any(
        ['fxmanifest.lua', '__resource.lua'].map(async (n) => {
          const p = path.join(dir, n);
          await fs.access(p);
          return p;
        }),
      );
      const info = await scanResource(dir, manifestFile);
      resources.push(info);
      // Sample a little code per resource for framework detection.
      for (const ev of info.registeredEvents.slice(0, 3)) codeSamples.push(ev.name);
    } catch {
      // Unreadable resource — skip it rather than failing the scan.
    }
  }

  // Collect real code samples for detection (event names alone are weak).
  for (const res of resources.slice(0, 40)) {
    for (const rel of [...res.manifest.serverScripts, ...res.manifest.clientScripts].slice(0, 2)) {
      try {
        const p = path.join(res.path, rel.replace(/\*/g, ''));
        const content = await fs.readFile(p, 'utf8');
        codeSamples.push(content.slice(0, 20_000));
      } catch {
        /* globs / missing files are fine */
      }
    }
  }

  const framework = detectFramework(resources, codeSamples);

  const resourceNames = new Set(resources.map((r) => r.name));
  const dependencyGraph: Record<string, string[]> = {};
  const knownDependencies = new Set<string>();
  for (const res of resources) {
    dependencyGraph[res.name] = res.manifest.dependencies.filter((d) => resourceNames.has(d));
    for (const dep of [...res.manifest.dependencies, res.name]) {
      if ((KNOWN_DEPENDENCIES as readonly string[]).includes(dep)) knownDependencies.add(dep);
    }
  }

  const registered = new Set<string>();
  for (const res of resources) for (const ev of res.registeredEvents) registered.add(ev.name);
  const orphanEvents = resources
    .flatMap((r) => r.triggeredEvents)
    .filter((ev) => !registered.has(ev.name) && !ev.name.startsWith('__cfx') && !ev.name.includes(':' + 'baseevents'));

  return {
    root,
    framework,
    resources,
    knownDependencies: [...knownDependencies],
    dependencyGraph,
    orphanEvents: orphanEvents.slice(0, 200),
    scannedAt: new Date().toISOString(),
    totalLines: resources.reduce((sum, r) => sum + r.lineCount, 0),
  };
}
