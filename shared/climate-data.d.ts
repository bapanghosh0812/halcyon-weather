/** Height of the grid cell in metres, then 12 months each, in tenths: mean temperature, daily range, rain in the month, humidity, wind (m/s). */
export const CLIMATE_CELLS: readonly (readonly number[])[];
/** Place id: [cell, height of the town in metres]. */
export const CLIMATE_PLACES: Readonly<Record<string, readonly [number, number]>>;
