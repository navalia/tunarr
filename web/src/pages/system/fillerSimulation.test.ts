import { describe, expect, test } from 'vitest';
import { formatSimulationLog, revealedEntries } from './fillerSimulation.ts';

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

describe('formatSimulationLog', () => {
  test('writes one row per event and explains the kinds used', () => {
    const log = formatSimulationLog(
      { channel: '1 - Uno', from: 0, hours: 1, clockMs: 20 },
      [{ startMs: 0, durationMs: 7_000, kind: 'flex', title: 'a | b' }],
    );

    expect(log).toContain('- channel: 1 - Uno');
    expect(log).toContain(
      '- flex: filler picked at random during a flex break',
    );
    expect(log).toMatch(/\| 1 \| [^|]+ \| 7 \| flex \| a \\\| b \|/);
    expect(log).not.toContain('- program:');
  });
});
