import type { RouterPluginAsyncCallback } from '@/types/serverType.js';
import {
  CreateFillerListRequestSchema,
  IdPathParamSchema,
  UpdateFillerListRequestSchema,
} from '@tunarr/types/api';
import {
  BreakPositionSchema,
  FillerListProgrammingSchema,
  FillerListSchema,
} from '@tunarr/types/schemas';
import { isNil, map, sortBy, uniqBy } from 'lodash-es';
import { z } from 'zod/v4';
import { MaterializeProgramsCommand } from '../commands/MaterializeProgramsCommand.ts';
import { container } from '../container.ts';
import { validateStreamSelectionProfileId } from './streamSelectionApi.ts';
import { breakRoomFor } from '../services/fillers/slotBreak.ts';
import { FillerSimulator } from '../services/fillers/FillerSimulator.ts';
import { FillerAssignmentService } from '../services/fillers/FillerAssignmentService.ts';
import { changesFolderContent } from '../services/fillers/fillerFolders.ts';

// We can't use the built-in zod brand because we have our own custom
// tagged type.
const fillerShowIdSchema = z.string().uuid();

// eslint-disable-next-line @typescript-eslint/require-await
export const fillerListsApi: RouterPluginAsyncCallback = async (fastify) => {
  fastify.get(
    '/channels/:id/filler-simulation',
    {
      schema: {
        operationId: 'getChannelFillerSimulation',
        tags: ['Filler Lists'],
        params: z.object({ id: z.string().uuid() }),
        querystring: z.object({
          from: z.coerce.number().int().positive(),
          hours: z.coerce.number().int().min(1).max(24),
        }),
        response: {
          200: z.array(
            z.object({
              startMs: z.number(),
              durationMs: z.number(),
              kind: z.enum([
                'program',
                'scheduled',
                'replaced',
                'priority',
                'flex',
                'post',
                'tail',
                'head',
                'pre',
                'fallback',
                'offline',
                'error',
              ]),
              title: z.string().optional(),
              fillerListName: z.string().optional(),
              validFrom: z.number().optional(),
              validUntil: z.number().optional(),
              expiredTitle: z.string().optional(),
            }),
          ),
          404: z.void(),
        },
      },
    },
    async (req, res) => {
      const channel = await req.serverCtx.channelDB.getChannelOrm(
        req.params.id,
      );
      if (isNil(channel)) {
        return res.status(404).send();
      }
      const entries = await container
        .get<FillerSimulator>(FillerSimulator)
        .simulate(
          channel.uuid,
          req.query.from,
          req.query.hours * 60 * 60 * 1000,
        );
      return res.send(entries);
    },
  );

  fastify.get(
    '/filler-lists',
    {
      schema: {
        tags: ['Filler Lists'],
        response: {
          200: z.array(FillerListSchema),
        },
      },
    },
    async (req, res) => {
      const fillers = await req.serverCtx.fillerDB.getAllFillers();
      const slotChannels = await container
        .get<FillerAssignmentService>(FillerAssignmentService)
        .slotChannels();

      return res.send(
        map(fillers, (f) => ({
          id: f.uuid,
          name: f.name,
          contentCount: f.content.length,
          streamSelectionProfileId: f.streamSelectionProfileId ?? null,
          sourceFolder: f.sourceFolder,
          channels: sortBy(
            uniqBy([...f.channels, ...(slotChannels.get(f.uuid) ?? [])], 'id'),
            'number',
          ),
        })),
      );
    },
  );

  fastify.get(
    '/filler-lists/:id',
    {
      schema: {
        tags: ['Filler Lists'],
        params: z.object({ id: fillerShowIdSchema }),
        response: {
          200: FillerListSchema,
          404: z.void(),
        },
      },
    },
    async (req, res) => {
      const filler = await req.serverCtx.fillerDB.getFiller(req.params.id);
      if (isNil(filler)) {
        return res.status(404).send();
      }

      return res.send({
        id: filler.uuid,
        name: filler.name,
        contentCount: filler.fillerContent.length,
        streamSelectionProfileId: filler.streamSelectionProfileId ?? null,
        sourceFolder: filler.sourceFolder,
      });
    },
  );

  fastify.delete(
    '/filler-lists/:id',
    {
      schema: {
        tags: ['Filler Lists'],
        params: z.object({ id: fillerShowIdSchema }),
        response: {
          200: z.void(),
          404: z.void(),
        },
      },
    },
    async (req, res) => {
      const filler = await req.serverCtx.fillerDB.getFiller(req.params.id);
      if (isNil(filler)) {
        return res.status(404).send();
      }
      req.serverCtx.fillerDB.deleteFiller(req.params.id);
      return res.send();
    },
  );

  fastify.post(
    '/filler-lists',
    {
      schema: {
        tags: ['Filler Lists'],
        body: CreateFillerListRequestSchema,
        response: {
          201: z.object({ id: z.string() }),
          400: z.object({ error: z.string() }),
        },
      },
    },
    async (req, res) => {
      const profileError = await validateStreamSelectionProfileId(
        req.serverCtx.drizzleFactory(),
        req.body.streamSelectionProfileId,
      );
      if (profileError) {
        return res.status(400).send({ error: profileError });
      }
      const id = await req.serverCtx.fillerDB.createFiller(req.body);
      return res.status(201).send({ id });
    },
  );

  fastify.put(
    '/filler-lists/:id',
    {
      schema: {
        tags: ['Filler Lists'],
        params: z.object({
          id: fillerShowIdSchema,
        }),
        body: UpdateFillerListRequestSchema,
        response: {
          200: FillerListSchema,
          400: z.object({ error: z.string() }),
          404: z.void(),
        },
      },
    },
    async (req, res) => {
      const profileError = await validateStreamSelectionProfileId(
        req.serverCtx.drizzleFactory(),
        req.body.streamSelectionProfileId,
      );
      if (profileError) {
        return res.status(400).send({ error: profileError });
      }
      const current = await req.serverCtx.fillerDB.getFiller(req.params.id);
      if (
        current &&
        changesFolderContent(
          {
            sourceFolder: current.sourceFolder,
            programIds: current.fillerContent.map((program) => program.uuid),
          },
          req.body.programs,
        )
      ) {
        return res.status(400).send({
          error: `This list follows the folder ${current.sourceFolder}. Add or remove files there, then scan the library.`,
        });
      }
      const result = await req.serverCtx.fillerDB.saveFiller(
        req.params.id,
        req.body,
      );

      if (isNil(result)) {
        return res.status(404).send();
      }

      return res.send({
        id: result.uuid,
        name: result.name,
        contentCount: result.fillerContent.length,
        streamSelectionProfileId: result.streamSelectionProfileId ?? null,
        sourceFolder: result.sourceFolder,
      });
    },
  );

  fastify.get(
    '/filler-lists/:id/short-breaks',
    {
      schema: {
        operationId: 'getFillerListShortBreaks',
        tags: ['Filler Lists'],
        params: IdPathParamSchema,
        response: {
          200: z.array(
            z.object({
              channelName: z.string(),
              channelNumber: z.number(),
              position: BreakPositionSchema,
              roomMs: z.number(),
              tooLong: z.array(z.string()),
            }),
          ),
        },
      },
    },
    async (req, res) => {
      const programs = await req.serverCtx.fillerDB.getFillerPrograms(
        req.params.id,
      );
      const lineups = await req.serverCtx.channelDB.loadAllLineupConfigs();
      const short = Object.values(lineups).flatMap(({ channel, lineup }) =>
        [...breakRoomFor(lineup.items, req.params.id)].flatMap(
          ([position, roomMs]) => {
            const tooLong = programs
              .filter((program) => program.duration > roomMs)
              .map((program) => program.title);
            return tooLong.length > 0
              ? [
                  {
                    channelName: channel.name,
                    channelNumber: channel.number,
                    position,
                    roomMs,
                    tooLong,
                  },
                ]
              : [];
          },
        ),
      );
      return res.send(sortBy(short, (entry) => entry.channelNumber));
    },
  );

  fastify.get(
    '/filler-lists/:id/programs',
    {
      schema: {
        tags: ['Filler Lists'],
        params: IdPathParamSchema.extend({ id: fillerShowIdSchema }),
        response: {
          200: FillerListProgrammingSchema,
          404: z.void(),
        },
      },
    },
    async (req, res) => {
      const fillerContent = await req.serverCtx.fillerDB.getFillerPrograms(
        req.params.id,
      );
      const materializedContent = await container
        .get<MaterializeProgramsCommand>(MaterializeProgramsCommand)
        .execute(fillerContent);
      const responsePrograms = materializedContent.map((program) =>
        req.serverCtx.programConverter.materializedProgramToContentProgram(
          program,
        ),
      );
      return res.status(200).send(responsePrograms);
    },
  );
};
