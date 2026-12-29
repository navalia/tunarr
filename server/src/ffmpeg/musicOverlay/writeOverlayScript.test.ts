import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { writeOverlayScript } from './writeOverlayScript.ts';

describe('writeOverlayScript', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'overlay-test-'));
  });

  afterEach(async () => {
    await fs.rm(directory, { recursive: true, force: true });
  });

  test('shares a file per content and prunes old ones', async () => {
    const stale = path.join(directory, 'stale.ass');
    await fs.writeFile(stale, '');
    const twoDaysAgo = new Date(Date.now() - 48 * 60 * 60 * 1000);
    await fs.utimes(stale, twoDaysAgo, twoDaysAgo);

    const first = await writeOverlayScript('a', directory);
    const again = await writeOverlayScript('a', directory);

    expect(again).toBe(first);
    expect(await fs.readFile(first, 'utf-8')).toBe('a');
    expect(await fs.readdir(directory)).toEqual([path.basename(first)]);
  });
});
