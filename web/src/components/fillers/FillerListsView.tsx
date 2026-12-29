import { Plural, Trans, useLingui } from '@lingui/react/macro';
import {
  Add,
  Delete,
  Edit,
  PlaylistAdd,
  QueueMusic,
  RestartAlt,
} from '@mui/icons-material';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  Stack,
  TextField,
  Tooltip,
} from '@mui/material';
import type { FillerList } from '@tunarr/types';
import { useId, useMemo, useState, type ReactNode } from 'react';
import {
  RouterButtonLink,
  RouterIconButtonLink,
} from '../base/RouterButtonLink.tsx';
import { EmptyState } from '../ui/EmptyState.tsx';
import { MonoText } from '../ui/MonoText.tsx';
import { PageHeader } from '../ui/PageHeader.tsx';
import {
  CollectionView,
  type CollectionLayout,
} from '../ui/patterns/CollectionView/index.ts';
import { DataTable } from '../ui/table/DataTable.tsx';
import { actionsColumn } from '../ui/table/columns.tsx';
import { HeaderRangeFilter } from '../ui/table/filters/HeaderRangeFilter.tsx';
import {
  createAppColumnHelper,
  useTunarrTable,
} from '../ui/table/tunarrTable.ts';
import { useStoreBackedTableSettings } from '../ui/table/useStoreBackedTableSettings.ts';
import { FillerChannels, type FillerChannel } from './FillerChannels.tsx';
import { FillerKindTabs } from './FillerKindTabs.tsx';
import { FillerListCard } from './FillerListCard.tsx';
import {
  fillerKindOf,
  fillerTitle,
  firstFillerKind,
  hasFillerKinds,
  type FillerKind,
} from './fillerKinds.ts';

export type FillerListsViewProps = {
  fillers: FillerList[];
  onOpenFiller: (filler: FillerList) => void;
  onAssignChannels: (filler: FillerList) => void;

  onReset: () => void;

  // Shown above the lists of the commercials tab.
  commercialsSettings?: ReactNode;

  // Called after the user confirms.
  onDeleteFiller: (filler: FillerList) => void;

  // Called after the user confirms.
  onRemoveChannel: (filler: FillerList, channel: FillerChannel) => void;
  layout?: CollectionLayout;
};

const columnHelper = createAppColumnHelper<FillerList>();

export const FillerListsView = ({
  fillers,
  onOpenFiller,
  onAssignChannels,
  onDeleteFiller,
  onRemoveChannel,
  onReset,
  commercialsSettings,
  layout,
}: FillerListsViewProps) => {
  const { t } = useLingui();
  const tableState = useStoreBackedTableSettings('FillerLists');
  const [pendingDelete, setPendingDelete] = useState<FillerList | null>(null);
  const [pendingRemoval, setPendingRemoval] = useState<{
    filler: FillerList;
    channel: FillerChannel;
  } | null>(null);
  const [chosenKind, setChosenKind] = useState<FillerKind | null>(null);
  const [search, setSearch] = useState('');
  const tabsId = useId();

  const hasTabs = hasFillerKinds(fillers);
  const kind = chosenKind ?? firstFillerKind(fillers);
  const shownFillers = useMemo(() => {
    const wanted = search.trim().toLocaleLowerCase();
    return fillers.filter(
      (filler) =>
        (!hasTabs || fillerKindOf(filler) === kind) &&
        filler.name.toLocaleLowerCase().includes(wanted),
    );
  }, [fillers, hasTabs, kind, search]);

  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor('name', {
          header: t`Name`,
          cell: ({ row }) => (
            <Box component="span" sx={{ fontWeight: 600 }}>
              {fillerTitle(row.original)}
            </Box>
          ),
        }),
        columnHelper.accessor('contentCount', {
          header: t`# Programs`,
          meta: { filterVariant: 'range', filterInHeader: true, numeric: true },
        }),
        columnHelper.display({
          id: 'channels',
          header: t`Channels`,
          cell: ({ row }) => (
            <FillerChannels
              channels={row.original.channels}
              onRemove={(channel) =>
                setPendingRemoval({ filler: row.original, channel })
              }
            />
          ),
        }),
        actionsColumn<FillerList>({
          render: ({ original: filler }) => (
            <>
              <Tooltip title={t`Assign to Channels`} placement="top">
                <IconButton
                  aria-label={t`Assign to Channels`}
                  onClick={() => onAssignChannels(filler)}
                >
                  <PlaylistAdd />
                </IconButton>
              </Tooltip>
              <Tooltip title={t`Edit`} placement="top">
                <RouterIconButtonLink
                  to="/library/fillers/$fillerId/edit"
                  params={{ fillerId: filler.id }}
                  aria-label={t`Edit`}
                >
                  <Edit />
                </RouterIconButtonLink>
              </Tooltip>
              <Tooltip title={t`Delete`} placement="top">
                <IconButton
                  aria-label={t`Delete`}
                  onClick={() => setPendingDelete(filler)}
                >
                  <Delete />
                </IconButton>
              </Tooltip>
            </>
          ),
        }),
      ]),
    [t, onAssignChannels],
  );

  const table = useTunarrTable({
    columns,
    data: shownFillers,
    getRowId: (filler) => filler.id,
    ...tableState,
  });

  const fillerCount = fillers.length;

  // Cards show the rows that pass every table filter, so both layouts agree.
  const programsColumn = table.getColumn('contentCount');
  const visibleFillers = table
    .getFilteredRowModel()
    .rows.map((row) => row.original);

  // A hidden column keeps its header filter while filtered, so the filter can
  // still be cleared.
  const headerFilterColumn =
    programsColumn &&
    fillerCount > 0 &&
    (programsColumn.getIsVisible() || programsColumn.getIsFiltered())
      ? programsColumn
      : undefined;

  const noMatches = (
    <EmptyState
      icon={<QueueMusic />}
      title={<Trans>No filler lists match this filter.</Trans>}
      actions={
        <Button
          variant="outlined"
          onClick={() => {
            table.resetColumnFilters();
            table.resetGlobalFilter();
          }}
        >
          <Trans>Clear filter</Trans>
        </Button>
      }
    />
  );

  const empty = (
    <EmptyState
      icon={<QueueMusic />}
      title={<Trans>You haven't created any filler lists yet.</Trans>}
      description={
        <Trans>
          A filler list holds videos that play during flex time, the parts of a
          channel with no program scheduled.
        </Trans>
      }
      actions={
        <RouterButtonLink to="/library/fillers/new" variant="contained">
          <Trans>Create a Filler List</Trans>
        </RouterButtonLink>
      }
    />
  );

  return (
    <>
      <PageHeader
        title={<Trans>Filler Lists</Trans>}
        subtitle={
          <Trans>
            <MonoText>{fillerCount}</MonoText>{' '}
            <Plural
              value={fillerCount}
              one="filler list"
              other="filler lists"
            />
          </Trans>
        }
        actions={
          <Stack
            direction="row"
            sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 2 }}
          >
            {headerFilterColumn && (
              <HeaderRangeFilter column={headerFilterColumn} />
            )}
            <Button
              variant="outlined"
              color="error"
              startIcon={<RestartAlt />}
              onClick={onReset}
            >
              <Trans>Reset</Trans>
            </Button>
            <RouterButtonLink
              to="/library/fillers/new"
              variant="contained"
              startIcon={<Add />}
            >
              <Trans>New</Trans>
            </RouterButtonLink>
          </Stack>
        }
      />
      {fillerCount > 0 && (
        <Stack
          direction="row"
          sx={{
            alignItems: 'center',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: 2,
            mb: 2,
          }}
        >
          {hasTabs ? (
            <FillerKindTabs
              idPrefix={tabsId}
              fillers={fillers}
              value={kind}
              onChange={setChosenKind}
            />
          ) : (
            <span />
          )}
          <TextField
            type="search"
            label={t`Search by name`}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            sx={{ minWidth: 260 }}
          />
        </Stack>
      )}
      {hasTabs && kind === 'commercials' && commercialsSettings}
      <CollectionView
        aria-label={t`Filler Lists`}
        layout={layout}
        items={visibleFillers}
        getItemKey={(filler) => filler.id}
        empty={fillerCount === 0 ? empty : noMatches}
        minCardWidth={320}
        pagination={{
          state: tableState.state.pagination,
          onChange: tableState.onPaginationChange,
        }}
        renderCard={(filler) => (
          <FillerListCard
            filler={filler}
            onAssignChannels={() => onAssignChannels(filler)}
            onDelete={() => setPendingDelete(filler)}
            onRemoveChannel={(channel) =>
              setPendingRemoval({ filler, channel })
            }
          />
        )}
        table={
          <DataTable
            table={table}
            aria-label={t`Filler Lists`}
            emptyFallback={empty}
            getRowProps={(row) => ({
              onClick: () => onOpenFiller(row.original),
            })}
          />
        }
      />
      <Dialog
        open={!!pendingRemoval}
        onClose={() => setPendingRemoval(null)}
        aria-labelledby="remove-filler-channel-title"
        aria-describedby="remove-filler-channel-description"
      >
        <DialogTitle id="remove-filler-channel-title">
          <Trans>
            Remove "{pendingRemoval?.filler.name}" from{' '}
            {pendingRemoval?.channel.name}?
          </Trans>
        </DialogTitle>
        <DialogContent>
          <DialogContentText id="remove-filler-channel-description">
            <Trans>
              The list is kept. If the channel's slots play it, the schedule is
              rebuilt, so what is planned moves.
            </Trans>
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPendingRemoval(null)} autoFocus>
            <Trans>Cancel</Trans>
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => {
              if (pendingRemoval) {
                onRemoveChannel(pendingRemoval.filler, pendingRemoval.channel);
              }
              setPendingRemoval(null);
            }}
          >
            <Trans>Remove</Trans>
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        aria-labelledby="delete-filler-list-title"
        aria-describedby="delete-filler-list-description"
      >
        <DialogTitle id="delete-filler-list-title">
          <Trans>Delete Filler List "{pendingDelete?.name}"?</Trans>
        </DialogTitle>
        <DialogContent>
          <DialogContentText id="delete-filler-list-description">
            <Trans>
              Deleting a Filler will remove all programming from the channel.
              This action cannot be undone.
            </Trans>
            {pendingDelete?.sourceFolder && (
              <Box component="span" sx={{ display: 'block', mt: 1 }}>
                <Trans>
                  This list follows a folder: the next scan creates it again,
                  without its channels, while the folder has videos.
                </Trans>
              </Box>
            )}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPendingDelete(null)} autoFocus>
            <Trans>Cancel</Trans>
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => {
              if (pendingDelete) {
                onDeleteFiller(pendingDelete);
              }
              setPendingDelete(null);
            }}
          >
            <Trans>Delete</Trans>
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};
