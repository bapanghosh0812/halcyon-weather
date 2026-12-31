import type { ClimateDict } from './types.ts';

export const nl: ClimateDict = {
  title: 'Weer {city} vandaag en 14 dagen vooruit | Luchtkwaliteit',
  description: 'Weer in {city}, {place}: nu, per uur en 14 dagen vooruit, regen en luchtkwaliteit. Warmste maand: {hot} ({high}), koudste: {cold} ({low}).',
  airTitle: 'Luchtkwaliteit {city} vandaag: live AQI en verwachting',
  airDescription: 'Live luchtkwaliteit (AQI) in {city}, {place}: PM2.5 en PM10 nu, de verwachting voor de komende dagen en wanneer de lucht het schoonst is.',

  loading: 'Het actuele weer in {city} wordt geladen…',
  failed: 'Het actuele weer kon niet worden geladen. Controleer je verbinding en {retry}.',
  retry: 'probeer het opnieuw',
  needsScript: 'Voor het actuele weer is JavaScript nodig, en dat staat uit in deze browser.',

  heading: 'Het klimaat in {city}, maand voor maand',
  temperatures: 'De warmste maand in {city} is {hot}, met overdag meestal {high}. De koudste is {cold}, met nachten van ongeveer {low}.',
  temperaturesEven: 'De temperatuur in {city} verandert weinig door het jaar heen: overdag wordt het meestal {high}, ’s nachts ongeveer {low}.',
  rain: 'De meeste regen valt in {wet}: ongeveer {wetRain} in de hele maand. De droogste maand is {dry}, met ongeveer {dryRain}.',
  rainRare: 'Regen is zeldzaam in {city}: in een heel jaar valt er ongeveer {year}.',
  daylight: 'De dagen zijn het langst in {long}, met {longHours} daglicht, en het kortst in {short}, met {shortHours}.',
  daylightEven: 'De dagen duren het hele jaar door ongeveer {hours}.',
  source: 'Gemiddelden over 1961 tot en met 1990 van CRU, University of East Anglia, aangepast aan de hoogte van de plaats. Op een heuvel of in een bepaalde straat kan het anders zijn.',

  month: 'Maand',
  day: 'Dag',
  night: 'Nacht',
  rainMonth: 'Regen',
  humidity: 'Vochtigheid',
  wind: 'Wind',
  daylightShort: 'Daglicht',

  factsTitle: 'Over {city}',
  population: 'Inwoners',
  height: 'Hoogte boven zeeniveau',
  coordinates: 'Coördinaten',

  qBest: 'Wat is de beste reistijd voor {city}?',
  aBest: 'De beste reistijd is {months}: zacht en meestal droog weer, met overdag rond de {high} en ongeveer {rain} regen per maand.',
  aBestNone: 'Geen enkele maand is zowel zacht als droog. Het dichtst in de buurt komt {month}, met overdag rond de {high} en ongeveer {rain} regen.',
  qHot: 'Wat is de warmste maand in {city}?',
  aHot: 'De warmste maand is {hot}. Overdag wordt het meestal {high} en ’s nachts blijft het rond de {low}.',
  qCold: 'Wat is de koudste maand in {city}?',
  aCold: 'De koudste maand is {cold}. ’s Nachts daalt de temperatuur meestal naar {low} en overdag wordt het {high}.',
  qWet: 'In welke maand valt de meeste regen in {city}?',
  aWet: 'De meeste regen valt in {wet}, gemiddeld ongeveer {rain}. In een heel jaar valt er ongeveer {year}.',

  regionHeading: '{region}: het klimaat door het jaar heen',
  hottest: 'Warmste maand',
  coldest: 'Koudste maand',
  wettest: 'Natste maand',
};
