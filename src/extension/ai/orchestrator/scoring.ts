import { CompletionResult, ScoredCandidate } from '../../../core/aiTypes';

/**
 * Deterministic scoring heuristics applied to candidate answers before
 * (or instead of) an LLM judge. Rewards concrete FiveM code and
 * penalises placeholder output.
 */
export function scoreCandidate(result: CompletionResult): ScoredCandidate {
  const content = result.content;
  let score = 5;
  const reasons: string[] = [];

  if (content.trim().length < 80) {
    score -= 3;
    reasons.push('answer too short');
  }
  const codeBlocks = (content.match(/```/g) ?? []).length / 2;
  if (codeBlocks >= 1) {
    score += 1.5;
    reasons.push(`${codeBlocks} code block(s)`);
  }
  if (/(RegisterNetEvent|RegisterServerEvent|lib\.callback|CreateThread|exports\(|RegisterNUICallback)/.test(content)) {
    score += 1.5;
    reasons.push('FiveM-idiomatic code');
  }
  if (/(TODO|your code here|placeholder|\.\.\.\s*$)/im.test(content)) {
    score -= 2;
    reasons.push('contains placeholders');
  }
  if (/(MySQL\.Async|MySQL\.query|oxmysql)/.test(content) && !/['"]\s*\.\.\s*/.test(content)) {
    score += 0.5;
    reasons.push('SQL usage looks parameterised');
  }
  if (/['"]\s*\.\.\s*\w+\s*\.\.\s*['"]/.test(content) && /(SELECT|INSERT|UPDATE|DELETE)/i.test(content)) {
    score -= 2;
    reasons.push('possible SQL concatenation');
  }

  return {
    result,
    score: Math.max(0, Math.min(10, score)),
    rationale: reasons.join(', ') || 'baseline',
  };
}

export function rank(results: CompletionResult[]): ScoredCandidate[] {
  return results.map(scoreCandidate).sort((a, b) => b.score - a.score);
}
