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
  font: 'DejaVu Sans',
  sizePercent: 4.5,
  order: 'artist_first',
  artistColor: '#ffffff',
  titleColor: '#ffffff',
  backdrop: 'outline',
  backdropColor: '#000000',
  backdropOpacity: 60,
  entrance: 'auto',
  slideDistancePercent: 15,
  slideSeconds: 0.6,
  fadeSeconds: 0.5,
  uppercase: false,
  artistOpacity: 100,
  titleOpacity: 100,
  secondLineScalePercent: 80,
  secondLineBold: false,
  lineDelaySeconds: 0,
};

/** Ready-made looks. Applying one leaves the overlay on or off as it was. */
export const MusicOverlayPresets = {
  classic: DefaultMusicOverlay,
  // Top right, upper case, the second line faded and trailing the first.
  mtv: {
    ...DefaultMusicOverlay,
    position: 'top-right',
    horizontalMargin: 8,
    verticalMargin: 3.25,
    startDelaySeconds: 3,
    timing: 'until_end',
    endOffsetSeconds: 9,
    font: 'Nunito',
    sizePercent: 3,
    order: 'title_first',
    artistOpacity: 56,
    backdrop: 'none',
    entrance: 'right',
    slideDistancePercent: 8,
    slideSeconds: 0.9,
    fadeSeconds: 1.8,
    uppercase: true,
    secondLineScalePercent: 100,
    secondLineBold: true,
    lineDelaySeconds: 0.3,
  },
} as const satisfies Record<string, MusicOverlay>;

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
