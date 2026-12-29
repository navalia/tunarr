import { Trans, useLingui } from '@lingui/react/macro';
import { ArrowBack } from '@mui/icons-material';
import { Box, Button, Stack, Typography } from '@mui/material';
import type { MediaSourceLibrary, MediaSourceSettings } from '@tunarr/types';
import { useMemo } from 'react';
import { SearchInput } from '../search/SearchInput.tsx';
import { Segmented } from '../ui/Segmented.tsx';
import { LibraryProgramGrid } from './LibraryProgramGrid.tsx';
import { MusicVideoArtistList } from './MusicVideoArtistList.tsx';
import { artistSearchRequest } from './musicVideoArtistSearch.ts';

export type MusicVideoBrowse = {
  view?: 'all';
  artist?: string;
};

type Props = {
  mediaSource: MediaSourceSettings;
  library: MediaSourceLibrary;
  browse: MusicVideoBrowse;
  onBrowse: (next: MusicVideoBrowse) => void;
};

/**
 * A music video library divided by artist, with the flat list of every video
 * still one click away.
 */
export function MusicVideoLibraryView({
  mediaSource,
  library,
  browse,
  onBrowse,
}: Props) {
  const { t } = useLingui();
  const { artist, view } = browse;
  const artistRequest = useMemo(
    () => (artist ? artistSearchRequest(artist) : undefined),
    [artist],
  );

  if (artist) {
    return (
      <Stack gap={1}>
        <Box>
          <Button startIcon={<ArrowBack />} onClick={() => onBrowse({})}>
            <Trans>All artists</Trans>
          </Button>
        </Box>
        <Typography variant="h5">{artist}</Typography>
        <LibraryProgramGrid
          mediaSource={mediaSource}
          library={library}
          searchRequest={artistRequest}
          disableProgramSelection
        />
      </Stack>
    );
  }

  return (
    <Stack gap={2}>
      <Box>
        <Segmented
          aria-label={t`Browse by`}
          value={view ?? 'artists'}
          onChange={(next) => onBrowse(next === 'all' ? { view: next } : {})}
          options={[
            { value: 'artists', label: <Trans>Artists</Trans> },
            { value: 'all', label: <Trans>All videos</Trans> },
          ]}
        />
      </Box>
      {view === 'all' ? (
        <>
          <SearchInput libraryId={library.id} mediaType={library.mediaType} />
          <LibraryProgramGrid
            mediaSource={mediaSource}
            library={library}
            disableProgramSelection
          />
        </>
      ) : (
        <MusicVideoArtistList
          libraryId={library.id}
          onSelect={(name) => onBrowse({ artist: name })}
        />
      )}
    </Stack>
  );
}
