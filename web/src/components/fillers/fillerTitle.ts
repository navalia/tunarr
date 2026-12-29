import {
  parseFillerWindow,
  stripFillerWindowTags,
  type FillerWindow,
} from '@tunarr/shared/util';

/**
 * Splits what is shown of a dated filler: its title without the tags, and its
 * window. Anything else keeps its title and has no window.
 */
export function splitFillerTitle(
  title: string,
  filePath: string | null | undefined,
): { title: string; window?: FillerWindow } {
  const window = parseFillerWindow(filePath ?? '');
  if (window.from === undefined && window.until === undefined) {
    return { title };
  }
  return { title: stripFillerWindowTags(title), window };
}
