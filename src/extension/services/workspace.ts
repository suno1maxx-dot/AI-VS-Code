import * as vscode from 'vscode';

/** First workspace folder path, or an explanatory error. */
export function workspaceRoot(): string {
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (!folder) {
    throw new Error('Open a FiveM project folder first.');
  }
  return folder.uri.fsPath;
}
