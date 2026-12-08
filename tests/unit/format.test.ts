import { describe, expect, it } from 'vitest';
import { formatTime, gridPositions } from '@/utils/format';

describe('formatTime', () => {
  it('formats minutes, seconds and centiseconds', () => {
    expect(formatTime(0)).toBe('0:00.00');
    expect(formatTime(83456)).toBe('1:23.45');
    expect(formatTime(59999)).toBe('0:59.99');
    expect(formatTime(600000)).toBe('10:00.00');
  });

  it('treats invalid input as zero', () => {
    expect(formatTime(-5)).toBe('0:00.00');
    expect(formatTime(Number.NaN)).toBe('0:00.00');
  });
});

describe('gridPositions', () => {
  it('wraps into rows and keeps every cell inside the screen', () => {
    const cells = gridPositions(5, 4, 200, 124, 22, 480, 160);
    expect(cells).toHaveLength(5);
    // Row 1 has four cards, row 2 has one centred card.
    expect(new Set(cells.slice(0, 4).map((c) => c.y)).size).toBe(1);
    expect(cells[4]).toEqual({ x: 480, y: 160 + 62 + 146 });
    for (const cell of cells) {
      expect(cell.x - 100).toBeGreaterThanOrEqual(0);
      expect(cell.x + 100).toBeLessThanOrEqual(960);
    }
  });
});
