import { faker } from '@faker-js/faker';
import { tag } from '@tunarr/types';
import dayjs from 'dayjs';
import { anything, instance, mock, when } from 'ts-mockito';
import type { LineupItem } from '../db/derived_types/Lineup.ts';
import type { IChannelDB } from '../db/interfaces/IChannelDB.ts';
import type { IFillerListDB } from '../db/interfaces/IFillerListDB.ts';
import type { IProgramDB } from '../db/interfaces/IProgramDB.ts';
import { calculateStartTimeOffsets } from '../db/lineupUtil.ts';
import type { ProgramPlayHistoryDB } from '../db/ProgramPlayHistoryDB.ts';
import type { MediaSourceId } from '../db/schema/base.ts';
import type { IFillerPicker } from '../services/interfaces/IFillerPicker.ts';
import {
  createChannelOrm,
  createFakeProgram,
  createFakeProgramOrm,
} from '../testing/fakes/entityCreators.ts';
import { StreamProgramCalculator } from './StreamProgramCalculator.ts';

/** A 60s break with a 10s post-roll and a 12s pre-roll, asked `elapsed` in. */
async function playBreak(elapsed: number) {
  const fillerDB = mock<IFillerListDB>();
  const channelDB = mock<IChannelDB>();
  const programDB = mock<IProgramDB>();
  const now = +dayjs(new Date(2027, 0, 10, 8));
  const channelId = faker.string.uuid();
  const mediaSourceId = tag<MediaSourceId>('source');

  const lists = (
    [
      ['post', 10_000],
      ['pre', 12_000],
    ] as const
  ).map(([title, duration]) => {
    const listId = faker.string.uuid();
    const program = {
      uuid: faker.string.uuid(),
      externalKey: `/f/${title}.mp4`,
      title,
      duration,
      mediaSourceId,
    };
    when(fillerDB.getFillerPrograms(listId)).thenResolve([
      createFakeProgramOrm(program),
    ]);
    when(programDB.getStreamProgramById(program.uuid)).thenResolve(
      createFakeProgram(program),
    );
    return listId;
  });
  const [postList = '', preList = ''] = lists;
  when(fillerDB.getFillersFromChannel(anything())).thenResolve([]);

  const lineup: LineupItem[] = [
    {
      type: 'offline',
      durationMs: 10_000,
      fillerConfig: { positions: { post: [postList] } },
    },
    { type: 'offline', durationMs: 38_000 },
    {
      type: 'offline',
      durationMs: 12_000,
      fillerConfig: { positions: { pre: [preList] } },
    },
  ];
  when(channelDB.getChannelOrm(1)).thenResolve(
    createChannelOrm({
      uuid: channelId,
      startTime: now - elapsed,
      duration: 60_000,
    }),
  );
  when(channelDB.loadLineup(channelId)).thenResolve({
    version: 1,
    items: lineup,
    startTimeOffsets: calculateStartTimeOffsets(lineup),
    lastUpdated: now,
  });
  when(channelDB.getChannelFallbackPrograms(anything())).thenResolve(
    undefined as never,
  );
  const history = mock<ProgramPlayHistoryDB>();
  when(history.getFillerHistory(anything(), anything())).thenResolve([]);

  const picker = mock<IFillerPicker>();
  when(
    picker.pickFiller(
      anything(),
      anything(),
      anything(),
      anything(),
      anything(),
    ),
  ).thenResolve({ filler: null, fillerListId: null, minimumWait: 60_000 });
  const calculator = new StreamProgramCalculator(
    instance(fillerDB),
    instance(channelDB),
    instance(programDB),
    instance(picker),
    instance(history),
  );
  const result = await calculator.getCurrentLineupItem({
    channelId: 1,
    startTime: now,
    allowSkip: false,
    recordPlayHistory: false,
  });
  return result.get().lineupItem;
}

describe('StreamProgramCalculator slot breaks', () => {
  test('opens the break with the post-roll', async () => {
    expect(await playBreak(4_000)).toMatchObject({
      type: 'commercial',
      origin: 'post',
      program: { title: 'post' },
      startOffset: 4_000,
      streamDuration: 6_000,
    });
  });

  test('is flex between the placed clips, across the items', async () => {
    expect(await playBreak(20_000)).toMatchObject({
      type: 'offline',
      streamDuration: 28_000,
    });
  });

  test('ends the break with the pre-roll', async () => {
    expect(await playBreak(50_000)).toMatchObject({
      type: 'commercial',
      origin: 'pre',
      program: { title: 'pre' },
      startOffset: 2_000,
      streamDuration: 10_000,
    });
  });
});
