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
  const build = (overrides: Partial<MusicOverlay> = {}) =>
    musicOverlayAss(
      { ...config, repeatBeforeEnd: false, ...overrides },
      text,
      frame,
      200_000,
    ) ?? '';

  test('enters from the nearest edge, rests and leaves the same way', () => {
    const script = build();

    expect(script).toContain('PlayResX: 1920');
    expect(script).toContain('Style: Label,DejaVu Sans,49,');
    expect(script).toContain(
      '0:00:05.00,0:00:05.60,Label,,0,0,0,,{\\move(-192,933,96,933,0,600)\\fad(500,0)}{\\c&HFFFFFF&}Band',
    );
    expect(script).toContain(
      '{\\move(-192,972,96,972,0,600)\\fad(500,0)}{\\b0\\fs39\\c&HFFFFFF&}Song',
    );
    expect(script).toContain(
      '0:00:05.60,0:00:12.40,Label,,0,0,0,,{\\pos(96,972)}',
    );
    expect(script).toContain('{\\move(96,972,-192,972,0,600)\\fad(0,500)}');
  });

  test('trails the second line and styles each line', () => {
    const script = build({
      position: 'top-right',
      order: 'title_first',
      uppercase: true,
      artistOpacity: 56,
      secondLineScalePercent: 100,
      secondLineBold: true,
      lineDelaySeconds: 0.3,
    });

    expect(script).toContain(
      '0:00:05.00,0:00:05.60,Label,,0,0,0,,{\\move(2112,108,1824,108,0,600)\\fad(500,0)}{\\c&HFFFFFF&}SONG',
    );
    expect(script).toContain(
      '0:00:05.30,0:00:05.90,Label,,0,0,0,,{\\move(2112,157,1824,157,0,600)\\fad(500,0)}{\\b1\\fs49\\c&HFFFFFF&\\alpha&H70&}BAND',
    );
    expect(script).toContain('0:00:12.70,0:00:13.30');
  });

  test('follows the chosen entrance, distance and durations', () => {
    const script = build({
      entrance: 'top',
      slideDistancePercent: 50,
      slideSeconds: 0.2,
      fadeSeconds: 1,
    });

    expect(script).toContain('{\\move(96,393,96,933,0,200)\\fad(1000,0)}');
    expect(script).toContain('{\\move(96,933,96,393,800,1000)\\fad(0,1000)}');
  });

  test('only fades, or cuts, without movement', () => {
    expect(build({ entrance: 'fade' })).toContain(
      '{\\pos(96,933)\\fad(500,0)}',
    );

    const cut = build({ slideSeconds: 0, fadeSeconds: 0 });
    expect(cut.match(/^Dialogue:/gm)).toHaveLength(2);
    expect(cut).toContain('0:00:05.00,0:00:13.00');
  });

  test('anchors right and centre positions', () => {
    expect(build({ position: 'top-right' })).toContain(
      '\\move(2112,108,1824,108,0,600)',
    );
    expect(build({ position: 'bottom-center' })).toContain(
      '\\move(960,1095,960,933,0,600)',
    );
  });

  test('applies font, order, colors and backdrop', () => {
    const script = build({
      font: 'Lato',
      order: 'title_first',
      titleColor: '#ff8000',
      backdrop: 'box',
      backdropColor: '#102030',
      backdropOpacity: 100,
    });

    expect(script).toContain(
      'Style: Label,Lato,49,&H00FFFFFF,&H00302010,&H80000000,-1,3,12,0,1',
    );
    expect(script).toContain('{\\xbord12\\ybord0}{\\c&H0080FF&}Song');
    expect(script).toContain('{\\b0\\fs39\\c&HFFFFFF&}Band');
    expect(build({ backdrop: 'none' })).toContain(',-1,1,0,0,1');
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
