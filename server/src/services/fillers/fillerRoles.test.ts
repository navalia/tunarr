import type { LineupSchedule } from '@tunarr/types/api';
import { describe, expect, test } from 'vitest';
import {
  fillerRoleOf,
  slotFillerListIds,
  withoutSlotFillers,
  withoutSlotList,
  withSlotFillers,
} from './fillerRoles.ts';

const schedule = (slots: unknown[]) =>
  ({ type: 'random', slots }) as unknown as LineupSchedule;

const show = (filler?: unknown[]) => ({ type: 'show', showId: 's', filler });

const place = (fillerListId: string, position: 'head' | 'pre') => ({
  fillerListId,
  position,
  fillerOrder: 'shuffle_prefer_short' as const,
});

const fillersOf = (result: LineupSchedule | undefined) =>
  result?.slots.map((slot) => ('filler' in slot ? slot.filler : undefined));

describe('fillerRoleOf', () => {
  test('gives each folder its role', () => {
    expect(fillerRoleOf('idents/Sky')).toBe('pre');
    expect(fillerRoleOf('trailers/Sky')).toBe('post');
    expect(fillerRoleOf('commercials/Sky')).toBe('channel');
    expect(fillerRoleOf(null)).toBe('channel');
  });
});

describe('withSlotFillers', () => {
  test('adds to program slots only, keeping what is there', () => {
    const original = schedule([
      show([{ fillerListId: 'old', types: ['pre'] }]),
      { type: 'flex' },
    ]);

    const result = withSlotFillers(original, [place('ident', 'pre')], 'add');

    expect(fillersOf(result)).toEqual([
      [
        { fillerListId: 'old', types: ['pre'] },
        {
          fillerListId: 'ident',
          types: ['pre'],
          fillerOrder: 'shuffle_prefer_short',
        },
      ],
      undefined,
    ]);
    expect(fillersOf(original)?.[0]).toHaveLength(1);
  });

  test('replace takes only the assigned roles from other lists', () => {
    const result = withSlotFillers(
      schedule([
        show([
          { fillerListId: 'old', types: ['pre', 'tail'] },
          { fillerListId: 'other', types: ['pre'] },
          { fillerListId: 'trailer', types: ['post'] },
        ]),
      ]),
      [place('trailer', 'pre')],
      'replace',
    );

    expect(fillersOf(result)).toEqual([
      [
        { fillerListId: 'old', types: ['tail'] },
        {
          fillerListId: 'trailer',
          types: ['pre'],
          fillerOrder: 'shuffle_prefer_short',
        },
      ],
    ]);
  });

  test('moves a list the slot has, keeping its other uses', () => {
    const result = withSlotFillers(
      schedule([
        show([
          {
            fillerListId: 'ident',
            types: ['pre', 'fallback'],
            fillerOrder: 'uniform',
          },
        ]),
      ]),
      [place('ident', 'head')],
      'add',
    );

    expect(fillersOf(result)).toEqual([
      [
        {
          fillerListId: 'ident',
          types: ['fallback'],
          fillerOrder: 'uniform',
        },
        {
          fillerListId: 'ident',
          types: ['head'],
          fillerOrder: 'shuffle_prefer_short',
        },
      ],
    ]);
  });

  test('returns nothing when no slot airs programs', () => {
    expect(
      withSlotFillers(
        schedule([{ type: 'flex' }]),
        [place('ident', 'pre')],
        'add',
      ),
    ).toBeUndefined();
  });
});

describe('withoutSlotFillers', () => {
  const original = schedule([
    show([{ fillerListId: 'a', types: ['pre', 'post'] }]),
    {
      type: 'filler',
      fillerListId: 'b',
      order: 'uniform',
      durationWeighting: 'linear',
      decayFactor: 0,
      recoveryFactor: 0,
      startTime: 10,
    },
  ]);

  test('takes one role off and leaves filler slots', () => {
    const result = withoutSlotFillers(original, 'pre');

    expect(fillersOf(result)?.[0]).toEqual([
      { fillerListId: 'a', types: ['post'] },
    ]);
    expect(result.slots[1]).toEqual(original.slots[1]);
  });

  test('takes head and tail off like the other positions', () => {
    const slots = schedule([
      show([{ fillerListId: 'a', types: ['head', 'tail'] }]),
    ]);

    expect(fillersOf(withoutSlotFillers(slots, 'head'))).toEqual([
      [{ fillerListId: 'a', types: ['tail'] }],
    ]);
    expect(fillersOf(withoutSlotFillers(slots, 'tail'))).toEqual([
      [{ fillerListId: 'a', types: ['head'] }],
    ]);
  });

  test('all leaves only programming and timing', () => {
    const result = withoutSlotFillers(original, 'all');

    expect(result.slots).toEqual([
      { type: 'show', showId: 's' },
      { type: 'flex', startTime: 10 },
    ]);
    expect([...slotFillerListIds(original)]).toEqual(['a', 'b']);
  });
});

describe('withoutSlotList', () => {
  test('takes the list off the slots and leaves the others', () => {
    const schedule = {
      type: 'random',
      slots: [
        {
          type: 'show',
          filler: [
            { fillerListId: 'gone', types: ['pre'] },
            { fillerListId: 'kept', types: ['post'] },
          ],
        },
        { type: 'filler', fillerListId: 'gone', order: 'shuffle_prefer_short' },
      ],
    } as unknown as LineupSchedule;

    expect(withoutSlotList(schedule, 'gone').slots).toEqual([
      { type: 'show', filler: [{ fillerListId: 'kept', types: ['post'] }] },
      { type: 'flex' },
    ]);
  });
});
