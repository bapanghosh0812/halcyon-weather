/** The version the browser tab last ran (also what every copy wrote before 1.3.1). */
export const VERSION_KEY = 'halcyon.version';
/** The version the installed app last ran (1.3.0). */
export const APP_VERSION_KEY = 'halcyon.version.app';
/** The version the browser tab last ran. Copies up to 2.0.0 added "|" and their file names. */
export const BUILD_KEY = 'halcyon.build';
/** The version the installed app last ran, in the same form. */
export const APP_BUILD_KEY = 'halcyon.build.app';

type VersionStorage = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * Records this launch and says whether it is the first one with a new version
 * number, which is when "What's new" opens. Updates that keep the number are
 * small corrections and install silently. The installed app keeps its own
 * record, so opening the site in a browser tab first never uses up the app's
 * release notes. A first-ever launch has nothing to compare with and stays quiet.
 */
export function isFirstLaunchOfVersion(storage: VersionStorage, version: string, installed: boolean): boolean {
  const key = installed ? APP_BUILD_KEY : BUILD_KEY;
  let previous: string | null;
  try {
    previous =
      storage.getItem(key)?.split('|')[0] ??
      (installed ? storage.getItem(APP_VERSION_KEY) : null) ??
      storage.getItem(VERSION_KEY);
  } catch {
    return false;
  }
  if (previous === version) return false;
  try {
    storage.setItem(key, version);
  } catch {
    /* storage full or blocked: the notes may show again next time, which is harmless */
  }
  return previous !== null;
}

/** The app's own script and style files, which are renamed whenever their content changes. */
export function currentFiles(doc: Pick<Document, 'querySelectorAll'> = document): string {
  const names = Array.from(doc.querySelectorAll('script[src], link[rel="stylesheet"][href]'))
    .map((el) => el.getAttribute('src') ?? el.getAttribute('href') ?? '')
    .filter((url) => url.includes('/assets/'))
    .map((url) => url.slice(url.lastIndexOf('/') + 1))
    .sort();
  return names.join(',') || 'dev';
}
