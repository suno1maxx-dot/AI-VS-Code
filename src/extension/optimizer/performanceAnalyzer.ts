import { AnalysisReport } from '../../core/fivemTypes';
import { runRules } from '../tools/ruleEngine';
import { PERFORMANCE_RULES } from './rules';

/** Runs the static performance rule set over the whole workspace. */
export async function analyzePerformance(root: string): Promise<AnalysisReport> {
  return runRules(root, PERFORMANCE_RULES, 'performance');
}
