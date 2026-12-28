import { renderWithProviders, screen, waitFor } from '@/test/utils';
import { QueryClient } from '@tanstack/react-query';
import type { FillerList } from '@tunarr/types';
import { BulkAssignFillersMaxChannels } from '@tunarr/types/api';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type * as Sdk from '../../generated/sdk.gen.ts';
import type * as BulkAssignHooks from '../../hooks/useBulkAssignFillers.tsx';
import { fillerListsQuery } from '../../hooks/useFillerLists.ts';
import { BulkAssignFillersDialog } from './BulkAssignFillersDialog.tsx';

const mutate = vi.hoisted(() => vi.fn());
const getApiFillerLists = vi.hoisted(() => vi.fn());

vi.mock('../../generated/sdk.gen.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof Sdk>()),
  getApiFillerLists,
}));

vi.mock('../../hooks/useBulkAssignFillers.tsx', async (importOriginal) => ({
  ...(await importOriginal<typeof BulkAssignHooks>()),
  useBulkAssignFillers: () => ({ mutate, isPending: false }),
}));

const fillerLists: FillerList[] = [
  { id: 'filler-a', name: 'Bumpers', contentCount: 3 },
  { id: 'filler-b', name: 'Trailers', contentCount: 5 },
  { id: 'filler-c', name: 'Station IDs', contentCount: 2 },
];

const folderLists: FillerList[] = [
  {
    id: 'acme',
    name: 'Commercial · Acme',
    contentCount: 3,
    sourceFolder: 'commercials/Acme',
  },
  {
    id: 'globex',
    name: 'Commercial · Globex',
    contentCount: 2,
    sourceFolder: 'commercials/Globex',
  },
  {
    id: 'kids',
    name: 'Ident · Sky Kids',
    contentCount: 1,
    sourceFolder: 'idents/Sky Kids',
  },
];

const renderDialog = (
  selectedChannelIds = ['channel-1', 'channel-2'],
  lists = fillerLists,
) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  queryClient.setQueryData(fillerListsQuery().queryKey, lists);
  return renderWithProviders(
    <BulkAssignFillersDialog
      open
      onClose={() => {}}
      selectedChannelIds={selectedChannelIds}
    />,
    { queryClient },
  );
};

beforeEach(() => {
  mutate.mockReset();
  getApiFillerLists.mockReset();
});

describe('BulkAssignFillersDialog', () => {
  test('sends the selected lists with their edited settings', async () => {
    const { user } = renderDialog();

    await user.click(screen.getByText('Bumpers'));
    await user.click(screen.getByText('Trailers'));
    await user.click(screen.getByText('Station IDs'));
    await user.click(screen.getByText('Trailers'));

    const [, bumpersCooldown] = screen.getAllByLabelText('Cooldown (s)');
    if (!bumpersCooldown) {
      throw new Error('Expected a cooldown field for Bumpers');
    }
    await user.clear(bumpersCooldown);
    await user.type(bumpersCooldown, '90');

    await user.click(screen.getByRole('button', { name: /Apply to/ }));

    expect(mutate).toHaveBeenCalledWith({
      body: {
        channelIds: ['channel-1', 'channel-2'],
        fillers: [
          { fillerShowId: 'filler-a', weight: 50, cooldownSeconds: 90 },
          { fillerShowId: 'filler-c', weight: 50, cooldownSeconds: 30 },
        ],
        mode: 'add',
      },
    });
  });

  test('disables Apply until a list is selected', async () => {
    const { user } = renderDialog();
    const apply = screen.getByRole('button', { name: /Apply to/ });
    expect(apply).toBeDisabled();

    await user.click(screen.getByText('Bumpers'));
    expect(apply).toBeEnabled();

    await user.click(screen.getByText('Bumpers'));
    expect(apply).toBeDisabled();
  });

  test('replace mode asks for confirmation before sending', async () => {
    const { user } = renderDialog();

    await user.click(screen.getByLabelText('Replace existing fillers'));
    await user.click(screen.getByText('Bumpers'));
    await user.click(screen.getByRole('button', { name: /Apply to/ }));

    expect(screen.getByText('Replace filler lists?')).toBeInTheDocument();
    expect(mutate).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(
        screen.queryByText('Replace filler lists?'),
      ).not.toBeInTheDocument(),
    );
    expect(mutate).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /Apply to/ }));
    await user.click(screen.getByRole('button', { name: 'Replace' }));

    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledWith({
      body: {
        channelIds: ['channel-1', 'channel-2'],
        fillers: [
          { fillerShowId: 'filler-a', weight: 50, cooldownSeconds: 30 },
        ],
        mode: 'replace',
      },
    });
  });

  test('disables Apply when more channels are selected than the limit allows', async () => {
    const ids = Array.from(
      { length: BulkAssignFillersMaxChannels + 2 },
      (_, i) => `channel-${i}`,
    );
    const { user } = renderDialog(ids);

    await user.click(screen.getByText('Bumpers'));

    expect(screen.getByRole('button', { name: /Apply to/ })).toBeDisabled();
    expect(
      screen.getByText(/Deselect 2 channels to continue/),
    ).toBeInTheDocument();
  });

  test('selects every list of a tab and gives them the same settings', async () => {
    const { user } = renderDialog(['channel-1'], folderLists);

    await user.click(screen.getByRole('button', { name: 'Select all shown' }));
    const [sharedCooldown] = screen.getAllByLabelText('Cooldown (s)');
    if (!sharedCooldown) {
      throw new Error('Expected the shared cooldown field');
    }
    await user.clear(sharedCooldown);
    await user.type(sharedCooldown, '120');
    await user.click(
      screen.getByRole('button', {
        name: 'Apply weight and cooldown to shown',
      }),
    );
    await user.click(screen.getByRole('button', { name: /Apply to/ }));

    expect(mutate).toHaveBeenCalledWith({
      body: {
        channelIds: ['channel-1'],
        fillers: [
          { fillerShowId: 'acme', weight: 50, cooldownSeconds: 120 },
          { fillerShowId: 'globex', weight: 50, cooldownSeconds: 120 },
        ],
        mode: 'add',
      },
    });
  });

  test('sends the chosen position and shuffle of an ident', async () => {
    const { user } = renderDialog(['channel-1'], folderLists);

    await user.click(screen.getByRole('tab', { name: 'Idents (1)' }));
    await user.click(screen.getByText('Sky Kids'));
    const [, position] = screen.getAllByRole('combobox', { name: 'Position' });
    if (!position) {
      throw new Error('Expected the position of the selected list');
    }
    await user.click(position);
    await user.click(screen.getByRole('option', { name: 'Head' }));
    await user.click(screen.getByRole('button', { name: /Apply to/ }));

    expect(mutate).toHaveBeenCalledWith({
      body: {
        channelIds: ['channel-1'],
        fillers: [
          {
            fillerShowId: 'kids',
            weight: 50,
            cooldownSeconds: 30,
            position: 'head',
            fillerOrder: 'shuffle_prefer_short',
          },
        ],
        mode: 'add',
      },
    });
  });

  test('keeps the selection across tabs and searches by name', async () => {
    const { user } = renderDialog(['channel-1'], folderLists);

    await user.type(screen.getByLabelText('Search by name'), 'glob');
    expect(screen.queryByText('Acme')).not.toBeInTheDocument();
    await user.click(screen.getByText('Globex'));
    await user.clear(screen.getByLabelText('Search by name'));

    await user.click(screen.getByRole('tab', { name: 'Idents (1)' }));
    await user.click(screen.getByText('Sky Kids'));

    expect(screen.getByText('2 lists selected')).toBeInTheDocument();
  });

  test('shows a retryable error when the filler lists fail to load', async () => {
    getApiFillerLists
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce({ data: fillerLists });
    const { user } = renderWithProviders(
      <BulkAssignFillersDialog
        open
        onClose={() => {}}
        selectedChannelIds={['channel-1']}
      />,
    );

    expect(
      await screen.findByText('Failed to load filler lists.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/No filler lists found/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Bumpers')).toBeInTheDocument();
  });
});
