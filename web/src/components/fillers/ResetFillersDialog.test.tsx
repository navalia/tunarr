import { renderWithProviders, screen, waitFor } from '@/test/utils';
import { describe, expect, test, vi } from 'vitest';
import type * as Sdk from '../../generated/sdk.gen.ts';
import { ResetFillersDialog } from './ResetFillersDialog.tsx';

const resetFillers = vi.hoisted(() => vi.fn());

vi.mock('../../generated/sdk.gen.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof Sdk>()),
  resetFillers,
}));

describe('ResetFillersDialog', () => {
  test('counts the channels before resetting the chosen scope', async () => {
    resetFillers.mockResolvedValue({
      data: { channels: 3, failedChannels: [] },
    });
    const { user } = renderWithProviders(
      <ResetFillersDialog open onClose={() => {}} />,
    );

    await user.click(screen.getByLabelText('Post-roll of every slot'));
    const confirm = await screen.findByRole('button', {
      name: 'Reset 3 channels',
    });
    expect(resetFillers).not.toHaveBeenCalledWith(
      expect.objectContaining({ body: { scope: 'post', dryRun: false } }),
    );

    await user.click(confirm);

    await waitFor(() =>
      expect(resetFillers).toHaveBeenCalledWith(
        expect.objectContaining({ body: { scope: 'post', dryRun: false } }),
      ),
    );
  });
});
