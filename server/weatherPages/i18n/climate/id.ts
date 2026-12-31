import type { ClimateDict } from './types.ts';

export const id: ClimateDict = {
  title: 'Cuaca {city} hari ini, prakiraan 14 hari, dan AQI',
  description: 'Cuaca terkini {city}, {place}: prakiraan per jam dan 14 hari, hujan, kualitas udara. Terpanas {hot} ({high}), terdingin {cold} ({low}).',
  airTitle: 'Kualitas udara {city} hari ini: AQI terkini dan prakiraan',
  airDescription: 'Indeks kualitas udara (AQI) {city}, {place}: PM2.5 dan PM10 saat ini, prakiraan hari-hari berikutnya, dan kapan udara paling bersih.',

  loading: 'Memuat cuaca terkini di {city}…',
  failed: 'Cuaca terkini gagal dimuat. Periksa koneksi internet Anda dan {retry}.',
  retry: 'coba lagi',
  needsScript: 'Cuaca terkini membutuhkan JavaScript, yang sedang dinonaktifkan di browser ini.',

  heading: 'Cuaca rata-rata di {city} setiap bulan',
  temperatures: '{city} paling panas pada bulan {hot}, dengan suhu siang yang biasanya mencapai {high}, dan paling dingin pada bulan {cold}, saat suhu malam turun hingga sekitar {low}.',
  temperaturesEven: 'Suhu di {city} hampir sama sepanjang tahun: siang hari biasanya mencapai {high} dan malam hari sekitar {low}.',
  rain: 'Hujan paling banyak turun pada bulan {wet}, sekitar {wetRain} dalam sebulan. Bulan paling kering adalah {dry}, dengan sekitar {dryRain}.',
  rainRare: 'Hujan jarang turun di {city}: sekitar {year} dalam setahun penuh.',
  daylight: 'Siang hari paling panjang pada bulan {long}, yaitu {longHours}, dan paling pendek pada bulan {short}, yaitu {shortHours}.',
  daylightEven: 'Siang hari berlangsung sekitar {hours} sepanjang tahun.',
  source: 'Rata-rata tahun 1961 hingga 1990 dari CRU, University of East Anglia, disesuaikan dengan ketinggian kota. Kondisi di bukit atau jalan tertentu bisa berbeda.',

  month: 'Bulan',
  day: 'Siang',
  night: 'Malam',
  rainMonth: 'Hujan',
  humidity: 'Kelembapan',
  wind: 'Angin',
  daylightShort: 'Lama siang',

  factsTitle: 'Tentang {city}',
  population: 'Jumlah penduduk',
  height: 'Ketinggian di atas permukaan laut',
  coordinates: 'Koordinat',

  qBest: 'Kapan waktu terbaik untuk berkunjung ke {city}?',
  aBest: '{months}: cuaca nyaman dan jarang hujan, dengan suhu siang sekitar {high} dan curah hujan sekitar {rain} per bulan.',
  aBestNone: 'Tidak ada bulan yang nyaman sekaligus jarang hujan. Yang paling mendekati adalah {month}, dengan suhu siang sekitar {high} dan curah hujan sekitar {rain}.',
  qHot: 'Bulan apa yang paling panas di {city}?',
  aHot: '{hot}. Suhu siang biasanya mencapai {high} dan suhu malam sekitar {low}.',
  qCold: 'Bulan apa yang paling dingin di {city}?',
  aCold: '{cold}. Suhu malam biasanya turun hingga {low} dan suhu siang mencapai {high}.',
  qWet: 'Bulan apa yang paling banyak hujan di {city}?',
  aWet: '{wet}, rata-rata sekitar {rain}. Curah hujan setahun penuh sekitar {year}.',

  regionHeading: 'Cuaca rata-rata di {region}',
  hottest: 'Bulan terpanas',
  coldest: 'Bulan terdingin',
  wettest: 'Bulan terbasah',
};
