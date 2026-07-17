import type {
  OrchestrationMode,
  OrchestrationResult,
  ProviderId,
  ProviderStatus,
} from './aiTypes';
import type { AnalysisReport, ParsedServerError, ProjectMap, ResourceGenerationOptions } from './fivemTypes';

/**
 * Typed message protocol between the webview (React app) and the
 * extension host. Every request carries a `requestId` echoed in the
 * response so the webview can await calls like RPC.
 */

export type WebviewToHostMessage =
  | { type: 'ready' }
  | { type: 'navigate'; page: string }
  | { type: 'providers/list'; requestId: string }
  | { type: 'providers/setKey'; requestId: string; providerId: ProviderId }
  | { type: 'providers/test'; requestId: string; providerId: ProviderId }
  | { type: 'providers/toggle'; requestId: string; providerId: ProviderId; enabled: boolean }
  | { type: 'providers/setPriority'; requestId: string; providerId: ProviderId; priority: number }
  | { type: 'chat/send'; requestId: string; prompt: string; mode: OrchestrationMode }
  | { type: 'project/analyze'; requestId: string }
  | { type: 'security/audit'; requestId: string }
  | { type: 'performance/analyze'; requestId: string }
  | { type: 'resource/generate'; requestId: string; options: ResourceGenerationOptions }
  | { type: 'logs/watch'; requestId: string }
  | { type: 'settings/get'; requestId: string }
  | { type: 'settings/update'; requestId: string; key: string; value: unknown };

export type HostToWebviewMessage =
  | { type: 'init'; page: string }
  | { type: 'providers/list/result'; requestId: string; providers: ProviderStatus[] }
  | { type: 'providers/test/result'; requestId: string; ok: boolean; detail: string }
  | { type: 'chat/result'; requestId: string; result: OrchestrationResult }
  | { type: 'chat/stream'; requestId: string; delta: string }
  | { type: 'project/result'; requestId: string; map: ProjectMap }
  | { type: 'report/result'; requestId: string; report: AnalysisReport }
  | { type: 'resource/result'; requestId: string; createdFiles: string[] }
  | { type: 'logs/error'; error: ParsedServerError }
  | { type: 'settings/result'; requestId: string; settings: Record<string, unknown> }
  | { type: 'ok'; requestId: string }
  | { type: 'error'; requestId: string; message: string };
