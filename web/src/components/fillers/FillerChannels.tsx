import { Trans } from '@lingui/react/macro';
import { Chip, Stack, Typography } from '@mui/material';
import type { FillerList } from '@tunarr/types';

const shownLimit = 4;

/** The channels using a filler list. */
export const FillerChannels = ({
  channels,
}: {
  channels: FillerList['channels'];
}) => {
  if (!channels || channels.length === 0) {
    return (
      <Typography component="span" color="text.secondary">
        <Trans>No channel</Trans>
      </Typography>
    );
  }
  const hidden = channels.length - shownLimit;
  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
      {channels.slice(0, shownLimit).map((channel) => (
        <Chip key={channel.id} label={`${channel.number} ${channel.name}`} />
      ))}
      {hidden > 0 && <Chip variant="outlined" label={`+${hidden}`} />}
    </Stack>
  );
};
