import { renderWithProviders, screen, waitFor } from '@/test/utils';
import { describe, expect, test, vi } from 'vitest';
import type * as Sdk from '../../generated/sdk.gen.ts';
import { ChannelPaddingPanel } from './ChannelPaddingPanel.tsx';

const getChannelPadding = vi.hoisted(() => vi.fn());
const setChannelPadding = vi.hoisted(() => vi.fn());

vi.mock('../../generated/sdk.gen.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof Sdk>()),
  getChannelPadding,
  setChannelPadding,
}));

describe('ChannelPaddingPanel', () => {
  test('saves only the channels whose pad changed', async () => {
    getChannelPadding.mockResolvedValue({
      data: [
        { channelId: 'a', number: 1, name: 'Cartoons', padMs: 1 },
        { channelId: 'b', number: 2, name: 'Movies', padMs: null },
      ],
    });
    setChannelPadding.mockResolvedValue({
      data: { channels: 1, failedChannels: [] },
    });
    const { user } = renderWithProviders(<ChannelPaddingPanel />);

    await user.click(screen.getByRole('button', { name: 'Channel padding' }));
    await user.click(await screen.findByText('Do not pad'));
    await user.click(screen.getByRole('option', { name: '0:00, 0:30' }));
    await user.click(screen.getByRole('button', { name: 'Save padding' }));

    await waitFor(() =>
      expect(setChannelPadding).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { changes: [{ channelId: 'a', padMs: 30 * 60 * 1000 }] },
        }),
      ),
    );
    expect(screen.getByText('No time or random slots')).toBeInTheDocument();
  });
});
