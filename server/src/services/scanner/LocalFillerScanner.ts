import { inject, injectable, injectFromBase } from 'inversify';
import path from 'node:path';
import { Result } from '../../types/result.ts';
import { fileExists } from '../../util/fsUtil.ts';
import { FillerKindFolders } from '../fillers/fillerFolders.ts';
import { FillerLibrarySyncService } from '../fillers/FillerLibrarySyncService.ts';
import type { LocalScanContext } from './FileSystemScanner.ts';
import { LocalOtherVideoScanner } from './LocalOtherVideoScanner.ts';

/**
 * Scans a "fillers" library: its videos are other videos, read only from the
 * commercials, idents and trailers folders, and grouped into filler lists.
 */
@injectable()
// The dependencies of the parent's constructor and fields are its own.
@injectFromBase({ extendConstructorArguments: true, extendProperties: true })
export class LocalFillerScanner extends LocalOtherVideoScanner {
  @inject(FillerLibrarySyncService)
  private fillerSync!: FillerLibrarySyncService;

  protected override async getRootFolders(root: string): Promise<string[]> {
    const folders: string[] = [];
    for (const name of Object.keys(FillerKindFolders)) {
      const folder = path.join(root, name);
      if (await fileExists(folder)) {
        folders.push(folder);
      }
    }
    if (folders.length === 0) {
      this.logger.warn(
        'No commercials, idents or trailers folder in %s; nothing to scan',
        root,
      );
    }
    return folders;
  }

  override async scanPath(context: LocalScanContext): Promise<Result<void>> {
    const scanned = await super.scanPath(context);
    if (scanned.isFailure() || this.state === 'canceled') {
      return scanned;
    }
    const synced = Result.attempt(() => this.fillerSync.sync(context.library));
    synced.ifError((error) =>
      this.logger.error(
        error,
        'Failed to sync the filler lists of %s',
        context.library.externalKey,
      ),
    );
    return synced;
  }
}
