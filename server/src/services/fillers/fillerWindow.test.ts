import { airsAt, parseFillerWindow, pickReplacement } from './fillerWindow.ts';

const at = (day: number, hour = 0) => new Date(2027, 0, day, hour).getTime();

describe('parseFillerWindow', () => {
  test('reads both tags from the file name', () => {
    expect(
      parseFillerWindow(
        '/f/Trailer/Uno/Endgame [from 2027-01-01 00.00] [until 2027-01-02 15.00].mp4',
      ),
    ).toEqual({ from: at(1), until: at(2, 15) });
  });

  test('ignores folders and impossible dates', () => {
    expect(
      parseFillerWindow(
        '/f/[until 2027-01-01 00.00]/a [until 2027-02-30 10.00].mp4',
      ),
    ).toEqual({});
  });
});

describe('airsAt', () => {
  const program = { externalKey: 'a [until 2027-01-02 15.00].mp4' };

  test('stops at the end of the window', () => {
    expect(airsAt(program, at(2, 14))).toBe(true);
    expect(airsAt(program, at(2, 15))).toBe(false);
  });
});

describe('pickReplacement', () => {
  const clip = (uuid: string, duration: number, name = uuid) => ({
    uuid,
    duration,
    externalKey: `${name}.mp4`,
  });

  test('takes the longest valid clip that fits', () => {
    const picked = pickReplacement(
      [
        clip('short', 10),
        clip('long', 30),
        clip('tooLong', 40),
        clip('expired', 35, 'x [until 2026-01-01 00.00]'),
      ],
      at(1),
      35,
    );
    expect(picked?.uuid).toBe('long');
  });

  test('returns nothing when no clip is usable', () => {
    expect(pickReplacement([clip('tooLong', 40)], at(1), 30)).toBeUndefined();
  });
});
