import { describe, expect, test } from 'vitest';
import {
  changesFolderContent,
  fillerFolderOf,
  fillerListName,
  groupByFillerFolder,
} from './fillerFolders.ts';

describe('filler folders', () => {
  test('takes the kind and brand folders, however deep the file is', () => {
    expect(fillerFolderOf('/f', '/f/idents/Sky Kids/a.mp4')).toBe(
      'idents/Sky Kids',
    );
    expect(fillerFolderOf('/f', '/f/idents/Sky Kids/2023/a.mp4')).toBe(
      'idents/Sky Kids',
    );
  });

  test('ignores files outside a brand folder of a known kind', () => {
    for (const file of [
      '/f/a.mp4',
      '/f/idents/a.mp4',
      '/f/multilingual/Sky Kids/a.mp4',
      '/elsewhere/idents/Sky Kids/a.mp4',
    ]) {
      expect(fillerFolderOf('/f', file)).toBeUndefined();
    }
  });

  test('names lists by kind and brand', () => {
    expect(fillerListName('commercials/Barilla')).toBe('Commercial · Barilla');
  });

  test('groups files in path order', () => {
    const groups = groupByFillerFolder('/f', [
      { uuid: '2', path: '/f/trailers/Sky/b.mp4' },
      { uuid: '1', path: '/f/trailers/Sky/a.mp4' },
      { uuid: '3', path: '/f/notes.mp4' },
    ]);
    expect([...groups]).toEqual([['trailers/Sky', ['1', '2']]]);
  });

  test('refuses new content only for a list kept from a folder', () => {
    const list = { sourceFolder: 'idents/Sky', programIds: ['a', 'b'] };
    expect(changesFolderContent(list, [{ id: 'a' }, { id: 'b' }])).toBe(false);
    expect(changesFolderContent(list, undefined)).toBe(false);
    expect(changesFolderContent(list, [{ id: 'b' }, { id: 'a' }])).toBe(false);
    expect(changesFolderContent(list, [{ id: 'a' }])).toBe(true);
    expect(changesFolderContent(list, [{ id: 'a' }, { id: 'c' }])).toBe(true);
    expect(
      changesFolderContent({ ...list, sourceFolder: null }, [{ id: 'c' }]),
    ).toBe(false);
  });
});
