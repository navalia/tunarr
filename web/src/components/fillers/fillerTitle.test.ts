import { describe, expect, test } from 'vitest';
import { splitFillerTitle } from './fillerTitle.ts';

describe('splitFillerTitle', () => {
  test('takes the tags out of the title of a dated filler', () => {
    const name = 'Endgame [until 2027-01-02 15.00]';
    expect(splitFillerTitle(name, `/f/${name}.mp4`)).toEqual({
      title: 'Endgame',
      window: { until: new Date(2027, 0, 2, 15).getTime() },
    });
  });

  test('leaves other programs alone', () => {
    expect(splitFillerTitle('Heat', undefined)).toEqual({ title: 'Heat' });
  });
});
