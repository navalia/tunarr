import path from 'node:path';

/** When a filler may air. A missing bound is open. */
export type FillerWindow = {
  from?: number;
  until?: number;
};

const WindowTag = /\[(from|until) (\d{4})-(\d\d)-(\d\d) (\d\d)\.(\d\d)\]/gi;

/**
 * Reads the `[from YYYY-MM-DD HH.mm]` and `[until YYYY-MM-DD HH.mm]` tags of a
 * file name, in the server's time zone. A tag that names no real moment is
 * ignored.
 */
export function parseFillerWindow(filePath: string): FillerWindow {
  const window: FillerWindow = {};
  for (const match of path.basename(filePath).matchAll(WindowTag)) {
    const [, bound = '', ...parts] = match;
    const [year = 0, month = 0, day = 0, hour = 0, minute = 0] =
      parts.map(Number);
    const date = new Date(year, month - 1, day, hour, minute);
    if (
      date.getMonth() !== month - 1 ||
      date.getDate() !== day ||
      hour > 23 ||
      minute > 59
    ) {
      continue;
    }
    window[bound.toLowerCase() === 'from' ? 'from' : 'until'] = date.getTime();
  }
  return window;
}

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
