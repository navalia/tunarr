import { describe, expect, test } from 'vitest';
import { MusicOverlaySchema } from '@tunarr/types/schemas';
import {
  DefaultMusicOverlay,
  MusicOverlayPresets,
  toSaveableMusicOverlay,
} from './musicOverlay.ts';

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

describe('MusicOverlayPresets', () => {
  test.each(Object.entries(MusicOverlayPresets))(
    '%s passes validation',
    (_, preset) => {
      expect(MusicOverlaySchema.safeParse(preset).success).toBe(true);
    },
  );
});
