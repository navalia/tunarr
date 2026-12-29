import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const MaxAgeMs = 24 * 60 * 60 * 1000;

export const OverlayScriptDirectory = path.join(os.tmpdir(), 'tunarr-overlays');

/**
 * Writes a script under a name derived from its content, so sessions playing
 * the same video share it. Scripts unused for a day are removed on the way.
 *
 * @returns the script path.
 * @throws when the directory or the file cannot be written.
 */
export async function writeOverlayScript(
  content: string,
  directory: string = OverlayScriptDirectory,
): Promise<string> {
  await fs.mkdir(directory, { recursive: true });

  const name = `${createHash('sha1').update(content).digest('hex')}.ass`;
  const scriptPath = path.join(directory, name);
  await fs.writeFile(scriptPath, content, 'utf-8');

  const oldest = Date.now() - MaxAgeMs;
  for (const entry of await fs.readdir(directory)) {
    const entryPath = path.join(directory, entry);
    // Another session may prune the same file first.
    const stats = await fs.stat(entryPath).catch(() => null);
    if (stats && stats.mtimeMs < oldest) {
      await fs.rm(entryPath, { force: true });
    }
  }

  return scriptPath;
}
