import { describe, expect, test } from 'vitest';
import { musicVideoArtist } from './musicVideoArtist.ts';

const Path = '/media/Music Videos/Queen/Queen ~ One Vision.mp4';

describe('musicVideoArtist', () => {
  test('prefers the metadata', () => {
    expect(musicVideoArtist({ Artists: ['A', 'B'], Path })).toBe('A, B');
    expect(musicVideoArtist({ Artists: [], AlbumArtist: 'C', Path })).toBe('C');
  });

  test('falls back to the folder of the file', () => {
    expect(musicVideoArtist({ Artists: [], Path })).toBe('Queen');
    expect(musicVideoArtist({ Path: 'D:\\Videos\\Queen\\One.mp4' })).toBe(
      'Queen',
    );
  });

  test('returns null with nothing to go by', () => {
    expect(musicVideoArtist({ Artists: [''], Path: 'One.mp4' })).toBeNull();
    expect(musicVideoArtist({})).toBeNull();
  });
});
