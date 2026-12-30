import { ProgramSourceType } from '@/db/schema/base.js';
import type { ChannelOrm } from '@/db/schema/Channel.js';
import type {
  ChannelFillerShowWithContent,
  ProgramOrmWithExternalIds,
} from '@/db/schema/derivedTypes.js';
import { KEYS } from '@/types/inject.js';
import { Result } from '@/types/result.js';
import type { Maybe, Nullable } from '@/types/util.js';
import { binarySearchRange } from '@/util/binarySearch.js';
import { InjectLogger } from '@/util/inject.js';
import { type Logger } from '@/util/logging/LoggerFactory.js';
import dayjs from 'dayjs';
import { inject, injectable } from 'inversify';
import { inRange, isNil, isNull, sumBy, uniq } from 'lodash-es';
import type { Lineup, LineupItem } from '../db/derived_types/Lineup.ts';
import type {
  CommercialStreamLineupItem,
  FallbackStreamLineupItem,
  OfflineStreamLineupItem,
  ProgramStreamLineupItem,
  StreamLineupItem,
} from '../db/derived_types/StreamLineup.ts';
import {
  REMOTE_MEDIA_SOURCE_ID,
  createOfflineStreamLineupItem,
  isContentBackedLineupItem,
} from '../db/derived_types/StreamLineup.ts';
import type { OfflineFillerConfig } from '@tunarr/types/schemas';
import type { IChannelDB } from '../db/interfaces/IChannelDB.ts';
import type { IFillerListDB } from '../db/interfaces/IFillerListDB.ts';
import type { IProgramDB } from '../db/interfaces/IProgramDB.ts';
import {
  ProgramPlayHistoryDB,
  type PlayHistory,
} from '../db/ProgramPlayHistoryDB.ts';
import { OneWeekMillis } from '../ffmpeg/builder/constants.ts';
import {
  pickPriority,
  type PriorityCandidate,
} from '../services/fillers/fillerPriority.ts';
import {
  placeClips,
  slotBreakAt,
  type SlotBreak,
} from '../services/fillers/slotBreak.ts';
import {
  airsAt,
  hasWindow,
  pickReplacement,
} from '../services/fillers/fillerWindow.ts';
import {
  DefaultFillerCooldownMillis,
  type IFillerPicker,
} from '../services/interfaces/IFillerPicker.ts';
import { OpenDateTimeRange } from '../types/OpenDateTimeRange.ts';
import { WrappedError } from '../types/errors.ts';
import { devAssert } from '../util/debug.ts';
import { isNonEmptyString } from '../util/index.js';
import { wereThereTooManyAttempts } from './StreamThrottler.js';

// A lookup this close to a program's end starts the next program instead,
// so ffmpeg never spins up for under a second of content. This is separate
// from constants.SLACK, which pads schedules and filler.
const STREAM_TAIL_SLACK_MS = 999;

// How far back to look when ranking dated fillers by their last play
const PriorityHistoryMs = OneWeekMillis;

// Figure out this type later...
export type ProgramAndTimeElapsed = {
  program: StreamLineupItem;
  timeElapsed: number;
  programIndex: number;
};

// Taking advantage of structural typing for transition
// to Kysely querying...
type MinimalChannelDetails = {
  uuid: string;
  fillerRepeatCooldown: number | null;
  startTime: number;
  duration: number;
};

export type GetCurrentLineupItemRequest = {
  channelId: string | number;
  startTime: number;
  allowSkip: boolean;
  sessionToken?: string;

  /**
   * Whether to record the returned item as played. Defaults to true.
   *
   * A caller materializing a schedule ahead of playback passes false. Play
   * history is stamped with `startTime`, so a read-ahead would otherwise write
   * rows dated in the future, and the filler cooldown reads history with an
   * open upper bound — it would treat those as already played.
   */
  recordPlayHistory?: boolean;
};

export class StreamProgramCalculatorError extends WrappedError {
  constructor(
    public type: 'channel_not_found' | 'ffmpeg_missing' | 'no_current_program',
    message?: string,
  ) {
    super(message);
  }
}

export type CurrentLineupItemResult = {
  lineupItem: StreamLineupItem;
  // Either the source channel or the target channel
  // if the current program is a redirect
  channelContext: ChannelOrm;
  sourceChannel: ChannelOrm;
};

@injectable()
export class StreamProgramCalculator {
  @InjectLogger() declare private readonly logger: Logger;

  constructor(
    @inject(KEYS.FillerListDB) private fillerDB: IFillerListDB,
    @inject(KEYS.ChannelDB) private channelDB: IChannelDB,
    @inject(KEYS.ProgramDB) private programDB: IProgramDB,
    @inject(KEYS.FillerPicker)
    private fillerPicker: IFillerPicker,
    @inject(ProgramPlayHistoryDB)
    private programPlayHistoryDB: PlayHistory,
  ) {}

  async getCurrentLineupItem(
    req: GetCurrentLineupItemRequest,
  ): Promise<Result<CurrentLineupItemResult>> {
    const startTime = req.startTime;
    const channel = await this.channelDB.getChannelOrm(req.channelId);

    if (isNil(channel)) {
      return Result.failure(
        new StreamProgramCalculatorError(
          'channel_not_found',
          `Channel ${req.channelId} doesn't exist`,
        ),
      );
    }

    const lineup = await this.channelDB.loadLineup(channel.uuid);

    // Fix channel lineups if necessary
    if (channel.duration <= 0) {
      const actualDuration = sumBy(lineup.items, (item) => item.durationMs);
      await this.channelDB.updateChannelDuration(channel.uuid, actualDuration);
      channel.duration = actualDuration;
    }

    let lineupItem: Maybe<StreamLineupItem>;
    let channelContext: ChannelOrm = channel;
    const redirectChannels: string[] = [];
    const upperBounds: number[] = [];

    let currentProgram = await this.getCurrentProgramAndTimeElapsed(
      startTime,
      channel,
      lineup,
    );
    // We cannot exceed this amount of time, since that is what was scheduled
    // on the channel.
    const maxDuration =
      currentProgram.program.duration - currentProgram.timeElapsed;
    const endTimeMs = req.startTime + maxDuration;
    let streamDuration = maxDuration;

    while (currentProgram.program.type === 'redirect') {
      redirectChannels.push(channelContext.uuid);
      upperBounds.push(
        currentProgram.program.duration - currentProgram.timeElapsed,
      );

      if (redirectChannels.includes(currentProgram.program.channel)) {
        return Result.failure(
          `Recursive channel redirect found: ${redirectChannels.join(' -> ')} -> ${currentProgram.program.channel}`,
        );
      }

      const nextChannelId = currentProgram.program.channel;
      const newChannelAndLineup =
        await this.channelDB.loadChannelAndLineupOrm(nextChannelId);

      if (isNil(newChannelAndLineup)) {
        const msg = "Invalid redirect to a channel that doesn't exist";
        this.logger.error(msg);
        currentProgram = {
          program: {
            ...createOfflineStreamLineupItem(60000, req.startTime),
            type: 'error',
            error: msg,
          },
          timeElapsed: 0,
          programIndex: -1,
        };
        continue;
      }

      channelContext = newChannelAndLineup.channel;

      currentProgram = await this.getCurrentProgramAndTimeElapsed(
        req.startTime,
        channelContext,
        newChannelAndLineup.lineup,
      );

      const timeLeft =
        currentProgram.program.duration - currentProgram.timeElapsed;
      const newEndTime = req.startTime + timeLeft;
      if (newEndTime < endTimeMs) {
        streamDuration = newEndTime - req.startTime;
        currentProgram.program.streamDuration = streamDuration;
      }
    }

    if (!lineupItem) {
      if (isNil(currentProgram)) {
        return Result.failure(
          new StreamProgramCalculatorError(
            'no_current_program',
            'Could not find currentProgram for channel',
          ),
        );
      }

      if (
        currentProgram.program.type === 'offline' &&
        lineup.items.length === 1 &&
        currentProgram.programIndex !== -1
      ) {
        //there's only one program and it's offline. So really, the channel is
        //permanently offline, it doesn't matter what duration was set
        //and it's best to give it a long duration to ensure there's always
        //filler to play (if any)
        currentProgram.program = createOfflineStreamLineupItem(
          dayjs.duration({ years: 1 }).asMilliseconds(),
          req.startTime,
        );
      } else if (
        req.allowSkip &&
        currentProgram.program.type === 'offline' &&
        currentProgram.program.duration - currentProgram.timeElapsed <=
          STREAM_TAIL_SLACK_MS + 1
      ) {
        //it's pointless to show the offline screen for such a short time, might as well
        //skip to the next program
        const dt = currentProgram.program.duration - currentProgram.timeElapsed;

        this.logger.debug(
          'Too little time before the filler ends, skip to next slot',
        );

        return await this.getCurrentLineupItem({
          ...req,
          startTime: req.startTime + dt + 1,
        });
      }
      if (isNil(currentProgram) || isNil(currentProgram.program)) {
        const msg =
          "No video to play, this means there's a serious unexpected bug or the channel db is corrupted.";
        this.logger.error(msg);
        return Result.forError(new Error(msg));
      }

      lineupItem = await this.createLineupItem(
        currentProgram,
        streamDuration,
        channelContext,
        startTime,
      );
      this.logger.trace('Got lineup item: %O', lineupItem);
    }

    // Record play history for content-backed items (programs and commercials/fillers)
    // Only record if this is a new playback (not a duplicate request for an already-playing program)
    if (
      req.recordPlayHistory !== false &&
      isContentBackedLineupItem(lineupItem) &&
      lineupItem.type !== 'fallback'
    ) {
      const programUuid = lineupItem.program.uuid;
      const fillerListId =
        lineupItem.type === 'commercial' ? lineupItem.fillerListId : undefined;
      const streamDuration = lineupItem.streamDuration;
      const channelUuid = channel.uuid;
      const playedAt = new Date(req.startTime);

      try {
        const isCurrentlyPlaying =
          await this.programPlayHistoryDB.isProgramCurrentlyPlaying(
            channelUuid,
            programUuid,
            req.startTime,
          );
        if (!isCurrentlyPlaying) {
          await this.programPlayHistoryDB.create({
            programUuid,
            channelUuid,
            playedAt,
            playedDuration: streamDuration,
            fillerListId,
          });
        }
      } catch (err) {
        this.logger.error(
          err,
          'Failed to record play history for program %s on channel %s (filler list id = %s)',
          programUuid,
          channelUuid,
          fillerListId ?? 'null',
        );
      }
    }

    if (
      req.sessionToken &&
      wereThereTooManyAttempts(req.sessionToken, lineupItem)
    ) {
      lineupItem = {
        type: 'error',
        error: 'Too many attempts, throttling',
        duration: 60_000,
        startOffset: 0,
        programBeginMs: req.startTime,
        streamDuration,
      };
    }

    return Result.success({
      lineupItem,
      channelContext,
      sourceChannel: channel,
    });
  }

  /**
   * What airs in a filler slot in place of the scheduled item: a dated filler
   * of the same list if one is due, or else, when the scheduled one is outside
   * its window, any other that fits.
   */
  private async findSubstitute(
    channel: MinimalChannelDetails,
    fillerListId: string,
    beginMs: number,
    maxDurationMs: number,
    expired: boolean,
  ) {
    const content = await this.fillerDB.getFillerPrograms(fillerListId);

    if (content.some(hasWindow)) {
      const assigned = await this.fillerDB.getFillersFromChannel(channel.uuid);
      const list = assigned.find((f) => f.fillerShowUuid === fillerListId);
      const listCooldownMs = (list?.cooldown ?? 0) * 1000;
      const repeatCooldownMs =
        channel.fillerRepeatCooldown ?? DefaultFillerCooldownMillis;
      const plays = await this.fillerPlays(
        channel.uuid,
        beginMs,
        Math.max(repeatCooldownMs, listCooldownMs),
      );
      const priority = pickPriority(
        content.map((program) => ({ program, fillerListId, listCooldownMs })),
        {
          // Plays since this item began must not change the answer, so that
          // tuning in again mid-item gets the same clip.
          // History dates drop the fraction of a millisecond lineup times have.
          plays: plays.filter(
            (play) => play.playedAt.getTime() < Math.floor(beginMs),
          ),
          repeatCooldownMs,
          maxDurationMs,
          airTimeOf: () => beginMs,
          seedMs: beginMs,
        },
      );
      if (priority) {
        return {
          programId: priority.program.uuid,
          origin: 'priority' as const,
        };
      }
    }

    const picked = expired
      ? pickReplacement(content, beginMs, maxDurationMs)
      : undefined;
    return picked && { programId: picked.uuid, origin: 'replaced' as const };
  }

  private fillerPlays(channelId: string, nowMs: number, cooldownMs: number) {
    const from = nowMs - Math.max(PriorityHistoryMs, cooldownMs);
    return this.programPlayHistoryDB.getFillerHistory(
      channelId,
      OpenDateTimeRange.create(dayjs(from), undefined) ?? undefined,
    );
  }

  /**
   * Gives dated fillers the first and last places of a flex break. The last
   * place is reserved: picks before it only get the time ahead of it.
   */
  private async planFlex(
    channel: ChannelOrm,
    lists: ChannelFillerShowWithContent[],
    flex: OfflineStreamLineupItem,
    remainingMs: number,
    nowMs: number,
  ) {
    const fillerConfig = flex.fillerConfig;
    const candidates: PriorityCandidate<ProgramOrmWithExternalIds>[] =
      lists.flatMap((list) => {
        const override =
          fillerConfig?.fillerListCooldownOverrides?.[list.fillerShowUuid];
        return list.fillerContent.filter(hasWindow).map((program) => ({
          program,
          fillerListId: list.fillerShowUuid,
          listCooldownMs: (override ?? list.cooldown) * 1000,
        }));
      });

    if (candidates.length === 0) {
      return { lists, streamDuration: remainingMs };
    }

    const repeatCooldownMs =
      fillerConfig?.fillerRepeatCooldownMs ??
      channel.fillerRepeatCooldown ??
      DefaultFillerCooldownMillis;
    const plays = await this.fillerPlays(
      channel.uuid,
      nowMs,
      Math.max(
        repeatCooldownMs,
        ...candidates.map((candidate) => candidate.listCooldownMs),
      ),
    );
    const request = { plays, repeatCooldownMs, seedMs: nowMs };

    const isFirst = !plays.some(
      (play) => play.playedAt.getTime() >= Math.floor(flex.programBeginMs),
    );
    if (isFirst) {
      const first = pickPriority(candidates, {
        ...request,
        maxDurationMs: remainingMs,
        airTimeOf: () => nowMs,
      });
      if (first) {
        return { priority: first, lists, streamDuration: remainingMs };
      }
    }

    const last = pickPriority(candidates, {
      ...request,
      maxDurationMs: remainingMs + STREAM_TAIL_SLACK_MS,
      airTimeOf: (program) =>
        nowMs + Math.max(0, remainingMs - program.duration),
    });
    if (!last) {
      return { lists, streamDuration: remainingMs };
    }

    const gapMs = remainingMs - last.program.duration;
    if (gapMs <= STREAM_TAIL_SLACK_MS) {
      return { priority: last, lists, streamDuration: remainingMs };
    }

    // Nothing picked now may put the reserved filler back on cooldown.
    return {
      lists: lists
        .filter(
          (list) =>
            list.fillerShowUuid !== last.fillerListId ||
            gapMs >= last.listCooldownMs,
        )
        .map((list) => ({
          ...list,
          fillerContent: list.fillerContent.filter(
            (program) => program.uuid !== last.program.uuid,
          ),
        })),
      streamDuration: gapMs,
    };
  }

  // This code is almost identical to TvGuideService#getCurrentPlayingIndex
  private async getCurrentProgramAndTimeElapsed(
    timestamp: number,
    channel: MinimalChannelDetails,
    channelLineup: Lineup,
  ): Promise<ProgramAndTimeElapsed> {
    if (channel.startTime > timestamp) {
      this.logger.debug(
        'Channel start time is above the given date. Flex time is picked till that.',
      );
      return {
        program: createOfflineStreamLineupItem(
          channel.startTime - timestamp,
          timestamp,
        ),
        timeElapsed: 0,
        programIndex: -1,
      };
    }

    const current = calculateStreamDuration(
      timestamp,
      channel.startTime,
      channel.duration,
      channelLineup,
    );
    const { timeElapsed, currentProgramIndex } = current;
    let { streamDuration } = current;

    let lineupItem: LineupItem;
    if (inRange(currentProgramIndex, 0, channelLineup.items.length)) {
      lineupItem = channelLineup.items[currentProgramIndex]!;
    } else {
      lineupItem = {
        type: 'offline',
        durationMs: OneWeekMillis,
      };
    }

    let program: StreamLineupItem;
    switch (lineupItem.type) {
      case 'content': {
        // Defer program lookup
        let backingItem = await this.programDB.getStreamProgramById(
          lineupItem.id,
        );
        let startOffset = lineupItem.startOffsetMs ?? 0;
        let durationMs = lineupItem.durationMs;
        let expiredTitle: Maybe<string>;
        let origin: CommercialStreamLineupItem['origin'] = 'scheduled';

        const { fillerListId } = lineupItem;
        const beginMs = timestamp - timeElapsed;
        const expired =
          isNonEmptyString(fillerListId) &&
          backingItem !== undefined &&
          !airsAt(backingItem, beginMs);
        const substitute =
          isNonEmptyString(fillerListId) &&
          backingItem &&
          (expired || !hasWindow(backingItem))
            ? await this.findSubstitute(
                channel,
                fillerListId,
                beginMs,
                lineupItem.durationMs,
                expired,
              )
            : undefined;

        if (expired || substitute) {
          expiredTitle = expired ? backingItem?.title : undefined;
          origin = substitute?.origin;
          backingItem =
            substitute &&
            (await this.programDB.getStreamProgramById(substitute.programId));
          startOffset = 0;

          // Nothing valid, or a shorter clip that already ended: the rest of
          // the slot is flex.
          if (
            !backingItem ||
            backingItem.duration - timeElapsed <= STREAM_TAIL_SLACK_MS
          ) {
            return {
              program: {
                ...createOfflineStreamLineupItem(
                  lineupItem.durationMs - timeElapsed,
                  timestamp,
                ),
                expiredTitle,
              },
              timeElapsed: 0,
              programIndex: currentProgramIndex,
            };
          }
          durationMs = backingItem.duration;
          streamDuration = Math.min(streamDuration, durationMs - timeElapsed);
        }

        program = {
          duration: durationMs,
          type: 'offline',
          programBeginMs: timestamp - timeElapsed,
          streamDuration,
        };

        if (
          backingItem &&
          (isNonEmptyString(backingItem.mediaSourceId) ||
            backingItem.sourceType === ProgramSourceType.RemoteStream)
        ) {
          const mediaSourceId =
            backingItem.mediaSourceId ?? REMOTE_MEDIA_SOURCE_ID;
          const baseItem = {
            duration: durationMs,
            program: { ...backingItem, mediaSourceId },
            programBeginMs: timestamp - timeElapsed,
            streamDuration,
          };

          if (isNonEmptyString(lineupItem.fillerListId)) {
            program = {
              ...baseItem,
              type: 'commercial',
              fillerListId: lineupItem.fillerListId,
              infiniteLoop: backingItem.duration < streamDuration,
              startOffset,
              origin,
              expiredTitle,
            } satisfies CommercialStreamLineupItem;
          } else {
            program = {
              ...baseItem,
              type: 'program',
              infiniteLoop: false,
              startOffset,
              customShowId: lineupItem.customShowId,
            } satisfies ProgramStreamLineupItem;
          }
        } else if (backingItem) {
          this.logger.error(
            'Found a backing item with id %s, but it had no mediaSourceId, which is very bad! This is a bug.',
            backingItem.uuid,
          );
        }

        return {
          program,
          timeElapsed: timeElapsed,
          programIndex: currentProgramIndex,
        };
      }
      case 'offline': {
        const slotBreak = slotBreakAt(channelLineup.items, currentProgramIndex);
        if (slotBreak) {
          return {
            ...(await this.playSlotBreak(
              channel,
              slotBreak,
              timestamp,
              slotBreak.offsetMs + timeElapsed,
              lineupItem.fillerConfig,
            )),
            programIndex: currentProgramIndex,
          };
        }
        program = {
          ...createOfflineStreamLineupItem(lineupItem.durationMs, timestamp),
          programBeginMs: timestamp - timeElapsed,
          fillerConfig: lineupItem.fillerConfig,
        };
        break;
      }

      case 'redirect': {
        program = {
          duration: lineupItem.durationMs,
          channel: lineupItem.channel,
          type: 'redirect',
          programBeginMs: timestamp - timeElapsed,
          streamDuration,
        };
        break;
      }
    }

    return {
      program,
      timeElapsed,
      programIndex: currentProgramIndex,
    };
  }

  /**
   * What a break with reserved places airs `elapsedMs` into it: one of the
   * clips placed there, or the flex between two of them.
   */
  private async playSlotBreak(
    channel: MinimalChannelDetails,
    slotBreak: SlotBreak,
    timestamp: number,
    elapsedMs: number,
    fillerConfig: OfflineFillerConfig | undefined,
  ): Promise<Omit<ProgramAndTimeElapsed, 'programIndex'>> {
    const beginMs = timestamp - elapsedMs;
    const listIds = uniq(Object.values(slotBreak.positions).flat());
    const programsByList = new Map(
      await Promise.all(
        listIds.map(
          async (id) =>
            [id, await this.fillerDB.getFillerPrograms(id)] as const,
        ),
      ),
    );
    const plays = await this.fillerPlays(channel.uuid, beginMs, 0);
    const clips = placeClips(
      slotBreak,
      programsByList,
      // Plays since the break began must not change the answer. History dates
      // drop the fraction of a millisecond lineup times have.
      plays.filter((play) => play.playedAt.getTime() < Math.floor(beginMs)),
      beginMs,
    );

    let flexStartMs = 0;
    let flexEndMs = slotBreak.durationMs;
    for (const clip of clips) {
      const endMs = clip.startMs + clip.program.duration;
      if (endMs - elapsedMs <= STREAM_TAIL_SLACK_MS) {
        flexStartMs = endMs;
        continue;
      }
      if (clip.startMs > elapsedMs) {
        flexEndMs = clip.startMs;
        break;
      }

      const program = await this.programDB.getStreamProgramById(
        clip.program.uuid,
      );
      const mediaSourceId =
        program?.mediaSourceId ??
        (program?.sourceType === ProgramSourceType.RemoteStream
          ? REMOTE_MEDIA_SOURCE_ID
          : undefined);
      if (!program || !mediaSourceId) {
        this.logger.error(
          'Cannot play filler %s: it has no media source',
          clip.program.uuid,
        );
        flexEndMs = endMs;
        break;
      }
      const clipElapsed = elapsedMs - clip.startMs;
      return {
        program: {
          type: 'commercial',
          origin: clip.position,
          fillerListId: clip.fillerListId,
          program: { ...program, mediaSourceId },
          duration: clip.program.duration,
          programBeginMs: beginMs + clip.startMs,
          streamDuration: clip.program.duration - clipElapsed,
          startOffset: 0,
          infiniteLoop: false,
        },
        timeElapsed: clipElapsed,
      };
    }

    return {
      program: {
        ...createOfflineStreamLineupItem(
          flexEndMs - flexStartMs,
          beginMs + flexStartMs,
        ),
        fillerConfig,
        heldFillerListIds: listIds,
      },
      timeElapsed: elapsedMs - flexStartMs,
    };
  }

  async createLineupItem(
    { program, timeElapsed }: ProgramAndTimeElapsed,
    streamDuration: number,
    channel: ChannelOrm,
    effectiveNow: number,
  ): Promise<StreamLineupItem> {
    if (program.type === 'redirect') {
      throw new Error(
        'Should be impossible. Redirects must be resolved before calling this method',
      );
    }

    timeElapsed = Math.round(timeElapsed);

    if (program.type === 'error') {
      const item = {
        type: 'error',
        // title: 'Error',
        error: program.error,
        streamDuration,
        duration: streamDuration,
        startOffset: 0,
        // beginningOffset,
        programBeginMs: program.programBeginMs,
      } satisfies StreamLineupItem;
      this.logger.trace('Playing error stream: %O', item);
      return item;
    }

    if (program.type === 'offline') {
      //offline case
      //look for a random filler to play
      const fillerConfig = program.fillerConfig;
      let fillerPrograms = await this.fillerDB.getFillersFromChannel(
        channel.uuid,
      );

      // Filter by allowed filler lists if configured
      if (fillerConfig?.fillerListIds?.length) {
        const allowedIds = new Set(fillerConfig.fillerListIds);
        fillerPrograms = fillerPrograms.filter((f) =>
          allowedIds.has(f.fillerShowUuid),
        );
      }

      // Lists with a place in this break do not fill the rest of it.
      const held = new Set(program.heldFillerListIds);
      fillerPrograms = fillerPrograms
        .filter((list) => !held.has(list.fillerShowUuid))
        .map((list) => ({
          ...list,
          fillerContent: list.fillerContent.filter((content) =>
            airsAt(content, effectiveNow),
          ),
        }));

      let filler: Nullable<ProgramOrmWithExternalIds> = null;
      let fillerListId: Nullable<string> = null;
      let fallbackProgram: Nullable<ProgramOrmWithExternalIds> = null;

      // See if we have any fallback programs set
      const channelFallback = await this.channelDB.getChannelFallbackPrograms(
        channel.uuid,
      );
      if (channel.offline?.mode === 'clip' && channelFallback) {
        fallbackProgram = channelFallback;
      }

      const plan = await this.planFlex(
        channel,
        fillerPrograms,
        program,
        streamDuration,
        effectiveNow,
      );
      streamDuration = plan.streamDuration;

      if (plan.priority) {
        filler = plan.priority.program;
        fillerListId = plan.priority.fillerListId;
      } else {
        // Pick a random filler, too
        const randomResult = await this.fillerPicker.pickFiller(
          channel,
          plan.lists,
          streamDuration,
          effectiveNow,
          fillerConfig
            ? {
                fillerRepeatCooldownOverrideMs:
                  fillerConfig.fillerRepeatCooldownMs,
                fillerListCooldownOverrides:
                  fillerConfig.fillerListCooldownOverrides,
              }
            : undefined,
        );
        this.logger.trace('Got filler picker result: %O', randomResult);
        filler = randomResult.filler;
        fillerListId = randomResult.fillerListId;

        // Cap the filler at remaining time
        if (isNil(filler) && streamDuration > randomResult.minimumWait) {
          streamDuration = randomResult.minimumWait;
        }
      }

      // If we could not find a configured filler program, try to use the
      // fallback.
      let isSpecial = false;
      if (isNil(filler)) {
        filler = fallbackProgram;
        fillerListId = null;
        isSpecial = true;
      }

      if (!isNil(filler)) {
        // TODO: This stinks right now, but re-materialize the program
        // to get the shiny new type.
        const fillerProgram = await this.programDB.getStreamProgramById(
          filler.uuid,
        );
        if (!fillerProgram) {
          throw new Error(`Expected program with ID ${filler.uuid}`);
        } else if (
          !isNonEmptyString(fillerProgram.mediaSourceId) &&
          fillerProgram.sourceType !== ProgramSourceType.RemoteStream
        ) {
          throw new Error(
            `Expected program with media source ID when querying program ID ${filler.uuid}`,
          );
        }
        const mediaSourceId =
          fillerProgram.mediaSourceId ?? REMOTE_MEDIA_SOURCE_ID;
        let fillerstart = 0;
        // If we have a special, push it on the lineup
        if (isSpecial) {
          if (filler.duration > streamDuration) {
            fillerstart = filler.duration - streamDuration;
          } else {
            fillerstart = 0;
          }
        }

        streamDuration = Math.max(
          1,
          Math.min(filler.duration - fillerstart, streamDuration),
        );
        const startOffset = Math.round(fillerstart);

        const base = {
          program: {
            ...fillerProgram,
            mediaSourceId,
          },
          startOffset,
          streamDuration,
          duration: program.duration,
          programBeginMs: program.programBeginMs,
          fillerListId: fillerListId,
          infiniteLoop: filler.duration < streamDuration,
          expiredTitle: program.expiredTitle,
        };

        if (isSpecial || !fillerListId) {
          return {
            ...base,
            type: 'fallback',
          } satisfies FallbackStreamLineupItem;
        }

        return {
          ...base,
          // just add the video, starting at 0, playing the entire duration
          type: 'commercial',
          origin: plan.priority ? 'priority' : 'flex',
          fillerListId,
          infiniteLoop: filler.duration < streamDuration,
        } satisfies CommercialStreamLineupItem;
      }

      // pick the offline screen
      streamDuration = Math.min(streamDuration, 10 * 60 * 1000);
      //don't display the offline screen for longer than 10 minutes. Maybe the
      //channel's admin might change the schedule during that time and then
      //it would be better to start playing the content.
      return {
        type: 'offline',
        streamDuration,
        // beginningOffset,
        duration: streamDuration,
        startOffset: 0,
        programBeginMs: program.programBeginMs,
        expiredTitle: program.expiredTitle,
      };
    }

    const mediaStartOffset = timeElapsed;

    if (program.type === 'commercial') {
      const offset = mediaStartOffset + (program.startOffset ?? 0);
      const clipDuration = program.program.duration;

      // A looping filler clip can be scheduled for longer than the clip itself,
      // so seek to the matching position within the current loop.
      return {
        ...program,
        startOffset:
          program.infiniteLoop && clipDuration > 0
            ? offset % clipDuration
            : offset,
        streamDuration,
      };
    }

    return {
      ...program,
      type: 'program',
      startOffset: mediaStartOffset + (program.startOffset ?? 0),
      streamDuration,
    };
  }
}

export function calculateStreamDuration(
  now: number,
  channelStartTime: number,
  channelDuration: number,
  lineup: Lineup,
  slackAmount: number = STREAM_TAIL_SLACK_MS,
) {
  devAssert(now >= channelStartTime);
  if (lineup.items.length === 0) {
    return {
      streamDuration: OneWeekMillis,
      timeElapsed: 0,
      currentProgramIndex: -1,
    };
  }
  let timeElapsed: number;
  let currentProgramIndex: number = -1;

  // This is an optimization. We should have precalculated offsets on the channel
  // We can find the current playing index using binary search on these, just like
  // when creating the TV guide.
  const timeSinceStart = now - channelStartTime;
  // How far into the current program cycle are we.
  const elapsed =
    timeSinceStart < channelDuration
      ? timeSinceStart
      : timeSinceStart % channelDuration;

  const programIndex =
    lineup.startTimeOffsets.length === 1
      ? 0
      : binarySearchRange(lineup.startTimeOffsets, elapsed, true);

  if (!isNull(programIndex)) {
    currentProgramIndex = programIndex;
    const foundOffset = lineup.startTimeOffsets[programIndex]!;
    // Mark how far 'into' the program we are.
    timeElapsed = elapsed - foundOffset;
    const program = lineup.items[programIndex]!;
    // Skip the tail of a long program when little of it remains. A program
    // within 2x the slack is never skipped, or it would never air at all.
    if (
      program.durationMs > 2 * slackAmount &&
      timeElapsed > program.durationMs - slackAmount
    ) {
      timeElapsed = 0;
      currentProgramIndex = (programIndex + 1) % lineup.items.length;
    }
  } else {
    // Throw below.
    timeElapsed = 0;
    currentProgramIndex = -1;
  }

  if (currentProgramIndex === -1) {
    throw new Error('No program found; find algorithm messed up');
  }

  const currOffset = lineup.startTimeOffsets[currentProgramIndex]!;
  const nextOffset = currOffset + lineup.items[currentProgramIndex]!.durationMs;

  return {
    streamDuration: nextOffset - currOffset - timeElapsed,
    timeElapsed,
    currentProgramIndex,
  };
}
