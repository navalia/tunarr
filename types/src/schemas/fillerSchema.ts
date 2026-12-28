import { z } from 'zod/v4';
import { ContentProgramSchema, CustomProgramSchema } from './lineupPrograms.js';

export const FillerListProgrammingSchema = z.array(
  z.discriminatedUnion('type', [ContentProgramSchema, CustomProgramSchema]),
);

export const FillerListSchema = z.object({
  id: z.string(),
  name: z.string(),
  contentCount: z.number(),
  // Set for a list kept from a folder of a "fillers" library, such as
  // `idents/Sky Kids`. Its content follows the folder.
  sourceFolder: z.string().nullish(),
  // The channels using the list; only sent when all lists are asked for.
  channels: z
    .array(z.object({ id: z.string(), number: z.number(), name: z.string() }))
    .optional(),
  programs: FillerListProgrammingSchema.optional(),
  // Applies when a program plays as filler from this list.
  streamSelectionProfileId: z.uuid().nullish(),
});
