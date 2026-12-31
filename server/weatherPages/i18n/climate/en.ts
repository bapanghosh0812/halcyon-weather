import type { ClimateDict } from './types.ts';

export const en: ClimateDict = {
  title: '{city} Weather Today, 14-Day Forecast and AQI',
  description: 'Live weather in {city}, {place}: hourly and 14-day forecast, rain and air quality. Hottest month {hot} ({high}), coldest {cold} ({low}).',
  airTitle: '{city} AQI Today: Live Air Quality and Forecast',
  airDescription: 'Live air quality index (AQI) in {city}, {place}: PM2.5 and PM10 now, the forecast for the next days and when the air is cleanest.',

  loading: 'Getting the live weather for {city}…',
  failed: 'The live weather did not load. Check your connection and {retry}.',
  retry: 'try again',
  needsScript: 'The live weather needs JavaScript, which is switched off in this browser.',

  heading: 'Usual weather in {city}, month by month',
  temperatures: '{city} is warmest in {hot}, when days usually reach {high}, and coldest in {cold}, when nights drop to about {low}.',
  temperaturesEven: 'Temperatures in {city} change little through the year: days usually reach {high} and nights about {low}.',
  rain: 'The most rain falls in {wet}, about {wetRain} in the month. The driest month is {dry}, with about {dryRain}.',
  rainRare: 'Rain is rare in {city}: about {year} falls in a whole year.',
  daylight: 'Days are longest in {long}, with {longHours} of daylight, and shortest in {short}, with {shortHours}.',
  daylightEven: 'Days are about {hours} long all year round.',
  source: 'Averages for 1961 to 1990 from CRU, University of East Anglia, adjusted to the height of the town. A single hill or street can differ.',

  month: 'Month',
  day: 'Day',
  night: 'Night',
  rainMonth: 'Rain',
  humidity: 'Humidity',
  wind: 'Wind',
  daylightShort: 'Daylight',

  factsTitle: 'About {city}',
  population: 'Population',
  height: 'Height above sea level',
  coordinates: 'Coordinates',

  qBest: 'When is the best time to visit {city}?',
  aBest: '{months}: mild and mostly dry, with days around {high} and about {rain} of rain a month.',
  aBestNone: 'No month is both mild and dry. {month} comes closest, with days around {high} and about {rain} of rain.',
  qHot: 'What is the hottest month in {city}?',
  aHot: '{hot}. Days usually reach {high} and nights stay near {low}.',
  qCold: 'What is the coldest month in {city}?',
  aCold: '{cold}. Nights usually drop to {low} and days reach {high}.',
  qWet: 'Which month has the most rain in {city}?',
  aWet: '{wet}, with about {rain} on average. A whole year brings about {year}.',

  regionHeading: 'Usual weather in {region}',
  hottest: 'Hottest month',
  coldest: 'Coldest month',
  wettest: 'Wettest month',
};
