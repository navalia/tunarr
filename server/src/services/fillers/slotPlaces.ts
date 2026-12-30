import { BreakPositionSchema } from '@tunarr/types/schemas';
import type { LineupItem } from '../../db/derived_types/Lineup.ts';

/**
 * Turns the fillers that slot schedules used to write for head, pre, post and
 * tail into reserved places of the same length, leaving every program where it
 * is.
 *
 * @returns the new items, or nothing when there is none to turn.
 */
export function toBreakPlaces(
  items: ReadonlyArray<LineupItem>,
): LineupItem[] | undefined {
  let changed = false;
  const next = items.map((item): LineupItem => {
    if (item.type !== 'content' || !item.fillerListId) {
      return item;
    }
    const position = BreakPositionSchema.safeParse(item.fillerType);
    if (!position.success) {
      return item;
    }
    changed = true;
    return {
      type: 'offline',
      durationMs: item.durationMs,
      fillerConfig: {
        positions: { [position.data]: [item.fillerListId] },
      },
    };
  });
  return changed ? next : undefined;
}
