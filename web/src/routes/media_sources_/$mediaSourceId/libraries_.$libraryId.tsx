import { Trans } from '@lingui/react/macro';
import { Box, Stack, Typography } from '@mui/material';
import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod/v4';
import { ProgramViewToggleButton } from '../../../components/base/ProgramViewToggleButton.tsx';
import { LibraryProgramGrid } from '../../../components/library/LibraryProgramGrid.tsx';
import { MusicVideoLibraryView } from '../../../components/library/MusicVideoLibraryView.tsx';
import { SearchInput } from '../../../components/search/SearchInput.tsx';
import {
  MediaSourceLibraryQueryOpts,
  useMediaSourceLibrary,
} from '../../../hooks/media-sources/mediaSourceLibraryHooks.ts';
import { setSearchRequest } from '../../../store/programmingSelector/actions.ts';

// Music video libraries keep the open artist in the URL, so going back from a
// video returns to it.
const browseSchema = z.object({
  view: z.literal('all').optional().catch(undefined),
  artist: z.string().optional().catch(undefined),
});

export const Route = createFileRoute(
  '/media_sources_/$mediaSourceId/libraries_/$libraryId',
)({
  component: MediaSourceBrowserPage,
  validateSearch: (search) => browseSchema.parse(search),
  loader: async ({ context, params: { libraryId } }) => {
    await context.queryClient.ensureQueryData(
      MediaSourceLibraryQueryOpts(libraryId),
    );
    setSearchRequest(null);
  },
});

function MediaSourceBrowserPage() {
  const { libraryId } = Route.useParams();
  const browse = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: library } = useMediaSourceLibrary(libraryId);

  return (
    <Box>
      <Box sx={{ mb: 2 }}>
        <Typography variant="h4" sx={{ display: 'inline-flex', width: '100%' }}>
          <span>
            <Trans>Media Source: "{library.mediaSource.name}"</Trans>
          </span>
          <ProgramViewToggleButton sx={{ ml: { sm: undefined, md: 'auto' } }} />
        </Typography>
        <Typography variant="subtitle1">
          <Trans>Library: {library.name}</Trans>
        </Typography>
        <Typography variant="subtitle1">
          <Trans>
            Search is currently scoped to this Media Source Library.
          </Trans>
        </Typography>
      </Box>
      {library.mediaType === 'music_videos' ? (
        <MusicVideoLibraryView
          mediaSource={library.mediaSource}
          library={library}
          browse={browse}
          onBrowse={(search) => void navigate({ search })}
        />
      ) : (
        <Stack gap={2}>
          <SearchInput libraryId={libraryId} mediaType={library.mediaType} />
          <LibraryProgramGrid
            mediaSource={library.mediaSource}
            library={library}
            disableProgramSelection
          />
        </Stack>
      )}
    </Box>
  );
}
