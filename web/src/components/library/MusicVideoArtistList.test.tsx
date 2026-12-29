import { renderWithProviders, screen } from '@/test/utils';
import { describe, expect, test, vi } from 'vitest';
import { MusicVideoArtistList } from './MusicVideoArtistList.tsx';
import { artistSearchRequest } from './musicVideoArtistSearch.ts';

vi.mock('../../generated/@tanstack/react-query.gen.ts', () => ({
  getApiMediaLibrariesByLibraryIdArtistsOptions: () => ({
    queryKey: ['artists'],
    queryFn: () => Promise.resolve([{ name: 'Muse', videoCount: 2 }]),
  }),
}));

describe('MusicVideoArtistList', () => {
  test('lists artists with their video count and opens one', async () => {
    const onSelect = vi.fn();
    const { user } = renderWithProviders(
      <MusicVideoArtistList libraryId="library" onSelect={onSelect} />,
    );

    const artist = await screen.findByRole('button', { name: /Muse/ });
    expect(artist).toHaveTextContent('2 videos');

    await user.click(artist);
    expect(onSelect).toHaveBeenCalledWith('Muse');
  });
});

describe('artistSearchRequest', () => {
  test('limits the search to the music videos of the artist', () => {
    expect(artistSearchRequest('Muse').filter).toMatchObject({
      op: 'and',
      children: [
        { fieldSpec: { key: 'type', value: ['music_video'] } },
        { fieldSpec: { key: 'artistName', value: ['Muse'] } },
      ],
    });
  });
});
