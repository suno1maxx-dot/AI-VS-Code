import * as vscode from 'vscode';
import { PROJECT_MAP_VIEW_ID, SIDEBAR_VIEW_ID } from '../core/constants';
import { Orchestrator } from './ai/orchestrator/orchestrator';
import { ProviderRegistry } from './ai/providerRegistry';
import { UsageTracker } from './ai/usageTracker';
import { registerCommands } from './commands';
import { MemoryStore } from './database/memoryStore';
import { ProjectMapTree } from './providers/projectMapTree';
import { SidebarProvider } from './providers/sidebarProvider';
import { Logger } from './services/logger';
import { Services } from './services/messageBridge';

export function activate(context: vscode.ExtensionContext): void {
  const logger = new Logger();
  context.subscriptions.push({ dispose: () => logger.dispose() });

  const usage = new UsageTracker(context.globalState);
  const registry = new ProviderRegistry(context.secrets, usage);
  const orchestrator = new Orchestrator(registry);
  const memory = new MemoryStore(context.globalStorageUri.fsPath);

  const services: Services = { registry, orchestrator, memory, logger };

  const projectMapTree = new ProjectMapTree();
  context.subscriptions.push(
    vscode.window.registerTreeDataProvider(PROJECT_MAP_VIEW_ID, projectMapTree),
    vscode.window.registerWebviewViewProvider(SIDEBAR_VIEW_ID, new SidebarProvider(context.extensionUri, services)),
  );

  registerCommands(context, services, projectMapTree);

  logger.info('FiveM Architect AI activated.');
}

export function deactivate(): void {
  // Disposables registered on the context handle cleanup.
}
