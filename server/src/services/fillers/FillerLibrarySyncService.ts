import { and, eq } from 'drizzle-orm';
import { inject, injectable } from 'inversify';
import { chunk, isEqual } from 'lodash-es';
import { v4 } from 'uuid';
import { FillerShow } from '../../db/schema/FillerShow.ts';
import { FillerShowContent } from '../../db/schema/FillerShowContent.ts';
import type { MediaSourceLibrary } from '../../db/schema/MediaSourceLibrary.ts';
import { Program } from '../../db/schema/Program.ts';
import type { DrizzleDBAccess } from '../../db/schema/index.ts';
import { KEYS } from '../../types/inject.ts';
import { InjectLogger } from '../../util/inject.ts';
import type { Logger } from '../../util/logging/LoggerFactory.ts';
import { fillerListName, groupByFillerFolder } from './fillerFolders.ts';

/**
 * Keeps one filler list per brand folder of a "fillers" library.
 */
@injectable()
export class FillerLibrarySyncService {
  @InjectLogger() declare private readonly logger: Logger;

  constructor(@inject(KEYS.DrizzleDB) private drizzle: DrizzleDBAccess) {}

  /**
   * Creates the lists of new folders and replaces the content of the others.
   * A list whose folder has no playable file left is not touched, so that an
   * unmounted disk never empties the lists channels use.
   */
  sync(library: Pick<MediaSourceLibrary, 'uuid' | 'externalKey'>): void {
    const files = this.drizzle
      .select({ uuid: Program.uuid, path: Program.externalKey })
      .from(Program)
      .where(and(eq(Program.libraryId, library.uuid), eq(Program.state, 'ok')))
      .all();
    const groups = groupByFillerFolder(library.externalKey, files);

    this.drizzle.transaction((tx) => {
      const now = Date.now();
      for (const [folder, programs] of groups) {
        const list = tx
          .select({ uuid: FillerShow.uuid })
          .from(FillerShow)
          .where(
            and(
              eq(FillerShow.sourceLibraryId, library.uuid),
              eq(FillerShow.sourceFolder, folder),
            ),
          )
          .get();
        const uuid = list?.uuid ?? v4();

        if (list) {
          const current = tx
            .select({ programUuid: FillerShowContent.programUuid })
            .from(FillerShowContent)
            .where(eq(FillerShowContent.fillerShowUuid, uuid))
            .orderBy(FillerShowContent.index)
            .all()
            .map((content) => content.programUuid);
          if (isEqual(current, programs)) {
            continue;
          }
          tx.delete(FillerShowContent)
            .where(eq(FillerShowContent.fillerShowUuid, uuid))
            .run();
          tx.update(FillerShow)
            .set({ updatedAt: now })
            .where(eq(FillerShow.uuid, uuid))
            .run();
        } else {
          tx.insert(FillerShow)
            .values({
              uuid,
              name: fillerListName(folder),
              createdAt: now,
              updatedAt: now,
              sourceLibraryId: library.uuid,
              sourceFolder: folder,
            })
            .run();
        }

        const content = programs.map((programUuid, index) => ({
          fillerShowUuid: uuid,
          programUuid,
          index,
        }));
        for (const batch of chunk(content, 1_000)) {
          tx.insert(FillerShowContent).values(batch).run();
        }
      }
    });
    this.logger.info(
      'Synced %d filler lists from %s',
      groups.size,
      library.externalKey,
    );
  }
}
