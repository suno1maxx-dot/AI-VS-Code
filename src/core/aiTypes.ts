/**
 * Shared AI domain types used by the extension host, the orchestrator
 * and the webview. Keep this file free of Node/VS Code imports.
 */

export type ProviderId =
  | 'openai'
  | 'anthropic'
  | 'openrouter'
  | 'gemini'
  | 'xai'
  | 'deepseek'
  | 'zai'
  | 'mistral'
  | 'cohere'
  | 'together'
  | 'fireworks'
  | 'groq'
  | 'azure-openai'
  | 'aws-bedrock'
  | 'ollama'
  | 'lmstudio'
  | 'vllm'
  | 'localai';

/** Wire protocol spoken by a provider endpoint. */
export type ProviderProtocol = 'openai' | 'anthropic' | 'gemini' | 'cohere' | 'bedrock';

export interface ProviderDescriptor {
  id: ProviderId;
  label: string;
  protocol: ProviderProtocol;
  /** Default REST endpoint. Local providers point at localhost. */
  defaultBaseUrl: string;
  /** Whether an API key is required (local runtimes usually don't need one). */
  requiresApiKey: boolean;
  /** Suggested models shown in the UI before the user customises the list. */
  suggestedModels: string[];
  /** True for on-machine runtimes (Ollama, LM Studio, vLLM, LocalAI). */
  local?: boolean;
}

export interface ProviderSettings {
  enabled: boolean;
  /** Lower number = higher priority for the auto-router. */
  priority: number;
  baseUrl?: string;
  models: string[];
  /** Azure needs a deployment name, Bedrock a region. */
  extra?: Record<string, string>;
}

export interface ProviderStatus {
  id: ProviderId;
  label: string;
  enabled: boolean;
  hasApiKey: boolean;
  reachable?: boolean;
  priority: number;
  models: string[];
  usage: UsageSnapshot;
}

export interface UsageSnapshot {
  requests: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
}

export type ChatRole = 'system' | 'user' | 'assistant';

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface CompletionRequest {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  /** JSON mode hint for providers that support it. */
  json?: boolean;
}

export interface CompletionResult {
  providerId: ProviderId;
  model: string;
  content: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  estimatedCostUsd: number;
}

export type OrchestrationMode =
  | 'single'
  | 'multi'
  | 'auto-router'
  | 'expert-team'
  | 'debate'
  | 'code-review';

/** Task categories the auto-router understands. */
export type TaskKind =
  | 'architecture'
  | 'codegen'
  | 'optimization'
  | 'ui'
  | 'security'
  | 'debug'
  | 'documentation'
  | 'general';

export interface OrchestrationRequest {
  prompt: string;
  mode: OrchestrationMode;
  /** Optional file/selection context injected into the prompt. */
  context?: string;
  taskKind?: TaskKind;
}

export interface ScoredCandidate {
  result: CompletionResult;
  score: number;
  rationale: string;
}

export interface OrchestrationResult {
  mode: OrchestrationMode;
  final: string;
  candidates: ScoredCandidate[];
  totalCostUsd: number;
  totalLatencyMs: number;
  /** Which expert produced which section, in expert-team mode. */
  contributions?: Record<string, string>;
}
