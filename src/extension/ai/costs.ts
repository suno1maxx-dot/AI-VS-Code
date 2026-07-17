/**
 * Indicative pricing (USD per million tokens) used for cost estimation
 * in the usage dashboard. Prices drift — this table is a best-effort
 * estimate, not billing data, and unknown models fall back to a
 * conservative default.
 */

interface Price {
  input: number;
  output: number;
}

const PRICES: Record<string, Price> = {
  'gpt-4o': { input: 2.5, output: 10 },
  'gpt-4o-mini': { input: 0.15, output: 0.6 },
  'o3-mini': { input: 1.1, output: 4.4 },
  'claude-opus-4-8': { input: 15, output: 75 },
  'claude-sonnet-5': { input: 3, output: 15 },
  'claude-haiku-4-5-20251001': { input: 1, output: 5 },
  'gemini-2.0-flash': { input: 0.1, output: 0.4 },
  'gemini-1.5-pro': { input: 1.25, output: 5 },
  'deepseek-chat': { input: 0.27, output: 1.1 },
  'deepseek-reasoner': { input: 0.55, output: 2.19 },
  'mistral-large-latest': { input: 2, output: 6 },
  'codestral-latest': { input: 0.3, output: 0.9 },
  'command-r-plus': { input: 2.5, output: 10 },
  'grok-2-latest': { input: 2, output: 10 },
  'llama-3.3-70b-versatile': { input: 0.59, output: 0.79 },
};

const DEFAULT_PRICE: Price = { input: 1, output: 3 };

export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const price = PRICES[model] ?? DEFAULT_PRICE;
  return (inputTokens * price.input + outputTokens * price.output) / 1_000_000;
}
