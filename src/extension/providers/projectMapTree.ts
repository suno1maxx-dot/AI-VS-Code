import * as vscode from 'vscode';
import { ProjectMap, ResourceInfo } from '../../core/fivemTypes';

type Node =
  | { kind: 'summary'; label: string }
  | { kind: 'resource'; resource: ResourceInfo }
  | { kind: 'detail'; label: string; description?: string };

/** Tree view rendering the last project scan in the activity bar. */
export class ProjectMapTree implements vscode.TreeDataProvider<Node> {
  private readonly emitter = new vscode.EventEmitter<Node | undefined>();
  readonly onDidChangeTreeData = this.emitter.event;
  private map: ProjectMap | undefined;

  setMap(map: ProjectMap): void {
    this.map = map;
    this.emitter.fire(undefined);
  }

  getTreeItem(node: Node): vscode.TreeItem {
    switch (node.kind) {
      case 'summary': {
        const item = new vscode.TreeItem(node.label);
        item.iconPath = new vscode.ThemeIcon('graph');
        return item;
      }
      case 'resource': {
        const item = new vscode.TreeItem(
          node.resource.name,
          vscode.TreeItemCollapsibleState.Collapsed,
        );
        item.description = `${node.resource.lineCount} lines`;
        item.iconPath = new vscode.ThemeIcon('package');
        return item;
      }
      case 'detail': {
        const item = new vscode.TreeItem(node.label);
        item.description = node.description;
        item.iconPath = new vscode.ThemeIcon('symbol-event');
        return item;
      }
    }
  }

  getChildren(node?: Node): Node[] {
    if (!this.map) {
      return [{ kind: 'summary', label: 'Run "Analyze Project" to build the map' }];
    }
    if (!node) {
      return [
        {
          kind: 'summary',
          label: `Framework: ${this.map.framework.framework} (${Math.round(this.map.framework.confidence * 100)}%)`,
        },
        { kind: 'summary', label: `Dependencies: ${this.map.knownDependencies.join(', ') || 'none detected'}` },
        { kind: 'summary', label: `Orphan events: ${this.map.orphanEvents.length}` },
        ...this.map.resources.map((resource) => ({ kind: 'resource' as const, resource })),
      ];
    }
    if (node.kind === 'resource') {
      const r = node.resource;
      return [
        { kind: 'detail', label: `events registered: ${r.registeredEvents.length}` },
        { kind: 'detail', label: `events triggered: ${r.triggeredEvents.length}` },
        { kind: 'detail', label: `exports: ${r.exports.length}`, description: r.exports.map((e) => e.name).slice(0, 5).join(', ') },
        { kind: 'detail', label: `dependencies: ${r.manifest.dependencies.join(', ') || 'none'}` },
        ...(r.manifest.uiPage ? [{ kind: 'detail' as const, label: `NUI: ${r.manifest.uiPage}` }] : []),
        ...(r.sqlFiles.length ? [{ kind: 'detail' as const, label: `SQL: ${r.sqlFiles.join(', ')}` }] : []),
      ];
    }
    return [];
  }
}
