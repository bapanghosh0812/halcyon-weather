import { describe, expect, it } from 'vitest';
import { APP_BUILD_KEY, APP_VERSION_KEY, BUILD_KEY, UPDATED_FLAG, VERSION_KEY, currentFiles, isFirstLaunchAfterUpdate, noteUpdateInstalling } from './versionNotes.ts';

function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

const build = (version: string, files = 'index-A.js,index-A.css') => ({ version, files });
const NOW = Date.UTC(2026, 10, 29, 15, 0);

describe("What's new after an update", () => {
  it('stays quiet on the very first launch', () => {
    const storage = memory();
    expect(isFirstLaunchAfterUpdate(storage, build('1.3.1'), true, NOW)).toBe(false);
    expect(storage.data.get(APP_BUILD_KEY)).toBe('1.3.1|index-A.js,index-A.css');
  });

  it('opens once for every new version, then not again', () => {
    const storage = memory();
    isFirstLaunchAfterUpdate(storage, build('1.3.1'), true, NOW);
    expect(isFirstLaunchAfterUpdate(storage, build('1.3.1'), true, NOW)).toBe(false);
    expect(isFirstLaunchAfterUpdate(storage, build('1.3.2', 'index-B.js,index-A.css'), true, NOW)).toBe(true);
    expect(isFirstLaunchAfterUpdate(storage, build('1.3.2', 'index-B.js,index-A.css'), true, NOW)).toBe(false);
  });

  it('opens for an update that changed the app without a new version number', () => {
    const storage = memory();
    isFirstLaunchAfterUpdate(storage, build('1.3.1'), true, NOW);
    expect(isFirstLaunchAfterUpdate(storage, build('1.3.1', 'index-C.js,index-A.css'), true, NOW)).toBe(true);
  });

  it('opens after the update manager installs an update, even if no file name changed', () => {
    const storage = memory();
    isFirstLaunchAfterUpdate(storage, build('1.3.1'), true, NOW);
    noteUpdateInstalling(storage, NOW);
    expect(isFirstLaunchAfterUpdate(storage, build('1.3.1'), true, NOW + 4000)).toBe(true);
    expect(storage.data.has(UPDATED_FLAG)).toBe(false);
    expect(isFirstLaunchAfterUpdate(storage, build('1.3.1'), true, NOW + 9000)).toBe(false);
  });

  it('ignores an old install flag from an update that never finished', () => {
    const storage = memory({ [APP_BUILD_KEY]: '1.3.1|index-A.js,index-A.css', [UPDATED_FLAG]: String(NOW - 60 * 60_000) });
    expect(isFirstLaunchAfterUpdate(storage, build('1.3.1'), true, NOW)).toBe(false);
  });

  it('greets apps updating from versions that only recorded a version number', () => {
    expect(isFirstLaunchAfterUpdate(memory({ [APP_VERSION_KEY]: '1.3.0' }), build('1.3.1'), true, NOW)).toBe(true);
    expect(isFirstLaunchAfterUpdate(memory({ [VERSION_KEY]: '1.2.1' }), build('1.3.1'), true, NOW)).toBe(true);
    expect(isFirstLaunchAfterUpdate(memory({ [VERSION_KEY]: '1.3.0' }), build('1.3.1'), false, NOW)).toBe(true);
  });

  it('keeps separate records for the installed app and a browser tab', () => {
    const storage = memory({ [APP_BUILD_KEY]: '1.3.1|index-A.js,index-A.css' });
    expect(isFirstLaunchAfterUpdate(storage, build('1.4.0', 'index-D.js'), false, NOW)).toBe(false); // first visit in a tab
    expect(storage.data.get(BUILD_KEY)).toBe('1.4.0|index-D.js');
    expect(isFirstLaunchAfterUpdate(storage, build('1.4.0', 'index-D.js'), true, NOW)).toBe(true);
  });

  it('stays quiet when storage is blocked', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(isFirstLaunchAfterUpdate(blocked, build('1.3.1'), true, NOW)).toBe(false);
  });

  it('identifies a build by its script and style file names', () => {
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
