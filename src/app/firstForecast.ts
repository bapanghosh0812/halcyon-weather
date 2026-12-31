/** Work that can wait: downloads that would compete with the first forecast on a slow line. */

const LONGEST_WAIT = 8_000;

let release: () => void = () => undefined;

/** Resolves when the first forecast is on screen, or after 8 seconds without one. */
export const firstForecast = new Promise<void>((resolve) => {
  release = resolve;
  setTimeout(resolve, LONGEST_WAIT);
});

export const markFirstForecast = (): void => release();
