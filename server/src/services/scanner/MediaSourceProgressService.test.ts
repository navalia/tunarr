import { describe, expect, test } from 'vitest';
import { MediaSourceProgressService } from './MediaSourceProgressService.ts';

describe('MediaSourceProgressService', () => {
  test.each([
    [Infinity, 0],
    [NaN, 0],
    [150, 100],
    [40, 40],
  ])('reports a progress of %s as %s', (raw, reported) => {
    const service = new MediaSourceProgressService();

    service.scanProgress('library', raw);

    expect(service.getScanProgress('library')).toMatchObject({
      percentComplete: reported,
    });
  });
});
