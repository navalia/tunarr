import { plural } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import {
  Box,
  LinearProgress,
  List,
  ListItemButton,
  ListItemText,
  Typography,
} from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { getApiMediaLibrariesByLibraryIdArtistsOptions } from '../../generated/@tanstack/react-query.gen.ts';

type Props = {
  libraryId: string;
  onSelect: (artist: string) => void;
};

/** The artists of a music video library, each with its number of videos. */
export function MusicVideoArtistList({ libraryId, onSelect }: Props) {
  const { data: artists, isError } = useQuery(
    getApiMediaLibrariesByLibraryIdArtistsOptions({ path: { libraryId } }),
  );

  if (isError) {
    return (
      <Typography color="error">
        <Trans>Could not load the artists of this library.</Trans>
      </Typography>
    );
  }

  if (!artists) {
    return <LinearProgress />;
  }

  if (artists.length === 0) {
    return (
      <Typography>
        <Trans>
          No artists yet. Run a force scan of this library to read them.
        </Trans>
      </Typography>
    );
  }

  return (
    <Box>
      <Typography textAlign="right" variant="subtitle2">
        <Trans>Artists: {artists.length}</Trans>
      </Typography>
      <List
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
          columnGap: 2,
        }}
      >
        {artists.map(({ name, videoCount }) => (
          <ListItemButton key={name} divider onClick={() => onSelect(name)}>
            <ListItemText
              primary={name}
              secondary={plural(videoCount, {
                one: '# video',
                other: '# videos',
              })}
            />
          </ListItemButton>
        ))}
      </List>
    </Box>
  );
}
