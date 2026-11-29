/** The version the browser tab last ran (also what every copy wrote before 1.3.1). */
export const VERSION_KEY = 'halcyon.version';
/** The version the installed app last ran (1.3.0). */
export const APP_VERSION_KEY = 'halcyon.version.app';
/** The build the browser tab last ran: version plus the app's file names. */
export const BUILD_KEY = 'halcyon.build';
/** The build the installed app last ran. */
export const APP_BUILD_KEY = 'halcyon.build.app';
/** Set just before the update manager switches to a new version. */
export const UPDATED_FLAG = 'halcyon.justUpdated';

type VersionStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface Build {
  version: string;
  /** Changes whenever the app's code or styles change, even within one version. */
  files: string;
}

/** Remembers that an update is being installed, so the next launch shows what changed. */
export function noteUpdateInstalling(storage: VersionStorage, now = Date.now()): void {
  try {
    storage.setItem(UPDATED_FLAG, String(now));
  } catch {
    /* storage blocked: the build comparison still catches the update */
  }
}

/**
 * Records this launch and says whether it is the first one after an update,
 * which is when "What's new" opens. Any change to the app counts: a new
 * version, new code or styles, or an update the update manager just
 * installed. The installed app keeps its own record, so opening the site in a
 * browser tab first never uses up the app's release notes. A first-ever
 * launch has nothing to compare with and stays quiet.
 */
export function isFirstLaunchAfterUpdate(storage: VersionStorage, current: Build, installed: boolean, now = Date.now()): boolean {
  const key = installed ? APP_BUILD_KEY : BUILD_KEY;
  const signature = `${current.version}|${current.files}`;
  let changed: boolean;
  let flagged: boolean;
  try {
    const previous = storage.getItem(key);
    if (previous !== null) {
      changed = previous !== signature;
    } else {
      const legacy = installed ? (storage.getItem(APP_VERSION_KEY) ?? storage.getItem(VERSION_KEY)) : storage.getItem(VERSION_KEY);
      changed = legacy !== null && legacy !== current.version;
    }
    const at = Number(storage.getItem(UPDATED_FLAG));
    flagged = Number.isFinite(at) && at > 0 && now - at >= 0 && now - at < 10 * 60_000;
  } catch {
    return false;
  }
  try {
    storage.setItem(key, signature);
    storage.removeItem(UPDATED_FLAG);
  } catch {
    /* storage full or blocked: the notes may show again next time, which is harmless */
  }
  return changed || flagged;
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
