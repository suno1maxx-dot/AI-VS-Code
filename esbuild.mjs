import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');
const production = process.argv.includes('--production');

/** Extension host bundle (Node / CommonJS, `vscode` provided by the host). */
const extensionCtx = {
  entryPoints: ['src/extension/extension.ts'],
  bundle: true,
  outfile: 'dist/extension.js',
  external: ['vscode'],
  platform: 'node',
  target: 'node18',
  format: 'cjs',
  sourcemap: !production,
  minify: production,
};

/** Standalone MCP server (spawned as a child process, no `vscode` dependency). */
const mcpCtx = {
  entryPoints: ['src/extension/mcp/mcpServerMain.ts'],
  bundle: true,
  outfile: 'dist/mcp-server.js',
  platform: 'node',
  target: 'node18',
  format: 'cjs',
  sourcemap: !production,
  minify: production,
};

/** Webview React application. */
const webviewCtx = {
  entryPoints: ['src/webview/main.tsx'],
  bundle: true,
  outfile: 'dist/webview.js',
  platform: 'browser',
  target: 'es2022',
  format: 'iife',
  jsx: 'automatic',
  sourcemap: !production,
  minify: production,
  define: { 'process.env.NODE_ENV': production ? '"production"' : '"development"' },
};

if (watch) {
  const contexts = await Promise.all([
    esbuild.context(extensionCtx),
    esbuild.context(mcpCtx),
    esbuild.context(webviewCtx),
  ]);
  await Promise.all(contexts.map((c) => c.watch()));
  console.log('[esbuild] watching…');
} else {
  await Promise.all([
    esbuild.build(extensionCtx),
    esbuild.build(mcpCtx),
    esbuild.build(webviewCtx),
  ]);
  console.log('[esbuild] build complete');
}
