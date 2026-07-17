import * as vscode from 'vscode';
import { STUDIO_PANEL_VIEW_TYPE } from '../../core/constants';
import { MessageBridge, Services } from '../services/messageBridge';
import { buildWebviewHtml } from './webviewHtml';

/** Singleton full-screen Studio webview panel. */
export class StudioPanel {
  private static current: StudioPanel | undefined;
  private readonly disposables: vscode.Disposable[] = [];

  static show(extensionUri: vscode.Uri, services: Services, page = 'dashboard'): void {
    if (StudioPanel.current) {
      StudioPanel.current.panel.reveal();
      return;
    }
    const panel = vscode.window.createWebviewPanel(
      STUDIO_PANEL_VIEW_TYPE,
      'FiveM Architect AI',
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.joinPath(extensionUri, 'dist')],
      },
    );
    StudioPanel.current = new StudioPanel(panel, extensionUri, services, page);
  }

  private constructor(
    private readonly panel: vscode.WebviewPanel,
    extensionUri: vscode.Uri,
    services: Services,
    page: string,
  ) {
    panel.webview.html = buildWebviewHtml(panel.webview, extensionUri, page);
    this.disposables.push(new MessageBridge(services).attach(panel.webview));
    panel.onDidDispose(() => {
      StudioPanel.current = undefined;
      this.disposables.forEach((d) => d.dispose());
    });
  }
}
