import { parseFillerWindow } from '@tunarr/shared/util';

export { parseFillerWindow };

/** True when the program may start airing at `timeMs`. */
export function airsAt(
  program: { externalKey: string },
  timeMs: number,
): boolean {
  const { from, until } = parseFillerWindow(program.externalKey);
  return (
    (from === undefined || timeMs >= from) &&
    (until === undefined || timeMs < until)
  );
}

/**
 * Picks what airs in place of a filler that is outside its window: the longest
 * one that fits. Equally long ones take turns by start time, so that the same
 * item always resolves to the same clip.
 */
export function pickReplacement<
  T extends { uuid: string; externalKey: string; duration: number },
>(candidates: readonly T[], beginMs: number, maxDurationMs: number) {
  const fitting = candidates.filter(
    (program) => program.duration <= maxDurationMs && airsAt(program, beginMs),
  );
  const longest = Math.max(...fitting.map((program) => program.duration));
  const tied = fitting
    .filter((program) => program.duration === longest)
    .toSorted((a, b) => a.uuid.localeCompare(b.uuid));
  return tied[Math.floor(beginMs / 60_000) % tied.length];
}

/** True when the program's file name limits when it may air. */
export function hasWindow(program: { externalKey: string }) {
  const { from, until } = parseFillerWindow(program.externalKey);
  return from !== undefined || until !== undefined;
}
