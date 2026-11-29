import { describe, expect, it } from 'vitest';
import { APP_VERSION_KEY, VERSION_KEY, isFirstLaunchOfVersion } from './versionNotes.ts';

function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe("What's new after an update", () => {
  it('stays quiet on the very first launch', () => {
    const storage = memory();
    expect(isFirstLaunchOfVersion(storage, '1.3.0', true)).toBe(false);
    expect(storage.data.get(APP_VERSION_KEY)).toBe('1.3.0');
  });

  it('opens once for every new version, then not again', () => {
    const storage = memory({ [APP_VERSION_KEY]: '1.3.0' });
    expect(isFirstLaunchOfVersion(storage, '1.3.0', true)).toBe(false);
    expect(isFirstLaunchOfVersion(storage, '1.3.1', true)).toBe(true);
    expect(isFirstLaunchOfVersion(storage, '1.3.1', true)).toBe(false);
    expect(isFirstLaunchOfVersion(storage, '1.4.0', true)).toBe(true);
  });

  it('greets installed apps updating from a version that kept one shared record', () => {
    expect(isFirstLaunchOfVersion(memory({ [VERSION_KEY]: '1.2.1' }), '1.3.0', true)).toBe(true);
  });

  it('still opens in the installed app when a browser tab saw the update first', () => {
    const storage = memory({ [APP_VERSION_KEY]: '1.3.0' });
    expect(isFirstLaunchOfVersion(storage, '1.4.0', false)).toBe(false); // first visit in a tab: nothing recorded there yet
    expect(storage.data.get(VERSION_KEY)).toBe('1.4.0');
    expect(isFirstLaunchOfVersion(storage, '1.4.0', true)).toBe(true);
  });

  it('stays quiet when storage is blocked', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(isFirstLaunchOfVersion(blocked, '1.3.0', true)).toBe(false);
  });
});
