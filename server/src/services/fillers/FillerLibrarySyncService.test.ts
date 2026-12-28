import { tag } from '@tunarr/types';
import { eq } from 'drizzle-orm';
import tmp from 'tmp-promise';
import { v4 } from 'uuid';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { bootstrapTunarr } from '../../bootstrap.ts';
import { DBAccess } from '../../db/DBAccess.ts';
import type { MediaSourceId, MediaSourceName } from '../../db/schema/base.ts';
import { FillerShow } from '../../db/schema/FillerShow.ts';
import { FillerShowContent } from '../../db/schema/FillerShowContent.ts';
import { MediaSource } from '../../db/schema/MediaSource.ts';
import { MediaSourceLibrary } from '../../db/schema/MediaSourceLibrary.ts';
import { Program } from '../../db/schema/Program.ts';
import { setGlobalOptionsUnchecked } from '../../globals.ts';
import { copyPreMigratedDb } from '../../testing/testDbFactory.ts';
import { FillerLibrarySyncService } from './FillerLibrarySyncService.ts';

describe('FillerLibrarySyncService', () => {
  let dir: tmp.DirectoryResult;
  const library = { uuid: v4(), externalKey: '/f' };
  const source = v4() as MediaSourceId;

  beforeEach(async () => {
    dir = await tmp.dir({ unsafeCleanup: true });
    await copyPreMigratedDb(dir.path);
    await bootstrapTunarr(
      setGlobalOptionsUnchecked({
        database: dir.path,
        log_level: 'error',
        verbose: 0,
      }),
    );
    const drizzle = DBAccess.instance.drizzle!;
    await drizzle.insert(MediaSource).values({
      uuid: source,
      name: tag<MediaSourceName>('Fillers'),
      accessToken: '',
      index: 0,
      type: 'local',
      mediaType: 'fillers',
      uri: '',
    });
    await drizzle.insert(MediaSourceLibrary).values({
      uuid: library.uuid,
      name: '/f',
      mediaType: 'fillers',
      mediaSourceId: source,
      externalKey: library.externalKey,
    });
  });

  afterEach(async () => {
    await DBAccess.instance.closeConnection(`${dir.path}/db.db`);
    await dir.cleanup();
  });

  async function addProgram(file: string) {
    const uuid = v4();
    await DBAccess.instance.drizzle!.insert(Program).values({
      uuid,
      duration: 1000,
      externalKey: file,
      externalSourceId: tag<MediaSourceName>('Fillers'),
      mediaSourceId: source,
      libraryId: library.uuid,
      sourceType: 'local',
      title: file,
      type: 'other_video',
      state: 'ok',
    });
    return uuid;
  }

  const lists = () =>
    DBAccess.instance
      .drizzle!.select({
        name: FillerShow.name,
        program: FillerShowContent.programUuid,
      })
      .from(FillerShow)
      .leftJoin(
        FillerShowContent,
        eq(FillerShowContent.fillerShowUuid, FillerShow.uuid),
      )
      .orderBy(FillerShowContent.index)
      .all();

  test('keeps a list per folder, and leaves it when the folder empties', async () => {
    const service = new FillerLibrarySyncService(DBAccess.instance.drizzle!);
    const first = await addProgram('/f/idents/Sky Kids/a.mp4');
    service.sync(library);
    const second = await addProgram('/f/idents/Sky Kids/b.mp4');
    service.sync(library);

    expect(lists()).toEqual([
      { name: 'Ident · Sky Kids', program: first },
      { name: 'Ident · Sky Kids', program: second },
    ]);

    await DBAccess.instance.drizzle!.update(Program).set({ state: 'missing' });
    service.sync(library);
    expect(lists()).toHaveLength(2);
  });
});
