import { FrameSize } from '@/ffmpeg/builder/types.js';
import type { MusicOverlay } from '@tunarr/types';
import { describe, expect, test } from 'vitest';
import { musicOverlayAss, overlayWindows } from './musicOverlayAss.ts';

const config: MusicOverlay = {
  enabled: true,
  position: 'bottom-left',
  horizontalMargin: 5,
  verticalMargin: 10,
  startDelaySeconds: 5,
  timing: 'duration',
  durationSeconds: 8,
  endOffsetSeconds: 10,
  repeatBeforeEnd: true,
};

const frame = FrameSize.withDimensions(1920, 1080);
const text = { title: 'Song', artist: 'Band' };

describe('overlayWindows', () => {
  test('shows the labels after the delay and again before the end', () => {
    expect(overlayWindows(config, 200_000)).toEqual([
      { startMs: 5_000, endMs: 13_000 },
      { startMs: 187_000, endMs: 195_000 },
    ]);
  });

  test('drops the repeat when it would overlap or is turned off', () => {
    expect(overlayWindows(config, 20_000)).toHaveLength(1);
    expect(
      overlayWindows({ ...config, repeatBeforeEnd: false }, 200_000),
    ).toHaveLength(1);
  });

  test('stays up until before the end, without a repeat', () => {
    const untilEnd: MusicOverlay = { ...config, timing: 'until_end' };

    expect(overlayWindows(untilEnd, 200_000)).toEqual([
      { startMs: 5_000, endMs: 190_000 },
    ]);
    expect(overlayWindows(untilEnd, 15_000)).toEqual([]);
  });

  test('clamps to short videos', () => {
    expect(overlayWindows(config, 8_000)).toEqual([
      { startMs: 5_000, endMs: 8_000 },
    ]);
    expect(overlayWindows(config, 4_000)).toEqual([]);
  });
});

describe('musicOverlayAss', () => {
  test('slides in from the nearest edge, rests and slides back out', () => {
    const script = musicOverlayAss(
      { ...config, repeatBeforeEnd: false },
      text,
      frame,
      200_000,
    );

    expect(script).toContain('PlayResX: 1920');
    expect(script).toContain(
      '0:00:05.00,0:00:05.60,Label,,0,0,0,,{\\move(-224,972,96,972)\\fad(500,0)}Band\\N{\\b0\\fs39}Song',
    );
    expect(script).toContain(
      '0:00:05.60,0:00:12.40,Label,,0,0,0,,{\\pos(96,972)}',
    );
    expect(script).toContain('{\\move(96,972,-224,972)\\fad(0,500)}');
  });

  test('anchors right and centre positions', () => {
    expect(
      musicOverlayAss(
        { ...config, position: 'top-right' },
        text,
        frame,
        200_000,
      ),
    ).toContain('\\move(2144,108,1824,108)');
    expect(
      musicOverlayAss(
        { ...config, position: 'bottom-center' },
        text,
        frame,
        200_000,
      ),
    ).toContain('\\move(960,1080,960,972)');
  });

  test('strips override tags from metadata', () => {
    const script = musicOverlayAss(
      config,
      { title: '{\\pos(0,0)}Song\nTwo', artist: '' },
      frame,
      200_000,
    );

    expect(script).toContain('pos(0,0)Song Two');
    expect(script).not.toContain('{\\pos(0,0)}');
  });

  test('returns nothing without text', () => {
    expect(
      musicOverlayAss(config, { title: ' ', artist: '' }, frame, 200_000),
    ).toBeUndefined();
  });
});
