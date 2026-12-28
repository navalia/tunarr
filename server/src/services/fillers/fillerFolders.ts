import { isNonEmptyString } from '@tunarr/shared/util';
import path from 'node:path';

/**
 * The folders a "fillers" library reads, and how their lists are named. Each
 * holds one folder per brand or channel.
 */
export const FillerKindFolders = {
  commercials: 'Commercial',
  idents: 'Ident',
  trailers: 'Trailer',
} as const;

export type FillerKindFolder = keyof typeof FillerKindFolders;

function isKindFolder(name: string): name is FillerKindFolder {
  return Object.hasOwn(FillerKindFolders, name);
}

/** The kind of a list's `<kind>/<brand>` folder, if it follows one. */
export function fillerKindFolderOf(
  sourceFolder: string | null,
): FillerKindFolder | undefined {
  const kind = sourceFolder?.split('/')[0] ?? '';
  return isKindFolder(kind) ? kind : undefined;
}

/**
 * Returns the `<kind>/<brand>` folder a file belongs to, however deep it is
 * under it, or nothing when it is not inside one.
 */
export function fillerFolderOf(
  libraryRoot: string,
  filePath: string,
): string | undefined {
  const [kind, brand, ...rest] = path
    .relative(libraryRoot, filePath)
    .split(path.sep);
  if (!kind || !brand || rest.length === 0 || !isKindFolder(kind)) {
    return;
  }
  return `${kind}/${brand}`;
}

export function fillerListName(folder: string): string {
  const [kind = '', brand = ''] = folder.split('/');
  return isKindFolder(kind) ? `${FillerKindFolders[kind]} · ${brand}` : folder;
}

/**
 * Groups the files of a library by filler folder, each group in path order.
 */
export function groupByFillerFolder<T extends { uuid: string; path: string }>(
  libraryRoot: string,
  files: readonly T[],
): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const file of files.toSorted((a, b) => a.path.localeCompare(b.path))) {
    const folder = fillerFolderOf(libraryRoot, file.path);
    if (!isNonEmptyString(folder)) {
      continue;
    }
    const programs = groups.get(folder);
    if (programs) {
      programs.push(file.uuid);
    } else {
      groups.set(folder, [file.uuid]);
    }
  }
  return groups;
}

/**
 * True when an update asks to change what a list kept from a folder holds.
 * Saving such a list with the programs it already has, in any order, is not a
 * change.
 */
export function changesFolderContent(
  list: { sourceFolder: string | null; programIds: string[] },
  programs: readonly { id: string }[] | undefined,
): boolean {
  if (!list.sourceFolder || !programs) {
    return false;
  }
  const held = new Set(list.programIds);
  return (
    programs.length !== held.size ||
    programs.some((program) => !held.has(program.id))
  );
}
