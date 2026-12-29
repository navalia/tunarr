import { Box } from '@mui/material';
import { isNonEmptyString } from '@tunarr/shared/util';
import type { ChannelFormValues } from './channelForm.ts';

export type WatermarkPreviewImageProps = {
  watermark: ChannelFormValues['watermark'];
  iconPath: string;
  backendUri: string;
};

/** The channel watermark, placed inside a positioned preview frame. */
export const WatermarkPreviewImage = ({
  watermark,
  iconPath,
  backendUri,
}: WatermarkPreviewImageProps) => {
  const [row, column] = watermark.position.split('-');

  return (
    <Box
      component="img"
      alt=""
      data-testid="watermark-preview"
      sx={{
        position: 'absolute',
        width:
          watermark.width && !watermark.fixedSize
            ? `${watermark.width}%`
            : undefined,
        opacity: watermark.opacity / 100,
        [row === 'bottom' ? 'bottom' : 'top']: `${watermark.verticalMargin}%`,
        [column === 'right' ? 'right' : 'left']:
          `${watermark.horizontalMargin}%`,
      }}
      src={
        [watermark.url, iconPath].find(isNonEmptyString) ??
        `${backendUri}/images/tunarr.png`
      }
    />
  );
};
