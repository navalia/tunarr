import { Plural, Trans, useLingui } from '@lingui/react/macro';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import {
  bulkAssignFillersMutation,
  getChannelsByNumberV2Options,
} from '../generated/@tanstack/react-query.gen.ts';
import { getApiErrorMessage } from '../helpers/apiError.ts';

export const DefaultBulkFillerWeight = 50;
export const DefaultBulkFillerCooldownSeconds = 30;

export function useBulkAssignFillers(onSuccess: () => void) {
  const { t } = useLingui();
  const queryClient = useQueryClient();
  const snackbar = useSnackbar();

  return useMutation({
    ...bulkAssignFillersMutation(),
    onSuccess: (data, variables) => {
      if (data.added + data.updated > 0) {
        snackbar.enqueueSnackbar({
          message: (
            <Trans>
              Added {data.added}{' '}
              <Plural value={data.added} one="assignment" other="assignments" />
              , updated {data.updated}.
            </Trans>
          ),
          variant: 'success',
        });
      }
      if (data.scheduled > 0) {
        snackbar.enqueueSnackbar({
          message: (
            <Trans>
              Pre and post-roll set on{' '}
              <Plural
                value={data.scheduled}
                one="# channel"
                other="# channels"
              />
              .
            </Trans>
          ),
          variant: 'success',
        });
      }
      if (data.skippedChannels.length > 0) {
        const names = data.skippedChannels.join(', ');
        snackbar.enqueueSnackbar({
          message: t`No program slots, so no pre or post-roll on: ${names}`,
          variant: 'warning',
          persist: true,
        });
      }
      for (const { name, error } of data.failedChannels) {
        snackbar.enqueueSnackbar({
          message: t`Could not set pre or post-roll on ${name}: ${error}`,
          variant: 'error',
          persist: true,
        });
      }
      for (const channelId of variables.body.channelIds) {
        queryClient
          .invalidateQueries({
            queryKey: getChannelsByNumberV2Options({ path: { id: channelId } })
              .queryKey,
          })
          .catch(console.error);
      }
      // A rebuilt schedule changes the programming, guide and schedule of
      // its channel.
      if (data.scheduled > 0) {
        queryClient.invalidateQueries().catch(console.error);
      }
      onSuccess();
    },
    onError: (e) => {
      const message = getApiErrorMessage(e) ?? e.message;
      snackbar.enqueueSnackbar({
        message: t`Error assigning fillers: ${message}`,
        variant: 'error',
      });
    },
  });
}
