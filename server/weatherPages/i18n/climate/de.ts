import type { ClimateDict } from './types.ts';

// German units end in a full stop ("14 Std. 32 Min."), so no sentence ends with one.
export const de: ClimateDict = {
  title: 'Wetter {city} heute, 14-Tage-Vorhersage & Luftqualität',
  description: 'Wetter {city}, {place}: aktuell, stündlich und für 14 Tage, Regen, Luftqualität. Wärmster Monat: {hot} ({high}), kältester: {cold} ({low}).',
  airTitle: 'Luftqualität {city} heute: AQI live und Vorhersage',
  airDescription: 'Luftqualität (AQI) live in {city}, {place}: PM2.5 und PM10 jetzt, Vorhersage für die nächsten Tage und wann die Luft am saubersten ist.',

  loading: 'Das aktuelle Wetter in {city} wird geladen…',
  failed: 'Das aktuelle Wetter konnte nicht geladen werden. Prüfen Sie Ihre Verbindung und {retry}.',
  retry: 'versuchen Sie es erneut',
  needsScript: 'Für das aktuelle Wetter wird JavaScript benötigt, das in diesem Browser ausgeschaltet ist.',

  heading: 'Das Klima in {city}, Monat für Monat',
  temperatures: 'Am wärmsten ist es in {city} im {hot}, wenn es tagsüber meist {high} warm wird, am kältesten im {cold}, wenn es nachts auf etwa {low} abkühlt.',
  temperaturesEven: 'Die Temperaturen in {city} ändern sich im Laufe des Jahres kaum: Tagsüber sind es meist {high}, nachts etwa {low}.',
  rain: 'Am meisten regnet es im {wet}, rund {wetRain} im ganzen Monat. Am trockensten ist der {dry} mit rund {dryRain}.',
  rainRare: 'Regen ist in {city} selten: Im ganzen Jahr fallen nur rund {year}.',
  daylight: 'Am längsten sind die Tage im {long} ({longHours} Tageslicht), am kürzesten im {short} ({shortHours}).',
  daylightEven: 'Die Tage sind das ganze Jahr über etwa {hours} lang.',
  source: 'Mittelwerte der Jahre 1961 bis 1990 von CRU, University of East Anglia, angepasst an die Höhe des Ortes. Auf einem Hügel oder in einer einzelnen Straße kann es anders sein.',

  month: 'Monat',
  day: 'Tag',
  night: 'Nacht',
  rainMonth: 'Regen',
  humidity: 'Luftfeuchte',
  wind: 'Wind',
  daylightShort: 'Tageslicht',

  factsTitle: 'Über {city}',
  population: 'Einwohner',
  height: 'Höhe über dem Meeresspiegel',
  coordinates: 'Koordinaten',

  qBest: 'Wann ist die beste Reisezeit für {city}?',
  aBest: 'Die beste Reisezeit: {months}. Dann ist es mild und meist trocken, mit Tagen um {high} und rund {rain} Regen im Monat.',
  aBestNone: 'Kein Monat ist zugleich mild und trocken. Am ehesten passt noch der {month} mit Tagen um {high} und rund {rain} Regen.',
  qHot: 'Was ist der wärmste Monat in {city}?',
  aHot: 'Der wärmste Monat ist der {hot}. Tagsüber werden meist {high} erreicht, nachts bleibt es bei etwa {low}.',
  qCold: 'Was ist der kälteste Monat in {city}?',
  aCold: 'Der kälteste Monat ist der {cold}. Nachts kühlt es meist auf {low} ab, tagsüber werden {high} erreicht.',
  qWet: 'In welchem Monat regnet es in {city} am meisten?',
  aWet: 'Am meisten regnet es im {wet}, im Schnitt rund {rain}. Im ganzen Jahr fallen rund {year}.',

  rainSeason: 'Der meiste Regen fällt von {from} bis {to}: etwa {percent} der Jahresmenge.',
  rainEven: 'Es regnet das ganze Jahr über, jeden Monat {dryRain} bis {wetRain}.',
  warmerThan: 'Im Vergleich zum Durchschnitt ({region}) ist es hier übers Jahr etwa {delta} wärmer.',
  coolerThan: 'Im Vergleich zum Durchschnitt ({region}) ist es hier übers Jahr etwa {delta} kühler.',
  wetterThan: 'Es fällt etwa {percent} mehr Regen als im Durchschnitt ({region}).',
  drierThan: 'Es fällt etwa {percent} weniger Regen als im Durchschnitt ({region}).',
  veryHot: 'Monate, in denen es tagsüber meist {limit} oder mehr werden: {months}.',
  frost: 'Monate, in denen es nachts meist friert: {months}.',
  compareTitle: '{city} im Vergleich mit Orten in der Nähe',
  yearRain: 'Regen im Jahr',
  distance: 'Entfernung',

  regionHeading: '{region}: das Klima im Jahresverlauf',
  hottest: 'Wärmster Monat',
  coldest: 'Kältester Monat',
  wettest: 'Nassester Monat',
};
