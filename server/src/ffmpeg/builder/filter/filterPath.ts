/**
 * Escapes a file path used as a filter option. FFmpeg parses the option, then
 * the containing filtergraph, so both layers are escaped in order. The
 * filtergraph is passed directly to ffmpeg, so there is no shell layer.
 */
export function escapeFilterPath(filePath: string): string {
  return filePath
    .replaceAll('\\', '\\\\')
    .replaceAll("'", "\\'")
    .replaceAll(':', '\\:')
    .replaceAll('=', '\\=')
    .replaceAll('\\', '\\\\')
    .replaceAll("'", "\\'")
    .replaceAll('[', '\\[')
    .replaceAll(']', '\\]')
    .replaceAll(',', '\\,')
    .replaceAll(';', '\\;');
}
