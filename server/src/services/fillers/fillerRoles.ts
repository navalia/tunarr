import { slotHasFiller } from '@tunarr/types/api';
import type { LineupSchedule, SlotFiller } from '@tunarr/types/api';
import { fillerKindFolderOf } from './fillerFolders.ts';

/** Where the lists of a kind play: around each program, or in a channel's flex. */
export type FillerRole = 'pre' | 'post' | 'channel';

export type SlotRoleFiller = {
  fillerListId: string;
  role: 'pre' | 'post';
};

/** Idents open a program and trailers close it; everything else is flex filler. */
export function fillerRoleOf(sourceFolder: string | null): FillerRole {
  switch (fillerKindFolderOf(sourceFolder)) {
    case 'idents':
      return 'pre';
    case 'trailers':
      return 'post';
    case 'commercials':
    case undefined:
      return 'channel';
  }
}

/**
 * Sets the lists as pre or post-roll of every slot that airs programs.
 * With `replace`, lists that held one of those roles lose it.
 *
 * @returns the new schedule, or nothing when no slot airs programs.
 */
export function withSlotFillers(
  schedule: LineupSchedule,
  fillers: readonly SlotRoleFiller[],
  mode: 'add' | 'replace',
): LineupSchedule | undefined {
  const next = structuredClone(schedule);
  const replaced = new Set<string>(
    mode === 'replace' ? fillers.map(({ role }) => role) : [],
  );
  let programSlots = 0;

  for (const slot of next.slots) {
    if (!slotHasFiller(slot)) {
      continue;
    }
    programSlots++;

    const entries: SlotFiller[] = [];
    for (const entry of slot.filler ?? []) {
      const [first, ...rest] = entry.types.filter(
        (type) => !replaced.has(type),
      );
      if (first) {
        entries.push({ ...entry, types: [first, ...rest] });
      }
    }

    for (const { fillerListId, role } of fillers) {
      const entry = entries.find((e) => e.fillerListId === fillerListId);
      if (!entry) {
        entries.push({
          fillerListId,
          types: [role],
          fillerOrder: 'shuffle_prefer_short',
        });
      } else if (!entry.types.includes(role)) {
        entry.types.push(role);
      }
    }
    slot.filler = entries;
  }

  return programSlots > 0 ? next : undefined;
}
