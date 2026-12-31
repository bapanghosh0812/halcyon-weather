import type { ClimateDict } from './types.ts';

export const es: ClimateDict = {
  title: 'El tiempo en {city} hoy y a 14 días | Calidad del aire',
  description: 'El tiempo en {city}, {place}: por horas y a 14 días, lluvia y calidad del aire. Mes más caluroso: {hot} ({high}); más frío: {cold} ({low}).',
  airTitle: 'Calidad del aire en {city} hoy: AQI y previsión',
  airDescription: 'Calidad del aire (AQI) en {city}, {place}, en directo: PM2.5 y PM10 ahora, previsión de los próximos días y las horas de aire más limpio.',

  loading: 'Cargando el tiempo en directo de {city}…',
  failed: 'No se pudo cargar el tiempo en directo. Revisa tu conexión y {retry}.',
  retry: 'vuelve a intentarlo',
  needsScript: 'El tiempo en directo necesita JavaScript, que está desactivado en este navegador.',

  heading: 'El clima en {city}, mes a mes',
  temperatures: 'El mes más cálido en {city} es {hot}, con días que suelen llegar a {high}, y el más frío es {cold}, con noches que bajan a unos {low}.',
  temperaturesEven: 'En {city} la temperatura cambia poco a lo largo del año: de día suele llegar a {high} y de noche baja a unos {low}.',
  rain: 'El mes más lluvioso es {wet}, con alrededor de {wetRain}. El más seco es {dry}, con alrededor de {dryRain}.',
  rainRare: 'En {city} casi no llueve: en todo el año caen alrededor de {year}.',
  daylight: 'Los días más largos son los de {long}, con {longHours} de luz, y los más cortos, los de {short}, con {shortHours}.',
  daylightEven: 'Los días duran alrededor de {hours} durante todo el año.',
  source: 'Medias de 1961 a 1990 de CRU, University of East Anglia, ajustadas a la altitud de la localidad. En una colina o una calle concreta pueden variar.',

  month: 'Mes',
  day: 'Día',
  night: 'Noche',
  rainMonth: 'Lluvia',
  humidity: 'Humedad',
  wind: 'Viento',
  daylightShort: 'Luz diurna',

  factsTitle: 'Datos de {city}',
  population: 'Población',
  height: 'Altitud sobre el nivel del mar',
  coordinates: 'Coordenadas',

  qBest: '¿Cuál es la mejor época para visitar {city}?',
  aBest: 'La mejor época es {months}: temperaturas suaves y tiempo casi siempre seco, con días de unos {high} y alrededor de {rain} de lluvia al mes.',
  aBestNone: 'Ningún mes es suave y seco a la vez. El que más se acerca es {month}, con días de unos {high} y alrededor de {rain} de lluvia.',
  qHot: '¿Cuál es el mes más caluroso en {city}?',
  aHot: 'El mes más caluroso es {hot}. De día se suele llegar a {high} y de noche la temperatura se queda en unos {low}.',
  qCold: '¿Cuál es el mes más frío en {city}?',
  aCold: 'El mes más frío es {cold}. De noche la temperatura suele bajar a {low} y de día llega a {high}.',
  qWet: '¿En qué mes llueve más en {city}?',
  aWet: 'El mes más lluvioso es {wet}, con alrededor de {rain} de media. En todo el año caen alrededor de {year}.',

  regionHeading: 'El clima en {region} a lo largo del año',
  hottest: 'Mes más caluroso',
  coldest: 'Mes más frío',
  wettest: 'Mes más lluvioso',
};
