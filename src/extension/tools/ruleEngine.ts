import * as fs from 'fs/promises';
import * as path from 'path';
import { AnalysisReport, Finding, FindingSeverity } from '../../core/fivemTypes';

export interface Rule {
  id: string;
  severity: FindingSeverity;
  title: string;
  category: string;
  side?: 'client' | 'server';
  pattern: RegExp;
  detail: string;
  suggestion: string;
}

const SCRIPT_EXTENSIONS = new Set(['.lua', '.js', '.ts']);
const IGNORED_DIRS = new Set(['node_modules', '.git', 'cache', 'dist', 'out']);

function sideOf(relPath: string): 'client' | 'server' | 'shared' {
  const p = relPath.replace(/\\/g, '/').toLowerCase();
  if (/(^|\/)server(\/|_|\.|$)/.test(p) || p.includes('sv_')) return 'server';
  if (/(^|\/)client(\/|_|\.|$)/.test(p) || p.includes('cl_')) return 'client';
  return 'shared';
}

async function collectScripts(root: string, out: string[], depth = 0): Promise<void> {
  if (depth > 8) return;
  let entries;
  try {
    entries = await fs.readdir(root, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const abs = path.join(root, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) await collectScripts(abs, out, depth + 1);
    } else if (SCRIPT_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      out.push(abs);
    }
  }
}

/**
 * Generic static-analysis engine: runs a rule set over every script in
 * a workspace and produces a severity-summarised report. Shared by the
 * Security Auditor and the Performance Analyzer.
 */
export async function runRules(
  root: string,
  rules: Rule[],
  kind: AnalysisReport['kind'],
): Promise<AnalysisReport> {
  const files: string[] = [];
  await collectScripts(root, files);

  const findings: Finding[] = [];
  for (const abs of files) {
    let content: string;
    try {
      content = await fs.readFile(abs, 'utf8');
    } catch {
      continue;
    }
    if (content.length > 2_000_000) continue;
    const relPath = path.relative(root, abs);
    const side = sideOf(relPath);
    const lines = content.split('\n');

    for (const rule of rules) {
      if (rule.side && side !== 'shared' && side !== rule.side) continue;
      const re = new RegExp(rule.pattern.source, rule.pattern.flags.includes('g') ? rule.pattern.flags : rule.pattern.flags + 'g');
      let m: RegExpExecArray | null;
      let guard = 0;
      while ((m = re.exec(content)) !== null && guard++ < 50) {
        const line = content.slice(0, m.index).split('\n').length;
        findings.push({
          id: `${rule.id}:${relPath}:${line}`,
          severity: rule.severity,
          title: rule.title,
          detail: rule.detail,
          file: relPath,
          line,
          snippet: (lines[line - 1] ?? '').trim().slice(0, 200),
          suggestion: rule.suggestion,
          category: rule.category,
        });
        if (m.index === re.lastIndex) re.lastIndex++;
      }
    }
  }

  const order: FindingSeverity[] = ['critical', 'high', 'medium', 'low', 'info'];
  findings.sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity));

  const summary = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const f of findings) summary[f.severity]++;

  return { kind, generatedAt: new Date().toISOString(), findings, summary };
}
