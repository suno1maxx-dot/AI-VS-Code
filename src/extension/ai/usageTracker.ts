import * as vscode from 'vscode';
import { CompletionResult, ProviderId, UsageSnapshot } from '../../core/aiTypes';

const STORAGE_KEY = 'fivemArchitect.usage.v1';

type UsageMap = Record<string, UsageSnapshot>;

/** Persists per-provider token/cost usage in extension global state. */
export class UsageTracker {
  constructor(private readonly memento: vscode.Memento) {}

  private read(): UsageMap {
    return this.memento.get<UsageMap>(STORAGE_KEY, {});
  }

  record(result: CompletionResult): void {
    const usage = this.read();
    const current = usage[result.providerId] ?? {
      requests: 0,
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
    };
    usage[result.providerId] = {
      requests: current.requests + 1,
      inputTokens: current.inputTokens + result.inputTokens,
      outputTokens: current.outputTokens + result.outputTokens,
      estimatedCostUsd: current.estimatedCostUsd + result.estimatedCostUsd,
    };
    void this.memento.update(STORAGE_KEY, usage);
  }

  snapshot(providerId: ProviderId): UsageSnapshot {
    return (
      this.read()[providerId] ?? { requests: 0, inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0 }
    );
  }

  reset(): void {
    void this.memento.update(STORAGE_KEY, {});
  }
}
