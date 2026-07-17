import * as vscode from 'vscode';
import { MessageBridge, Services } from '../services/messageBridge';
import { buildWebviewHtml } from './webviewHtml';

/** Activity-bar sidebar hosting a compact version of the Studio app. */
export class SidebarProvider implements vscode.WebviewViewProvider {
  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly services: Services,
  ) {}

  resolveWebviewView(view: vscode.WebviewView): void {
    view.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'dist')],
    };
    view.webview.html = buildWebviewHtml(view.webview, this.extensionUri, 'assistant');
    const bridge = new MessageBridge(this.services).attach(view.webview);
    view.onDidDispose(() => bridge.dispose());
  }
}
