import fs from 'node:fs/promises';
import path from 'node:path';
import tmp from 'tmp-promise';
import { expect, test } from 'vitest';
import { bootstrapTunarr } from '../../bootstrap.ts';
import { container } from '../../container.ts';
import { setGlobalOptionsUnchecked, setServerOptions } from '../../globals.ts';
import { copyPreMigratedDb } from '../../testing/testDbFactory.ts';
import { LocalFillerScanner } from './LocalFillerScanner.ts';

test('is built with its parent dependencies and reads only the kind folders', async () => {
  const dir = await tmp.dir({ unsafeCleanup: true });
  await copyPreMigratedDb(dir.path);
  const options = setGlobalOptionsUnchecked({
    database: dir.path,
    log_level: 'error',
    verbose: 0,
  });
  await bootstrapTunarr(options);
  setServerOptions({
    ...options,
    port: 8000,
    printRoutes: false,
    trustProxy: false,
    admin: false,
  });
  const root = path.join(dir.path, 'fillers');
  await fs.mkdir(path.join(root, 'idents'), { recursive: true });
  await fs.mkdir(path.join(root, 'multilingual'));

  const scanner = container.get<LocalFillerScanner>(LocalFillerScanner);
  const injected = scanner as unknown as Record<string, unknown>;
  for (const name of ['fillerSync', 'ffprobeStreamDetails', 'programDB']) {
    expect(injected[name], name).toBeDefined();
  }
  await expect(scanner['getRootFolders'](root)).resolves.toEqual([
    path.join(root, 'idents'),
  ]);
  await dir.cleanup();
});
