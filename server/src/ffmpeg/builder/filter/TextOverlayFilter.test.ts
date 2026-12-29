import dayjs from 'dayjs';
import duration from 'dayjs/plugin/duration.js';
import { describe, expect, test } from 'vitest';
import { TextOverlayFilter } from './TextOverlayFilter.ts';

dayjs.extend(duration);

describe('TextOverlayFilter', () => {
  test('burns the script as is from the start of a program', () => {
    expect(new TextOverlayFilter('/tmp/a.ass', null).filter).toBe(
      'subtitles=/tmp/a.ass',
    );
  });

  test('shifts to program time after a seek', () => {
    expect(
      new TextOverlayFilter('/tmp/a.ass', dayjs.duration(90_500)).filter,
    ).toBe('setpts=PTS+90.5/TB,subtitles=/tmp/a.ass,setpts=PTS-90.5/TB');
  });
});
