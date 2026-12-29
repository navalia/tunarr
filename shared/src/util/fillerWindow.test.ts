import { describe, expect, test } from 'vitest';
import { fillerWindowStatus, stripFillerWindowTags } from './fillerWindow.js';

describe('fillerWindowStatus', () => {
  const window = { from: 10, until: 20 };

  test('tells before, inside and after apart', () => {
    expect(fillerWindowStatus(window, 9)).toBe('upcoming');
    expect(fillerWindowStatus(window, 10)).toBe('active');
    expect(fillerWindowStatus(window, 20)).toBe('expired');
  });
});

describe('stripFillerWindowTags', () => {
  test('removes the yearly mark too', () => {
    expect(
      stripFillerWindowTags('Xmas [until 2027-01-07 00.00] [yearly]'),
    ).toBe('Xmas');
  });

  test('removes both tags', () => {
    expect(
      stripFillerWindowTags(
        'Endgame [from 2027-01-01 00.00] [until 2027-01-02 15.00]',
      ),
    ).toBe('Endgame');
  });
});
