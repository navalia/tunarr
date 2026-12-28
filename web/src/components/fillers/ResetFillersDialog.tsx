import { Plural, Trans, useLingui } from '@lingui/react/macro';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  Radio,
  RadioGroup,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ResetFillersRequestSchema,
  type ResetFillersRequest,
} from '@tunarr/types/api';
import { useSnackbar } from 'notistack';
import { useState } from 'react';
import { resetFillers } from '../../generated/sdk.gen.ts';
import { getApiErrorMessage } from '../../helpers/apiError.ts';

type Scope = ResetFillersRequest['scope'];

type Props = {
  open: boolean;
  onClose: () => void;
};

/** Takes fillers off every channel, after saying how many would change. */
export function ResetFillersDialog({ open, onClose }: Props) {
  const { t } = useLingui();
  const queryClient = useQueryClient();
  const snackbar = useSnackbar();
  const [scope, setScope] = useState<Scope>('pre');

  const reset = async (dryRun: boolean) => {
    const { data } = await resetFillers({
      body: { scope, dryRun },
      throwOnError: true,
    });
    return data;
  };
  const preview = useQuery({
    queryKey: ['resetFillersPreview', scope],
    queryFn: () => reset(true),
    enabled: open,
    gcTime: 0,
  });
  const mutation = useMutation({
    mutationFn: () => reset(false),
    onSuccess: ({ channels, failedChannels }) => {
      snackbar.enqueueSnackbar({
        message: (
          <Plural
            value={channels}
            one="Reset # channel."
            other="Reset # channels."
          />
        ),
        variant: 'success',
      });
      for (const { name, error } of failedChannels) {
        snackbar.enqueueSnackbar({
          message: t`Could not reset ${name}: ${error}`,
          variant: 'error',
          persist: true,
        });
      }
      // Channels, their schedules and the lists using them all changed.
      queryClient.invalidateQueries().catch(console.error);
      onClose();
    },
    onError: (error) => {
      const reason = getApiErrorMessage(error);
      snackbar.enqueueSnackbar({
        message: t`Could not reset the fillers: ${reason}`,
        variant: 'error',
      });
    },
  });

  const labels: Record<Scope, string> = {
    head: t`Head of every slot`,
    pre: t`Pre-roll of every slot`,
    post: t`Post-roll of every slot`,
    tail: t`Tail of every slot`,
    channel: t`Filler lists of every channel (flex)`,
    all: t`Everything: keep only the programming`,
  };
  const count = preview.data?.channels ?? 0;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        <Trans>Reset fillers</Trans>
      </DialogTitle>
      <DialogContent>
        <RadioGroup
          value={scope}
          onChange={(_, value) => {
            const next = ResetFillersRequestSchema.shape.scope.options.find(
              (candidate) => candidate === value,
            );
            if (next) {
              setScope(next);
            }
          }}
        >
          {Object.entries(labels).map(([value, label]) => (
            <FormControlLabel
              key={value}
              value={value}
              control={<Radio />}
              label={label}
            />
          ))}
        </RadioGroup>
        {scope === 'all' && (
          <Alert severity="warning" sx={{ mt: 1 }}>
            <Trans>
              Also removes fallback and mid-roll, and turns filler-only slots
              into flex.
            </Trans>
          </Alert>
        )}
        <DialogContentText sx={{ mt: 2 }}>
          <Trans>
            The filler lists are kept. Schedules that change are rebuilt, so
            what is planned moves. This cannot be undone.
          </Trans>
        </DialogContentText>
        {preview.isError && (
          <Alert severity="error" sx={{ mt: 1 }}>
            <Trans>Failed to check the channels.</Trans>
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>
          <Trans>Cancel</Trans>
        </Button>
        <Button
          variant="contained"
          color="error"
          disabled={!preview.isSuccess || count === 0 || mutation.isPending}
          onClick={() => mutation.mutate()}
        >
          <Plural
            value={count}
            one="Reset # channel"
            other="Reset # channels"
          />
        </Button>
      </DialogActions>
    </Dialog>
  );
}
