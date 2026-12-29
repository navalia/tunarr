import { describe, expect, test } from 'vitest';
import { DefaultMusicOverlay, toSaveableMusicOverlay } from './musicOverlay.ts';

describe('toSaveableMusicOverlay', () => {
  test('keeps valid values and omits a missing overlay', () => {
    const overlay = { ...DefaultMusicOverlay, durationSeconds: 12 };

    expect(toSaveableMusicOverlay(overlay)).toEqual(overlay);
    expect(toSaveableMusicOverlay(undefined)).toBeUndefined();
  });

  test('falls back to the defaults on invalid values', () => {
    expect(
      toSaveableMusicOverlay({
        ...DefaultMusicOverlay,
        enabled: true,
        verticalMargin: NaN,
      }),
    ).toEqual({ ...DefaultMusicOverlay, enabled: true });
  });
});
