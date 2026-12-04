import { describe, expect, it } from 'vitest';
import { wrapText } from './shareCard.ts';

// One unit per character keeps the arithmetic obvious.
const measure = (text: string) => text.length;

describe('share card text', () => {
  it('wraps on word edges and keeps every word', () => {
    expect(wrapText(measure, 'Sunny for the rest of the day.', 12, 3)).toEqual(['Sunny for', 'the rest of', 'the day.']);
  });

  it('wraps scripts written without spaces', () => {
    const lines = wrapText(measure, '晴，持续到今天结束。未来12小时没有明显降雨。', 8, 3);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(9);
  });

  it('ends with an ellipsis when the text runs past the last line', () => {
    const lines = wrapText(measure, 'one two three four five six seven eight', 9, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1]?.endsWith('…')).toBe(true);
  });
});
