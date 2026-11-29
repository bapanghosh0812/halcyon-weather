// Builds shared/cities.ts: the places that get their own search-optimised
// weather page (/weather/<slug>). Coordinates come from the Open-Meteo
// geocoder, constrained by country so names resolve unambiguously.
//
//   node scripts/build-cities.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const INDIA = `Mumbai|Delhi|Bengaluru|Hyderabad|Ahmedabad|Chennai|Kolkata|Surat|Pune|Jaipur|Lucknow|Kanpur|Nagpur|Indore|Thane|Bhopal|Visakhapatnam|Patna|Vadodara|Ghaziabad|Ludhiana|Agra|Nashik|Faridabad|Meerut|Rajkot|Varanasi|Srinagar|Aurangabad|Dhanbad|Amritsar|Navi Mumbai|Prayagraj|Ranchi|Howrah|Coimbatore|Jabalpur|Gwalior|Vijayawada|Jodhpur|Madurai|Raipur|Kota|Guwahati|Chandigarh|Solapur|Bareilly|Moradabad|Mysuru|Gurugram|Aligarh|Jalandhar|Tiruchirappalli|Bhubaneswar|Salem|Warangal|Thiruvananthapuram|Saharanpur|Gorakhpur|Guntur|Bikaner|Amravati|Noida|Jamshedpur|Bhilai|Cuttack|Kochi|Dehradun|Durgapur|Asansol|Siliguri|Nanded|Kolhapur|Ajmer|Kalaburagi|Jamnagar|Ujjain|Jhansi|Jammu|Mangaluru|Belagavi|Tirunelveli|Udaipur|Gaya|Kozhikode|Vellore|Shimla|Panaji|Gangtok|Shillong|Imphal|Aizawl|Agartala|Kohima|Itanagar|Puducherry|Port Blair|Darjeeling|Haridwar|Rishikesh|Manali|Leh|Ooty|Tirupati|Nellore|Kurnool|Bardhaman|Kharagpur|Malda|Bokaro|Bhagalpur|Muzaffarpur|Sambalpur|Rourkela|Jalpaiguri|Haldia|Bankura|Purulia|Krishnanagar|Kalyani|Medinipur|Bolpur|Baharampur|Raiganj|Cooch Behar|Balurghat|Barasat|Serampore|Chandannagar|Bally|Bhatpara|Naihati|Uluberia|Tamluk|Contai|Digha|Raniganj|Kalimpong|Diamond Harbour|Bishnupur|Jhargram|Habra|Ranaghat|Kalyan|Vasai|Pimpri|Hubballi|Tiruppur|Erode|Thrissur|Kollam|Kannur|Alappuzha|Kottayam|Palakkad|Rajahmundry|Kakinada|Anantapur|Kadapa|Karimnagar|Nizamabad|Khammam|Bilaspur|Korba|Durg|Rewa|Satna|Sagar|Ratlam|Dewas|Bhilwara|Alwar|Bharatpur|Sikar|Hisar|Rohtak|Panipat|Karnal|Ambala|Sonipat|Patiala|Bathinda|Mohali|Firozabad|Mathura|Ayodhya|Shahjahanpur|Rampur|Muzaffarnagar|Mirzapur|Haldwani|Roorkee|Nainital|Darbhanga|Purnia|Arrah|Begusarai|Hazaribagh|Deoghar|Berhampur|Balasore|Puri|Silchar|Dibrugarh|Jorhat|Tezpur|Bhavnagar|Junagadh|Gandhinagar|Anand|Navsari|Vapi|Bhuj|Akola|Latur|Dhule|Ahmednagar|Jalgaon|Sangli|Satara|Ratnagiri|Malegaon|Bhiwandi|Thanjavur|Dindigul|Nagercoil|Kanchipuram|Hosur|Shivamogga|Ballari|Vijayapura|Tumakuru|Udupi|Hassan|Margao|Munnar|Kodaikanal|Mussoorie|Dharamshala|Mahabaleshwar|Mount Abu|Bidhannagar|Barrackpore|Alipurduar|Davanagere|Lonavala`
  .split('|')
  .map((name) => [name, 'IN']);

// Places the geocoder resolves to another town of the same name (or misses), with their real position.
const FIXED = {
  "Raniganj": {
    "region": "West Bengal",
    "latitude": 23.615,
    "longitude": 87.13,
    "population": 129000
  },
  "Durg": {
    "region": "Chhattisgarh",
    "latitude": 21.19,
    "longitude": 81.284,
    "population": 268000
  },
  "Mathura": {
    "region": "Uttar Pradesh",
    "latitude": 27.492,
    "longitude": 77.674,
    "population": 441000
  },
  "Berhampur": {
    "region": "Odisha",
    "latitude": 19.315,
    "longitude": 84.793,
    "population": 356000
  },
  "Ahmednagar": {
    "region": "Maharashtra",
    "latitude": 19.095,
    "longitude": 74.74,
    "population": 350000
  },
  "Dharamshala": {
    "region": "Himachal Pradesh",
    "latitude": 32.219,
    "longitude": 76.323,
    "population": 30000
  },
  "Bidhannagar": {
    "region": "West Bengal",
    "latitude": 22.58,
    "longitude": 88.42,
    "population": 632000
  },
  "Barrackpore": {
    "region": "West Bengal",
    "latitude": 22.764,
    "longitude": 88.377,
    "population": 152000
  },
  "Alipurduar": {
    "region": "West Bengal",
    "latitude": 26.484,
    "longitude": 89.522,
    "population": 127000
  },
  "Davanagere": {
    "region": "Karnataka",
    "latitude": 14.464,
    "longitude": 75.922,
    "population": 435000
  },
  "Lonavala": {
    "region": "Maharashtra",
    "latitude": 18.754,
    "longitude": 73.405,
    "population": 57000
  }
};

const WORLD = [
  ['New York', 'US'], ['Los Angeles', 'US'], ['Chicago', 'US'], ['Houston', 'US'], ['San Francisco', 'US'], ['Seattle', 'US'], ['Miami', 'US'],
  ['Washington', 'US'], ['Boston', 'US'], ['Toronto', 'CA'], ['Vancouver', 'CA'], ['Mexico City', 'MX'], ['London', 'GB'], ['Manchester', 'GB'],
  ['Paris', 'FR'], ['Berlin', 'DE'], ['Munich', 'DE'], ['Madrid', 'ES'], ['Barcelona', 'ES'], ['Rome', 'IT'], ['Milan', 'IT'], ['Amsterdam', 'NL'],
  ['Vienna', 'AT'], ['Zurich', 'CH'], ['Stockholm', 'SE'], ['Oslo', 'NO'], ['Copenhagen', 'DK'], ['Dublin', 'IE'], ['Lisbon', 'PT'], ['Prague', 'CZ'],
  ['Warsaw', 'PL'], ['Istanbul', 'TR'], ['Moscow', 'RU'], ['Athens', 'GR'], ['Dubai', 'AE'], ['Abu Dhabi', 'AE'], ['Riyadh', 'SA'], ['Jeddah', 'SA'],
  ['Doha', 'QA'], ['Kuwait City', 'KW'], ['Muscat', 'OM'], ['Tehran', 'IR'], ['Karachi', 'PK'], ['Lahore', 'PK'], ['Islamabad', 'PK'], ['Dhaka', 'BD'],
  ['Chittagong', 'BD'], ['Kathmandu', 'NP'], ['Colombo', 'LK'], ['Thimphu', 'BT'], ['Male', 'MV'], ['Kabul', 'AF'], ['Tashkent', 'UZ'], ['Almaty', 'KZ'],
  ['Beijing', 'CN'], ['Shanghai', 'CN'], ['Hong Kong', 'HK'], ['Taipei', 'TW'], ['Tokyo', 'JP'], ['Osaka', 'JP'], ['Seoul', 'KR'], ['Singapore', 'SG'],
  ['Kuala Lumpur', 'MY'], ['Bangkok', 'TH'], ['Jakarta', 'ID'], ['Bali', 'ID'], ['Manila', 'PH'], ['Hanoi', 'VN'], ['Ho Chi Minh City', 'VN'],
  ['Yangon', 'MM'], ['Sydney', 'AU'], ['Melbourne', 'AU'], ['Brisbane', 'AU'], ['Perth', 'AU'], ['Auckland', 'NZ'], ['Cairo', 'EG'], ['Lagos', 'NG'],
  ['Nairobi', 'KE'], ['Johannesburg', 'ZA'], ['Cape Town', 'ZA'], ['Casablanca', 'MA'], ['Addis Ababa', 'ET'], ['Accra', 'GH'], ['Sao Paulo', 'BR'],
  ['Rio de Janeiro', 'BR'], ['Buenos Aires', 'AR'], ['Lima', 'PE'], ['Bogota', 'CO'], ['Santiago', 'CL'],
];

const slugify = (s) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cities = [];
const seen = new Set();

for (const [name, cc] of [...INDIA, ...WORLD]) {
  if (cc === 'IN' && FIXED[name]) {
    const slug = slugify(name);
    seen.add(slug);
    cities.push({ slug, name, region: FIXED[name].region, country: 'India', countryCode: 'IN', latitude: FIXED[name].latitude, longitude: FIXED[name].longitude, population: FIXED[name].population });
    continue;
  }
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=10&language=en&format=json&countryCode=${cc}`;
  const res = await fetch(url);
  const json = await res.json();
  const hit = (json.results ?? []).sort((a, b) => (b.population ?? 0) - (a.population ?? 0))[0];
  if (!hit) {
    console.warn(`! not found: ${name} (${cc})`);
    continue;
  }
  let slug = slugify(name);
  if (seen.has(slug)) slug = `${slug}-${cc.toLowerCase()}`;
  seen.add(slug);
  cities.push({
    slug,
    name,
    region: hit.admin1 ?? '',
    country: hit.country ?? cc,
    countryCode: cc,
    latitude: Math.round(hit.latitude * 1000) / 1000,
    longitude: Math.round(hit.longitude * 1000) / 1000,
    population: hit.population ?? 0,
  });
  await sleep(120);
}

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'shared', 'cities.ts');
writeFileSync(
  out,
  `// Generated by scripts/build-cities.mjs — places with their own weather page.\n\nexport interface City {\n  slug: string;\n  name: string;\n  region: string;\n  country: string;\n  countryCode: string;\n  latitude: number;\n  longitude: number;\n  population: number;\n}\n\nexport const CITIES: City[] = ${JSON.stringify(cities, null, 2)};\n`,
);
console.log(`wrote ${cities.length} cities`);
