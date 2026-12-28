import type { LineupSchedule } from '@tunarr/types/api';
import { describe, expect, test } from 'vitest';
import { fillerRoleOf, withSlotFillers } from './fillerRoles.ts';

const schedule = (slots: unknown[]) =>
  ({ type: 'random', slots }) as unknown as LineupSchedule;

const show = (filler?: unknown[]) => ({ type: 'show', showId: 's', filler });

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

    const result = withSlotFillers(
      original,
      [{ fillerListId: 'ident', role: 'pre' }],
      'add',
    );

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
      [{ fillerListId: 'trailer', role: 'pre' }],
      'replace',
    );

    expect(fillersOf(result)).toEqual([
      [
        { fillerListId: 'old', types: ['tail'] },
        { fillerListId: 'trailer', types: ['post', 'pre'] },
      ],
    ]);
  });

  test('returns nothing when no slot airs programs', () => {
    expect(
      withSlotFillers(
        schedule([{ type: 'flex' }]),
        [{ fillerListId: 'ident', role: 'pre' }],
        'add',
      ),
    ).toBeUndefined();
  });
});
