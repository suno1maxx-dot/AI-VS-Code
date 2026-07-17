import * as vscode from 'vscode';
import { OrchestrationMode } from '../../core/aiTypes';
import { CONFIG_NAMESPACE } from '../../core/constants';
import { HostToWebviewMessage, WebviewToHostMessage } from '../../core/messages';
import { Orchestrator } from '../ai/orchestrator/orchestrator';
import { ProviderRegistry } from '../ai/providerRegistry';
import { MemoryStore } from '../database/memoryStore';
import { generateResource } from '../fiveM/resourceGenerator/generator';
import { scanProject } from '../fiveM/projectScanner';
import { analyzePerformance } from '../optimizer/performanceAnalyzer';
import { auditSecurity } from '../security/securityAuditor';
import { Logger } from './logger';
import { workspaceRoot } from './workspace';

export interface Services {
  registry: ProviderRegistry;
  orchestrator: Orchestrator;
  memory: MemoryStore;
  logger: Logger;
}

/**
 * Single message handler shared by the Studio panel and the sidebar
 * webview. Translates typed webview messages into service calls and
 * posts typed responses back.
 */
export class MessageBridge {
  constructor(private readonly services: Services) {}

  attach(webview: vscode.Webview): vscode.Disposable {
    return webview.onDidReceiveMessage(async (message: WebviewToHostMessage) => {
      const post = (m: HostToWebviewMessage) => void webview.postMessage(m);
      const requestId = 'requestId' in message ? message.requestId : '';
      try {
        await this.handle(message, post);
      } catch (err) {
        this.services.logger.error(`webview message failed: ${message.type}`, err);
        post({ type: 'error', requestId, message: err instanceof Error ? err.message : String(err) });
      }
    });
  }

  private async handle(
    message: WebviewToHostMessage,
    post: (m: HostToWebviewMessage) => void,
  ): Promise<void> {
    const { registry, orchestrator, memory } = this.services;

    switch (message.type) {
      case 'ready':
        post({ type: 'init', page: 'dashboard' });
        break;

      case 'navigate':
        break; // navigation is webview-local; kept for telemetry hooks

      case 'providers/list':
        post({ type: 'providers/list/result', requestId: message.requestId, providers: await registry.statuses() });
        break;

      case 'providers/setKey': {
        const key = await vscode.window.showInputBox({
          prompt: `API key for ${message.providerId}`,
          password: true,
          ignoreFocusOut: true,
        });
        if (key) await registry.setApiKey(message.providerId, key.trim());
        post({ type: 'providers/list/result', requestId: message.requestId, providers: await registry.statuses() });
        break;
      }

      case 'providers/test': {
        const result = await registry.testConnection(message.providerId);
        post({ type: 'providers/test/result', requestId: message.requestId, ok: result.ok, detail: result.detail });
        break;
      }

      case 'providers/toggle':
        await registry.updateSettings(message.providerId, { enabled: message.enabled });
        post({ type: 'providers/list/result', requestId: message.requestId, providers: await registry.statuses() });
        break;

      case 'providers/setPriority':
        await registry.updateSettings(message.providerId, { priority: message.priority });
        post({ type: 'providers/list/result', requestId: message.requestId, providers: await registry.statuses() });
        break;

      case 'chat/send': {
        const context = await this.projectContext();
        const result = await orchestrator.run({
          prompt: message.prompt,
          mode: message.mode as OrchestrationMode,
          context,
        });
        post({ type: 'chat/result', requestId: message.requestId, result });
        break;
      }

      case 'project/analyze': {
        const map = await scanProject(workspaceRoot());
        await memory.upsert({
          id: 'project:architecture',
          kind: 'architecture',
          content: `Framework: ${map.framework.framework} (${Math.round(map.framework.confidence * 100)}%). Resources: ${map.resources.map((r) => r.name).join(', ')}`,
          tags: ['auto', 'scan'],
        });
        post({ type: 'project/result', requestId: message.requestId, map });
        break;
      }

      case 'security/audit':
        post({ type: 'report/result', requestId: message.requestId, report: await auditSecurity(workspaceRoot()) });
        break;

      case 'performance/analyze':
        post({ type: 'report/result', requestId: message.requestId, report: await analyzePerformance(workspaceRoot()) });
        break;

      case 'resource/generate': {
        const createdFiles = await generateResource(workspaceRoot(), message.options);
        post({ type: 'resource/result', requestId: message.requestId, createdFiles });
        break;
      }

      case 'logs/watch':
        await vscode.commands.executeCommand('fivemArchitect.watchLogs');
        post({ type: 'ok', requestId: message.requestId });
        break;

      case 'settings/get': {
        const config = vscode.workspace.getConfiguration(CONFIG_NAMESPACE);
        post({
          type: 'settings/result',
          requestId: message.requestId,
          settings: {
            'orchestration.mode': config.get('orchestration.mode'),
            'orchestration.autonomyLevel': config.get('orchestration.autonomyLevel'),
            'fivem.preferredFramework': config.get('fivem.preferredFramework'),
            'generation.style': config.get('generation.style'),
            'logs.serverPath': config.get('logs.serverPath'),
            'mcp.enabled': config.get('mcp.enabled'),
          },
        });
        break;
      }

      case 'settings/update':
        await vscode.workspace
          .getConfiguration(CONFIG_NAMESPACE)
          .update(message.key, message.value, vscode.ConfigurationTarget.Global);
        post({ type: 'ok', requestId: message.requestId });
        break;
    }
  }

  /** Compact project context injected into AI prompts. */
  private async projectContext(): Promise<string | undefined> {
    try {
      const memories = await this.services.memory.byKind('architecture');
      if (memories.length === 0) return undefined;
      return memories.map((m) => m.content).join('\n').slice(0, 4000);
    } catch {
      return undefined;
    }
  }
}
