import { SlotFillerPositionSchema, slotHasFiller } from '@tunarr/types/api';
import type {
  LineupSchedule,
  SlotFiller,
  SlotFillerPosition,
} from '@tunarr/types/api';
import { fillerKindFolderOf } from './fillerFolders.ts';

/** Where the lists of a kind play: around each program, or in a channel's flex. */
export type FillerRole = 'pre' | 'post' | 'channel';

export type SlotRoleFiller = {
  fillerListId: string;
  position: SlotFillerPosition;
  fillerOrder: SlotFiller['fillerOrder'];
};

/**
 * The default role of a list: idents open a program and trailers close it;
 * everything else is flex filler.
 */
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
 * Sets each list at its position in every slot that airs programs. A list the
 * slot already has moves there. With `replace`, other lists lose the positions
 * being assigned.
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
    mode === 'replace' ? fillers.map(({ position }) => position) : [],
  );
  let programSlots = 0;

  for (const slot of next.slots) {
    if (!slotHasFiller(slot)) {
      continue;
    }
    programSlots++;

    let entries = withoutTypes(slot.filler ?? [], (_, type) =>
      replaced.has(type),
    );
    for (const filler of fillers) {
      entries = placeFiller(entries, filler);
    }
    slot.filler = entries;
  }

  return programSlots > 0 ? next : undefined;
}

/** Drops the matching types, and the entries left without any. */
function withoutTypes(
  entries: readonly SlotFiller[],
  drop: (entry: SlotFiller, type: SlotFiller['types'][number]) => boolean,
): SlotFiller[] {
  return entries.flatMap((entry) => {
    const [first, ...rest] = entry.types.filter((type) => !drop(entry, type));
    return first ? [{ ...entry, types: [first, ...rest] }] : [];
  });
}

function placeFiller(
  entries: SlotFiller[],
  { fillerListId, position, fillerOrder }: SlotRoleFiller,
): SlotFiller[] {
  const isPosition = (type: string) =>
    SlotFillerPositionSchema.options.some((option) => option === type);
  const held = entries
    .filter((entry) => entry.fillerListId === fillerListId)
    .flatMap((entry) =>
      entry.types
        .filter(isPosition)
        .map((type) => `${type} ${entry.fillerOrder}`),
    );
  // Left in place, so that the schedule does not count as changed.
  if (held.length === 1 && held[0] === `${position} ${fillerOrder}`) {
    return entries;
  }

  const next = withoutTypes(
    entries,
    (entry, type) => entry.fillerListId === fillerListId && isPosition(type),
  );
  const sameOrder = next.find(
    (entry) =>
      entry.fillerListId === fillerListId && entry.fillerOrder === fillerOrder,
  );
  if (sameOrder) {
    sameOrder.types.push(position);
  } else {
    next.push({ fillerListId, types: [position], fillerOrder });
  }
  return next;
}

const FillerSlotFields = [
  'fillerListId',
  'order',
  'durationWeighting',
  'decayFactor',
  'recoveryFactor',
  'filler',
  'midRoll',
];

/** The lists a schedule's slots play, as filler or as their programming. */
export function slotFillerListIds(schedule: LineupSchedule): Set<string> {
  const ids = new Set<string>();
  for (const slot of schedule.slots) {
    if (slot.type === 'filler') {
      ids.add(slot.fillerListId);
    } else if (slotHasFiller(slot)) {
      for (const { fillerListId } of slot.filler ?? []) {
        ids.add(fillerListId);
      }
    }
  }
  return ids;
}

/**
 * Takes fillers off the slots: those of one position, or with `all` every
 * filler and mid-roll break, turning filler-only slots into flex.
 */
export function withoutSlotFillers(
  schedule: LineupSchedule,
  scope: SlotFillerPosition | 'all',
): LineupSchedule {
  const next = structuredClone(schedule);
  for (const slot of next.slots) {
    if (slot.type === 'filler') {
      if (scope === 'all') {
        // What is left is the timing of the slot, which is what flex holds.
        for (const field of FillerSlotFields) {
          Reflect.deleteProperty(slot, field);
        }
        Object.assign(slot, { type: 'flex' });
      }
    } else if (slotHasFiller(slot)) {
      if (scope === 'all') {
        delete slot.filler;
        delete slot.midRoll;
      } else if (slot.filler) {
        const entries: SlotFiller[] = [];
        for (const entry of slot.filler) {
          const [first, ...rest] = entry.types.filter((type) => type !== scope);
          if (first) {
            entries.push({ ...entry, types: [first, ...rest] });
          }
        }
        slot.filler = entries;
      }
    }
  }
  return next;
}
