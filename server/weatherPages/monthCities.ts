import { CITIES, type City } from '../../shared/cities.ts';
import type { Lang } from '../../shared/langs.ts';
import { climateOf } from './climate.ts';

/**
 * Which towns have a page for each month ("Goa weather in December"): places
 * people travel to, picked by hand, and India's biggest cities. They are in
 * English; India's are also in the languages people there search in.
 */

/** India's hill stations, beaches, pilgrim towns and sights. */
const INDIA = `shimla manali darjeeling gangtok ooty kodaikanal munnar mussoorie nainital leh srinagar pahalgam dalhousie dharamshala mount-abu mahabaleshwar madikeri kalimpong shillong cherrapunji aizawl kohima itanagar imphal agartala siliguri
panaji margao calangute puri digha gokarna varkala kovalam alappuzha puducherry port-blair kanyakumari karwar diu daman
varanasi haridwar rishikesh ayodhya mathura vrindavan tirupati shirdi amritsar ujjain dwarka rameswaram katra gaya bodh-gaya ajmer pushkar nashik madurai thanjavur
jaisalmer udaipur jodhpur bikaner agra hampi khajuraho mysuru kochi aurangabad gwalior orchha thiruvananthapuram dehradun jammu guwahati`;

/** Capitals and cities that draw visitors, elsewhere. */
const WORLD = `london paris rome madrid barcelona lisbon porto amsterdam brussels berlin munich vienna prague budapest warsaw krakow athens santorini istanbul antalya moscow saint-petersburg
dublin edinburgh reykjavik oslo stockholm copenhagen helsinki zurich geneva venice florence milan naples nice seville valencia palma dubrovnik
dubai abu-dhabi doha muscat riyadh jeddah mecca medina amman jerusalem tel-aviv beirut cairo luxor sharm-el-sheikh marrakesh casablanca tunis
cape-town johannesburg nairobi mombasa zanzibar addis-ababa dar-es-salaam lagos accra
tehran mashhad isfahan shiraz tabriz baghdad kabul tashkent samarkand baku tbilisi yerevan almaty
karachi lahore islamabad murree dhaka chittagong cox-s-bazar kathmandu pokhara thimphu colombo kandy male
bangkok chiang-mai phuket pattaya krabi hanoi ho-chi-minh-city da-nang siem-reap phnom-penh vientiane yangon kuala-lumpur george-town singapore jakarta denpasar ubud manila cebu-city
hong-kong macau taipei beijing shanghai guangzhou shenzhen chengdu xi-an tokyo kyoto osaka sapporo seoul busan jeju-city
sydney melbourne brisbane perth auckland queenstown
new-york-city los-angeles san-francisco las-vegas chicago miami orlando honolulu washington boston seattle toronto vancouver montreal
mexico-city cancun havana san-jose panama-city bogota cartagena lima cusco quito santiago buenos-aires rio-de-janeiro sao-paulo montevideo`;

/** India's biggest cities, whatever else is picked. */
const INDIA_BIGGEST = 45;

/** Indian languages the month pages are written in. */
export const MONTH_LOCAL: readonly Lang[] = ['hi', 'bn', 'mr', 'ta', 'te', 'gu', 'kn'];

let towns: City[] | null = null;
export function monthTowns(): City[] {
  if (towns) return towns;
  const slugs = new Set(`${INDIA} ${WORLD}`.split(/\s+/));
  for (const c of CITIES.filter((c) => c.countryCode === 'IN').slice(0, INDIA_BIGGEST)) slugs.add(c.slug);
  return (towns = CITIES.filter((c) => slugs.has(c.slug) && climateOf(c) !== null));
}

/** The languages of a town's month pages; `local` are the languages spoken around it. */
export function monthLangsFor(city: City, local: ReadonlySet<Lang>): Lang[] {
  if (city.countryCode !== 'IN') return ['en'];
  return ['en', ...MONTH_LOCAL.filter((l) => city.langs.includes(l as never) && (l === 'hi' || local.has(l)))];
}
