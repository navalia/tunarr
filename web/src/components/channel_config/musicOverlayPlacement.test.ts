import { describe, expect, test } from 'vitest';
import { previewPlacement } from './musicOverlayPlacement.ts';

const margins = {
  horizontalMargin: 5,
  verticalMargin: 8,
  entrance: 'auto',
  slideDistancePercent: 15,
} as const;

describe('previewPlacement', () => {
  test('anchors to the margins and slides from the nearest side', () => {
    expect(previewPlacement({ ...margins, position: 'bottom-left' })).toEqual({
      anchor: { left: '5%', bottom: '8%', transform: 'translate(0, 0)' },
      textAlign: 'left',
      slideFrom: 'translate(-15cqw, 0)',
    });
    expect(
      previewPlacement({ ...margins, position: 'top-right' }).anchor,
    ).toEqual({ right: '5%', top: '8%', transform: 'translate(0, 0)' });
  });

  test('centres the middle anchor and slides it from below', () => {
    expect(previewPlacement({ ...margins, position: 'middle-center' })).toEqual(
      {
        anchor: { left: '50%', top: '50%', transform: 'translate(-50%, -50%)' },
        textAlign: 'center',
        slideFrom: 'translate(0, 15cqh)',
      },
    );
  });

  test('follows the chosen entrance', () => {
    const slideFrom = (entrance: 'top' | 'fade') =>
      previewPlacement({ ...margins, entrance, position: 'bottom-left' })
        .slideFrom;

    expect(slideFrom('top')).toBe('translate(0, -15cqh)');
    expect(slideFrom('fade')).toBe('translate(0, 0)');
  });
});
