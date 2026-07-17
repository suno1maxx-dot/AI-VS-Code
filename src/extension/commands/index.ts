import * as path from 'path';
import * as vscode from 'vscode';
import { ProviderId } from '../../core/aiTypes';
import { CONFIG_NAMESPACE } from '../../core/constants';
import { ResourceGenerationOptions, ResourceKind } from '../../core/fivemTypes';
import { LogWatcher } from '../debugger/logWatcher';
import { generateResource } from '../fiveM/resourceGenerator/generator';
import { scanProject } from '../fiveM/projectScanner';
import { analyzePerformance } from '../optimizer/performanceAnalyzer';
import { ProjectMapTree } from '../providers/projectMapTree';
import { StudioPanel } from '../providers/studioPanel';
import { auditSecurity } from '../security/securityAuditor';
import { Services } from '../services/messageBridge';
import { workspaceRoot } from '../services/workspace';

let logWatcher: LogWatcher | undefined;
let mcpProcess: import('child_process').ChildProcess | undefined;

async function pickProvider(services: Services): Promise<ProviderId | undefined> {
  const picked = await vscode.window.showQuickPick(
    services.registry.catalog.map((d) => ({ label: d.label, id: d.id })),
    { placeHolder: 'Select an AI provider' },
  );
  return picked?.id as ProviderId | undefined;
}

async function reportToDocument(title: string, body: string): Promise<void> {
  const doc = await vscode.workspace.openTextDocument({
    language: 'markdown',
    content: `# ${title}\n\n${body}`,
  });
  await vscode.window.showTextDocument(doc, { preview: false });
}

export function registerCommands(
  context: vscode.ExtensionContext,
  services: Services,
  projectMapTree: ProjectMapTree,
): void {
  const register = (command: string, handler: (...args: unknown[]) => unknown) => {
    context.subscriptions.push(
      vscode.commands.registerCommand(command, async (...args) => {
        try {
          await handler(...args);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          services.logger.error(`${command} failed`, err);
          void vscode.window.showErrorMessage(`FiveM Architect: ${message}`);
        }
      }),
    );
  };

  register('fivemArchitect.openStudio', () => {
    StudioPanel.show(context.extensionUri, services);
  });

  register('fivemArchitect.analyzeProject', async () => {
    const map = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'FiveM Architect: analyzing project…' },
      () => scanProject(workspaceRoot()),
    );
    projectMapTree.setMap(map);
    await services.memory.upsert({
      id: 'project:architecture',
      kind: 'architecture',
      content: `Framework: ${map.framework.framework}. Resources (${map.resources.length}): ${map.resources.map((r) => r.name).join(', ')}. Known deps: ${map.knownDependencies.join(', ')}`,
      tags: ['auto', 'scan'],
    });
    void vscode.window.showInformationMessage(
      `Project analyzed: ${map.resources.length} resources, framework ${map.framework.framework} (${Math.round(map.framework.confidence * 100)}% confidence).`,
    );
  });

  register('fivemArchitect.createResource', async () => {
    const name = await vscode.window.showInputBox({
      prompt: 'Resource name (letters, digits, - and _)',
      validateInput: (v) => (/^[a-z0-9_-]+$/i.test(v) ? undefined : 'Invalid resource name'),
    });
    if (!name) return;
    const kind = (await vscode.window.showQuickPick(
      ['job', 'ui', 'system', 'script', 'vehicle', 'mapping', 'clothing'],
      { placeHolder: 'Resource type' },
    )) as ResourceKind | undefined;
    if (!kind) return;
    const framework = await vscode.window.showQuickPick(['esx', 'qbcore', 'qbox', 'custom'], {
      placeHolder: 'Target framework',
    });
    if (!framework) return;
    const description =
      (await vscode.window.showInputBox({ prompt: 'Short description of the resource' })) ?? '';
    const features = await vscode.window.showQuickPick(
      [
        { label: 'NUI interface', picked: kind === 'ui', id: 'nui' },
        { label: 'SQL persistence', picked: true, id: 'sql' },
        { label: 'Locales (fr/en)', picked: true, id: 'locales' },
      ],
      { canPickMany: true, placeHolder: 'Included features' },
    );
    const options: ResourceGenerationOptions = {
      name,
      kind,
      framework: framework as ResourceGenerationOptions['framework'],
      description,
      withNui: features?.some((f) => f.id === 'nui') ?? false,
      withSql: features?.some((f) => f.id === 'sql') ?? false,
      withLocales: features?.some((f) => f.id === 'locales') ?? false,
    };
    const created = await generateResource(workspaceRoot(), options);
    void vscode.window.showInformationMessage(`Resource "${name}" created (${created.length} files).`);
  });

  register('fivemArchitect.auditSecurity', async () => {
    const report = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'FiveM Architect: security audit…' },
      () => auditSecurity(workspaceRoot()),
    );
    const body = [
      `**${report.findings.length} finding(s)** — critical: ${report.summary.critical}, high: ${report.summary.high}, medium: ${report.summary.medium}, low: ${report.summary.low}, info: ${report.summary.info}`,
      '',
      ...report.findings.map(
        (f) =>
          `## [${f.severity.toUpperCase()}] ${f.title}\n\`${f.file}:${f.line}\`\n\n${f.detail}\n\n\`\`\`\n${f.snippet ?? ''}\n\`\`\`\n\n**Fix:** ${f.suggestion}\n`,
      ),
    ].join('\n');
    await reportToDocument('Security Audit — FiveM Architect AI', body);
  });

  register('fivemArchitect.analyzePerformance', async () => {
    const report = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'FiveM Architect: performance analysis…' },
      () => analyzePerformance(workspaceRoot()),
    );
    const body = [
      `**${report.findings.length} finding(s)** — high: ${report.summary.high}, medium: ${report.summary.medium}, low: ${report.summary.low}`,
      '',
      ...report.findings.map(
        (f) =>
          `## [${f.severity.toUpperCase()}] ${f.title}\n\`${f.file}:${f.line}\`\n\n${f.detail}\n\n**Fix:** ${f.suggestion}\n`,
      ),
    ].join('\n');
    await reportToDocument('Performance Report — FiveM Architect AI', body);
  });

  register('fivemArchitect.watchLogs', async () => {
    const config = vscode.workspace.getConfiguration(CONFIG_NAMESPACE);
    let logPath = config.get<string>('logs.serverPath', '');
    if (!logPath) {
      logPath =
        (await vscode.window.showInputBox({
          prompt: 'Path to FXServer console log file',
          placeHolder: 'C:/fxserver/server.log',
        })) ?? '';
      if (!logPath) return;
      await config.update('logs.serverPath', logPath, vscode.ConfigurationTarget.Workspace);
    }
    logWatcher?.stop();
    logWatcher = new LogWatcher(logPath, (error) => {
      services.logger.warn(`[FXServer] ${error.kind}: ${error.message}`);
      void vscode.window
        .showWarningMessage(
          `FXServer ${error.kind} error${error.resource ? ` in ${error.resource}` : ''}: ${error.message}`,
          'Ask AI to fix',
        )
        .then((choice) => {
          if (choice === 'Ask AI to fix') {
            void vscode.commands.executeCommand('fivemArchitect.askAI', {
              prompt: `Fix this FXServer error:\n${error.raw}\n(resource: ${error.resource ?? '?'}, file: ${error.file ?? '?'}:${error.line ?? '?'})`,
            });
          }
        });
    });
    logWatcher.start();
    context.subscriptions.push({ dispose: () => logWatcher?.stop() });
    void vscode.window.showInformationMessage(`Watching FXServer logs: ${logPath}`);
  });

  register('fivemArchitect.askAI', async (arg) => {
    const preset = (arg as { prompt?: string } | undefined)?.prompt;
    const editor = vscode.window.activeTextEditor;
    const selection = editor?.document.getText(editor.selection);
    const prompt =
      preset ??
      (await vscode.window.showInputBox({
        prompt: 'What do you want the FiveM AI team to do?',
        placeHolder: 'e.g. Crée un système de garage premium pour QBCore',
      }));
    if (!prompt) return;
    const mode = vscode.workspace
      .getConfiguration(CONFIG_NAMESPACE)
      .get<'single' | 'multi' | 'auto-router' | 'expert-team' | 'debate' | 'code-review'>('orchestration.mode', 'auto-router');
    const result = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: `FiveM Architect: ${mode} orchestration…` },
      () =>
        services.orchestrator.run({
          prompt,
          mode,
          context: selection ? `Selected code (${path.basename(editor!.document.fileName)}):\n${selection}` : undefined,
        }),
    );
    const meta = `> mode: **${result.mode}** · candidates: ${result.candidates.length} · cost ≈ $${result.totalCostUsd.toFixed(4)} · ${result.totalLatencyMs}ms`;
    await reportToDocument('AI Answer — FiveM Architect', `${meta}\n\n${result.final}`);
  });

  register('fivemArchitect.setApiKey', async () => {
    const providerId = await pickProvider(services);
    if (!providerId) return;
    const key = await vscode.window.showInputBox({
      prompt: `API key for ${providerId} (stored in the OS keychain via Secret Storage)`,
      password: true,
      ignoreFocusOut: true,
    });
    if (!key) return;
    await services.registry.setApiKey(providerId, key.trim());
    await services.registry.updateSettings(providerId, { enabled: true });
    void vscode.window.showInformationMessage(`API key saved for ${providerId} and provider enabled.`);
  });

  register('fivemArchitect.testProvider', async () => {
    const providerId = await pickProvider(services);
    if (!providerId) return;
    const result = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: `Testing ${providerId}…` },
      () => services.registry.testConnection(providerId),
    );
    if (result.ok) void vscode.window.showInformationMessage(`✅ ${providerId}: ${result.detail}`);
    else void vscode.window.showErrorMessage(`❌ ${providerId}: ${result.detail}`);
  });

  register('fivemArchitect.startMcpServer', async () => {
    const config = vscode.workspace.getConfiguration(CONFIG_NAMESPACE);
    if (!config.get<boolean>('mcp.enabled', false)) {
      const enable = await vscode.window.showWarningMessage(
        'The MCP server exposes workspace file/terminal tools to MCP clients. Enable it?',
        'Enable',
        'Cancel',
      );
      if (enable !== 'Enable') return;
      await config.update('mcp.enabled', true, vscode.ConfigurationTarget.Global);
    }
    if (mcpProcess && !mcpProcess.killed) {
      void vscode.window.showInformationMessage('MCP server is already running.');
      return;
    }
    const { spawn } = await import('child_process');
    const serverPath = vscode.Uri.joinPath(context.extensionUri, 'dist', 'mcp-server.js').fsPath;
    const autonomy = config.get<string>('orchestration.autonomyLevel', 'ask-writes');
    mcpProcess = spawn(process.execPath, [serverPath, workspaceRoot()], {
      env: { ...process.env, FIVEM_ARCHITECT_AUTONOMY: autonomy },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    mcpProcess.stderr?.on('data', (d) => services.logger.warn(`[mcp] ${d}`));
    mcpProcess.on('exit', (code) => services.logger.info(`MCP server exited (${code})`));
    context.subscriptions.push({ dispose: () => mcpProcess?.kill() });
    void vscode.window.showInformationMessage(
      `MCP server started (stdio, autonomy: ${autonomy}). Connect your MCP client to: node "${serverPath}" "${workspaceRoot()}"`,
    );
  });
}
