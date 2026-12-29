import type { StreamLineupItem } from '@/db/derived_types/StreamLineup.js';
import type { ChannelOrm } from '@/db/schema/Channel.js';
import type { TranscodeConfigOrm } from '@/db/schema/TranscodeConfig.js';
import type { TextOverlay } from '@/ffmpeg/types.js';
import type { Maybe } from '@/types/util.js';

/**
 * The labels a lineup item plays with, if any. Only music videos scheduled as
 * programs get them, so commercials and fillers stay clean.
 *
 * @param channel The channel whose schedule is playing. For a redirect this is
 *   the redirect target.
 */
export function resolveMusicOverlay({
  channel,
  transcodeConfig,
  lineupItem,
}: {
  channel: Pick<ChannelOrm, 'musicOverlay'>;
  transcodeConfig: Pick<TranscodeConfigOrm, 'disableChannelOverlay'>;
  lineupItem: StreamLineupItem;
}): Maybe<TextOverlay> {
  const config = channel.musicOverlay;
  if (!config?.enabled || transcodeConfig.disableChannelOverlay) {
    return;
  }

  if (
    lineupItem.type !== 'program' ||
    lineupItem.program.type !== 'music_video'
  ) {
    return;
  }

  const { title, artistName, duration } = lineupItem.program;
  return {
    config,
    title,
    artist: artistName ?? '',
    programDurationMs: duration,
  };
}
