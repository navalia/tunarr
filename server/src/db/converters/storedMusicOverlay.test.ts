import { MusicOverlaySchema } from '@tunarr/types/schemas';
import { describe, expect, test } from 'vitest';
import z from 'zod/v4';
import { storedMusicOverlay } from './storedMusicOverlay.ts';

const savedBeforeTiming = {
  enabled: true,
  position: 'bottom-left',
  horizontalMargin: 5,
  verticalMargin: 8,
  startDelaySeconds: 5,
  durationSeconds: 8,
  repeatBeforeEnd: true,
};

describe('storedMusicOverlay', () => {
  test('completes an older overlay so it can be sent back', () => {
    const overlay = storedMusicOverlay(savedBeforeTiming);

    expect(overlay).toEqual({
      ...savedBeforeTiming,
      timing: 'duration',
      endOffsetSeconds: 10,
    });
    expect(z.safeEncode(MusicOverlaySchema, overlay!).success).toBe(true);
  });

  test('drops a missing or unreadable overlay', () => {
    expect(storedMusicOverlay(null)).toBeUndefined();
    expect(storedMusicOverlay({ enabled: 'yes' })).toBeUndefined();
  });
});
