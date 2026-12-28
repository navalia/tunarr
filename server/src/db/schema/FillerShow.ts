import type { InferSelectModel } from 'drizzle-orm';
import { relations } from 'drizzle-orm';
import {
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
import type { Insertable, Selectable } from 'kysely';
import { FillerShowContent } from './FillerShowContent.ts';
import { type KyselifyBetter } from './KyselifyBetter.ts';
import { MediaSourceLibrary } from './MediaSourceLibrary.ts';
import { StreamSelectionProfile } from './StreamSelectionProfile.ts';

export const FillerShow = sqliteTable(
  'filler_show',
  {
    uuid: text().primaryKey(),
    createdAt: integer(),
    updatedAt: integer(),
    name: text().notNull(),
    streamSelectionProfileId: text().references(
      () => StreamSelectionProfile.uuid,
      { onDelete: 'set null' },
    ),
    // Set for a list kept from a folder of a "fillers" library; its content
    // follows the folder. Removing the library leaves an ordinary list.
    sourceLibraryId: text().references(() => MediaSourceLibrary.uuid, {
      onDelete: 'set null',
    }),
    sourceFolder: text(),
  },
  (table) => [
    uniqueIndex('filler_show_source_idx').on(
      table.sourceLibraryId,
      table.sourceFolder,
    ),
  ],
);

export type FillerShowTable = KyselifyBetter<typeof FillerShow>;
export type FillerShow = Selectable<FillerShowTable>;
export type NewFillerShow = Insertable<FillerShowTable>;
export type FillerShowOrm = InferSelectModel<typeof FillerShow>;

export const FillerShowRelations = relations(FillerShow, ({ one, many }) => ({
  fillerShowContent: many(FillerShowContent),
  streamSelectionProfile: one(StreamSelectionProfile, {
    fields: [FillerShow.streamSelectionProfileId],
    references: [StreamSelectionProfile.uuid],
  }),
}));
