import type { MusicOverlay } from '@tunarr/types';

/**
 * Where the preview puts the labels, mirroring the server's subtitle script:
 * they rest at the anchor and slide from the nearest side edge, or from below
 * in the centre column. Offsets are container query units of the frame.
 */
export function previewPlacement(
  overlay: Pick<
    MusicOverlay,
    'position' | 'horizontalMargin' | 'verticalMargin'
  >,
) {
  const [row, column] = overlay.position.split('-');
  const margin = (value: number) => `${Number.isFinite(value) ? value : 0}%`;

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

  return {
    anchor: {
      ...horizontal,
      ...vertical,
      transform: `translate(${shiftX}, ${shiftY})`,
    },
    textAlign:
      column === 'left' ? 'left' : column === 'right' ? 'right' : 'center',
    slideFrom:
      column === 'left'
        ? 'translate(-16.67cqw, 0)'
        : column === 'right'
          ? 'translate(16.67cqw, 0)'
          : 'translate(0, 10cqh)',
  } as const;
}
