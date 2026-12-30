import { BreakPositionSchema, type BreakPosition } from '@tunarr/types/schemas';
import type { LineupItem, OfflineItem } from '../../db/derived_types/Lineup.ts';
import type { FillerPlay } from './fillerPriority.ts';
import { airsAt, hasWindow } from './fillerWindow.ts';

/** Which positions keep their clip when not all of them fit. */
const PositionPriority: readonly BreakPosition[] = [
  'pre',
  'post',
  'head',
  'tail',
];

/**
 * A run of flex in a lineup holding reserved places: what follows one program
 * up to what precedes the next.
 */
export type SlotBreak = {
  /** How far before the given item the run starts. */
  offsetMs: number;
  durationMs: number;
  positions: Partial<Record<BreakPosition, string[]>>;
};

/** A clip placed in a break, `startMs` from its start. */
export type PlacedClip<T> = {
  position: BreakPosition;
  fillerListId: string;
  program: T;
  startMs: number;
};

type BreakProgram = { uuid: string; externalKey: string; duration: number };

function isBreakItem(item: LineupItem | undefined): item is OfflineItem {
  return item?.type === 'offline' && item.fillerConfig?.origin !== 'midroll';
}

/**
 * @returns the break around `items[index]`, or nothing when that item is not
 * flex or the run it belongs to reserves no place.
 */
export function slotBreakAt(
  items: ReadonlyArray<LineupItem>,
  index: number,
): SlotBreak | undefined {
  if (!isBreakItem(items[index])) {
    return;
  }
  let first = index;
  while (isBreakItem(items[first - 1])) {
    first--;
  }

  const positions: SlotBreak['positions'] = {};
  let offsetMs = 0;
  let durationMs = 0;
  for (let i = first; i < items.length; i++) {
    const item = items[i];
    if (!isBreakItem(item)) {
      break;
    }
    if (i < index) {
      offsetMs += item.durationMs;
    }
    durationMs += item.durationMs;
    for (const position of BreakPositionSchema.options) {
      const listIds = item.fillerConfig?.positions?.[position];
      if (listIds) {
        positions[position] = [
          ...new Set([...(positions[position] ?? []), ...listIds]),
        ];
      }
    }
  }

  return Object.keys(positions).length > 0
    ? { offsetMs, durationMs, positions }
    : undefined;
}

/**
 * Chooses and places the clips of a break: post then tail from its start, head
 * then pre up to its end. Each position takes a clip that fits and may air,
 * a dated one first, then the least recently played; equal ones take turns by
 * the break's start. The same request always gets the same answer.
 *
 * @param plays what aired before the break started.
 * @returns the clips in airing order.
 */
export function placeClips<T extends BreakProgram>(
  slotBreak: Pick<SlotBreak, 'durationMs' | 'positions'>,
  programsByList: ReadonlyMap<string, readonly T[]>,
  plays: readonly FillerPlay[],
  breakStartMs: number,
): PlacedClip<T>[] {
  const lastPlayed = new Map<string, number>();
  for (const play of plays) {
    lastPlayed.set(
      play.programUuid,
      Math.max(play.playedAt.getTime(), lastPlayed.get(play.programUuid) ?? 0),
    );
  }

  let remainingMs = slotBreak.durationMs;
  const used = new Set<string>();
  const chosen = new Map<BreakPosition, { fillerListId: string; program: T }>();

  for (const position of PositionPriority) {
    const candidates = (slotBreak.positions[position] ?? []).flatMap(
      (fillerListId) =>
        (programsByList.get(fillerListId) ?? [])
          .filter(
            (program) =>
              !used.has(program.uuid) &&
              program.duration <= remainingMs &&
              airsAt(program, breakStartMs),
          )
          .map((program) => ({ fillerListId, program })),
    );
    const rank = ({ program }: { program: T }) => ({
      undated: hasWindow(program) ? 0 : 1,
      playedAt: lastPlayed.get(program.uuid) ?? 0,
    });
    const sorted = candidates.toSorted((a, b) => {
      const left = rank(a);
      const right = rank(b);
      return (
        left.undated - right.undated ||
        left.playedAt - right.playedAt ||
        a.program.uuid.localeCompare(b.program.uuid)
      );
    });
    const best = sorted[0];
    if (!best) {
      continue;
    }
    const { undated, playedAt } = rank(best);
    const tied = sorted.filter((candidate) => {
      const other = rank(candidate);
      return other.undated === undated && other.playedAt === playedAt;
    });
    const picked = tied[Math.floor(breakStartMs / 60_000) % tied.length];
    if (picked) {
      chosen.set(position, picked);
      used.add(picked.program.uuid);
      remainingMs -= picked.program.duration;
    }
  }

  const placed: PlacedClip<T>[] = [];
  const place = (position: BreakPosition, startMs: number) => {
    const clip = chosen.get(position);
    if (clip) {
      placed.push({ position, startMs, ...clip });
    }
  };
  const lengthOf = (position: BreakPosition) =>
    chosen.get(position)?.program.duration ?? 0;

  place('post', 0);
  place('tail', lengthOf('post'));
  place('head', slotBreak.durationMs - lengthOf('pre') - lengthOf('head'));
  place('pre', slotBreak.durationMs - lengthOf('pre'));
  return placed;
}

/**
 * The longest break of a lineup reserving each position for a list: a clip
 * longer than that never airs there.
 */
export function breakRoomFor(
  items: ReadonlyArray<LineupItem>,
  listId: string,
): Map<BreakPosition, number> {
  const room = new Map<BreakPosition, number>();
  for (const [index, item] of items.entries()) {
    if (!isBreakItem(item) || !item.fillerConfig?.positions) {
      continue;
    }
    const slotBreak = slotBreakAt(items, index);
    for (const position of BreakPositionSchema.options) {
      if (
        slotBreak &&
        item.fillerConfig.positions[position]?.includes(listId)
      ) {
        room.set(
          position,
          Math.max(room.get(position) ?? 0, slotBreak.durationMs),
        );
      }
    }
  }
  return room;
}
