import { Plural, Trans, useLingui } from '@lingui/react/macro';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import type { FillerList } from '@tunarr/types';
import {
  BulkAssignFillersMaxChannels,
  BulkAssignFillersMaxLists,
} from '@tunarr/types/api';
import { isEmpty } from 'lodash-es';
import { useId, useState } from 'react';
import { useMap } from 'usehooks-ts';
import {
  DefaultBulkFillerCooldownSeconds,
  DefaultBulkFillerWeight,
  useBulkAssignFillers,
} from '../../hooks/useBulkAssignFillers.tsx';
import { fillerListsQuery } from '../../hooks/useFillerLists.ts';
import { BulkAssignChannelLimitAlert } from '../fillers/BulkAssignChannelLimitAlert.tsx';
import { FillerKindTabs } from '../fillers/FillerKindTabs.tsx';
import { FillerRoleNote } from '../fillers/FillerRoleNote.tsx';
import {
  SlotFillerSettings,
  type SlotFillerChoice,
} from '../fillers/SlotFillerSettings.tsx';
import {
  fillerKindOf,
  fillerTitle,
  firstFillerKind,
  hasFillerKinds,
  defaultSlotPosition,
  type FillerKind,
} from '../fillers/fillerKinds.ts';
import {
  BulkAssignFillerSettings,
  type FillerSettings,
} from './BulkAssignFillerSettings.tsx';

type Selection = FillerSettings & SlotFillerChoice;

/** What the lists of a kind start with; the position only matters to slots. */
function defaultSelection(kind: FillerKind): Selection {
  return {
    weight: DefaultBulkFillerWeight,
    cooldownSeconds: DefaultBulkFillerCooldownSeconds,
    position: defaultSlotPosition({ sourceFolder: kind }) ?? ('pre' as const),
    fillerOrder: 'shuffle_prefer_short',
  };
}

type Props = {
  open: boolean;
  onClose: () => void;
  selectedChannelIds: string[];
};

export function BulkAssignFillersDialog({
  open,
  onClose,
  selectedChannelIds,
}: Props) {
  const { t } = useLingui();
  const {
    data: fillerLists,
    isPending,
    isError,
    refetch,
  } = useQuery(fillerListsQuery());
  const [selectedFillers, fillerActions] = useMap<string, Selection>();
  // One per tab, so that idents and trailers keep their own position.
  const [sharedByKind, setSharedByKind] = useState<
    Partial<Record<FillerKind, Selection>>
  >({});
  const [chosenKind, setChosenKind] = useState<FillerKind | null>(null);
  const [search, setSearch] = useState('');
  const tabsId = useId();
  const [replaceMode, setReplaceMode] = useState(false);
  const [confirmingReplace, setConfirmingReplace] = useState(false);
  const mutation = useBulkAssignFillers(onClose);
  const overLimit = selectedChannelIds.length > BulkAssignFillersMaxChannels;
  const tooManyLists = selectedFillers.size > BulkAssignFillersMaxLists;

  const allFillers = fillerLists ?? [];
  const hasTabs = hasFillerKinds(allFillers);
  const kind = chosenKind ?? firstFillerKind(allFillers);
  const wanted = search.trim().toLocaleLowerCase();
  const shownFillers = allFillers.filter(
    (filler) =>
      (!hasTabs || fillerKindOf(filler) === kind) &&
      filler.name.toLocaleLowerCase().includes(wanted),
  );
  const shownSelected = shownFillers.filter((filler) =>
    selectedFillers.has(filler.id),
  );
  const allShownSelected = shownSelected.length === shownFillers.length;
  const sharedFor = (of: FillerKind) =>
    sharedByKind[of] ?? defaultSelection(of);
  const shared = sharedFor(kind);
  const slotTab = defaultSlotPosition({ sourceFolder: kind }) !== undefined;
  const changeShared = (change: Partial<Selection>) =>
    setSharedByKind((current) => ({
      ...current,
      [kind]: { ...(current[kind] ?? defaultSelection(kind)), ...change },
    }));
  const hasSlotSelection = allFillers.some(
    (filler) => selectedFillers.has(filler.id) && defaultSlotPosition(filler),
  );

  const toggleFiller = (filler: FillerList) => {
    if (selectedFillers.has(filler.id)) {
      fillerActions.remove(filler.id);
    } else {
      fillerActions.set(filler.id, sharedFor(fillerKindOf(filler)));
    }
  };

  const toggleShown = () => {
    for (const filler of shownFillers) {
      if (allShownSelected) {
        fillerActions.remove(filler.id);
      } else if (!selectedFillers.has(filler.id)) {
        fillerActions.set(filler.id, sharedFor(fillerKindOf(filler)));
      }
    }
  };

  const applySharedSettings = () => {
    for (const filler of shownSelected) {
      fillerActions.set(filler.id, sharedFor(fillerKindOf(filler)));
    }
  };

  const updateFiller = (fillerId: string, change: Partial<Selection>) => {
    const current = selectedFillers.get(fillerId);
    if (current) {
      fillerActions.set(fillerId, { ...current, ...change });
    }
  };

  const submit = () => {
    setConfirmingReplace(false);
    const fillers = [...selectedFillers.entries()].map(
      ([fillerShowId, config]) => {
        const list = allFillers.find((filler) => filler.id === fillerShowId);
        return {
          fillerShowId,
          weight: config.weight,
          cooldownSeconds: config.cooldownSeconds,
          ...(list && defaultSlotPosition(list)
            ? {
                position: config.position,
                fillerOrder: config.fillerOrder,
              }
            : {}),
        };
      },
    );

    mutation.mutate({
      body: {
        channelIds: selectedChannelIds,
        fillers,
        mode: replaceMode ? 'replace' : 'add',
      },
    });
  };

  const handleApply = () => {
    if (replaceMode) {
      setConfirmingReplace(true);
    } else {
      submit();
    }
  };

  const renderContent = () => {
    if (isPending) {
      return (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
          <CircularProgress size={24} />
        </Box>
      );
    }

    if (isError) {
      return (
        <Alert
          severity="error"
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => {
                refetch().catch(console.error);
              }}
            >
              <Trans>Retry</Trans>
            </Button>
          }
        >
          <Trans>Failed to load filler lists.</Trans>
        </Alert>
      );
    }

    if (isEmpty(fillerLists)) {
      return (
        <Typography color="text.secondary" sx={{ py: 2 }}>
          <Trans>No filler lists found. Create a filler list first.</Trans>
        </Typography>
      );
    }

    return (
      <>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          <Trans>
            Weight is relative to the channel's other filler lists. Channels
            that already have a selected list get the new weight and cooldown.
          </Trans>
        </Typography>
        <FormControlLabel
          control={
            <Switch
              checked={replaceMode}
              onChange={(_, checked) => setReplaceMode(checked)}
            />
          }
          label={t`Replace existing fillers`}
          sx={{ mb: 1 }}
        />
        {hasTabs && (
          <FillerKindTabs
            idPrefix={tabsId}
            fillers={allFillers}
            value={kind}
            onChange={setChosenKind}
          />
        )}
        <TextField
          type="search"
          label={t`Search by name`}
          size="small"
          fullWidth
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          sx={{ mb: 2 }}
        />
        {slotTab ? (
          <SlotFillerSettings value={shared} onChange={changeShared} />
        ) : (
          <BulkAssignFillerSettings value={shared} onChange={changeShared} />
        )}
        <Stack
          direction="row"
          sx={{
            alignItems: 'center',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            gap: 1,
            mt: 1,
          }}
        >
          <Button onClick={toggleShown} disabled={shownFillers.length === 0}>
            {allShownSelected && shownFillers.length > 0 ? (
              <Trans>Deselect all shown</Trans>
            ) : (
              <Trans>Select all shown</Trans>
            )}
          </Button>
          <Button
            onClick={applySharedSettings}
            disabled={shownSelected.length === 0}
          >
            {slotTab ? (
              <Trans>Apply position and shuffle to shown</Trans>
            ) : (
              <Trans>Apply weight and cooldown to shown</Trans>
            )}
          </Button>
        </Stack>
        <Typography variant="body2" color="text.secondary">
          <Plural
            value={selectedFillers.size}
            one="# list selected"
            other="# lists selected"
          />
        </Typography>
        {hasSlotSelection && <FillerRoleNote />}
        {shownFillers.length === 0 && (
          <Typography color="text.secondary" sx={{ py: 2 }}>
            <Trans>No filler lists to show.</Trans>
          </Typography>
        )}
        <List dense>
          {shownFillers.map((filler) => {
            const selection = selectedFillers.get(filler.id);
            return (
              <ListItem
                key={filler.id}
                disablePadding
                sx={{ flexDirection: 'column', alignItems: 'stretch' }}
              >
                <ListItemButton onClick={() => toggleFiller(filler)}>
                  <ListItemIcon sx={{ minWidth: 36 }}>
                    <Checkbox
                      edge="start"
                      checked={selection !== undefined}
                      tabIndex={-1}
                      disableRipple
                    />
                  </ListItemIcon>
                  <ListItemText
                    primary={hasTabs ? fillerTitle(filler) : filler.name}
                    secondary={
                      <Plural
                        value={filler.contentCount}
                        one="# program"
                        other="# programs"
                      />
                    }
                  />
                </ListItemButton>
                {selection !== undefined && (
                  <Box sx={{ pl: 7, pr: 2, pb: 1 }}>
                    {defaultSlotPosition(filler) ? (
                      <SlotFillerSettings
                        value={selection}
                        onChange={(change) => updateFiller(filler.id, change)}
                      />
                    ) : (
                      <BulkAssignFillerSettings
                        value={selection}
                        onChange={(change) => updateFiller(filler.id, change)}
                      />
                    )}
                  </Box>
                )}
              </ListItem>
            );
          })}
        </List>
      </>
    );
  };

  return (
    <>
      <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
        <DialogTitle>
          <Trans>
            Assign Fillers to{' '}
            <Plural
              value={selectedChannelIds.length}
              one="# Channel"
              other="# Channels"
            />
          </Trans>
        </DialogTitle>
        <DialogContent>
          {renderContent()}
          {tooManyLists && (
            <Alert severity="warning">
              <Trans>
                At most {BulkAssignFillersMaxLists} lists can be assigned at
                once. Deselect some to continue.
              </Trans>
            </Alert>
          )}
          {overLimit && (
            <BulkAssignChannelLimitAlert
              selectedCount={selectedChannelIds.length}
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>
            <Trans>Cancel</Trans>
          </Button>
          <Button
            variant="contained"
            onClick={handleApply}
            disabled={
              selectedFillers.size === 0 ||
              tooManyLists ||
              overLimit ||
              mutation.isPending
            }
          >
            <Trans>
              Apply to{' '}
              <Plural
                value={selectedChannelIds.length}
                one="# channel"
                other="# channels"
              />
            </Trans>
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={confirmingReplace}
        onClose={() => setConfirmingReplace(false)}
      >
        <DialogTitle>
          <Trans>Replace filler lists?</Trans>
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            <Trans>
              On{' '}
              <Plural
                value={selectedChannelIds.length}
                one="# channel"
                other="# channels"
              />
              , the selected lists replace the ones in the same place: flex
              filler, or the same position around programs.
            </Trans>
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmingReplace(false)}>
            <Trans>Cancel</Trans>
          </Button>
          <Button variant="contained" color="error" onClick={submit}>
            <Trans>Replace</Trans>
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
