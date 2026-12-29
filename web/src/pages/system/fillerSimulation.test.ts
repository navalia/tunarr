import { describe, expect, test } from 'vitest';
import { revealedEntries } from './fillerSimulation.ts';

const entries = [
  { startMs: 0, durationMs: 10, kind: 'program' as const },
  { startMs: 10, durationMs: 10, kind: 'flex' as const },
];

describe('revealedEntries', () => {
  test('reveals an entry when the clock reaches it', () => {
    expect(revealedEntries(entries, 9).revealed).toHaveLength(1);
    expect(revealedEntries(entries, 10)).toEqual({
      revealed: entries,
      onAirIndex: 1,
    });
  });

  test('has nothing on air past the end', () => {
    expect(revealedEntries(entries, 20).onAirIndex).toBeUndefined();
  });
});
