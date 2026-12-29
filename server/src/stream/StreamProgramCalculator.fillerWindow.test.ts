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

const Slot = 30_000;

/** A 30s pre-roll slot holding an expired clip, asked for `elapsed` in. */
function playExpired(replacementMs: number | undefined, elapsed: number) {
  return playSlot(
    'Old [until 2027-01-01 00.00]',
    'New',
    replacementMs,
    elapsed,
  );
}

/** A 30s pre-roll slot, with at most one other clip in its list. */
async function playSlot(
  scheduledName: string,
  otherName: string,
  replacementMs: number | undefined,
  elapsed: number,
  alreadyPlayed?: { name: string; duration: number },
  after: LineupItem = { type: 'offline', durationMs: Slot },
) {
  const fillerDB = mock<IFillerListDB>();
  const channelDB = mock<IChannelDB>();
  const programDB = mock<IProgramDB>();

  const now = +dayjs(new Date(2027, 0, 10, 8));
  const fillerListId = faker.string.uuid();
  const channelId = faker.string.uuid();
  const mediaSourceId = tag<MediaSourceId>('source');
  const clip = (name: string, duration: number) => ({
    uuid: faker.string.uuid(),
    externalKey: `/f/${name}.mp4`,
    title: name,
    duration,
    mediaSourceId,
  });
  const expired = clip(scheduledName, Slot);
  const replacement =
    replacementMs === undefined ? undefined : clip(otherName, replacementMs);

  const started =
    alreadyPlayed && clip(alreadyPlayed.name, alreadyPlayed.duration);

  for (const program of [expired, replacement, started]) {
    if (program) {
      when(programDB.getStreamProgramById(program.uuid)).thenResolve(
        createFakeProgram(program),
      );
    }
  }
  when(fillerDB.getFillerPrograms(fillerListId)).thenResolve(
    [expired, replacement, started].flatMap((program) =>
      program ? [createFakeProgramOrm(program)] : [],
    ),
  );
  when(fillerDB.getFillersFromChannel(anything())).thenResolve([]);

  const lineup: LineupItem[] = [
    { type: 'content', id: expired.uuid, durationMs: Slot, fillerListId },
    after,
  ];
  when(channelDB.getChannelOrm(1)).thenResolve(
    createChannelOrm({
      uuid: channelId,
      startTime: now - elapsed,
      duration: 2 * Slot,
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
  when(history.getFillerHistory(anything(), anything())).thenResolve(
    started
      ? [
          {
            programUuid: started.uuid,
            fillerListId,
            playedAt: new Date(now - elapsed),
          },
        ]
      : [],
  );

  const picker = mock<IFillerPicker>();
  when(
    picker.pickFiller(
      anything(),
      anything(),
      anything(),
      anything(),
      anything(),
    ),
  ).thenResolve({ filler: null, fillerListId: null, minimumWait: Slot });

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

describe('StreamProgramCalculator filler windows', () => {
  test('airs a valid clip of the same list in place of an expired one', async () => {
    expect(await playExpired(20_000, 5_000)).toMatchObject({
      type: 'commercial',
      origin: 'replaced',
      program: { title: 'New' },
      startOffset: 5_000,
      streamDuration: 15_000,
      infiniteLoop: false,
    });
  });

  test('turns the rest of the slot into flex after a shorter clip', async () => {
    expect(await playExpired(20_000, 22_000)).toMatchObject({
      type: 'offline',
      streamDuration: 8_000,
    });
  });

  test('turns the slot into flex when nothing is valid', async () => {
    expect(await playExpired(undefined, 0)).toMatchObject({
      type: 'offline',
      streamDuration: Slot,
      expiredTitle: 'Old [until 2027-01-01 00.00]',
    });
  });

  test('puts a dated filler in place of an undated one', async () => {
    expect(
      await playSlot('Plain', 'New [until 2027-02-01 00.00]', 30_000, 0),
    ).toMatchObject({
      type: 'commercial',
      origin: 'priority',
      program: { title: 'New [until 2027-02-01 00.00]' },
    });
  });

  // Lineup times carry fractions of a millisecond, history dates do not: the
  // play that started the slot then reads as earlier than the slot itself.
  test('keeps the same substitute when tuning in again mid-slot', async () => {
    const lineupItem = await playSlot(
      'Plain',
      'Long [until 2027-02-01 00.00]',
      30_000,
      13_000.5,
      { name: 'Short [until 2027-02-01 00.00]', duration: 13_000 },
    );

    expect(lineupItem).toMatchObject({ type: 'offline' });
  });

  const program: LineupItem = {
    type: 'content',
    id: 'film',
    durationMs: Slot,
  };
  const beforeProgram = (elapsed: number) =>
    playSlot(
      'Old [until 2027-01-01 00.00]',
      'New',
      20_000,
      elapsed,
      undefined,
      program,
    );

  test('starts with flex when a shorter substitute leads into a program', async () => {
    expect(await beforeProgram(4_000)).toMatchObject({
      type: 'offline',
      streamDuration: 6_000,
    });
  });

  test('ends a shorter substitute together with its slot', async () => {
    expect(await beforeProgram(12_000)).toMatchObject({
      type: 'commercial',
      program: { title: 'New' },
      startOffset: 2_000,
      streamDuration: 18_000,
    });
  });
});
