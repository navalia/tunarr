import { v4 } from 'uuid';
import { describe, expect, test, vi } from 'vitest';
import { FillerAssignmentService } from './FillerAssignmentService.ts';

// Both reach the app container when loaded; the test passes its own.
vi.mock('../TvGuideService.ts', () => ({ TVGuideService: class {} }));
vi.mock('../scheduling/SlotCycleBoundaryService.ts', () => ({
  SlotCycleBoundaryService: class {},
}));

const slotted = { uuid: v4(), name: 'Slotted' };
const manual = { uuid: v4(), name: 'Manual' };
const ident = { uuid: v4(), sourceFolder: 'idents/Sky' };
const advert = { uuid: v4(), sourceFolder: 'commercials/Acme' };

function setup(updateLineup = vi.fn().mockResolvedValue({})) {
  const rows = [
    [slotted, manual],
    [ident, advert],
  ];
  const drizzle = {
    select: () => ({
      from: () => ({ where: () => ({ all: () => rows.shift() }) }),
    }),
  };
  const bulkAssignFillers = vi.fn().mockReturnValue({ added: 2, updated: 0 });
  const channelDB = {
    updateLineup,
    loadChannelAndLineup: (id: string) =>
      Promise.resolve({
        channel: { startTime: 0 },
        lineup:
          id === slotted.uuid
            ? {
                schedule: { type: 'time', slots: [{ type: 'show' }] },
                scheduleProgramIds: ['program'],
                scheduleSeed: [1],
              }
            : {},
      }),
  };
  const service = new FillerAssignmentService(
    drizzle as never,
    { bulkAssignFillers } as never,
    channelDB as never,
    { updateCachedChannel: vi.fn() } as never,
    { run: (_: string, task: () => unknown) => task() } as never,
    {} as never,
  );
  Object.defineProperty(service, 'logger', { value: { error: vi.fn() } });
  const request = {
    channelIds: [slotted.uuid, manual.uuid],
    fillers: [ident, advert].map((list) => ({
      fillerShowId: list.uuid,
      weight: 50,
      cooldownSeconds: 30,
    })),
    mode: 'add' as const,
  };
  return { service, request, bulkAssignFillers, updateLineup };
}

describe('FillerAssignmentService', () => {
  test('sends idents to slots and commercials to flex filler', async () => {
    const { service, request, bulkAssignFillers, updateLineup } = setup();

    const response = await service.assign(request);

    expect(bulkAssignFillers).toHaveBeenCalledWith({
      ...request,
      fillers: [request.fillers[1]],
    });
    expect(updateLineup).toHaveBeenCalledExactlyOnceWith(
      slotted.uuid,
      expect.objectContaining({
        type: 'time',
        programs: ['program'],
        seed: [1],
      }),
    );
    expect(response).toEqual({
      added: 2,
      updated: 0,
      scheduled: 1,
      skippedChannels: ['Manual'],
      failedChannels: [],
    });
  });

  test('rebuilds only a channel that has a schedule', async () => {
    const { service, updateLineup } = setup();

    expect(await service.rebuildSchedule(manual.uuid)).toBe(false);
    expect(await service.rebuildSchedule(slotted.uuid)).toBe(true);
    expect(updateLineup).toHaveBeenCalledExactlyOnceWith(
      slotted.uuid,
      expect.objectContaining({ programs: ['program'], seed: [1] }),
    );
  });

  test('reports a channel whose schedule cannot be rebuilt', async () => {
    const { service, request } = setup(
      vi.fn().mockRejectedValue(new Error('missing show')),
    );

    const response = await service.assign(request);

    expect(response.scheduled).toBe(0);
    expect(response.failedChannels).toEqual([
      { name: 'Slotted', error: 'missing show' },
    ]);
  });
});
