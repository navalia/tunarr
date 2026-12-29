import type { MusicOverlay } from '@tunarr/types';

/** The side the labels come from when left to the position. */
function resolveEntrance({
  entrance,
  position,
}: Pick<MusicOverlay, 'entrance' | 'position'>) {
  if (entrance !== 'auto') {
    return entrance;
  }

  const [, column] = position.split('-');
  return column === 'left' ? 'left' : column === 'right' ? 'right' : 'bottom';
}

/**
 * Where the preview puts the labels, mirroring the server's subtitle script.
 * Offsets are container query units of the frame.
 */
export function previewPlacement(
  overlay: Pick<
    MusicOverlay,
    | 'position'
    | 'horizontalMargin'
    | 'verticalMargin'
    | 'entrance'
    | 'slideDistancePercent'
  >,
) {
  const [row, column] = overlay.position.split('-');
  const finite = (value: number) => (Number.isFinite(value) ? value : 0);
  const margin = (value: number) => `${finite(value)}%`;

  const horizontal =
    column === 'left'
      ? { left: margin(overlay.horizontalMargin) }
      : column === 'right'
        ? { right: margin(overlay.horizontalMargin) }
        : { left: '50%' };
  const vertical =
    row === 'top'
      ? { top: margin(overlay.verticalMargin) }
      : row === 'bottom'
        ? { bottom: margin(overlay.verticalMargin) }
        : { top: '50%' };

  const shiftX = column === 'center' ? '-50%' : '0';
  const shiftY = row === 'middle' ? '-50%' : '0';

  const distance = finite(overlay.slideDistancePercent);
  const offsets = {
    left: `translate(-${distance}cqw, 0)`,
    right: `translate(${distance}cqw, 0)`,
    top: `translate(0, -${distance}cqh)`,
    bottom: `translate(0, ${distance}cqh)`,
    fade: 'translate(0, 0)',
  };

  return {
    anchor: {
      ...horizontal,
      ...vertical,
      transform: `translate(${shiftX}, ${shiftY})`,
    },
    textAlign:
      column === 'left' ? 'left' : column === 'right' ? 'right' : 'center',
    slideFrom: offsets[resolveEntrance(overlay)],
  } as const;
}
