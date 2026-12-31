import type { ClimateDict } from './types.ts';

// As in ../pl.ts, the city's name stays in the nominative: "Pogoda {city}", "{city}: …".
// Month names stand where Polish wants the nominative too ("to lipiec", "przynosi lipiec",
// "ma czerwiec"). "12 godz." ends in a full stop, so no sentence ends with hours alone.
export const pl: ClimateDict = {
  title: 'Pogoda {city} dziś, prognoza na 14 dni i jakość powietrza',
  description: '{city}, {place}: pogoda godzinowa i na 14 dni, opady, jakość powietrza. Najcieplejszy jest {hot} ({high}), najzimniejszy {cold} ({low}).',
  airTitle: 'Jakość powietrza {city} dziś: AQI na żywo i prognoza',
  airDescription: 'Indeks jakości powietrza (AQI) na żywo: {city}, {place}. PM2.5 i PM10 teraz, prognoza na kolejne dni i pora, gdy powietrze jest najczystsze.',

  loading: 'Wczytujemy pogodę na żywo: {city}…',
  failed: 'Nie udało się wczytać pogody na żywo. Sprawdź połączenie i {retry}.',
  retry: 'spróbuj ponownie',
  needsScript: 'Pogoda na żywo wymaga włączonej obsługi JavaScript, a w tej przeglądarce jest ona wyłączona.',

  heading: '{city}: klimat miesiąc po miesiącu',
  temperatures: '{city}: najcieplejszy miesiąc to {hot}, kiedy w dzień jest zwykle {high}, a najzimniejszy to {cold}, kiedy nocą temperatura spada do około {low}.',
  temperaturesEven: '{city}: temperatura niewiele się zmienia w ciągu roku. W dzień jest zwykle {high}, a w nocy około {low}.',
  rain: 'Najwięcej opadów przynosi {wet}: około {wetRain} w całym miesiącu. Najsuchszy jest {dry}: około {dryRain}.',
  rainRare: '{city}: deszcz pada tu rzadko, przez cały rok spada około {year}.',
  daylight: 'Najdłuższe dni ma {long} ({longHours} światła dziennego), a najkrótsze {short} ({shortHours}).',
  daylightEven: 'Dzień trwa około {hours} przez cały rok.',
  source: 'Średnie z lat 1961–1990 według CRU, University of East Anglia, skorygowane do wysokości miejscowości. Na pojedynczym wzgórzu lub jednej ulicy może być inaczej.',

  month: 'Miesiąc',
  day: 'Dzień',
  night: 'Noc',
  rainMonth: 'Opady',
  humidity: 'Wilgotność',
  wind: 'Wiatr',
  daylightShort: 'Długość dnia',

  factsTitle: '{city}: podstawowe informacje',
  population: 'Liczba mieszkańców',
  height: 'Wysokość nad poziomem morza',
  coordinates: 'Współrzędne',

  qBest: '{city}: kiedy najlepiej się wybrać?',
  aBest: 'Najlepszy czas: {months}. Jest wtedy łagodnie i przeważnie sucho, w dzień około {high}, a opady to około {rain} miesięcznie.',
  aBestNone: 'Żaden miesiąc nie jest jednocześnie łagodny i suchy. Najbliżej tego jest {month}: w dzień około {high}, opady około {rain}.',
  qHot: '{city}: który miesiąc jest najcieplejszy?',
  aHot: 'Najcieplejszy miesiąc to {hot}. W dzień jest zwykle {high}, a w nocy około {low}.',
  qCold: '{city}: który miesiąc jest najzimniejszy?',
  aCold: 'Najzimniejszy miesiąc to {cold}. W nocy temperatura spada zwykle do {low}, a w dzień dochodzi do {high}.',
  qWet: '{city}: w którym miesiącu pada najwięcej?',
  aWet: 'Najwięcej opadów przynosi {wet}, średnio około {rain}. Przez cały rok spada około {year}.',

  rainSeason: 'Najwięcej deszczu przypada na okres: {from} – {to}, około {percent} rocznej sumy.',
  rainEven: 'Deszcz pada przez cały rok, co miesiąc od {dryRain} do {wetRain}.',
  warmerThan: 'W porównaniu ze średnią ({region}) przez cały rok jest tu o około {delta} cieplej.',
  coolerThan: 'W porównaniu ze średnią ({region}) przez cały rok jest tu o około {delta} chłodniej.',
  wetterThan: 'Pada tu o około {percent} więcej deszczu niż średnio ({region}).',
  drierThan: 'Pada tu o około {percent} mniej deszczu niż średnio ({region}).',
  veryHot: 'Miesiące, w których w dzień zwykle jest {limit} lub więcej: {months}.',
  frost: 'Miesiące, w których nocą zwykle jest mróz: {months}.',
  compareTitle: '{city} i okolice: porównanie',
  yearRain: 'Deszcz w ciągu roku',
  distance: 'Odległość',

  regionHeading: '{region}: klimat w ciągu roku',
  hottest: 'Najcieplejszy miesiąc',
  coldest: 'Najzimniejszy miesiąc',
  wettest: 'Najwięcej opadów',
};
