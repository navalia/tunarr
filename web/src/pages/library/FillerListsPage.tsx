import { Trans } from '@lingui/react/macro';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { FillerList } from '@tunarr/types';
import { useSnackbar } from 'notistack';
import { useCallback, useState } from 'react';
import { defaultSlotPosition } from '../../components/fillers/fillerKinds.ts';
import { ChannelPaddingPanel } from '../../components/fillers/ChannelPaddingPanel.tsx';
import { ResetFillersDialog } from '../../components/fillers/ResetFillersDialog.tsx';
import { AssignFillerToChannelsDialog } from '../../components/fillers/AssignFillerToChannelsDialog.tsx';
import { FillerListsView } from '../../components/fillers/FillerListsView.tsx';
import {
  deleteApiFillerListsByIdMutation,
  getApiFillerListsQueryKey,
  removeChannelFillerListMutation,
} from '../../generated/@tanstack/react-query.gen.ts';
import { getApiErrorMessage } from '../../helpers/apiError.ts';
import { useFillerLists } from '../../hooks/useFillerLists.ts';

export default function FillerListsPage() {
  const { data: fillerLists } = useFillerLists();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const snackbar = useSnackbar();
  const [assignFiller, setAssignFiller] = useState<FillerList | null>(null);
  const [resetting, setResetting] = useState(false);

  const deleteFillerList = useMutation({
    ...deleteApiFillerListsByIdMutation(),
    onSuccess: () => {
      return queryClient.invalidateQueries({
        queryKey: getApiFillerListsQueryKey(),
        exact: false,
      });
    },
    onError: (e) => {
      snackbar.enqueueSnackbar({
        message: (
          <Trans>
            <span>
              Error deleting filler list: {e.message}
              <br />
              Please consider opening a bug with details!
            </span>
          </Trans>
        ),
        variant: 'error',
      });
      console.error(e);
    },
  });

  const removeChannel = useMutation({
    ...removeChannelFillerListMutation(),
    // The channel, its schedule and the lists shown all changed.
    onSuccess: () => queryClient.invalidateQueries(),
    onError: (error) => {
      const reason = getApiErrorMessage(error);
      snackbar.enqueueSnackbar({
        message: <Trans>Could not remove the list: {reason}</Trans>,
        variant: 'error',
      });
    },
  });

  const openFiller = useCallback(
    (filler: FillerList) => {
      navigate({
        to: '/library/fillers/$fillerId/edit',
        params: { fillerId: filler.id },
      }).catch(console.error);
    },
    [navigate],
  );

  return (
    <>
      <FillerListsView
        fillers={fillerLists}
        onOpenFiller={openFiller}
        onAssignChannels={setAssignFiller}
        onReset={() => setResetting(true)}
        commercialsSettings={<ChannelPaddingPanel />}
        onRemoveChannel={(filler, channel) => {
          removeChannel.mutate({
            path: { id: channel.id, fillerListId: filler.id },
          });
        }}
        onDeleteFiller={(filler) => {
          deleteFillerList.mutate({ path: { id: filler.id } });
        }}
      />
      {resetting && (
        <ResetFillersDialog open onClose={() => setResetting(false)} />
      )}
      {assignFiller && (
        <AssignFillerToChannelsDialog
          open
          slotPosition={defaultSlotPosition(assignFiller)}
          onClose={() => {
            setAssignFiller(null);
            // The channels shown for each list may have changed.
            queryClient
              .invalidateQueries({ queryKey: getApiFillerListsQueryKey() })
              .catch(console.error);
          }}
          fillerId={assignFiller.id}
          fillerName={assignFiller.name}
        />
      )}
    </>
  );
}
