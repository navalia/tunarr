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
