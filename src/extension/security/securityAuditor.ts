import { AnalysisReport } from '../../core/fivemTypes';
import { runRules } from '../tools/ruleEngine';
import { SECURITY_RULES } from './rules';

/** Runs the static security rule set over the whole workspace. */
export async function auditSecurity(root: string): Promise<AnalysisReport> {
  return runRules(root, SECURITY_RULES, 'security');
}
