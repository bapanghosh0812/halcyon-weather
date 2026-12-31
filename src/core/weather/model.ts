/** Domain model. All values are stored in metric base units (°C, km/h, mm, hPa, m). */

export interface Place {
  /** `om:<geonameId>` for searched places, `gps` for the device location. */
  id: string;
  name: string;
  region?: string | undefined;
  country?: string | undefined;
  countryCode?: string | undefined;
  latitude: number;
  longitude: number;
  timezone?: string | undefined;
  /** The search is confident this is what was meant, though spelled differently. */
  sure?: boolean | undefined;
}

export interface CurrentConditions {
  time: number;
  temperature: number;
  feelsLike: number;
  humidity: number;
  dewPoint: number;
  isDay: boolean;
  weatherCode: number;
  cloudCover: number;
  pressure: number;
  windSpeed: number;
  windGusts: number;
  windDirection: number;
  precipitation: number;
  visibility: number;
  uvIndex: number;
}

export interface HourlySeries {
  time: number[];
  temperature: number[];
  feelsLike: number[];
  precipProbability: number[];
  precipitation: number[];
  weatherCode: number[];
  uvIndex: number[];
  isDay: boolean[];
  windSpeed: number[];
  windGusts: number[];
  windDirection: number[];
  humidity: number[];
  dewPoint: number[];
  visibility: number[];
  pressure: number[];
  cloudCover: number[];
}

export interface DailySeries {
  time: number[];
  weatherCode: number[];
  tempMax: number[];
  tempMin: number[];
  feelsMax: number[];
  feelsMin: number[];
  sunrise: number[];
  sunset: number[];
  daylight: number[];
  sunshine: number[];
  uvMax: number[];
  precipSum: number[];
  precipProbMax: number[];
  precipHours: number[];
  windMax: number[];
  gustMax: number[];
  windDirection: number[];
}

export interface Forecast {
  latitude: number;
  longitude: number;
  timezone: string;
  utcOffset: number;
  elevation: number;
  /** Which service the forecast came from. */
  source?: 'open-meteo' | 'met-norway';
  fetchedAt: number;
  current: CurrentConditions;
  hourly: HourlySeries;
  daily: DailySeries;
  /** Rain in the next quarter hours (time = start of the quarter); missing in forecasts saved by older versions. */
  quarters?: { time: number[]; precipitation: number[] } | null | undefined;
}

export interface Pollutants {
  pm2_5: number | null;
  pm10: number | null;
  ozone: number | null;
  nitrogenDioxide: number | null;
  sulphurDioxide: number | null;
  carbonMonoxide: number | null;
  dust: number | null;
}

export interface Pollen {
  alder: number | null;
  birch: number | null;
  grass: number | null;
  mugwort: number | null;
  olive: number | null;
  ragweed: number | null;
}

export interface AirQuality {
  fetchedAt: number;
  usAqi: number | null;
  europeanAqi: number | null;
  pollutants: Pollutants;
  /** Only available for Europe; null elsewhere. */
  pollen: Pollen | null;
  /** Includes the past 24 hours, needed for averaged indices such as India's CPCB AQI. */
  hourly: {
    time: number[];
    usAqi: (number | null)[];
    /** European Air Quality Index, hour by hour (forecast for every location). */
    europeanAqi?: (number | null)[];
    pm2_5: (number | null)[];
    pm10: (number | null)[];
    no2: (number | null)[];
    so2: (number | null)[];
    o3: (number | null)[];
    co: (number | null)[];
  };
}

export interface PlaceSnapshot {
  temperature: number;
  weatherCode: number;
  isDay: boolean;
  high: number;
  low: number;
  timezone: string;
  /** What the next twelve hours bring, for the one warning on the place's card. */
  ahead?: NextHours;
}

export interface NextHours {
  codes: number[];
  feelsLike: number[];
  gusts: number[];
  rain: number[];
}
