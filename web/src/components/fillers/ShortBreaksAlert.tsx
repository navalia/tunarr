import { getFillerListShortBreaksOptions } from '@/generated/@tanstack/react-query.gen.ts';
import { Trans } from '@lingui/react/macro';
import { Alert, AlertTitle } from '@mui/material';
import { useQuery } from '@tanstack/react-query';

/** Warns about clips longer than any break a channel reserves for the list. */
export function ShortBreaksAlert({ fillerListId }: { fillerListId: string }) {
  const { data } = useQuery(
    getFillerListShortBreaksOptions({ path: { id: fillerListId } }),
  );

  if (!data || data.length === 0) {
    return null;
  }

  return (
    <Alert severity="warning">
      <AlertTitle>
        <Trans>Some clips are too long to ever air on these channels</Trans>
      </AlertTitle>
      {data.map((entry) => (
        <div key={`${entry.channelNumber}-${entry.position}`}>
          {entry.channelNumber} {entry.channelName}, {entry.position} (
          {Math.floor(entry.roomMs / 1000)}s): {entry.tooLong.join(', ')}
        </div>
      ))}
    </Alert>
  );
}
