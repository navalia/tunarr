import { isNonEmptyString } from '@/util/index.js';

/**
 * The artist of a music video from a media server. Without one in its metadata,
 * the folder holding the file names it, as in an `Artist/video` library. A file
 * in the library root takes the root's name, as the root is not known here.
 *
 * @returns null when there is no artist and no folder.
 */
export function musicVideoArtist(video: {
  Artists?: readonly string[] | null;
  AlbumArtist?: string | null;
  Path?: string | null;
}): string | null {
  const artists = video.Artists?.filter(isNonEmptyString).join(', ');
  // The path is from the media server, which may run on Windows.
  const folder = video.Path?.split(/[\\/]/).at(-2);

  return (
    [artists, video.AlbumArtist, folder].find((name) =>
      isNonEmptyString(name),
    ) ?? null
  );
}
