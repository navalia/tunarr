import { useLingui } from '@lingui/react/macro';
import { Schedule } from '@mui/icons-material';
import { Chip } from '@mui/material';
import {
  fillerWindowStatus,
  type FillerWindow,
  type FillerWindowStatus,
} from '@tunarr/shared/util';
import dayjs from 'dayjs';

const Colors = {
  upcoming: 'info',
  active: 'success',
  expired: 'error',
} as const satisfies Record<FillerWindowStatus, string>;

type FillerWindowChipProps = FillerWindow & {
  /** The moment the window is judged against. Defaults to now. */
  atMs?: number;
  /** Lets the label take more than one line, where the space is narrow. */
  wrap?: boolean;
};

/** The dates of a filler that may only air for a while. */
export const FillerWindowChip = ({
  from,
  until,
  atMs,
  wrap,
}: FillerWindowChipProps) => {
  const { t } = useLingui();
  const moment = (ms: number) => dayjs(ms).format('D MMM YYYY HH:mm');
  const status = fillerWindowStatus({ from, until }, atMs ?? Date.now());
  const statusLabels: Record<FillerWindowStatus, string> = {
    upcoming: t`Not yet`,
    active: t`Valid`,
    expired: t`Expired`,
  };
  const bounds = [
    from === undefined ? undefined : t`from ${moment(from)}`,
    until === undefined ? undefined : t`until ${moment(until)}`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Chip
      component="span"
      size="small"
      variant="filled"
      color={Colors[status]}
      icon={<Schedule />}
      label={`${statusLabels[status]}: ${bounds}`}
      sx={{
        mr: 1,
        flexShrink: 0,
        ...(wrap && {
          height: 'auto',
          maxWidth: '100%',
          '& .MuiChip-label': { whiteSpace: 'normal' },
        }),
      }}
    />
  );
};
