import type { ClimateDict } from './types.ts';

// As in ../fr.ts: "à {city}" and "de {city}" break for names with an article or a
// vowel (au Havre, d’Athènes), so the city is a subject, an object or stands before
// a colon. French puts a no-break space before : ; ? and !.
export const fr: ClimateDict = {
  title: 'Météo {city} aujourd’hui et à 14 jours, qualité de l’air',
  description: 'Météo {city} ({place}) par heure et à 14 jours, pluie, qualité de l’air. Mois le plus chaud : {hot} ({high}), le plus froid : {cold} ({low}).',
  airTitle: 'Qualité de l’air {city} aujourd’hui : AQI et prévisions',
  airDescription: 'Qualité de l’air (AQI) en direct pour {city} ({place}) : PM2.5 et PM10, prévisions des prochains jours et heures où l’air est le plus pur.',

  loading: 'Chargement de la météo en direct pour {city}…',
  failed: 'La météo en direct n’a pas pu être chargée. Vérifiez votre connexion et {retry}.',
  retry: 'réessayez',
  needsScript: 'La météo en direct a besoin de JavaScript, qui est désactivé dans ce navigateur.',

  heading: '{city} : le climat mois par mois',
  temperatures: '{city} connaît ses journées les plus chaudes en {hot}, avec {high} en général, et ses nuits les plus froides en {cold}, avec environ {low}.',
  temperaturesEven: '{city} : les températures varient peu au fil de l’année, avec en général {high} le jour et environ {low} la nuit.',
  rain: 'Le mois le plus pluvieux est {wet}, avec environ {wetRain}. Le plus sec est {dry}, avec environ {dryRain}.',
  rainRare: '{city} reçoit très peu de pluie : environ {year} sur toute l’année.',
  daylight: 'Les jours les plus longs sont en {long}, avec {longHours} de lumière, et les plus courts en {short}, avec {shortHours}.',
  daylightEven: 'Les jours durent environ {hours} toute l’année.',
  source: 'Moyennes de 1961 à 1990 issues de CRU, University of East Anglia, ajustées à l’altitude de la ville. Une colline ou une rue précise peut s’en écarter.',

  month: 'Mois',
  day: 'Jour',
  night: 'Nuit',
  rainMonth: 'Pluie',
  humidity: 'Humidité',
  wind: 'Vent',
  daylightShort: 'Lumière',

  factsTitle: '{city} en bref',
  population: 'Population',
  height: 'Altitude',
  coordinates: 'Coordonnées GPS',

  qBest: 'Quelle est la meilleure période pour visiter {city} ?',
  aBest: 'La meilleure période : {months}. Le temps est doux et plutôt sec, avec environ {high} le jour et {rain} de pluie par mois.',
  aBestNone: 'Aucun mois n’est à la fois doux et sec. Celui qui s’en approche le plus est {month}, avec environ {high} le jour et {rain} de pluie.',
  qHot: '{city} : quel est le mois le plus chaud ?',
  aHot: 'Le mois le plus chaud est {hot}. Il fait généralement {high} le jour et environ {low} la nuit.',
  qCold: '{city} : quel est le mois le plus froid ?',
  aCold: 'Le mois le plus froid est {cold}. La température descend généralement à {low} la nuit et atteint {high} le jour.',
  qWet: '{city} : quel est le mois le plus pluvieux ?',
  aWet: 'Le mois le plus pluvieux est {wet}, avec environ {rain} en moyenne. Sur toute l’année, il tombe environ {year}.',

  rainSeason: 'L’essentiel de la pluie tombe entre {from} et {to} : environ {percent} du total de l’année.',
  rainEven: 'Il pleut toute l’année, entre {dryRain} et {wetRain} chaque mois.',
  warmerThan: 'Par rapport à la moyenne ({region}), il fait environ {delta} de plus tout au long de l’année.',
  coolerThan: 'Par rapport à la moyenne ({region}), il fait environ {delta} de moins tout au long de l’année.',
  wetterThan: 'Il pleut environ {percent} de plus que la moyenne ({region}).',
  drierThan: 'Il pleut environ {percent} de moins que la moyenne ({region}).',
  veryHot: 'Mois où il fait souvent {limit} ou plus en journée : {months}.',
  frost: 'Mois où il gèle souvent la nuit : {months}.',
  compareTitle: '{city} et les environs : comparaison',
  yearRain: 'Pluie par an',
  distance: 'Distance',

  regionHeading: '{region} : le climat au fil de l’année',
  hottest: 'Mois le plus chaud',
  coldest: 'Mois le plus froid',
  wettest: 'Mois le plus pluvieux',
};
