import { Trans } from '@lingui/react/macro';
import { Alert } from '@mui/material';

/** Says where idents and trailers go, which differs from other lists. */
export const FillerRoleNote = () => (
  <Alert severity="info" sx={{ mb: 2 }}>
    <Trans>
      Idents become the pre-roll and trailers the post-roll of every program
      slot, without weight or cooldown. The schedule is rebuilt, so what is
      planned moves. Channels without time or random slots are skipped.
    </Trans>
  </Alert>
);
