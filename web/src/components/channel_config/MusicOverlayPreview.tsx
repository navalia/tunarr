import { Trans } from '@lingui/react/macro';
import { PlayArrow } from '@mui/icons-material';
import { Box, Button, keyframes, Stack } from '@mui/material';
import type { MusicOverlay, Resolution } from '@tunarr/types';
import { useState } from 'react';
import { previewPlacement } from './musicOverlayPlacement.ts';

// Slide in, a short rest, slide out. The stream rests for the configured time.
const AnimationMs = 3200;

const slide = (from: string) => keyframes`
  0% { opacity: 0; transform: ${from}; }
  16% { opacity: 1; }
  19% { transform: translate(0, 0); }
  81% { transform: translate(0, 0); }
  84% { opacity: 1; }
  100% { opacity: 0; transform: ${from}; }
`;

export type MusicOverlayPreviewProps = {
  overlay: MusicOverlay;
  resolution: Resolution;
};

/** Approximates the stream: the browser does not draw text as FFmpeg does. */
export const MusicOverlayPreview = ({
  overlay,
  resolution,
}: MusicOverlayPreviewProps) => {
  // Remounting the labels restarts the animation; 0 shows them at rest.
  const [run, setRun] = useState(0);
  const { anchor, textAlign, slideFrom } = previewPlacement(overlay);

  return (
    <Stack spacing={1} sx={{ maxWidth: 420, alignItems: 'flex-start' }}>
      <Box
        sx={{
          width: '100%',
          aspectRatio: `${resolution.widthPx} / ${resolution.heightPx}`,
          containerType: 'size',
          position: 'relative',
          overflow: 'hidden',
          borderRadius: 1,
          border: 2,
          borderColor: 'grey.700',
          backgroundColor: 'grey.600',
        }}
      >
        <Box sx={{ position: 'absolute', whiteSpace: 'nowrap', ...anchor }}>
          <Box
            key={run}
            sx={{
              color: 'common.white',
              fontFamily: '"DejaVu Sans", Verdana, sans-serif',
              lineHeight: 1.2,
              textAlign,
              textShadow: '0.3cqh 0.3cqh 0.3cqh rgba(0, 0, 0, 0.8)',
              animation:
                run > 0
                  ? `${slide(slideFrom)} ${AnimationMs}ms linear`
                  : undefined,
            }}
            onAnimationEnd={() => setRun(0)}
          >
            <Box sx={{ fontSize: '4.55cqh', fontWeight: 700 }}>
              <Trans>Artist Name</Trans>
            </Box>
            <Box sx={{ fontSize: '3.64cqh' }}>
              <Trans>Song Title</Trans>
            </Box>
          </Box>
        </Box>
      </Box>
      <Button
        size="small"
        startIcon={<PlayArrow />}
        onClick={() => setRun((previous) => previous + 1)}
      >
        <Trans>Play Animation</Trans>
      </Button>
    </Stack>
  );
};
