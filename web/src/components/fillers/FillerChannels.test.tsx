import { renderWithProviders, screen } from '@/test/utils';
import { describe, expect, test, vi } from 'vitest';
import { FillerChannels } from './FillerChannels.tsx';

const channels = [1, 2, 3, 4, 5].map((number) => ({
  id: `channel-${number}`,
  number,
  name: `Channel ${number}`,
}));

describe('FillerChannels', () => {
  test('removes a channel, hidden ones included', async () => {
    const onRemove = vi.fn();
    const { user } = renderWithProviders(
      <FillerChannels channels={channels} onRemove={onRemove} />,
    );

    await user.click(screen.getByRole('button', { name: '+1' }));
    await user.click(screen.getByTitle('Remove from Channel 5'));

    expect(onRemove).toHaveBeenCalledWith(channels[4]);
  });
});
