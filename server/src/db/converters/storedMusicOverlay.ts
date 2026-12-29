import type { MusicOverlay } from '@tunarr/types';
import { MusicOverlaySchema } from '@tunarr/types/schemas';

/**
 * Fills in settings added after a channel was saved. Responses are encoded
 * without applying schema defaults, so a missing field fails the whole request.
 *
 * @returns undefined when there is no overlay or it cannot be read.
 */
export function storedMusicOverlay(stored: unknown): MusicOverlay | undefined {
  return MusicOverlaySchema.safeParse(stored).data;
}
