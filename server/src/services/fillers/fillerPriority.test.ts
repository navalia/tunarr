import { pickPriority, type FillerPlay } from './fillerPriority.ts';

const now = new Date(2027, 0, 1, 12).getTime();

const candidate = (
  uuid: string,
  name = `${uuid} [until 2027-02-01 00.00]`,
) => ({
  program: { uuid, externalKey: `${name}.mp4`, duration: 30_000 },
  fillerListId: `list-${uuid}`,
  listCooldownMs: 0,
});

const pick = (
  candidates: ReturnType<typeof candidate>[],
  plays: FillerPlay[] = [],
) =>
  pickPriority(candidates, {
    plays,
    repeatCooldownMs: 60_000,
    maxDurationMs: 30_000,
    airTimeOf: () => now,
    seedMs: now,
  })?.program.uuid;

const played = (uuid: string, agoMs: number): FillerPlay => ({
  programUuid: uuid,
  fillerListId: `list-${uuid}`,
  playedAt: new Date(now - agoMs),
});

describe('pickPriority', () => {
  test('ignores undated and expired fillers', () => {
    expect(
      pick([
        candidate('undated', 'undated'),
        candidate('expired', 'expired [until 2026-01-01 00.00]'),
      ]),
    ).toBeUndefined();
  });

  test('takes the least recently played one off cooldown', () => {
    expect(
      pick(
        [candidate('a'), candidate('b'), candidate('c')],
        [played('a', 120_000), played('b', 600_000), played('c', 1_000)],
      ),
    ).toBe('b');
  });

  test('respects the list cooldown', () => {
    expect(
      pick(
        [{ ...candidate('a'), listCooldownMs: 300_000 }],
        [played('a', 120_000)],
      ),
    ).toBeUndefined();
  });
});
