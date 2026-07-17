import * as vscode from 'vscode';
import {
  CompletionRequest,
  CompletionResult,
  ProviderDescriptor,
  ProviderId,
  ProviderSettings,
  ProviderStatus,
} from '../../core/aiTypes';
import { CONFIG_NAMESPACE, SECRET_KEY_PREFIX } from '../../core/constants';
import { getDescriptor, PROVIDER_CATALOG } from './catalog';
import { ClientContext, complete } from './clients';
import { UsageTracker } from './usageTracker';

/**
 * Central registry for AI providers: configuration, secrets, health
 * checks and completion dispatch. API keys live exclusively in VS Code
 * Secret Storage (OS keychain) — never in settings.json.
 */
export class ProviderRegistry {
  constructor(
    private readonly secrets: vscode.SecretStorage,
    private readonly usage: UsageTracker,
  ) {}

  get catalog(): ProviderDescriptor[] {
    return PROVIDER_CATALOG;
  }

  private settingsFor(id: ProviderId): ProviderSettings {
    const all = vscode.workspace
      .getConfiguration(CONFIG_NAMESPACE)
      .get<Record<string, Partial<ProviderSettings>>>('providers', {});
    const descriptor = getDescriptor(id);
    const raw = all[id] ?? {};
    return {
      enabled: raw.enabled ?? false,
      priority: raw.priority ?? 100,
      baseUrl: raw.baseUrl,
      models: raw.models && raw.models.length > 0 ? raw.models : descriptor?.suggestedModels ?? [],
      extra: raw.extra,
    };
  }

  async updateSettings(id: ProviderId, patch: Partial<ProviderSettings>): Promise<void> {
    const config = vscode.workspace.getConfiguration(CONFIG_NAMESPACE);
    const all = { ...config.get<Record<string, Partial<ProviderSettings>>>('providers', {}) };
    all[id] = { ...all[id], ...patch };
    await config.update('providers', all, vscode.ConfigurationTarget.Global);
  }

  async setApiKey(id: ProviderId, key: string): Promise<void> {
    await this.secrets.store(SECRET_KEY_PREFIX + id, key);
  }

  async getApiKey(id: ProviderId): Promise<string | undefined> {
    return this.secrets.get(SECRET_KEY_PREFIX + id);
  }

  async deleteApiKey(id: ProviderId): Promise<void> {
    await this.secrets.delete(SECRET_KEY_PREFIX + id);
  }

  /** Providers that are enabled and usable right now, best priority first. */
  async activeProviders(): Promise<Array<{ descriptor: ProviderDescriptor; settings: ProviderSettings }>> {
    const active: Array<{ descriptor: ProviderDescriptor; settings: ProviderSettings }> = [];
    for (const descriptor of PROVIDER_CATALOG) {
      const settings = this.settingsFor(descriptor.id);
      if (!settings.enabled) continue;
      if (descriptor.requiresApiKey && !(await this.getApiKey(descriptor.id))) continue;
      active.push({ descriptor, settings });
    }
    return active.sort((a, b) => a.settings.priority - b.settings.priority);
  }

  async statuses(): Promise<ProviderStatus[]> {
    const out: ProviderStatus[] = [];
    for (const descriptor of PROVIDER_CATALOG) {
      const settings = this.settingsFor(descriptor.id);
      out.push({
        id: descriptor.id,
        label: descriptor.label,
        enabled: settings.enabled,
        hasApiKey: descriptor.requiresApiKey ? Boolean(await this.getApiKey(descriptor.id)) : true,
        priority: settings.priority,
        models: settings.models,
        usage: this.usage.snapshot(descriptor.id),
      });
    }
    return out;
  }

  private async contextFor(id: ProviderId): Promise<ClientContext> {
    const descriptor = getDescriptor(id);
    if (!descriptor) throw new Error(`Unknown provider: ${id}`);
    const settings = this.settingsFor(id);
    return {
      descriptor,
      baseUrl: settings.baseUrl || descriptor.defaultBaseUrl,
      apiKey: await this.getApiKey(id),
      extra: settings.extra,
    };
  }

  /** Send a completion to one provider and record usage. */
  async complete(id: ProviderId, request: CompletionRequest): Promise<CompletionResult> {
    const ctx = await this.contextFor(id);
    const result = await complete(ctx, request);
    this.usage.record(result);
    return result;
  }

  /** Cheap health check: tiny completion against the provider's first model. */
  async testConnection(id: ProviderId): Promise<{ ok: boolean; detail: string }> {
    try {
      const settings = this.settingsFor(id);
      const model = settings.models[0];
      if (!model) return { ok: false, detail: 'No model configured for this provider.' };
      const result = await this.complete(id, {
        model,
        messages: [{ role: 'user', content: 'Reply with the single word: pong' }],
        maxTokens: 8,
        temperature: 0,
      });
      return { ok: true, detail: `OK — ${model} answered in ${result.latencyMs}ms` };
    } catch (err) {
      return { ok: false, detail: err instanceof Error ? err.message : String(err) };
    }
  }
}
