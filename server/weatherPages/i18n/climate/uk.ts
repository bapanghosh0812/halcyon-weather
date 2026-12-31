import type { ClimateDict } from './types.ts';

// As in ../uk.ts, the city's name stays in the nominative: "Погода {city}", "{city}: …".
// Month names stand where they keep their dictionary form: as the subject, after a colon,
// or after "припадає на" (the accusative of every month looks like the nominative).
export const uk: ClimateDict = {
  title: 'Погода {city} сьогодні й на 14 днів | Якість повітря',
  description: '{city}, {place}: погода погодинно й на 14 днів, опади та якість повітря. Найспекотніший місяць: {hot} ({high}), найхолодніший: {cold} ({low}).',
  airTitle: 'Якість повітря {city} сьогодні: AQI онлайн і прогноз',
  airDescription: 'Індекс якості повітря (AQI) онлайн: {city}, {place}. PM2.5 і PM10 зараз, прогноз на найближчі дні та час, коли повітря найчистіше.',

  loading: 'Завантажуємо поточну погоду: {city}…',
  failed: 'Не вдалося завантажити поточну погоду. Перевірте з’єднання з інтернетом і {retry}.',
  retry: 'спробуйте ще раз',
  needsScript: 'Для показу поточної погоди потрібен JavaScript, а в цьому браузері його вимкнено.',

  heading: '{city}: клімат за місяцями',
  temperatures: '{city}: найтепліша пора припадає на {hot}, коли вдень зазвичай до {high}, а найхолодніша — на {cold}, коли вночі близько {low}.',
  temperaturesEven: '{city}: температура мало змінюється протягом року. Вдень зазвичай {high}, вночі близько {low}.',
  rain: 'Найбільше опадів приносить {wet}: близько {wetRain} за місяць. Найсухішим буває {dry}: близько {dryRain}.',
  rainRare: '{city}: дощ тут рідкість, за весь рік випадає близько {year}.',
  daylight: 'Найдовші дні припадають на {long} ({longHours} світлого часу), а найкоротші — на {short} ({shortHours}).',
  daylightEven: 'Світловий день цілий рік триває близько {hours}.',
  source: 'Середні значення за 1961–1990 роки за даними CRU, University of East Anglia з поправкою на висоту населеного пункту. На окремому пагорбі чи вулиці погода може відрізнятися.',

  month: 'Місяць',
  day: 'День',
  night: 'Ніч',
  rainMonth: 'Опади',
  humidity: 'Вологість',
  wind: 'Вітер',
  daylightShort: 'Світловий день',

  factsTitle: '{city}: основні відомості',
  population: 'Населення',
  height: 'Висота над рівнем моря',
  coordinates: 'Координати',

  qBest: '{city}: коли найкраще їхати?',
  aBest: 'Найкращий час: {months}. Погода м’яка й переважно суха: вдень близько {high}, опадів приблизно {rain} на місяць.',
  aBestNone: 'Місяця, який був би водночас м’яким і сухим, тут немає. Найближче до цього {month}: вдень близько {high}, опадів приблизно {rain}.',
  qHot: '{city}: який місяць найспекотніший?',
  aHot: 'Найспекотніший місяць: {hot}. Вдень зазвичай до {high}, вночі близько {low}.',
  qCold: '{city}: який місяць найхолодніший?',
  aCold: 'Найхолодніший місяць: {cold}. Вночі температура зазвичай опускається до {low}, а вдень піднімається до {high}.',
  qWet: '{city}: у якому місяці найбільше опадів?',
  aWet: 'Найбільше опадів приносить {wet}: у середньому близько {rain}. За весь рік випадає близько {year}.',

  rainSeason: 'Найбільше дощів у період: {from} – {to}, близько {percent} річної суми.',
  rainEven: 'Дощі йдуть цілий рік, щомісяця від {dryRain} до {wetRain}.',
  warmerThan: 'Порівняно із середнім ({region}) тут протягом року приблизно на {delta} тепліше.',
  coolerThan: 'Порівняно із середнім ({region}) тут протягом року приблизно на {delta} прохолодніше.',
  wetterThan: 'Опадів приблизно на {percent} більше, ніж у середньому ({region}).',
  drierThan: 'Опадів приблизно на {percent} менше, ніж у середньому ({region}).',
  veryHot: 'Місяці, коли вдень зазвичай {limit} і вище: {months}.',
  frost: 'Місяці, коли вночі зазвичай мороз: {months}.',
  compareTitle: '{city} і сусідні місця: порівняння',
  yearRain: 'Опади за рік',
  distance: 'Відстань',

  regionHeading: '{region}: клімат протягом року',
  hottest: 'Найспекотніший місяць',
  coldest: 'Найхолодніший місяць',
  wettest: 'Найдощовіший місяць',
};
