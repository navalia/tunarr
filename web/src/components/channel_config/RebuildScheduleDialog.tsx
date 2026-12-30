import { rebuildChannelScheduleMutation } from '@/generated/@tanstack/react-query.gen.ts';
import { getApiErrorMessage } from '@/helpers/apiError.ts';
import { invalidateTaggedQueries } from '@/helpers/queryUtil.ts';
import { channelProgrammingQuery } from '@/hooks/useChannelLineup';
import useStore from '@/store';
import { resetCurrentLineup } from '@/store/channelEditor/actions';
import { Trans, useLingui } from '@lingui/react/macro';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';

type Props = {
  channelId: string;
  open: boolean;
  onClose: () => void;
};

export function RebuildScheduleDialog({ channelId, open, onClose }: Props) {
  const { t } = useLingui();
  const queryClient = useQueryClient();
  const snackbar = useSnackbar();

  const rebuild = useMutation({
    ...rebuildChannelScheduleMutation(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        predicate: invalidateTaggedQueries('Channels'),
      });
      const programming = await queryClient.fetchQuery({
        ...channelProgrammingQuery(channelId, true),
        staleTime: 0,
      });
      // The programming editor may hold another channel.
      if (useStore.getState().channelEditor.currentEntity?.id === channelId) {
        resetCurrentLineup(programming);
      }
      snackbar.enqueueSnackbar({
        message: t`Schedule rebuilt.`,
        variant: 'success',
      });
      onClose();
    },
    onError: (e) => {
      const message = getApiErrorMessage(e) ?? e.message;
      snackbar.enqueueSnackbar({
        message: t`Could not rebuild the schedule: ${message}`,
        variant: 'error',
      });
    },
  });

  return (
    <Dialog open={open} onClose={onClose}>
      <DialogTitle>
        <Trans>Rebuild schedule?</Trans>
      </DialogTitle>
      <DialogContent>
        <DialogContentText>
          <Trans>
            The programming is built again from the saved slot settings. What is
            on air and the guide may change, and unsaved or manual edits to the
            programming are lost.
          </Trans>
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>
          <Trans>Cancel</Trans>
        </Button>
        <Button
          variant="contained"
          loading={rebuild.isPending}
          onClick={() => rebuild.mutate({ path: { id: channelId } })}
        >
          <Trans>Rebuild</Trans>
        </Button>
      </DialogActions>
    </Dialog>
  );
}
