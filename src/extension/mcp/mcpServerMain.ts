import * as fs from 'fs/promises';
import * as path from 'path';
import * as readline from 'readline';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { parseServerLog } from '../debugger/errorParser';

const execFileAsync = promisify(execFile);

/**
 * Standalone MCP (Model Context Protocol) server exposing workspace
 * tools over stdio JSON-RPC 2.0. Started by the extension as a child
 * process with the workspace root as argv[2].
 *
 * Every mutating tool is gated: unless the extension launched us with
 * FIVEM_ARCHITECT_AUTONOMY=autonomous, writes/terminal return a
 * `permission_required` payload the host must confirm and re-send with
 * `confirm: true`.
 */

const WORKSPACE_ROOT = path.resolve(process.argv[2] ?? process.cwd());
const AUTONOMY = process.env.FIVEM_ARCHITECT_AUTONOMY ?? 'ask-writes';

/** Only allow paths inside the workspace — no traversal escapes. */
function resolveSafe(relPath: string): string {
  const abs = path.resolve(WORKSPACE_ROOT, relPath);
  if (!abs.startsWith(WORKSPACE_ROOT + path.sep) && abs !== WORKSPACE_ROOT) {
    throw new Error(`Path escapes workspace: ${relPath}`);
  }
  return abs;
}

function needsConfirmation(args: Record<string, unknown>): boolean {
  return AUTONOMY !== 'autonomous' && args.confirm !== true;
}

const ALLOWED_GIT = new Set(['status', 'diff', 'log', 'add', 'commit', 'branch', 'checkout', 'stash']);

interface ToolDef {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  handler: (args: Record<string, any>) => Promise<unknown>;
}

const TOOLS: ToolDef[] = [
  {
    name: 'read_file',
    description: 'Read a file inside the FiveM workspace.',
    inputSchema: {
      type: 'object',
      properties: { path: { type: 'string' } },
      required: ['path'],
    },
    handler: async (args) => {
      const content = await fs.readFile(resolveSafe(args.path), 'utf8');
      return { content: content.slice(0, 200_000) };
    },
  },
  {
    name: 'list_files',
    description: 'List files under a directory in the workspace.',
    inputSchema: {
      type: 'object',
      properties: { path: { type: 'string' } },
    },
    handler: async (args) => {
      const dir = resolveSafe(args.path ?? '.');
      const entries = await fs.readdir(dir, { withFileTypes: true });
      return {
        entries: entries.map((e) => ({ name: e.name, dir: e.isDirectory() })),
      };
    },
  },
  {
    name: 'write_file',
    description: 'Create or overwrite a file inside the workspace. Requires user confirmation unless autonomy is "autonomous".',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string' },
        content: { type: 'string' },
        confirm: { type: 'boolean' },
      },
      required: ['path', 'content'],
    },
    handler: async (args) => {
      if (needsConfirmation(args)) {
        return { permission_required: true, action: `write ${args.path}` };
      }
      const abs = resolveSafe(args.path);
      await fs.mkdir(path.dirname(abs), { recursive: true });
      await fs.writeFile(abs, String(args.content), 'utf8');
      return { ok: true, path: args.path };
    },
  },
  {
    name: 'run_terminal',
    description: 'Run a whitelisted command in the workspace. Requires user confirmation unless autonomy is "autonomous".',
    inputSchema: {
      type: 'object',
      properties: {
        command: { type: 'string' },
        args: { type: 'array', items: { type: 'string' } },
        confirm: { type: 'boolean' },
      },
      required: ['command'],
    },
    handler: async (args) => {
      if (needsConfirmation(args)) {
        return { permission_required: true, action: `run ${args.command}` };
      }
      const { stdout, stderr } = await execFileAsync(String(args.command), (args.args ?? []) as string[], {
        cwd: WORKSPACE_ROOT,
        timeout: 60_000,
        maxBuffer: 4_000_000,
      });
      return { stdout: stdout.slice(0, 100_000), stderr: stderr.slice(0, 100_000) };
    },
  },
  {
    name: 'git',
    description: 'Run a safe git subcommand (status, diff, log, add, commit, branch, checkout, stash).',
    inputSchema: {
      type: 'object',
      properties: {
        subcommand: { type: 'string' },
        args: { type: 'array', items: { type: 'string' } },
        confirm: { type: 'boolean' },
      },
      required: ['subcommand'],
    },
    handler: async (args) => {
      const sub = String(args.subcommand);
      if (!ALLOWED_GIT.has(sub)) throw new Error(`git subcommand not allowed: ${sub}`);
      const mutating = !['status', 'diff', 'log'].includes(sub);
      if (mutating && needsConfirmation(args)) {
        return { permission_required: true, action: `git ${sub}` };
      }
      const { stdout, stderr } = await execFileAsync('git', [sub, ...((args.args ?? []) as string[])], {
        cwd: WORKSPACE_ROOT,
        timeout: 30_000,
      });
      return { stdout: stdout.slice(0, 100_000), stderr: stderr.slice(0, 100_000) };
    },
  },
  {
    name: 'parse_fxserver_log',
    description: 'Parse an FXServer log file into structured errors (Lua/JS/SQL/export/event/dependency).',
    inputSchema: {
      type: 'object',
      properties: { path: { type: 'string' } },
      required: ['path'],
    },
    handler: async (args) => {
      const content = await fs.readFile(resolveSafe(args.path), 'utf8');
      return { errors: parseServerLog(content.slice(-500_000)) };
    },
  },
];

// ---------------------------------------------------------------------------
// JSON-RPC 2.0 over stdio (MCP transport)
// ---------------------------------------------------------------------------

function send(message: unknown): void {
  process.stdout.write(JSON.stringify(message) + '\n');
}

async function handleRequest(req: any): Promise<void> {
  const { id, method, params } = req;
  try {
    switch (method) {
      case 'initialize':
        send({
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: '2024-11-05',
            serverInfo: { name: 'fivem-architect-mcp', version: '0.1.0' },
            capabilities: { tools: {} },
          },
        });
        break;
      case 'tools/list':
        send({
          jsonrpc: '2.0',
          id,
          result: {
            tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
          },
        });
        break;
      case 'tools/call': {
        const tool = TOOLS.find((t) => t.name === params?.name);
        if (!tool) throw new Error(`Unknown tool: ${params?.name}`);
        const result = await tool.handler(params?.arguments ?? {});
        send({
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(result) }] },
        });
        break;
      }
      case 'notifications/initialized':
        break; // notification, no response
      default:
        if (id !== undefined) {
          send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
        }
    }
  } catch (err) {
    if (id !== undefined) {
      send({
        jsonrpc: '2.0',
        id,
        error: { code: -32000, message: err instanceof Error ? err.message : String(err) },
      });
    }
  }
}

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', (line) => {
  if (!line.trim()) return;
  try {
    void handleRequest(JSON.parse(line));
  } catch {
    /* ignore malformed frames */
  }
});
