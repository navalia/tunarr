import type { BreakPosition } from '@tunarr/types/schemas';
import { inject, injectable } from 'inversify';
import type { IChannelDB } from '../../db/interfaces/IChannelDB.ts';
import type { IFillerListDB } from '../../db/interfaces/IFillerListDB.ts';
import type { IProgramDB } from '../../db/interfaces/IProgramDB.ts';
import type { StreamLineupItem } from '../../db/derived_types/StreamLineup.ts';
import { StreamProgramCalculator } from '../../stream/StreamProgramCalculator.ts';
import { KEYS } from '../../types/inject.ts';
import { FillerPickerV2 } from '../scheduling/FillerPickerV2.ts';
import { parseFillerWindow } from './fillerWindow.ts';
import { SimulatedPlayHistory } from './SimulatedPlayHistory.ts';

const MaxEntries = 2_000;

export type SimulationKind =
  | 'program'
  | 'scheduled'
  | 'replaced'
  | 'priority'
  | 'flex'
  | BreakPosition
  | 'fallback'
  | 'offline'
  | 'error';

export type SimulationEntry = {
  startMs: number;
  durationMs: number;
  kind: SimulationKind;
  title?: string;
  fillerListName?: string;
  validFrom?: number;
  validUntil?: number;
  expiredTitle?: string;
};

/**
 * Plays a channel's timeline without streaming it, with the same code playback
 * uses. Filler cooldowns start from an empty history that lives only for the
 * run, so nothing is written.
 */
@injectable()
export class FillerSimulator {
  constructor(
    @inject(KEYS.FillerListDB) private fillerDB: IFillerListDB,
    @inject(KEYS.ChannelDB) private channelDB: IChannelDB,
    @inject(KEYS.ProgramDB) private programDB: IProgramDB,
  ) {}

  /**
   * @returns what airs on the channel from `fromMs` for `spanMs`, in order.
   * @throws when the channel does not exist or its timeline cannot be read.
   */
  async simulate(
    channelId: string,
    fromMs: number,
    spanMs: number,
  ): Promise<SimulationEntry[]> {
    const history = new SimulatedPlayHistory();
    const calculator = new StreamProgramCalculator(
      this.fillerDB,
      this.channelDB,
      this.programDB,
      new FillerPickerV2(history),
      history,
    );
    const listNames = new Map<string, string | undefined>();
    const entries: SimulationEntry[] = [];

    let time = fromMs;
    while (time < fromMs + spanMs && entries.length < MaxEntries) {
      const result = await calculator.getCurrentLineupItem({
        channelId,
        startTime: time,
        allowSkip: true,
      });
      const { lineupItem } = result.get();
      const entry = toEntry(lineupItem, time);

      if (lineupItem.type === 'commercial') {
        const { fillerListId } = lineupItem;
        if (!listNames.has(fillerListId)) {
          const list = await this.fillerDB.getFiller(fillerListId);
          listNames.set(fillerListId, list?.name);
        }
        entry.fillerListName = listNames.get(fillerListId);
      }

      entries.push(entry);
      // A zero length item would never move the clock.
      time += Math.max(1_000, lineupItem.streamDuration);
    }

    return entries;
  }
}

function toEntry(item: StreamLineupItem, startMs: number): SimulationEntry {
  const base = {
    startMs,
    durationMs: item.streamDuration,
    expiredTitle: item.expiredTitle,
  };

  switch (item.type) {
    case 'program':
    case 'commercial':
    case 'fallback': {
      const { from, until } = parseFillerWindow(item.program.externalKey);
      return {
        ...base,
        kind:
          item.type === 'commercial' ? (item.origin ?? 'scheduled') : item.type,
        title: item.program.title,
        validFrom: from,
        validUntil: until,
      };
    }
    case 'offline':
    case 'redirect':
      return { ...base, kind: 'offline' };
    case 'error':
      return { ...base, kind: 'error', title: String(item.error) };
  }
}
