import { Trans, useLingui } from '@lingui/react/macro';
import { Cancel } from '@mui/icons-material';
import { Chip, Stack, Typography } from '@mui/material';
import type { FillerList } from '@tunarr/types';
import { useState } from 'react';

export type FillerChannel = NonNullable<FillerList['channels']>[number];

const shownLimit = 4;

/** The channels using a filler list, each removable when `onRemove` is set. */
export const FillerChannels = ({
  channels,
  onRemove,
}: {
  channels: FillerList['channels'];
  onRemove?: (channel: FillerChannel) => void;
}) => {
  const { t } = useLingui();
  const [expanded, setExpanded] = useState(false);

  if (!channels || channels.length === 0) {
    return (
      <Typography component="span" color="text.secondary">
        <Trans>No channel</Trans>
      </Typography>
    );
  }
  const shown = expanded ? channels : channels.slice(0, shownLimit);
  const hidden = channels.length - shown.length;
  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
      {shown.map((channel) => (
        <Chip
          key={channel.id}
          label={`${channel.number} ${channel.name}`}
          onDelete={onRemove ? () => onRemove(channel) : undefined}
          deleteIcon={<Cancel titleAccess={t`Remove from ${channel.name}`} />}
        />
      ))}
      {hidden > 0 && (
        <Chip
          variant="outlined"
          label={`+${hidden}`}
          onClick={(event) => {
            // A table row would open the list.
            event.stopPropagation();
            setExpanded(true);
          }}
        />
      )}
    </Stack>
  );
};
