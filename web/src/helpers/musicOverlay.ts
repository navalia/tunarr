import type { MusicOverlay } from '@tunarr/types';
import { MusicOverlaySchema } from '@tunarr/types/schemas';

export const DefaultMusicOverlay: MusicOverlay = {
  enabled: false,
  position: 'bottom-left',
  horizontalMargin: 5,
  verticalMargin: 8,
  startDelaySeconds: 5,
  timing: 'duration',
  durationSeconds: 8,
  endOffsetSeconds: 10,
  repeatBeforeEnd: true,
};

/**
 * Fields hidden in the form skip validation, so invalid values are replaced
 * with the defaults instead of reaching the server.
 */
export function toSaveableMusicOverlay(
  overlay: MusicOverlay | undefined,
): MusicOverlay | undefined {
  if (!overlay) {
    return;
  }

  const parsed = MusicOverlaySchema.safeParse(overlay);
  return parsed.success
    ? parsed.data
    : { ...DefaultMusicOverlay, enabled: overlay.enabled };
}
