import type { FillerList } from '@tunarr/types';

/** The tabs of the filler lists page: the three folders, and lists made by hand. */
export const FillerKinds = [
  'commercials',
  'idents',
  'trailers',
  'manual',
] as const;

export type FillerKind = (typeof FillerKinds)[number];

export function fillerKindOf(
  filler: Pick<FillerList, 'sourceFolder'>,
): FillerKind {
  const folder = filler.sourceFolder?.split('/')[0];
  return FillerKinds.find((kind) => kind === folder) ?? 'manual';
}

/** The brand or channel of a list kept from a folder, else its name. */
export function fillerTitle(
  filler: Pick<FillerList, 'name' | 'sourceFolder'>,
): string {
  return filler.sourceFolder?.split('/')[1] ?? filler.name;
}

/** Tabs only make sense once some list is kept from a folder. */
export function hasFillerKinds(
  fillers: readonly Pick<FillerList, 'sourceFolder'>[],
): boolean {
  return fillers.some((filler) => fillerKindOf(filler) !== 'manual');
}

/** The tab to show before one is chosen: the first that holds a list. */
export function firstFillerKind(
  fillers: readonly Pick<FillerList, 'sourceFolder'>[],
): FillerKind {
  return (
    FillerKinds.find((kind) =>
      fillers.some((filler) => fillerKindOf(filler) === kind),
    ) ?? 'manual'
  );
}

/**
 * Where a list goes around each program unless told otherwise, or nothing for
 * lists that play in flex.
 */
export function defaultSlotPosition(
  filler: Pick<FillerList, 'sourceFolder'>,
): 'pre' | 'post' | undefined {
  switch (fillerKindOf(filler)) {
    case 'idents':
      return 'pre';
    case 'trailers':
      return 'post';
    case 'commercials':
    case 'manual':
      return;
  }
}
