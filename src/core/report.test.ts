import { afterEach, describe, expect, it, vi } from 'vitest';
import { deviceSummary } from './report.ts';

const summary = (userAgent: string) => {
  vi.stubGlobal('navigator', { userAgent });
  vi.stubGlobal('window', { innerWidth: 412, innerHeight: 915 });
  return deviceSummary();
};
afterEach(() => void vi.unstubAllGlobals());

describe('the device line in a report', () => {
  it('needs no translation', () => {
    expect(summary('Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36')).toBe('Chrome 131, Android 14, 412 × 915');
  });

  it('leaves out what it does not recognise', () => {
    expect(summary('Something else')).toBe('412 × 915');
  });
});
