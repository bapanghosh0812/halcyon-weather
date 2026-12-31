import type { Dict } from '../../en.ts';

export const help: Pick<Dict, 'glossary' | 'faq'> = {
  glossary: {
    feels: {
      title: 'Hissedilen sıcaklık',
      summary: 'Nem, rüzgâr ve güneş hesaba katıldığında vücudunuzun gerçekten hissettiği sıcaklık.',
      read: [
        'Gerçekten yüksekse: nemli hava terle serinlemeyi yavaşlatır.',
        'Gerçekten düşükse: rüzgâr vücut ısısını alıp götürür (rüzgâr soğuğu).',
        'Termometreye değil, hissedilen sıcaklığa göre giyinin.',
      ],
      why: 'Ne giyeceğinize ve ne kadar efor harcayacağınıza karar vermek için en iyi değer budur.',
      ask: 'Hissedilen sıcaklık neden gerçek sıcaklıktan farklı?',
    },
    uv: {
      title: 'UV endeksi',
      summary: 'Güneşin cildi yakan morötesi ışınımının gücü, 0 ile 11+ arasında bir ölçekte.',
      read: [
        '0–2 Düşük: korunma gerekmez.',
        '3–5 Orta: uzun süre dışarıdaysanız güneş gözlüğü ve SPF 30.',
        '6–7 Yüksek: öğlen gölge, şapka ve SPF 30+.',
        '8–10 Çok yüksek: korunmasız cilt 20 dakikadan kısa sürede yanabilir.',
        '11+ Aşırı: öğle güneşinden kaçının.',
      ],
      why: 'UV serin veya bulutlu günlerde bile yüksek olabilir; bu yüzden sıcaklık tek başına iyi bir rehber değildir.',
      ask: 'Bugün UV en düşük ne zaman?',
    },
    wind: {
      title: 'Rüzgâr',
      summary: 'Ortalama rüzgâr hızı, rüzgârın estiği yön ve en güçlü kısa hamleler.',
      read: [
        'Yön, rüzgârın nereden geldiğini gösterir: kuzey rüzgârı kuzeyden eser.',
        'Hamleler, ortalamadan çok daha güçlü olabilen kısa darbelerdir.',
        'Beaufort ölçeğindeki ad (örneğin “sert rüzgâr”) dışarıda nasıl hissettirdiğini anlatır.',
      ],
      why: 'Hamleler bisiklet, yüksek araçlar, şemsiyeler ve dışarıda sabitlenmemiş her şey için önemlidir.',
      ask: 'Bugün ne kadar rüzgârlı olacak?',
    },
    humidity: {
      title: 'Nem ve çiy noktası',
      summary: 'Bağıl nem havanın ne kadar doygun olduğunu, çiy noktası ise çiyin oluşacağı sıcaklığı gösterir.',
      read: [
        'Konfor için en iyi rehber çiy noktasıdır: 13°’nin altı ferah, 16–18° biraz nemli, 21°’nin üstü yapışkan.',
        'Serin bir sabahta yüksek bağıl nem genellikle rahatsızlık değil, pus ya da çiy demektir.',
      ],
      why: 'Nemli hava, ter daha yavaş buharlaştığı için sıcağa katlanmayı zorlaştırır.',
      ask: 'Bugün hava bunaltıcı olacak mı?',
    },
    pressure: {
      title: 'Hava basıncı',
      summary: 'Deniz seviyesine indirgenmiş olarak üstünüzdeki atmosferin ağırlığı ve yükselip yükselmediği.',
      read: [
        'Yükselen basınç genellikle sakin ve daha kuru hava getirir.',
        'Düşen basınç çoğu zaman bulut, rüzgâr veya yağmur habercisidir.',
        'Deniz seviyesindeki olağan basınç yaklaşık 1013 hPa’dır.',
      ],
      why: 'Eğilim, havanın değişeceğine dair erken bir işarettir; bazı insanlar basınç hızla düştüğünde baş ağrısı çeker.',
      ask: 'Basınç eğilimi bugün için ne anlama geliyor?',
    },
    visibility: {
      title: 'Görüş',
      summary: 'Ne kadar uzağı net görebildiğiniz; sis, pus, duman, kuvvetli yağmur veya karla azalır.',
      read: ['10 km veya fazlası: açık.', '1–5 km: pus.', '1 km’nin altı: sis; kısa farlarla sürün.'],
      why: 'En çok araç kullanırken, uçuşta ve fotoğrafçılıkta önemlidir.',
      ask: 'Sis işe gidişimi etkiler mi?',
    },
    precipitation: {
      title: 'Yağmur ve yağmur olasılığı',
      summary: 'Her saat ölçülebilir yağmur olasılığı ve ne kadar yağmasının beklendiği.',
      read: [
        '%40 olasılık, benzer 10 durumun yaklaşık 4’ünde yağmur yağdığı anlamına gelir; saatin %40’ında yağacağı değil.',
        'Miktarlar: 1 mm’nin altı hafif, 1–4 mm orta, saatte 7,6 mm’nin üstü kuvvetli.',
        'Yağmur kartındaki Yağmur haritası: son iki saatte radarın veya uyduların ölçtüğü yağmuru, ardından önümüzdeki 12 saatte nerede beklendiğini gösterir. Haritayı kaydırabilir ve yakınlaştırabilirsiniz.',
      ],
      why: 'Olasılık ve miktar birlikte şemsiye almaya ya da planları değiştirmeye değip değmeyeceğini söyler.',
      ask: 'Bugün şemsiyeye ihtiyacım var mı?',
    },
    sun: {
      title: 'Güneş ve altın saat',
      summary: 'Gün doğumu, gün batımı ve fotoğrafçıların sevdiği yumuşak ışık aralıkları; güneşin gerçek konumundan hesaplanır.',
      read: [
        'Altın saat: güneş ufkun en fazla 6° üzerinde, ışık sıcak ve alçaktan geliyor.',
        'Mavi saat: gün batımından hemen sonra (veya gün doğumundan önce), gökyüzü koyu maviye döndüğünde.',
        'Yay, güneşin bugünkü yolunda nerede olduğunu gösterir.',
      ],
      why: 'Fotoğraf, açık hava antrenmanı ve akşam planları için kullanışlı.',
      ask: 'Bugün altın saat ne zaman?',
    },
    moon: {
      title: 'Ay evresi',
      summary: 'Ayın ne kadarının aydınlık olduğu ve büyüyüp büyümediği ya da küçülüp küçülmediği.',
      read: ['Yeni ay: en karanlık gökyüzü, yıldızlar için ideal.', 'Dolunay: sönük yıldızları bastıran parlak geceler.'],
      why: 'Bulutlardan sonra yıldız gözlemini en çok etkileyen şey ay ışığıdır.',
      ask: 'Bu gece yıldız gözlemi için iyi mi?',
    },
    air: {
      title: 'Hava kalitesi',
      summary: 'Hava kalitesi endeksi birkaç kirleticiyi tek bir sayıda toplar. Halcyon her ülkenin resmî ölçeğini kullanır: Hindistan’da Hindistan AQI (CPCB), Avrupa’da Avrupa endeksi, diğer yerlerde ABD AQI.',
      read: [
        'Hindistan AQI: 0–50 iyi, 51–100 tatmin edici, 101–200 orta, 201–300 kötü, 301–400 çok kötü, 400 üstü ciddi.',
        'Hindistan’da ana sayı, tam CPCB’nin yayımladığı gibi 24 saatlik ortalamadır. “Son saat” en güncel saatlik değeri gösterir; bu değer akşamları ve sabah erken saatlerde genellikle daha yüksektir.',
        'PM2,5; duman, toz ve trafikten gelen, akciğerlerin derinlerine ulaşan ince parçacıklardır.',
        'Kirletici çubukları her ölçümü Dünya Sağlık Örgütü’nün 24 saatlik kılavuz değeriyle karşılaştırır.',
      ],
      why: 'Antrenmanı ne zaman içeri almanız, pencereleri kapatmanız veya maske takmanız gerektiğini söyler.',
      ask: 'Bugün hava spor yapmak için uygun mu?',
      faq: [
        [
          'Neden Google’dan veya başka bir uygulamadan farklı?',
          'Uygulamalar farklı ölçekler ve kaynaklar kullanır. ABD AQI aynı havaya Hindistan’ın CPCB ölçeğinden çok daha yüksek bir sayı verir; Google’ın Universal AQI’si ise tersine çalışır (yüksek, daha temiz demektir). Bazı uygulamalar tek bir saati gösterirken CPCB 24 saatin ortalamasını alır. Halcyon, 25 km içinde bir tane varsa en yakın kamu istasyonunun resmî CPCB sayısını gösterir ve her sayının nereden geldiğini söyler.',
        ],
        [
          'Halcyon en çok hangi kaynağa güvenir?',
          'Önce en yakın Central Pollution Control Board istasyonuna (resmî ulusal ağ), sonra World Air Quality Index projesinin yakındaki bir ölçümüne, ancak ondan sonra hücre başına yaklaşık 40 km kapsayan CAMS atmosfer modeline.',
        ],
        [
          'Ne sıklıkla güncellenir?',
          'İstasyonlar saatte bir rapor verir. Halcyon uygulama açıkken her 10 dakikada bir ve uygulamaya döndüğünüz anda kontrol eder; böylece yeni bir değer yayımlandıktan birkaç dakika sonra görünür.',
        ],
      ],
    },
    outfit: {
      title: 'Ne giymeli',
      summary: 'Hissedilen sıcaklık, yağmur, rüzgâr ve UV’ye göre önümüzdeki 12 saat için kıyafet önerisi.',
      read: ['Gün içinde sıcaklık 8° veya daha fazla değişirse katmanlar önerilir.', 'Şemsiye önerisi %30 yağmur olasılığından itibaren görünür.'],
      why: 'Çıkmadan önce beş farklı değeri kontrol etmekten kurtarır.',
      ask: 'Bugün ne giymeliyim?',
    },
    activities: {
      title: 'Etkinlik planlayıcı',
      summary: 'Önümüzdeki 36 saatin her saati planlarınıza göre puanlanır; bugün, bu akşam veya yarın için en iyi zaman ve arkasındaki veriler gösterilir.',
      read: [
        'Her etkinlik kendisi için önemli olanı tartar: koşu için çiy noktası ve hava kalitesi, bisiklet için rüzgâr, yıldızlar için bulutlar ve ayın konumu, çamaşır için yaklaşan yağmur ve nem.',
        '10 üzerinden 8 ve üzeri Harika, 6 İyi, 4 Fena değil; altı Kötü. İlk sıralanan veriler etkinliği kısıtlayanlardır.',
        'Saatlik grafiğini görmek için bir etkinliğe dokunun; hangilerinin görüneceğine karar vermek için Etkinlikleri seç’i kullanın.',
      ],
      why: 'Tahmini bir plana dönüştürür: yalnızca ne değil, ne zaman ve neden olduğunu bilirsiniz.',
      ask: 'Bugün dışarıda yapılacak en iyi şey ne?',
    },
    alerts: {
      title: 'Uyarılar',
      summary: 'Halcyon önümüzdeki 24 saatteki önemli koşulları öne çıkarır: fırtına, kuvvetli yağmur, sıcak, soğuk, rüzgâr, UV, sis ve kirli hava.',
      read: [
        'Bilgi: bilmekte fayda var. Dikkat: buna göre planlayın. Uyarı: önlem alın.',
        'Tahmin verilerinden gelir ve hiçbir resmî kurum tarafından yayımlanmaz.',
      ],
      why: 'Resmî uyarılar için her zaman ulusal meteoroloji servisinizi ve yerel yetkilileri takip edin.',
      ask: 'Bilmem gereken bir hava riski var mı?',
    },
  },

  faq: [
    [
      'Tahmin nereden geliyor?',
      'Halcyon, yüksek çözünürlüklü ulusal hava modellerini (ECMWF, NOAA, DWD ve diğer servislerden) tek bir hiper yerel tahminde birleştiren Open-Meteo’yu kullanır. “Şimdi” değeri en yakın havalimanının meteoroloji istasyonuna göre düzeltilir. Hava kalitesi Hindistan’da en yakın resmî CPCB istasyonundan, başka yerlerde World Air Quality Index projesi üzerinden ölçüm istasyonlarından ya da yakında istasyon yoksa CAMS atmosfer modelinden gelir.',
    ],
    [
      'Halcyon AI nasıl çalışır?',
      'Sık sorulan sorular, çevrimdışıyken bile Halcyon’un analiz motoru tarafından doğrudan cihazınızda anında yanıtlanır. Bulut yapay zekâ açıkken açık uçlu sorular, güncel tahmininizi bağlam olarak ekleyen güvenli bir sunucu işlevine gider. Kapalıyken sorunuz cihazdan hiç çıkmaz.',
    ],
    [
      'Konumum gizli kalıyor mu?',
      'Konumunuz yalnızca tahmini almak için kullanılır. Koordinatlar gönderilmeden önce yaklaşık 100 metreye yuvarlanır; yerleriniz ve ayarlarınız bu tarayıcıda kalır. Halcyon sunucusu yalnızca uyarıları açarsanız uyarı yerini (yaklaşık 1 km’ye yuvarlanmış) ve seçimlerinizi saklar, kapattığınızda hepsini siler.',
    ],
    [
      'Uyarılar neden ulusal meteoroloji servisininkilerden farklı?',
      'Halcyon’un uyarıları plan yapmanıza yardımcı olmak için tahmin verilerinden hesaplanır. Resmî uyarı değildir. Şiddetli havada her zaman ulusal meteoroloji servisinizi ve yerel yetkilileri takip edin.',
    ],
    [
      'Halcyon’u telefonuma nasıl yüklerim?',
      'Android’de Chrome menüsünü açıp “Uygulamayı yükle” veya “Ana ekrana ekle”yi seçin. iPhone’da Safari’de Paylaş’a, ardından “Ana Ekrana Ekle”ye dokunun. Bundan sonra Halcyon yerel bir uygulama gibi tam ekran açılır.',
    ],
    [
      'İnternetsiz çalışır mı?',
      'Evet. Uygulama ve son tahmininiz cihazda saklanır; böylece Halcyon çevrimdışı açılır ve cihaz içi asistan yanıt vermeye devam eder. Yeni veriler yeniden bağlandığınızda yüklenir.',
    ],
    [
      'Dili nasıl değiştiririm?',
      'Ayarlar’ı açın ve en üstteki Dil’e dokunun. 30 dilden birini seçin; tüm ekranlar, ipuçları, uyarılar ve Halcyon AI bir anda değişir. Varsayılan dil İngilizcedir.',
    ],
    [
      'Birimleri, temayı veya Halcyon AI’ın konuşma biçimini nasıl değiştiririm?',
      'Ayarlar’ı açın. Birimler’de sıcaklık, rüzgâr, yağmur, basınç, mesafe, hava kalitesi ölçeği ve saat bulunur. Görünüm’de tema (Cihaz, Gündüz veya Gece), vurgu rengi, gökyüzü ve hareket bulunur. Halcyon AI’da tonu, farklı bir yanıt dilini ve yanıtların sesli okunup okunmayacağını seçersiniz.',
    ],
    [
      'Uyarılar nasıl çalışır? Beni rahatsız eder mi?',
      'İkinci ziyaretinizden itibaren Bugün ekranındaki bir kart uyarıları açmayı önerir: en fazla iki haftada bir; iki kez kapatırsanız bir daha hiç sormaz. İzin verdiğinizde tüm uyarılar açılır (Ayarlar → Uyarılar’dan seçebilir veya tamamen kapatabilirsiniz). Günde en fazla iki özet (07.00 ve 18.00) alırsınız; yağmur, fırtına veya kirli hava uyarıları yalnızca bir şey yaklaşırken gelir ve günde dörtten fazla olmaz. 22.00 ile 07.00 arasında yalnızca fırtınalar geçer. iPhone’da önce Halcyon’u Ana Ekran’a ekleyin.',
    ],
    [
      'Güncellemeler nasıl çalışır?',
      'Halcyon kendini günceller. Yeni sürümler arka planda iner ve uygulamayı açtığınızda, meşgulseniz de uygulamadan çıktığınızda yüklenir. Ayarlar → Uygulama güncellemeleri’nde sürümünüzü görür ve istediğiniz zaman güncellemeleri denetleyebilirsiniz.',
    ],
    [
      'Bir sorunu nasıl bildirir veya bir fikir öneririm?',
      'Sor’u açın ve sağ üstteki Bildir’e dokunun (bu yardım merkezinde de var). Bir konu seçin, ne olduğunu anlatın ve e-posta adresinizi girin. Halcyon ekibi hemen alır, siz de referans numaralı bir onay alırsınız. E-posta adresiniz yalnızca o bildirimle ilgili yanıt vermek için kullanılır.',
    ],
    [
      'Verilerimi nasıl silerim?',
      'Ayarlar → Gizlilik ve veriler’de sohbeti temizleyebilir, kayıtlı yerleri kaldırabilir veya Halcyon’u tamamen sıfırlayabilirsiniz.',
    ],
  ],
};
