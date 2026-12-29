import { Trans } from '@lingui/react/macro';
import { PlayArrow } from '@mui/icons-material';
import { Box, Button, keyframes, Stack } from '@mui/material';
import type { MusicOverlay, Resolution } from '@tunarr/types';
import { type ReactNode, useEffect, useState } from 'react';
import { previewPlacement } from './musicOverlayPlacement.ts';

const RestMs = 2000;

const move = (from: string) => keyframes`
  from { transform: ${from}; }
  to { transform: translate(0, 0); }
`;

const appear = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

function seconds(value: number) {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function hexWithOpacity(hex: string, opacity: number) {
  const alpha = Math.round((Math.min(100, Math.max(0, opacity)) / 100) * 255);
  return `${hex}${(Number.isFinite(alpha) ? alpha : 0).toString(16).padStart(2, '0')}`;
}

type PreviewLine = { text: ReactNode; color: string; opacity: number };

export type MusicOverlayPreviewProps = {
  overlay: MusicOverlay;
  resolution: Resolution;
  // Drawn inside the frame, under the labels.
  children?: ReactNode;
};

/** Approximates the stream: the browser does not draw text as FFmpeg does. */
export const MusicOverlayPreview = ({
  overlay,
  resolution,
  children,
}: MusicOverlayPreviewProps) => {
  // Each run remounts the labels to restart the animation; 0 is at rest.
  const [run, setRun] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const { anchor, textAlign, slideFrom } = previewPlacement(overlay);
  const slide = seconds(overlay.slideSeconds);
  const fade = seconds(overlay.fadeSeconds);
  const size = seconds(overlay.sizePercent);
  const secondSize = (size * seconds(overlay.secondLineScalePercent)) / 100;
  const delay = seconds(overlay.lineDelaySeconds);

  useEffect(() => {
    if (run === 0) {
      return;
    }

    const transition = (Math.max(slide, fade) + delay) * 1000;
    const leave = setTimeout(() => setLeaving(true), transition + RestMs);
    const stop = setTimeout(() => setRun(0), transition * 2 + RestMs);
    return () => {
      clearTimeout(leave);
      clearTimeout(stop);
    };
  }, [run, slide, fade, delay]);

  // Leaving plays the entrance backwards.
  const direction = leaving ? 'reverse' : 'normal';
  const animation = (wait: number) =>
    run > 0
      ? [
          `${move(slideFrom)} ${slide}s linear ${wait}s ${direction} both`,
          `${appear} ${fade}s linear ${wait}s ${direction} both`,
        ].join(', ')
      : undefined;

  const box = overlay.backdrop === 'box';
  const line = ({ text, color, opacity }: PreviewLine, second: boolean) => (
    <Box
      sx={{
        fontSize: `${second ? secondSize : size}cqh`,
        animation: animation(second ? delay : 0),
      }}
    >
      <Box
        component="span"
        sx={{
          color: box ? hexWithOpacity(color, opacity) : color,
          opacity: box ? undefined : opacity / 100,
          fontWeight: !second || overlay.secondLineBold ? 700 : 400,
          textTransform: overlay.uppercase ? 'uppercase' : undefined,
          ...(box && {
            px: '0.25em',
            backgroundColor: hexWithOpacity(
              overlay.backdropColor,
              overlay.backdropOpacity,
            ),
          }),
        }}
      >
        {text}
      </Box>
    </Box>
  );
  const artist: PreviewLine = {
    text: <Trans>Artist Name</Trans>,
    color: overlay.artistColor,
    opacity: overlay.artistOpacity,
  };
  const title: PreviewLine = {
    text: <Trans>Song Title</Trans>,
    color: overlay.titleColor,
    opacity: overlay.titleOpacity,
  };
  const [first, second] =
    overlay.order === 'title_first' ? [title, artist] : [artist, title];

  return (
    <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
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
        {children}
        <Box sx={{ position: 'absolute', whiteSpace: 'nowrap', ...anchor }}>
          <Box
            key={`${run}-${leaving}`}
            sx={{
              fontFamily: `"${overlay.font}", sans-serif`,
              lineHeight: 1.2,
              textAlign,
              textShadow:
                overlay.backdrop === 'outline'
                  ? ['-', '']
                      .flatMap((x) =>
                        ['-', ''].map(
                          (y) =>
                            `${x}0.25cqh ${y}0.25cqh 0 ${overlay.backdropColor}`,
                        ),
                      )
                      .join(', ')
                  : undefined,
            }}
          >
            {line(first, false)}
            {line(second, true)}
          </Box>
        </Box>
      </Box>
      <Button
        size="small"
        startIcon={<PlayArrow />}
        onClick={() => {
          setLeaving(false);
          setRun((previous) => previous + 1);
        }}
      >
        <Trans>Play Animation</Trans>
      </Button>
    </Stack>
  );
};
