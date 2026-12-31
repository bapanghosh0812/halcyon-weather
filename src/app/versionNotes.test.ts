import { describe, expect, it } from 'vitest';
import { APP_BUILD_KEY, APP_VERSION_KEY, BUILD_KEY, VERSION_KEY, currentFiles, isFirstLaunchOfVersion } from './versionNotes.ts';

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
    expect(isFirstLaunchOfVersion(storage, '2.0.0', true)).toBe(false);
    expect(storage.data.get(APP_BUILD_KEY)).toBe('2.0.0');
  });

  it('opens once for every new version number, then not again', () => {
    const storage = memory();
    isFirstLaunchOfVersion(storage, '2.0.0', true);
    expect(isFirstLaunchOfVersion(storage, '2.0.0', true)).toBe(false);
    expect(isFirstLaunchOfVersion(storage, '2.0.1', true)).toBe(true);
    expect(isFirstLaunchOfVersion(storage, '2.0.1', true)).toBe(false);
  });

  it('stays quiet for an update that kept the version number', () => {
    // What copies up to 2.0.0 recorded: the version and the names of their files.
    const storage = memory({ [APP_BUILD_KEY]: '2.0.0|index-A.js,index-A.css' });
    expect(isFirstLaunchOfVersion(storage, '2.0.0', true)).toBe(false);
    expect(isFirstLaunchOfVersion(storage, '2.0.1', true)).toBe(true);
  });

  it('greets apps updating from versions that only recorded a version number', () => {
    expect(isFirstLaunchOfVersion(memory({ [APP_VERSION_KEY]: '1.3.0' }), '1.3.1', true)).toBe(true);
    expect(isFirstLaunchOfVersion(memory({ [VERSION_KEY]: '1.2.1' }), '1.3.1', true)).toBe(true);
    expect(isFirstLaunchOfVersion(memory({ [VERSION_KEY]: '1.3.0' }), '1.3.1', false)).toBe(true);
  });

  it('keeps separate records for the installed app and a browser tab', () => {
    const storage = memory({ [APP_BUILD_KEY]: '1.3.1|index-A.js,index-A.css' });
    expect(isFirstLaunchOfVersion(storage, '1.4.0', false)).toBe(false); // first visit in a tab
    expect(storage.data.get(BUILD_KEY)).toBe('1.4.0');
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
    expect(isFirstLaunchOfVersion(blocked, '1.3.1', true)).toBe(false);
  });
});

describe('the build a saved forecast belongs to', () => {
  it('is known by its script and style file names', () => {
    const elements = [
      { getAttribute: (name: string) => (name === 'src' ? '/assets/index-BrJDxLmG.js' : null) },
      { getAttribute: (name: string) => (name === 'href' ? '/assets/index-BWhu72J6.css' : null) },
      { getAttribute: (name: string) => (name === 'href' ? '/splash.css' : null) },
    ];
    const doc = { querySelectorAll: () => elements } as unknown as Pick<Document, 'querySelectorAll'>;
    expect(currentFiles(doc)).toBe('index-BWhu72J6.css,index-BrJDxLmG.js');
    const empty = { querySelectorAll: () => [] } as unknown as Pick<Document, 'querySelectorAll'>;
    expect(currentFiles(empty)).toBe('dev');
  });
});
