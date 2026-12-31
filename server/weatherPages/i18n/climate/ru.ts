import type { ClimateDict } from './types.ts';

// As in ../ru.ts, the city's name stays in the nominative: "Погода {city}", "{city}: …".
// Month names stand where they keep their dictionary form: as the subject, after a colon,
// or after "приходится на" (the accusative of every month looks like the nominative).
export const ru: ClimateDict = {
  title: 'Погода {city} сегодня и на 14 дней | Качество воздуха',
  description: '{city}, {place}: погода по часам и на 14 дней, осадки и качество воздуха. Самый жаркий месяц: {hot} ({high}), самый холодный: {cold} ({low}).',
  airTitle: 'Качество воздуха {city} сегодня: AQI онлайн и прогноз',
  airDescription: 'Индекс качества воздуха (AQI) онлайн: {city}, {place}. PM2.5 и PM10 сейчас, прогноз на ближайшие дни и время, когда воздух чище всего.',

  loading: 'Загружаем текущую погоду: {city}…',
  failed: 'Не удалось загрузить текущую погоду. Проверьте подключение к интернету и {retry}.',
  retry: 'попробуйте ещё раз',
  needsScript: 'Для показа текущей погоды нужен JavaScript, а в этом браузере он отключён.',

  heading: '{city}: климат по месяцам',
  temperatures: '{city}: самое тёплое время приходится на {hot}, когда днём обычно до {high}, а самое холодное — на {cold}, когда ночью около {low}.',
  temperaturesEven: '{city}: температура мало меняется в течение года. Днём обычно {high}, ночью около {low}.',
  rain: 'Больше всего осадков приносит {wet}: около {wetRain} за месяц. Самым сухим бывает {dry}: около {dryRain}.',
  rainRare: '{city}: дождь здесь редкость, за весь год выпадает около {year}.',
  daylight: 'Самые длинные дни приходятся на {long} ({longHours} светлого времени), а самые короткие — на {short} ({shortHours}).',
  daylightEven: 'Световой день круглый год длится около {hours}.',
  source: 'Средние значения за 1961–1990 годы по данным CRU, University of East Anglia с поправкой на высоту населённого пункта. На отдельном холме или улице погода может отличаться.',

  month: 'Месяц',
  day: 'День',
  night: 'Ночь',
  rainMonth: 'Осадки',
  humidity: 'Влажность',
  wind: 'Ветер',
  daylightShort: 'Световой день',

  factsTitle: '{city}: основные сведения',
  population: 'Население',
  height: 'Высота над уровнем моря',
  coordinates: 'Координаты',

  qBest: '{city}: когда лучше всего ехать?',
  aBest: 'Лучшее время: {months}. Погода мягкая и в основном сухая: днём около {high}, осадков примерно {rain} в месяц.',
  aBestNone: 'Месяца, который был бы и мягким, и сухим, здесь нет. Ближе всего к этому {month}: днём около {high}, осадков примерно {rain}.',
  qHot: '{city}: какой месяц самый жаркий?',
  aHot: 'Самый жаркий месяц: {hot}. Днём обычно до {high}, ночью около {low}.',
  qCold: '{city}: какой месяц самый холодный?',
  aCold: 'Самый холодный месяц: {cold}. Ночью температура обычно опускается до {low}, а днём поднимается до {high}.',
  qWet: '{city}: в каком месяце больше всего осадков?',
  aWet: 'Больше всего осадков приносит {wet}: в среднем около {rain}. За весь год выпадает около {year}.',

  rainSeason: 'Больше всего дождей в период: {from} – {to}, около {percent} годовой суммы.',
  rainEven: 'Дожди идут круглый год, каждый месяц от {dryRain} до {wetRain}.',
  warmerThan: 'По сравнению со средним ({region}) здесь в течение года примерно на {delta} теплее.',
  coolerThan: 'По сравнению со средним ({region}) здесь в течение года примерно на {delta} прохладнее.',
  wetterThan: 'Осадков примерно на {percent} больше, чем в среднем ({region}).',
  drierThan: 'Осадков примерно на {percent} меньше, чем в среднем ({region}).',
  veryHot: 'Месяцы, когда днём обычно {limit} и выше: {months}.',
  frost: 'Месяцы, когда ночью обычно мороз: {months}.',
  compareTitle: '{city} и соседние места: сравнение',
  yearRain: 'Осадки за год',
  distance: 'Расстояние',

  regionHeading: '{region}: климат в течение года',
  hottest: 'Самый жаркий месяц',
  coldest: 'Самый холодный месяц',
  wettest: 'Самый дождливый месяц',
};
