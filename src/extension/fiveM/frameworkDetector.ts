import { FrameworkDetection, FrameworkId, ResourceInfo } from '../../core/fivemTypes';

interface Signature {
  framework: FrameworkId;
  resourceNames: string[];
  codePatterns: RegExp[];
}

const SIGNATURES: Signature[] = [
  {
    framework: 'qbox',
    resourceNames: ['qbx_core'],
    codePatterns: [/exports\.qbx_core/, /require\s+['"]@qbx_core/],
  },
  {
    framework: 'qbcore',
    resourceNames: ['qb-core'],
    codePatterns: [/QBCore\.Functions/, /exports\[['"]qb-core['"]\]/, /GetCoreObject\(\)/],
  },
  {
    framework: 'esx',
    resourceNames: ['es_extended'],
    codePatterns: [/ESX\.RegisterServerCallback/, /exports\[['"]es_extended['"]\]/, /ESX\.GetPlayerFromId/],
  },
  {
    framework: 'chimera',
    resourceNames: ['chimera_core', 'chimera-core'],
    codePatterns: [/Chimera\./],
  },
];

/**
 * Detects the framework from resource names and code patterns collected
 * by the project scanner.
 */
export function detectFramework(resources: ResourceInfo[], codeSamples: string[]): FrameworkDetection {
  const evidence: string[] = [];
  const scores = new Map<FrameworkId, number>();
  const bump = (fw: FrameworkId, amount: number, why: string) => {
    scores.set(fw, (scores.get(fw) ?? 0) + amount);
    evidence.push(why);
  };

  const names = new Set(resources.map((r) => r.name.toLowerCase()));
  for (const sig of SIGNATURES) {
    for (const rn of sig.resourceNames) {
      if (names.has(rn)) bump(sig.framework, 5, `resource "${rn}" present`);
    }
    for (const pattern of sig.codePatterns) {
      if (codeSamples.some((s) => pattern.test(s))) {
        bump(sig.framework, 2, `code pattern ${pattern.source}`);
      }
    }
  }

  let best: FrameworkId = 'unknown';
  let bestScore = 0;
  for (const [fw, score] of scores) {
    if (score > bestScore) {
      best = fw;
      bestScore = score;
    }
  }
  if (best === 'unknown' && resources.length > 0) {
    best = 'custom';
    evidence.push('resources found but no known framework signature');
  }
  return {
    framework: best,
    confidence: Math.min(1, bestScore / 7),
    evidence,
  };
}
