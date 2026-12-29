import type { StreamLineupItem } from '@/db/derived_types/StreamLineup.js';
import type { MusicOverlay } from '@tunarr/types';
import { describe, expect, test } from 'vitest';
import { resolveMusicOverlay } from './musicOverlay.ts';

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

function item(type: 'program' | 'commercial', programType: string) {
  return {
    type,
    program: {
      type: programType,
      title: 'Song',
      artistName: 'Band',
      duration: 1000,
    },
  } as unknown as StreamLineupItem;
}

const resolve = (
  lineupItem: StreamLineupItem,
  musicOverlay: MusicOverlay | null = config,
  disableChannelOverlay = false,
) =>
  resolveMusicOverlay({
    channel: { musicOverlay },
    transcodeConfig: { disableChannelOverlay },
    lineupItem,
  });

describe('resolveMusicOverlay', () => {
  test('labels a scheduled music video', () => {
    expect(resolve(item('program', 'music_video'))).toEqual({
      config,
      title: 'Song',
      artist: 'Band',
      programDurationMs: 1000,
    });
  });

  test('leaves everything else alone', () => {
    const video = item('program', 'music_video');
    expect(resolve(item('program', 'movie'))).toBeUndefined();
    expect(resolve(item('commercial', 'music_video'))).toBeUndefined();
    expect(resolve(video, null)).toBeUndefined();
    expect(resolve(video, { ...config, enabled: false })).toBeUndefined();
    expect(resolve(video, config, true)).toBeUndefined();
  });
});
