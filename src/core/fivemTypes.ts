/**
 * FiveM project-model types shared between the scanner, the generators
 * and the webview. No Node/VS Code imports allowed here.
 */

export type FrameworkId = 'esx' | 'qbcore' | 'qbox' | 'chimera' | 'custom' | 'unknown';

export interface FrameworkDetection {
  framework: FrameworkId;
  confidence: number;
  evidence: string[];
}

export interface FxManifest {
  fxVersion?: string;
  game?: string;
  author?: string;
  description?: string;
  version?: string;
  clientScripts: string[];
  serverScripts: string[];
  sharedScripts: string[];
  dependencies: string[];
  provides: string[];
  uiPage?: string;
  files: string[];
  exports: string[];
  serverExports: string[];
  lua54?: boolean;
}

export interface ResourceInfo {
  name: string;
  path: string;
  manifest: FxManifest;
  /** Events registered (RegisterNetEvent / RegisterServerEvent / AddEventHandler). */
  registeredEvents: EventRef[];
  /** Events triggered (TriggerEvent / TriggerServerEvent / TriggerClientEvent). */
  triggeredEvents: EventRef[];
  exports: ExportRef[];
  sqlFiles: string[];
  nuiFiles: string[];
  lineCount: number;
}

export interface EventRef {
  name: string;
  side: 'client' | 'server' | 'shared';
  file: string;
  line: number;
  kind: 'register' | 'trigger';
}

export interface ExportRef {
  name: string;
  side: 'client' | 'server' | 'shared';
  file: string;
  line: number;
}

export interface ProjectMap {
  root: string;
  framework: FrameworkDetection;
  resources: ResourceInfo[];
  /** Well-known dependencies present in the project (ox_lib, oxmysql…). */
  knownDependencies: string[];
  /** resource name -> resources it depends on. */
  dependencyGraph: Record<string, string[]>;
  /** Events triggered somewhere but never registered anywhere. */
  orphanEvents: EventRef[];
  scannedAt: string;
  totalLines: number;
}

export type FindingSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export interface Finding {
  id: string;
  severity: FindingSeverity;
  title: string;
  detail: string;
  file: string;
  line: number;
  snippet?: string;
  suggestion?: string;
  category: string;
}

export interface AnalysisReport {
  kind: 'security' | 'performance';
  generatedAt: string;
  findings: Finding[];
  summary: { critical: number; high: number; medium: number; low: number; info: number };
}

export type ResourceKind = 'job' | 'ui' | 'system' | 'script' | 'vehicle' | 'mapping' | 'clothing';

export interface ResourceGenerationOptions {
  name: string;
  kind: ResourceKind;
  framework: FrameworkId;
  description: string;
  withNui: boolean;
  withSql: boolean;
  withLocales: boolean;
}

export interface ParsedServerError {
  kind: 'lua' | 'js' | 'sql' | 'export' | 'event' | 'dependency' | 'unknown';
  message: string;
  resource?: string;
  file?: string;
  line?: number;
  raw: string;
}
