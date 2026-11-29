/** The version the browser tab last ran (also what every copy wrote before 1.3.0). */
export const VERSION_KEY = 'halcyon.version';
/** The version the installed app last ran. */
export const APP_VERSION_KEY = 'halcyon.version.app';

type VersionStorage = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * Records this launch and says whether it is the first one on a new version,
 * which is when "What's new" opens. The installed app keeps its own record,
 * so opening the site in a browser tab first never uses up the app's release
 * notes. A first-ever launch has nothing to compare with and stays quiet.
 */
export function isFirstLaunchOfVersion(storage: VersionStorage, current: string, installed: boolean): boolean {
  const key = installed ? APP_VERSION_KEY : VERSION_KEY;
  let previous: string | null;
  try {
    previous = storage.getItem(key) ?? (installed ? storage.getItem(VERSION_KEY) : null);
  } catch {
    return false;
  }
  try {
    storage.setItem(key, current);
  } catch {
    /* storage full or blocked: the notes may show again next time, which is harmless */
  }
  return previous !== null && previous !== current;
}
