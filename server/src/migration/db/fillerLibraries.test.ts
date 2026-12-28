import BetterSqlite3 from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';

const migrationSql = fs.readFileSync(
  path.join(import.meta.dirname, 'sql', '0066_clumsy_eternity.sql'),
  'utf-8',
);

test('0066 rebuilds libraries without losing what refers to them', () => {
  const db = new BetterSqlite3(':memory:');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE media_source (uuid text PRIMARY KEY);
    CREATE TABLE media_source_library (
      uuid text PRIMARY KEY NOT NULL, name text NOT NULL,
      media_type text NOT NULL, media_source_id text NOT NULL,
      last_scanned_at integer, external_key text NOT NULL,
      enabled integer DEFAULT false NOT NULL, unavailable_since integer,
      FOREIGN KEY (media_source_id) REFERENCES media_source(uuid) ON DELETE cascade
    );
    CREATE TABLE program (
      uuid text PRIMARY KEY,
      library_id text REFERENCES media_source_library(uuid) ON DELETE cascade
    );
    CREATE TABLE filler_show (uuid text PRIMARY KEY, name text NOT NULL);
    INSERT INTO media_source VALUES ('s');
    INSERT INTO media_source_library VALUES ('l', 'n', 'movies', 's', NULL, '/m', 1, NULL);
    INSERT INTO program VALUES ('p', 'l');
  `);

  db.exec(migrationSql);

  expect(db.prepare('SELECT * FROM program').all()).toHaveLength(1);
  db.prepare(
    "INSERT INTO media_source_library VALUES ('f', 'n', 'fillers', 's', NULL, '/f', 1, NULL)",
  ).run();
  db.prepare(
    "INSERT INTO filler_show VALUES ('a', 'x', 'f', 'idents/x')",
  ).run();
  db.prepare("DELETE FROM media_source_library WHERE uuid = 'f'").run();
  expect(db.prepare('SELECT source_library_id FROM filler_show').get()).toEqual(
    { source_library_id: null },
  );
  expect(db.pragma('foreign_key_check')).toEqual([]);
});
