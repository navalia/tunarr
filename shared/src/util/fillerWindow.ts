/** When a filler may air. A missing bound is open. */
export type FillerWindow = {
  from?: number;
  until?: number;
};

export type FillerWindowStatus = 'upcoming' | 'active' | 'expired';

const WindowTag = /\[(from|until) (\d{4})-(\d\d)-(\d\d) (\d\d)\.(\d\d)\]/gi;

/**
 * Reads the `[from YYYY-MM-DD HH.mm]` and `[until YYYY-MM-DD HH.mm]` tags of a
 * file name, in the local time zone. A tag that names no real moment is
 * ignored.
 */
export function parseFillerWindow(filePath: string): FillerWindow {
  const window: FillerWindow = {};
  const fileName = filePath.split(/[\\/]/).at(-1) ?? '';
  for (const match of fileName.matchAll(WindowTag)) {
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

/** Where `timeMs` falls against a window. The end itself is outside it. */
export function fillerWindowStatus(
  { from, until }: FillerWindow,
  timeMs: number,
): FillerWindowStatus {
  if (until !== undefined && timeMs >= until) {
    return 'expired';
  }
  return from !== undefined && timeMs < from ? 'upcoming' : 'active';
}

// Fillarr's mark for a window it moves a year on once over
const YearlyTag = /\[yearly\]/gi;

/** A title without its window tags, for display. */
export function stripFillerWindowTags(title: string) {
  return title
    .replace(WindowTag, '')
    .replace(YearlyTag, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
