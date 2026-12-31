import { describe, expect, it } from 'vitest';
import { CloudAiError } from '@/core/assistant/cloud.ts';
import { fallbackNote } from './useAssistant.ts';
import { LIVE_INTERVAL, stationInterval } from './useWeather.ts';

describe('an incomplete station answer', () => {
  it('is asked again soon, at most twice, then at the usual pace', () => {
    const query = {};
    expect(stationInterval(query, 1, true)).toBe(4000);
    expect(stationInterval(query, 1, true)).toBe(4000);
    expect(stationInterval(query, 2, true)).toBe(4000);
    expect(stationInterval(query, 3, true)).toBe(LIVE_INTERVAL);
    expect(stationInterval(query, 4, false)).toBe(LIVE_INTERVAL);
    expect(stationInterval(query, 5, true)).toBe(4000);
  });
});

describe('a busy cloud AI', () => {
  it('leaves the device’s answer without an error under it', () => {
    expect(fallbackNote(new CloudAiError(429, 'rate_limited', 'busy'))).toBeUndefined();
    expect(fallbackNote(new Error('down'))).toBeTruthy();
  });
});
