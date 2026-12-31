import type { ClimateDict } from './types.ts';

export const tr: ClimateDict = {
  title: '{city} hava durumu bugün, 14 günlük tahmin ve AQI',
  description: '{city} ({place}) için canlı hava durumu: saatlik ve 14 günlük tahmin, yağış, hava kalitesi. En sıcak ay {hot} ({high}), en soğuk {cold} ({low}).',
  airTitle: '{city} hava kalitesi bugün: canlı AQI ve tahmin',
  airDescription: '{city} ({place}) için canlı hava kalitesi indeksi (AQI): şu anki PM2.5 ve PM10, sonraki günlerin tahmini ve havanın en temiz olduğu saatler.',

  loading: '{city} için canlı hava durumu yükleniyor…',
  failed: 'Canlı hava durumu yüklenemedi. İnternet bağlantınızı kontrol edip {retry}.',
  retry: 'tekrar deneyin',
  needsScript: 'Canlı hava durumu için JavaScript gerekiyor, ancak bu tarayıcıda kapalı.',

  heading: '{city} için aylara göre ortalama hava durumu',
  temperatures: '{city} için yılın en sıcak ayı {hot}; gündüz sıcaklığı genellikle {high} düzeyine çıkar. En soğuk ay {cold}; gece sıcaklığı yaklaşık {low} düzeyine iner.',
  temperaturesEven: '{city} için sıcaklık yıl boyunca pek değişmez: gündüzleri genellikle {high}, geceleri yaklaşık {low} olur.',
  rain: 'En çok yağış {wet} ayında düşer: ay boyunca yaklaşık {wetRain}. En kurak ay {dry}: yaklaşık {dryRain}.',
  rainRare: '{city} çok az yağış alır: bütün yıl boyunca yaklaşık {year}.',
  daylight: 'En uzun gündüzler {long} ayında ({longHours}), en kısa gündüzler {short} ayında ({shortHours}) yaşanır.',
  daylightEven: 'Gündüzler yıl boyunca yaklaşık {hours} sürer.',
  source: '1961 ile 1990 arasının ortalamaları; CRU, University of East Anglia verileri şehrin rakımına göre düzeltilmiştir. Belirli bir tepede veya sokakta durum farklı olabilir.',

  month: 'Ay',
  day: 'Gündüz',
  night: 'Gece',
  rainMonth: 'Yağış',
  humidity: 'Nem',
  wind: 'Rüzgâr',
  daylightShort: 'Gün ışığı',

  factsTitle: '{city} hakkında',
  population: 'Nüfus',
  height: 'Rakım',
  coordinates: 'Koordinatlar',

  qBest: '{city} en iyi ne zaman gezilir?',
  aBest: '{months}: hava ılıman ve çoğunlukla kuru, gündüz sıcaklığı {high} civarında, aylık yağış yaklaşık {rain}.',
  aBestNone: 'Hem ılıman hem de kuru geçen bir ay yok. En uygunu {month}: gündüz sıcaklığı {high} civarında, yağış yaklaşık {rain}.',
  qHot: '{city} için en sıcak ay hangisi?',
  aHot: '{hot}. Gündüz sıcaklığı genellikle {high} düzeyine çıkar, gece sıcaklığı {low} civarında kalır.',
  qCold: '{city} için en soğuk ay hangisi?',
  aCold: '{cold}. Gece sıcaklığı genellikle {low} düzeyine iner, gündüz sıcaklığı {high} düzeyine çıkar.',
  qWet: '{city} için en yağışlı ay hangisi?',
  aWet: '{wet}, ortalama yaklaşık {rain}. Yıllık toplam yağış yaklaşık {year}.',

  regionHeading: '{region}: ortalama hava durumu',
  hottest: 'En sıcak ay',
  coldest: 'En soğuk ay',
  wettest: 'En yağışlı ay',
};
