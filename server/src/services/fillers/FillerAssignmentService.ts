import type {
  BulkAssignFillersRequest,
  BulkAssignFillersResponse,
  ChannelPadding,
  LineupSchedule,
  ResetFillersRequest,
  ResetFillersResponse,
  SetChannelPaddingRequest,
} from '@tunarr/types/api';
import { and, eq, inArray } from 'drizzle-orm';
import { inject, injectable } from 'inversify';
import { isEqual, round, sortBy } from 'lodash-es';
import type { IChannelDB } from '../../db/interfaces/IChannelDB.ts';
import type { IFillerListDB } from '../../db/interfaces/IFillerListDB.ts';
import { Channel } from '../../db/schema/Channel.ts';
import { ChannelFillerShow } from '../../db/schema/ChannelFillerShow.ts';
import { FillerShow } from '../../db/schema/FillerShow.ts';
import type { DrizzleDBAccess } from '../../db/schema/index.ts';
import { GenericBadRequestError } from '../../types/errors.ts';
import { KEYS } from '../../types/inject.ts';
import { InjectLogger } from '../../util/inject.ts';
import type { Logger } from '../../util/logging/LoggerFactory.ts';
import type { ChannelLineupLock } from '../ChannelLineupLock.ts';
import { SlotCycleBoundaryService } from '../scheduling/SlotCycleBoundaryService.ts';
import { TVGuideService } from '../TvGuideService.ts';
import {
  fillerRoleOf,
  slotFillerListIds,
  withoutSlotFillers,
  withoutSlotList,
  withSlotFillers,
  type SlotRoleFiller,
} from './fillerRoles.ts';

type ChannelRef = { uuid: string; name: string };

/**
 * Assigns filler lists to channels according to their kind: idents and trailers
 * go around the programs of the channel's slots, the others are its flex filler.
 */
@injectable()
export class FillerAssignmentService {
  @InjectLogger() declare private readonly logger: Logger;

  constructor(
    @inject(KEYS.DrizzleDB) private drizzle: DrizzleDBAccess,
    @inject(KEYS.FillerListDB) private fillerDB: IFillerListDB,
    @inject(KEYS.ChannelDB) private channelDB: IChannelDB,
    @inject(TVGuideService) private tvGuideService: TVGuideService,
    @inject(KEYS.ChannelLineupLock) private lineupLock: ChannelLineupLock,
    @inject(SlotCycleBoundaryService)
    private boundaryService: SlotCycleBoundaryService,
  ) {}

  /**
   * Channels without a slot schedule cannot take a pre or post-roll and are
   * reported as skipped; one whose schedule fails to rebuild is left as it was
   * and reported as failed.
   *
   * @throws GenericBadRequestError when a channel or list does not exist.
   */
  async assign(
    request: BulkAssignFillersRequest,
  ): Promise<BulkAssignFillersResponse> {
    const channels = this.drizzle
      .select({ uuid: Channel.uuid, name: Channel.name })
      .from(Channel)
      .where(inArray(Channel.uuid, request.channelIds))
      .all();
    const lists = this.drizzle
      .select({ uuid: FillerShow.uuid, sourceFolder: FillerShow.sourceFolder })
      .from(FillerShow)
      .where(
        inArray(
          FillerShow.uuid,
          request.fillers.map((filler) => filler.fillerShowId),
        ),
      )
      .all();
    this.assertAllFound(request, channels, lists);

    const roles = new Map(
      lists.map((list) => [list.uuid, fillerRoleOf(list.sourceFolder)]),
    );
    const channelFillers = request.fillers.filter(
      (filler) => roles.get(filler.fillerShowId) === 'channel',
    );
    const slotFillers = request.fillers.flatMap(
      ({ fillerShowId, position, fillerOrder }): SlotRoleFiller[] => {
        const role = roles.get(fillerShowId);
        return role === 'pre' || role === 'post'
          ? [
              {
                fillerListId: fillerShowId,
                position: position ?? role,
                fillerOrder: fillerOrder ?? 'shuffle_prefer_short',
              },
            ]
          : [];
      },
    );

    const response: BulkAssignFillersResponse = {
      added: 0,
      updated: 0,
      scheduled: 0,
      skippedChannels: [],
      failedChannels: [],
    };
    if (channelFillers.length > 0) {
      const { added, updated } = this.fillerDB.bulkAssignFillers({
        ...request,
        fillers: channelFillers,
      });
      response.added = added;
      response.updated = updated;
    }

    if (slotFillers.length === 0) {
      return response;
    }

    // One at a time: each rebuild takes a scheduling worker.
    for (const channel of channels) {
      try {
        const applied = await this.lineupLock.run(channel.uuid, () =>
          this.applyToSchedule(channel.uuid, slotFillers, request.mode),
        );
        if (applied) {
          response.scheduled++;
        } else {
          response.skippedChannels.push(channel.name);
        }
      } catch (e) {
        this.logger.error(
          e,
          'Could not set pre and post-roll on channel %s',
          channel.name,
        );
        response.failedChannels.push({
          name: channel.name,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }
    return response;
  }

  /**
   * Takes fillers off every channel, keeping the lists themselves. A dry run
   * only counts the channels that would change.
   */
  async reset({
    scope,
    dryRun,
  }: ResetFillersRequest): Promise<ResetFillersResponse> {
    const withFlexFiller = new Set(
      scope === 'channel' || scope === 'all'
        ? this.drizzle
            .select({ uuid: ChannelFillerShow.channelUuid })
            .from(ChannelFillerShow)
            .all()
            .map((row) => row.uuid)
        : [],
    );
    const response: ResetFillersResponse = {
      channels: 0,
      failedChannels: [],
    };
    const lineups = await this.channelDB.loadAllLineupConfigs();

    for (const { channel, lineup } of Object.values(lineups)) {
      const current = lineup.schedule;
      const changesSchedule =
        scope !== 'channel' &&
        !!current &&
        !isEqual(withoutSlotFillers(current, scope), current);
      if (!changesSchedule && !withFlexFiller.has(channel.uuid)) {
        continue;
      }
      if (dryRun) {
        response.channels++;
        continue;
      }
      try {
        await this.lineupLock.run(channel.uuid, async () => {
          if (withFlexFiller.has(channel.uuid)) {
            this.drizzle
              .delete(ChannelFillerShow)
              .where(eq(ChannelFillerShow.channelUuid, channel.uuid))
              .run();
          }
          if (changesSchedule) {
            // Read again under the lock: the schedule may have been saved since.
            const previous = await this.channelDB.loadChannelAndLineup(
              channel.uuid,
            );
            const schedule = previous?.lineup.schedule;
            if (previous && schedule) {
              await this.saveSchedule(
                channel.uuid,
                previous,
                withoutSlotFillers(schedule, scope),
              );
            }
          }
        });
        response.channels++;
      } catch (e) {
        this.logger.error(
          e,
          'Could not reset the fillers of channel %s',
          channel.name,
        );
        response.failedChannels.push({
          name: channel.name,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }
    return response;
  }

  /**
   * Takes one filler list off one channel, from its flex filler and its slots.
   * The list itself is kept.
   *
   * @throws when the schedule cannot be rebuilt; the channel is then unchanged.
   */
  async removeFromChannel(
    channelId: string,
    fillerListId: string,
  ): Promise<void> {
    await this.lineupLock.run(channelId, async () => {
      // The schedule goes first: rebuilding it is the step that can fail.
      const previous = await this.channelDB.loadChannelAndLineup(channelId);
      const schedule = previous?.lineup.schedule;
      if (
        previous &&
        schedule &&
        slotFillerListIds(schedule).has(fillerListId)
      ) {
        await this.saveSchedule(
          channelId,
          previous,
          withoutSlotList(schedule, fillerListId),
        );
      }
      this.removeFlexFiller(channelId, fillerListId);
    });
  }

  /** Splits the removed list's weight between the lists that stay. */
  private removeFlexFiller(channelId: string, fillerListId: string) {
    this.drizzle.transaction((tx) => {
      const rows = tx
        .select()
        .from(ChannelFillerShow)
        .where(eq(ChannelFillerShow.channelUuid, channelId))
        .all();
      const removed = rows.find((row) => row.fillerShowUuid === fillerListId);
      if (!removed) {
        return;
      }
      tx.delete(ChannelFillerShow)
        .where(
          and(
            eq(ChannelFillerShow.channelUuid, channelId),
            eq(ChannelFillerShow.fillerShowUuid, fillerListId),
          ),
        )
        .run();
      const share = round(removed.weight / (rows.length - 1), 2);
      for (const row of rows) {
        if (row === removed) {
          continue;
        }
        tx.update(ChannelFillerShow)
          .set({ weight: row.weight + share })
          .where(
            and(
              eq(ChannelFillerShow.channelUuid, channelId),
              eq(ChannelFillerShow.fillerShowUuid, row.fillerShowUuid),
            ),
          )
          .run();
      }
    });
  }

  /** The pad of every channel's schedule, in channel order. */
  async channelPadding(): Promise<ChannelPadding[]> {
    const lineups = await this.channelDB.loadAllLineupConfigs();
    return sortBy(
      Object.values(lineups).map(({ channel, lineup }) => ({
        channelId: channel.uuid,
        number: channel.number,
        name: channel.name,
        padMs: lineup.schedule?.padMs ?? null,
      })),
      'number',
    );
  }

  /**
   * Sets the pad of each channel's schedule and rebuilds it. Slots that
   * override the pad keep their own. The response counts the channels that
   * changed; one without a schedule is reported as failed.
   */
  async setChannelPadding({
    changes,
  }: SetChannelPaddingRequest): Promise<ResetFillersResponse> {
    const response: ResetFillersResponse = {
      channels: 0,
      failedChannels: [],
    };
    for (const { channelId, padMs } of changes) {
      let name = channelId;
      try {
        await this.lineupLock.run(channelId, async () => {
          const previous = await this.channelDB.loadChannelAndLineup(channelId);
          const schedule = previous?.lineup.schedule;
          name = previous?.channel.name ?? channelId;
          if (!previous || !schedule) {
            throw new Error('The channel has no slot schedule');
          }
          if (schedule.padMs !== padMs) {
            await this.saveSchedule(channelId, previous, {
              ...schedule,
              padMs,
            });
            response.channels++;
          }
        });
      } catch (e) {
        this.logger.error(e, 'Could not set the pad of channel %s', name);
        response.failedChannels.push({
          name,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }
    return response;
  }

  /** The channels whose slots play each filler list, by list ID. */
  async slotChannels(): Promise<
    Map<string, { id: string; number: number; name: string }[]>
  > {
    const usage = new Map<
      string,
      { id: string; number: number; name: string }[]
    >();
    const lineups = await this.channelDB.loadAllLineupConfigs();
    for (const { channel, lineup } of Object.values(lineups)) {
      if (!lineup.schedule) {
        continue;
      }
      const ref = {
        id: channel.uuid,
        number: channel.number,
        name: channel.name,
      };
      for (const listId of slotFillerListIds(lineup.schedule)) {
        usage.set(listId, [...(usage.get(listId) ?? []), ref]);
      }
    }
    return usage;
  }

  private assertAllFound(
    request: BulkAssignFillersRequest,
    channels: ChannelRef[],
    lists: { uuid: string }[],
  ) {
    const channelIds = new Set(channels.map((channel) => channel.uuid));
    const listIds = new Set(lists.map((list) => list.uuid));
    const problems: string[] = [];
    const missingChannels = request.channelIds.filter(
      (id) => !channelIds.has(id),
    );
    const missingLists = request.fillers
      .map((filler) => filler.fillerShowId)
      .filter((id) => !listIds.has(id));
    if (missingChannels.length > 0) {
      problems.push(`unknown channel IDs: ${missingChannels.join(', ')}`);
    }
    if (missingLists.length > 0) {
      problems.push(`unknown filler list IDs: ${missingLists.join(', ')}`);
    }
    if (problems.length > 0) {
      throw new GenericBadRequestError(problems.join('; '));
    }
  }

  /** @returns false when the channel has no slot that could take the lists. */
  private async applyToSchedule(
    channelId: string,
    fillers: SlotRoleFiller[],
    mode: BulkAssignFillersRequest['mode'],
  ): Promise<boolean> {
    const previous = await this.channelDB.loadChannelAndLineup(channelId);
    const current = previous?.lineup.schedule;
    if (!previous || !current) {
      return false;
    }
    const schedule = withSlotFillers(current, fillers, mode);
    if (!schedule) {
      return false;
    }
    // Rebuilding moves what is on air, so an unchanged schedule is left alone.
    if (!isEqual(schedule, current)) {
      await this.saveSchedule(channelId, previous, schedule);
    }
    return true;
  }

  /**
   * Builds a channel's schedule again from its saved settings, programs and
   * seed. Edits made to the lineup by hand are lost.
   *
   * @returns false when the channel has no schedule.
   */
  rebuildSchedule(channelId: string): Promise<boolean> {
    return this.lineupLock.run(channelId, async () => {
      const previous = await this.channelDB.loadChannelAndLineup(channelId);
      const schedule = previous?.lineup.schedule;
      if (!previous || !schedule) {
        return false;
      }
      await this.saveSchedule(channelId, previous, schedule);
      return true;
    });
  }

  private async saveSchedule(
    channelId: string,
    previous: NonNullable<
      Awaited<ReturnType<IChannelDB['loadChannelAndLineup']>>
    >,
    schedule: LineupSchedule,
  ) {
    const programs =
      previous.lineup.scheduleProgramIds ??
      (await this.channelDB.getChannelProgramIds(channelId));
    const seed = previous.lineup.scheduleSeed;
    const saved = await this.channelDB.updateLineup(
      channelId,
      schedule.type === 'time'
        ? { type: 'time', schedule, programs, seed }
        : { type: 'random', schedule, programs, seed },
    );

    if (saved?.rebuildEachCycle) {
      await this.boundaryService.applyScheduleEdit(
        channelId,
        {
          startTime: previous.channel.startTime,
          lineup: previous.lineup,
        },
        Date.now(),
        programs,
      );
    }
    await this.tvGuideService.updateCachedChannel(channelId, true);
  }
}
