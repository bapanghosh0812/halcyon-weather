import type { Lang } from '../../shared/langs.ts';
import type { OfficialAir } from '../../shared/station-contract.ts';
import type { PageFormat } from './format.ts';
import { escapeHtml as esc, fill } from './i18n/text.ts';
import type { AqiLabel, PageDict } from './i18n/types.ts';

/** One official monitor's latest reading. */
export type Monitor = OfficialAir;

/**
 * The extra parts of an Indian city's air quality page: every official CPCB
 * monitor nearby, what the India AQI bands mean for health, and for Delhi NCR
 * the GRAP stages and links to the other NCR cities. Written for the two
 * languages people search Indian air quality in, English and Hindi; other
 * languages show the page without them.
 */

interface Band {
  label: AqiLabel;
  tone: string;
  range: string;
  health: string;
}

interface IndiaAirWords {
  stationsTitle: string;
  stationsIntro: string;
  thStation: string;
  thAqi: string;
  thMain: string;
  thUpdated: string;
  thDistance: string;
  stationsSource: string;
  qWorst: string;
  aWorst: string;
  qMask: string;
  aMaskHigh: string;
  aMaskMid: string;
  aMaskLow: string;
  scaleTitle: string;
  scaleIntro: string;
  thBand: string;
  thHealth: string;
  bands: string[];
  grapTitle: string;
  grapIntro: string;
  thStage: string;
  thDelhiAqi: string;
  stages: [string, string][];
  grapNote: string;
  ncrTitle: string;
  ncrLink: string;
}

const WORDS: Partial<Record<Lang, IndiaAirWords>> = {
  en: {
    stationsTitle: 'Air quality at monitoring stations near {city}',
    stationsIntro: 'Latest readings from {n} official CPCB monitors within 25 km of {city}, worst first. Each station reports its own AQI, so the air can differ a lot from one neighbourhood to the next.',
    thStation: 'Station',
    thAqi: 'AQI',
    thMain: 'Main pollutant',
    thUpdated: 'Updated',
    thDistance: 'Distance',
    stationsSource: 'Source: Central Pollution Control Board (CPCB) monitors, through data.gov.in.',
    qWorst: 'Which part of {city} has the worst air right now?',
    aWorst: '{worst} reads {value} ({label}), the highest of {n} monitors near {city}. The cleanest is {best} at {bestValue} ({bestLabel}).',
    qMask: 'Should I wear a mask in {city} today?',
    aMaskHigh: 'At an AQI of {value} ({label}), a well-fitted N95 or FFP2 mask cuts down what you breathe in outdoors; cloth and surgical masks do little against fine particles. Children, older adults and people with asthma or heart disease are better off limiting time outside.',
    aMaskMid: 'At an AQI of {value} ({label}), most people do not need one. If you have asthma or a heart or lung condition, a well-fitted N95 helps on longer outings.',
    aMaskLow: 'At an AQI of {value} ({label}), the air is fine for most people and a mask is not needed.',
    scaleTitle: 'What the India AQI numbers mean',
    scaleIntro: 'India’s AQI, set by the Central Pollution Control Board (CPCB), runs from 0 to 500. These are CPCB’s health notes for each band.',
    thBand: 'AQI',
    thHealth: 'Possible health impact',
    bands: [
      'Minimal impact.',
      'Minor breathing discomfort to sensitive people.',
      'Breathing discomfort to people with lung disease such as asthma, and discomfort to people with heart disease, children and older adults.',
      'Breathing discomfort to most people on prolonged exposure.',
      'Respiratory illness on prolonged exposure.',
      'Affects healthy people and seriously impacts those with existing diseases.',
    ],
    grapTitle: 'GRAP: the Delhi NCR pollution rules',
    grapIntro: 'When Delhi’s air gets worse, the Commission for Air Quality Management (CAQM) brings in the Graded Response Action Plan (GRAP) across Delhi NCR. Each stage adds restrictions on top of the one before, such as limits on construction work, diesel generators and some vehicles.',
    thStage: 'Stage',
    thDelhiAqi: 'Delhi AQI',
    stages: [
      ['Stage I', '201 to 300 (Poor)'],
      ['Stage II', '301 to 400 (Very poor)'],
      ['Stage III', '401 to 450 (Severe)'],
      ['Stage IV', 'Above 450 (Severe+)'],
    ],
    grapNote: 'CAQM announces when a stage starts or ends, and can bring one in early when it expects the air to get worse, so its latest order says which stage is in force today.',
    ncrTitle: 'Air quality across Delhi NCR',
    ncrLink: '{city} AQI',
  },
  hi: {
    stationsTitle: '{city} के पास के निगरानी केंद्रों पर वायु गुणवत्ता',
    stationsIntro: '{city} से 25 किमी के अंदर {n} सरकारी CPCB निगरानी केंद्रों की ताज़ा रीडिंग, सबसे खराब पहले। हर केंद्र अपना AQI बताता है, इसलिए एक इलाके से दूसरे इलाके में हवा काफ़ी अलग हो सकती है।',
    thStation: 'केंद्र',
    thAqi: 'AQI',
    thMain: 'मुख्य प्रदूषक',
    thUpdated: 'अपडेट',
    thDistance: 'दूरी',
    stationsSource: 'स्रोत: केंद्रीय प्रदूषण नियंत्रण बोर्ड (CPCB) के निगरानी केंद्र, data.gov.in के ज़रिए।',
    qWorst: 'अभी {city} में सबसे खराब हवा कहाँ है?',
    aWorst: '{worst} पर AQI {value} ({label}) है, जो {city} के पास के {n} केंद्रों में सबसे ज़्यादा है। सबसे साफ़ हवा {best} पर है: {bestValue} ({bestLabel})।',
    qMask: 'क्या आज {city} में मास्क पहनना चाहिए?',
    aMaskHigh: 'AQI {value} ({label}) पर, ठीक से फिट N95 या FFP2 मास्क बाहर साँस के साथ जाने वाले प्रदूषण को कम करता है; कपड़े और सर्जिकल मास्क बारीक कणों पर कम असर करते हैं। बच्चे, बुज़ुर्ग और अस्थमा या दिल की बीमारी वाले लोग बाहर कम समय बिताएँ।',
    aMaskMid: 'AQI {value} ({label}) पर ज़्यादातर लोगों को मास्क की ज़रूरत नहीं है। अगर आपको अस्थमा या दिल या फेफड़ों की बीमारी है, तो लंबे समय बाहर रहने पर ठीक से फिट N95 मदद करता है।',
    aMaskLow: 'AQI {value} ({label}) पर हवा ज़्यादातर लोगों के लिए ठीक है और मास्क की ज़रूरत नहीं है।',
    scaleTitle: 'भारत के AQI अंकों का मतलब',
    scaleIntro: 'भारत का AQI केंद्रीय प्रदूषण नियंत्रण बोर्ड (CPCB) तय करता है और यह 0 से 500 तक होता है। हर श्रेणी के लिए CPCB की स्वास्थ्य जानकारी नीचे है।',
    thBand: 'AQI',
    thHealth: 'स्वास्थ्य पर संभावित असर',
    bands: [
      'बहुत कम असर।',
      'संवेदनशील लोगों को साँस लेने में हल्की तकलीफ़।',
      'अस्थमा जैसी फेफड़ों की बीमारी वाले लोगों को साँस लेने में तकलीफ़, और दिल के मरीज़ों, बच्चों और बुज़ुर्गों को परेशानी।',
      'लंबे समय तक रहने पर ज़्यादातर लोगों को साँस लेने में तकलीफ़।',
      'लंबे समय तक रहने पर साँस की बीमारी।',
      'स्वस्थ लोगों पर भी असर, और पहले से बीमार लोगों पर गंभीर असर।',
    ],
    grapTitle: 'GRAP: दिल्ली NCR के प्रदूषण नियम',
    grapIntro: 'जब दिल्ली की हवा खराब होती है, तो वायु गुणवत्ता प्रबंधन आयोग (CAQM) पूरे दिल्ली NCR में ग्रेडेड रिस्पॉन्स एक्शन प्लान (GRAP) लागू करता है। हर चरण पिछले चरण के ऊपर और पाबंदियाँ जोड़ता है, जैसे निर्माण कार्य, डीज़ल जनरेटर और कुछ वाहनों पर रोक।',
    thStage: 'चरण',
    thDelhiAqi: 'दिल्ली का AQI',
    stages: [
      ['चरण I', '201 से 300 (खराब)'],
      ['चरण II', '301 से 400 (बहुत खराब)'],
      ['चरण III', '401 से 450 (गंभीर)'],
      ['चरण IV', '450 से ऊपर (गंभीर+)'],
    ],
    grapNote: 'कोई चरण कब शुरू या खत्म होगा, यह CAQM घोषित करता है, और हवा खराब होने के अनुमान पर पहले भी लागू कर सकता है, इसलिए आज कौन सा चरण लागू है, यह उसके ताज़ा आदेश से पता चलता है।',
    ncrTitle: 'पूरे दिल्ली NCR की वायु गुणवत्ता',
    ncrLink: '{city} AQI',
  },
};

const BANDS: Omit<Band, 'health'>[] = [
  { label: 'Good', tone: 'calm', range: '0–50' },
  { label: 'Satisfactory', tone: 'calm', range: '51–100' },
  { label: 'Moderate', tone: 'fair', range: '101–200' },
  { label: 'Poor', tone: 'notable', range: '201–300' },
  { label: 'Very poor', tone: 'high', range: '301–400' },
  { label: 'Severe', tone: 'severe', range: '401–500' },
];
const BAND_MAX = [50, 100, 200, 300, 400, Infinity];

/** Delhi NCR's main cities, Delhi first. */
export const NCR_SLUGS = ['delhi', 'new-delhi', 'noida', 'greater-noida', 'gurugram', 'ghaziabad', 'faridabad', 'sonipat'];

export const indiaAirWords = (lang: Lang): IndiaAirWords | null => WORDS[lang] ?? null;

/** The India AQI band (CPCB) a value falls in. */
export function indiaBand(value: number): Omit<Band, 'health'> {
  const i = BAND_MAX.findIndex((max) => value <= max);
  return BANDS[i < 0 ? BANDS.length - 1 : i] as Omit<Band, 'health'>;
}

export interface IndiaAirParts {
  html: string;
  /** Extra questions and answers (plain text). */
  faq: [string, string][];
}

/** The official monitors around a town, worst first, with the questions they answer. */
export function indiaStations(name: string, lang: Lang, t: PageDict, fmt: PageFormat, aqiValue: number | null, stations: Monitor[]): IndiaAirParts | null {
  const w = indiaAirWords(lang);
  if (!w) return null;
  const label = (value: number) => t.aqi[indiaBand(value).label] ?? indiaBand(value).label;
  const parts: string[] = [];
  const faq: [string, string][] = [];

  if (stations.length) {
    parts.push(`<section aria-labelledby="stations"><h2 id="stations">${esc(fill(w.stationsTitle, { city: name }))}</h2>
<p>${esc(fill(w.stationsIntro, { city: name, n: fmt.number(stations.length) }))}</p>
<div class="table"><table><thead><tr><th>${esc(w.thStation)}</th><th>${esc(w.thAqi)}</th><th>${esc(w.thMain)}</th><th>${esc(w.thUpdated)}</th><th>${esc(w.thDistance)}</th></tr></thead><tbody>${stations
      .map(
        (s) =>
          `<tr><td>${esc(s.name)}</td><td><span class="dot tone-${indiaBand(s.aqi).tone}"></span>${esc(fmt.number(s.aqi))} ${esc(label(s.aqi))}</td><td>${esc(s.dominant)}</td><td>${esc(fmt.hour(s.observedAt))}</td><td>${esc(fmt.distance(s.distanceKm))}</td></tr>`,
      )
      .join('')}</tbody></table></div><p class="source">${esc(w.stationsSource)}</p></section>`);
    const worst = stations[0] as Monitor;
    const best = stations[stations.length - 1] as Monitor;
    if (stations.length >= 2 && worst.aqi > best.aqi) {
      faq.push([
        fill(w.qWorst, { city: name }),
        fill(w.aWorst, { worst: worst.name, value: fmt.number(worst.aqi), label: label(worst.aqi), n: fmt.number(stations.length), city: name, best: best.name, bestValue: fmt.number(best.aqi), bestLabel: label(best.aqi) }),
      ]);
    }
  }

  if (aqiValue !== null) {
    const template = aqiValue > 200 ? w.aMaskHigh : aqiValue > 100 ? w.aMaskMid : w.aMaskLow;
    faq.push([fill(w.qMask, { city: name }), fill(template, { value: fmt.number(aqiValue), label: label(aqiValue) })]);
  }

  return { html: parts.join('\n'), faq };
}

/** What India's AQI bands mean and, for Delhi NCR, the GRAP stages: the same every day. */
export function indiaScale(lang: Lang, t: PageDict, ncr: { name: string; path: string }[] | null): string {
  const w = indiaAirWords(lang);
  if (!w) return '';
  const parts = [
    `<section aria-labelledby="scale"><h2 id="scale">${esc(w.scaleTitle)}</h2><p>${esc(w.scaleIntro)}</p>
<div class="table"><table><thead><tr><th scope="col">${esc(w.thBand)}</th><th scope="col">${esc(w.thHealth)}</th></tr></thead><tbody>${BANDS.map(
      (b, i) => `<tr><td><span class="dot tone-${b.tone}"></span>${esc(b.range)} ${esc(t.aqi[b.label] ?? b.label)}</td><td class="wrap">${esc(w.bands[i] ?? '')}</td></tr>`,
    ).join('')}</tbody></table></div></section>`,
  ];
  if (ncr) {
    parts.push(`<section aria-labelledby="grap"><h2 id="grap">${esc(w.grapTitle)}</h2><p>${esc(w.grapIntro)}</p>
<div class="table"><table><thead><tr><th scope="col">${esc(w.thStage)}</th><th scope="col">${esc(w.thDelhiAqi)}</th></tr></thead><tbody>${w.stages.map(([stage, range]) => `<tr><td>${esc(stage)}</td><td>${esc(range)}</td></tr>`).join('')}</tbody></table></div>
<p>${esc(w.grapNote)}</p></section>`);
    if (ncr.length) {
      parts.push(`<section aria-labelledby="ncr"><h2 id="ncr">${esc(w.ncrTitle)}</h2><ul class="links">${ncr.map((c) => `<li><a href="${esc(c.path)}">${esc(fill(w.ncrLink, { city: c.name }))}</a></li>`).join('')}</ul></section>`);
    }
  }
  return parts.join('\n');
}
