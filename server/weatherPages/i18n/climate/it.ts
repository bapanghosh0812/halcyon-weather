import type { ClimateDict } from './types.ts';

export const it: ClimateDict = {
  title: 'Meteo {city} oggi e a 14 giorni | Qualità dell’aria',
  description: 'Meteo {city}, {place}: ora per ora e a 14 giorni, pioggia e qualità dell’aria. Mese più caldo: {hot} ({high}), più freddo: {cold} ({low}).',
  airTitle: 'Qualità dell’aria a {city} oggi: AQI e previsioni',
  airDescription: 'Qualità dell’aria (AQI) in diretta a {city}, {place}: PM2.5 e PM10 adesso, previsioni per i prossimi giorni e quando l’aria è più pulita.',

  loading: 'Caricamento del meteo in diretta per {city}…',
  failed: 'Non è stato possibile caricare il meteo in diretta. Controlla la connessione e {retry}.',
  retry: 'riprova',
  needsScript: 'Il meteo in diretta richiede JavaScript, che è disattivato in questo browser.',

  heading: 'Il clima a {city}, mese per mese',
  temperatures: 'A {city} il mese più caldo è {hot}, con giornate che di solito arrivano a {high}, e il più freddo è {cold}, con notti che scendono a circa {low}.',
  temperaturesEven: 'A {city} le temperature cambiano poco durante l’anno: di giorno si arriva di solito a {high}, di notte si scende a circa {low}.',
  rain: 'Il mese più piovoso è {wet}, con circa {wetRain}. Il più secco è {dry}, con circa {dryRain}.',
  rainRare: 'A {city} piove di rado: in tutto l’anno cadono circa {year}.',
  daylight: 'Le giornate più lunghe sono quelle di {long}, con {longHours} di luce, le più corte quelle di {short}, con {shortHours}.',
  daylightEven: 'Le giornate durano circa {hours} tutto l’anno.',
  source: 'Medie dal 1961 al 1990 di CRU, University of East Anglia, adattate all’altitudine della località. Una singola collina o strada può fare eccezione.',

  month: 'Mese',
  day: 'Giorno',
  night: 'Notte',
  rainMonth: 'Pioggia',
  humidity: 'Umidità',
  wind: 'Vento',
  daylightShort: 'Luce diurna',

  factsTitle: 'Informazioni su {city}',
  population: 'Popolazione',
  height: 'Altitudine sul livello del mare',
  coordinates: 'Coordinate',

  qBest: 'Qual è il periodo migliore per visitare {city}?',
  aBest: 'Il periodo migliore è {months}: clima mite e per lo più asciutto, con circa {high} di giorno e circa {rain} di pioggia al mese.',
  aBestNone: 'Nessun mese è insieme mite e asciutto. Quello che ci si avvicina di più è {month}, con circa {high} di giorno e circa {rain} di pioggia.',
  qHot: 'Qual è il mese più caldo a {city}?',
  aHot: 'Il mese più caldo è {hot}. Di giorno si arriva di solito a {high}, di notte si scende a circa {low}.',
  qCold: 'Qual è il mese più freddo a {city}?',
  aCold: 'Il mese più freddo è {cold}. Di notte si scende di solito a {low}, di giorno si arriva a {high}.',
  qWet: 'In quale mese piove di più a {city}?',
  aWet: 'Il mese più piovoso è {wet}, con circa {rain} in media. In tutto l’anno cadono circa {year}.',

  regionHeading: '{region}: il clima durante l’anno',
  hottest: 'Mese più caldo',
  coldest: 'Mese più freddo',
  wettest: 'Mese più piovoso',
};
