import { describe, expect, test } from 'vitest';
import type { LineupItem } from '../../db/derived_types/Lineup.ts';
import { breakRoomFor, placeClips, slotBreakAt } from './slotBreak.ts';
import { toBreakPlaces } from './slotPlaces.ts';

const flex = (
  durationMs: number,
  positions?: Record<string, string[]>,
): LineupItem => ({
  type: 'offline',
  durationMs,
  ...(positions ? { fillerConfig: { positions } } : {}),
});
const film: LineupItem = { type: 'content', id: 'film', durationMs: 100_000 };

const clip = (uuid: string, seconds: number, name = uuid) => ({
  uuid,
  externalKey: `/f/${name}.mp4`,
  duration: seconds * 1000,
});

const breakStart = +new Date(2027, 0, 10, 21);

describe('slotBreakAt', () => {
  const items = [
    film,
    flex(10_000, { post: ['a'] }),
    flex(5_000),
    flex(20_000, { pre: ['b'] }),
    film,
  ];

  test('takes the whole run of flex between two programs', () => {
    expect(slotBreakAt(items, 2)).toEqual({
      offsetMs: 10_000,
      durationMs: 35_000,
      positions: { post: ['a'], pre: ['b'] },
    });
  });

  test('ignores flex without places', () => {
    expect(slotBreakAt([film, flex(5_000), film], 1)).toBeUndefined();
  });
});

describe('placeClips', () => {
  const programs = new Map([
    ['post', [clip('post', 10)]],
    ['tail', [clip('tail', 5)]],
    ['head', [clip('head', 8)]],
    ['pre', [clip('pre', 12)]],
  ]);
  const positions = {
    post: ['post'],
    tail: ['tail'],
    head: ['head'],
    pre: ['pre'],
  };

  test('opens with post and tail and ends on head and pre', () => {
    const placed = placeClips(
      { durationMs: 60_000, positions },
      programs,
      [],
      breakStart,
    );

    expect(placed.map((c) => [c.position, c.startMs])).toEqual([
      ['post', 0],
      ['tail', 10_000],
      ['head', 40_000],
      ['pre', 48_000],
    ]);
  });

  test('keeps pre and post when not everything fits', () => {
    const placed = placeClips(
      { durationMs: 23_000, positions },
      programs,
      [],
      breakStart,
    );

    expect(placed.map((c) => c.position)).toEqual(['post', 'pre']);
  });

  test('prefers a dated clip, then the least recently played', () => {
    const list = new Map([
      [
        'ident',
        [
          clip('plain', 10),
          clip('a', 10, 'a [until 2027-02-01 00.00]'),
          clip('b', 10, 'b [until 2027-02-01 00.00]'),
          clip('gone', 10, 'gone [until 2027-01-01 00.00]'),
        ],
      ],
    ]);

    const [placed] = placeClips(
      { durationMs: 10_000, positions: { pre: ['ident'] } },
      list,
      [
        {
          programUuid: 'a',
          fillerListId: 'ident',
          playedAt: new Date(breakStart - 60_000),
        },
      ],
      breakStart,
    );

    expect(placed?.program.uuid).toBe('b');
  });
});

describe('breakRoomFor', () => {
  test('gives the longest break of each position of a list', () => {
    const items = [
      flex(10_000, { pre: ['a'] }),
      film,
      flex(5_000, { pre: ['a'] }),
      flex(20_000),
      film,
    ];

    expect(breakRoomFor(items, 'a')).toEqual(new Map([['pre', 25_000]]));
    expect(breakRoomFor(items, 'other').size).toBe(0);
  });
});

describe('toBreakPlaces', () => {
  test('turns written slot fillers into places of the same length', () => {
    const written: LineupItem = {
      type: 'content',
      id: 'x',
      durationMs: 30_000,
      fillerListId: 'list',
      fillerType: 'pre',
    };

    expect(toBreakPlaces([written, film])).toEqual([
      flex(30_000, { pre: ['list'] }),
      film,
    ]);
    expect(toBreakPlaces([film])).toBeUndefined();
  });
});
