import * as fs from 'fs/promises';
import * as path from 'path';
import { ResourceGenerationOptions } from '../../../core/fivemTypes';
import { buildFiles } from './templates';

/**
 * Writes a complete resource skeleton to disk. Refuses to overwrite an
 * existing resource directory so a typo can't destroy user work.
 */
export async function generateResource(
  workspaceRoot: string,
  opts: ResourceGenerationOptions,
): Promise<string[]> {
  if (!/^[a-z0-9_-]+$/i.test(opts.name)) {
    throw new Error('Resource name must only contain letters, digits, "-" and "_".');
  }
  const resourceDir = path.join(workspaceRoot, opts.name);
  try {
    await fs.access(resourceDir);
    throw new Error(`Directory already exists: ${resourceDir}`);
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Directory already exists')) throw err;
  }

  const files = buildFiles(opts);
  const created: string[] = [];
  for (const file of files) {
    const abs = path.join(resourceDir, file.relPath);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, file.content, 'utf8');
    created.push(path.relative(workspaceRoot, abs));
  }
  return created;
}
