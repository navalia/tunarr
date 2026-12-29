import type { PlayHistory } from '../../db/ProgramPlayHistoryDB.ts';
import type { OpenDateTimeRange } from '../../types/OpenDateTimeRange.ts';

type Play = Parameters<PlayHistory['create']>[0];

/** A play history kept in memory, for one simulated channel. */
export class SimulatedPlayHistory implements PlayHistory {
  private readonly plays: Play[] = [];

  create(play: Play) {
    this.plays.push(play);
    return Promise.resolve();
  }

  getFillerHistory(_channelId: string, range?: OpenDateTimeRange) {
    const from = range?.from?.valueOf() ?? 0;
    return Promise.resolve(
      this.plays.flatMap((play) =>
        play.fillerListId && play.playedAt.getTime() >= from
          ? [
              {
                programUuid: play.programUuid,
                fillerListId: play.fillerListId,
                playedAt: play.playedAt,
              },
            ]
          : [],
      ),
    );
  }

  isProgramCurrentlyPlaying() {
    return Promise.resolve(false);
  }
}
