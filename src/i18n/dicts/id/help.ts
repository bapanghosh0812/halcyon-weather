import type { Dict } from '../../en.ts';

export const help: Pick<Dict, 'glossary' | 'faq'> = {
  glossary: {
    feels: {
      title: 'Suhu terasa',
      summary: 'Suhu yang benar-benar dirasakan tubuhmu, dengan memperhitungkan kelembapan, angin, dan matahari.',
      read: [
        'Lebih tinggi dari suhu sebenarnya: udara lembap memperlambat pendinginan oleh keringat.',
        'Lebih rendah dari suhu sebenarnya: angin membawa pergi panas tubuh (efek angin dingin).',
        'Berpakaianlah sesuai suhu terasa, bukan termometer.',
      ],
      why: 'Ini angka terbaik untuk memutuskan pakaian dan seberapa keras beraktivitas.',
      ask: 'Kenapa suhu terasa berbeda dari suhu sebenarnya?',
    },
    uv: {
      title: 'Indeks UV',
      summary: 'Kekuatan sinar ultraviolet matahari, yang menyebabkan kulit terbakar, pada skala 0 sampai 11+.',
      read: [
        '0–2 Rendah: tidak perlu perlindungan.',
        '3–5 Sedang: kacamata hitam dan SPF 30 untuk waktu lama di luar.',
        '6–7 Tinggi: berteduh menjelang siang, topi, dan SPF 30+.',
        '8–10 Sangat tinggi: kulit tanpa pelindung bisa terbakar dalam kurang dari 20 menit.',
        '11+ Ekstrem: hindari matahari siang.',
      ],
      why: 'UV bisa tinggi bahkan saat sejuk atau berawan, jadi suhu saja bukan patokan yang baik.',
      ask: 'Kapan UV paling rendah hari ini?',
    },
    wind: {
      title: 'Angin',
      summary: 'Kecepatan rata-rata angin, arah datangnya, dan embusan singkat terkuat.',
      read: [
        'Arah menunjukkan dari mana angin datang: angin utara bertiup dari utara.',
        'Embusan adalah hentakan singkat yang bisa jauh lebih kuat dari rata-rata.',
        'Nama pada skala Beaufort (misalnya “angin agak kencang”) menggambarkan rasanya di luar.',
      ],
      why: 'Embusan penting untuk bersepeda, kendaraan tinggi, payung, dan apa pun yang tidak terikat di luar.',
      ask: 'Seberapa kencang angin hari ini?',
    },
    humidity: {
      title: 'Kelembapan & titik embun',
      summary: 'Kelembapan relatif menunjukkan seberapa jenuh udara; titik embun adalah suhu saat embun akan terbentuk.',
      read: [
        'Titik embun adalah patokan kenyamanan terbaik: di bawah 13° segar, 16–18° agak lembap, di atas 21° lengket.',
        'Kelembapan relatif tinggi di pagi yang sejuk biasanya berarti kabut tipis atau embun, bukan rasa tidak nyaman.',
      ],
      why: 'Udara lembap membuat panas lebih sulit ditahan karena keringat menguap lebih lambat.',
      ask: 'Apakah hari ini akan gerah?',
    },
    pressure: {
      title: 'Tekanan udara',
      summary: 'Berat atmosfer di atasmu, disesuaikan ke permukaan laut, dan apakah sedang naik atau turun.',
      read: [
        'Tekanan yang naik biasanya membawa cuaca lebih tenang dan kering.',
        'Tekanan yang turun sering menandakan awan, angin, atau hujan.',
        'Tekanan normal di permukaan laut sekitar 1013 hPa.',
      ],
      why: 'Trennya adalah tanda awal perubahan cuaca, dan sebagian orang sakit kepala saat tekanan turun cepat.',
      ask: 'Apa arti tren tekanan udara untuk hari ini?',
    },
    visibility: {
      title: 'Jarak pandang',
      summary: 'Seberapa jauh kamu bisa melihat jelas; berkurang karena kabut, kabut asap, polusi, hujan lebat, atau salju.',
      read: ['10 km atau lebih: jernih.', '1–5 km: berkabut tipis.', 'Kurang dari 1 km: kabut; berkendara dengan lampu dekat.'],
      why: 'Paling penting untuk berkendara, penerbangan, dan fotografi.',
      ask: 'Apakah kabut akan mengganggu perjalanan ke kantor?',
    },
    precipitation: {
      title: 'Hujan & peluang hujan',
      summary: 'Peluang hujan terukur di setiap jam, dan berapa banyak yang diperkirakan turun.',
      read: [
        'Peluang 40% berarti hujan turun di sekitar 4 dari 10 situasi serupa, bukan hujan selama 40% dari jam itu.',
        'Jumlah: kurang dari 1 mm ringan, 1–4 mm sedang, dan lebih dari 7,6 mm per jam lebat.',
        'Peta hujan, dari kartu Hujan: hujan yang diukur radar atau satelit selama dua jam terakhir, lalu di mana hujan diperkirakan turun dalam 12 jam ke depan. Peta bisa digeser dan diperbesar.',
      ],
      why: 'Peluang dan jumlah bersama-sama memberi tahu apakah perlu membawa payung atau mengubah rencana.',
      ask: 'Apakah aku perlu payung hari ini?',
    },
    sun: {
      title: 'Matahari & jam emas',
      summary: 'Matahari terbit, terbenam, dan waktu cahaya lembut yang disukai fotografer, dihitung dari posisi matahari sebenarnya.',
      read: [
        'Jam emas: matahari kurang dari 6° di atas cakrawala, cahayanya hangat dan rendah.',
        'Jam biru: tepat setelah matahari terbenam (atau sebelum terbit), saat langit biru pekat.',
        'Lengkungan menunjukkan posisi matahari di lintasannya hari ini.',
      ],
      why: 'Berguna untuk fotografi, olahraga di luar, dan merencanakan sore.',
      ask: 'Kapan jam emas hari ini?',
    },
    moon: {
      title: 'Fase bulan',
      summary: 'Berapa bagian bulan yang terang, dan apakah sedang membesar atau mengecil.',
      read: ['Bulan baru: langit paling gelap, ideal untuk bintang.', 'Bulan purnama: malam terang yang menenggelamkan bintang redup.'],
      why: 'Setelah awan, cahaya bulan paling berpengaruh pada pengamatan bintang.',
      ask: 'Apakah malam ini bagus untuk melihat bintang?',
    },
    air: {
      title: 'Kualitas udara',
      summary: 'Indeks kualitas udara merangkum beberapa polutan menjadi satu angka. Halcyon memakai skala resmi tiap negara: AQI India (CPCB) di India, indeks Eropa di Eropa, dan AQI AS di tempat lain.',
      read: [
        'AQI India: 0–50 baik, 51–100 memuaskan, 101–200 sedang, 201–300 buruk, 301–400 sangat buruk, di atas 400 parah.',
        'Di India, angka utamanya adalah rata-rata 24 jam, persis seperti yang dipublikasikan CPCB. “Jam terakhir” menunjukkan tingkat per jam terbaru, yang sering lebih tinggi di malam dan pagi hari.',
        'PM2,5 adalah partikel halus dari asap, debu, dan lalu lintas yang masuk jauh ke paru-paru.',
        'Batang polutan membandingkan setiap pembacaan dengan pedoman 24 jam Organisasi Kesehatan Dunia.',
      ],
      why: 'Memberi tahu kapan sebaiknya olahraga di dalam, menutup jendela, atau memakai masker.',
      ask: 'Apakah udara hari ini aman untuk olahraga?',
      faq: [
        [
          'Kenapa berbeda dari Google atau aplikasi lain?',
          'Aplikasi memakai skala dan sumber yang berbeda. AQI AS memberi udara yang sama angka jauh lebih tinggi daripada skala CPCB India, dan Universal AQI milik Google justru terbalik (lebih tinggi berarti lebih bersih). Sebagian aplikasi juga hanya menampilkan satu jam, sementara CPCB merata-rata 24 jam. Halcyon menampilkan angka resmi CPCB dari pemantau publik terdekat jika ada dalam radius 25 km, dan memberi tahu asal setiap angka.',
        ],
        [
          'Sumber mana yang paling dipercaya Halcyon?',
          'Pertama pemantau Central Pollution Control Board terdekat (jaringan resmi nasional), lalu pengukuran terdekat dari proyek World Air Quality Index, dan baru setelah itu model atmosfer CAMS yang mencakup sekitar 40 km per sel.',
        ],
        [
          'Seberapa sering diperbarui?',
          'Pemantau melapor setiap jam. Halcyon memeriksa setiap 10 menit selama aplikasi terbuka dan begitu kamu kembali, jadi pembacaan baru muncul beberapa menit setelah dipublikasikan.',
        ],
      ],
    },
    outfit: {
      title: 'Pakai apa',
      summary: 'Saran pakaian untuk 12 jam ke depan, berdasarkan suhu terasa, hujan, angin, dan UV.',
      read: ['Pakaian berlapis disarankan saat suhu harian berubah 8° atau lebih.', 'Saran payung muncul mulai peluang hujan 30%.'],
      why: 'Tak perlu memeriksa lima angka berbeda sebelum keluar.',
      ask: 'Aku pakai apa hari ini?',
    },
    activities: {
      title: 'Perencana aktivitas',
      summary: 'Setiap jam dalam 36 jam ke depan dinilai untuk rencanamu, dengan waktu terbaik hari ini, malam ini, atau besok, beserta datanya.',
      read: [
        'Setiap aktivitas menimbang yang penting baginya: titik embun dan kualitas udara untuk lari, angin untuk bersepeda, awan dan posisi bulan untuk bintang, hujan yang akan datang dan kelembapan untuk jemuran.',
        'Sangat bagus berarti skor 8 dari 10 atau lebih, Bagus 6, Lumayan 4; di bawahnya Kurang. Data yang disebut pertama adalah yang menghambat aktivitas.',
        'Ketuk aktivitas untuk melihat grafik per jamnya, dan gunakan Pilih aktivitas untuk menentukan mana yang tampil.',
      ],
      why: 'Mengubah prakiraan menjadi rencana: kamu tahu kapan, bukan hanya apa, dan alasannya.',
      ask: 'Apa kegiatan luar ruang terbaik hari ini?',
    },
    alerts: {
      title: 'Peringatan',
      summary: 'Halcyon menyoroti kondisi penting dalam 24 jam ke depan: hujan petir, hujan lebat, panas, dingin, angin, UV, kabut, dan udara buruk.',
      read: [
        'Saran: baik untuk diketahui. Waspada: sesuaikan rencana. Peringatan: ambil tindakan.',
        'Semua berasal dari data prakiraan dan tidak diterbitkan oleh lembaga resmi mana pun.',
      ],
      why: 'Untuk peringatan resmi, selalu ikuti badan meteorologi nasional dan otoritas setempat.',
      ask: 'Ada risiko cuaca yang perlu kuketahui?',
    },
  },

  faq: [
    [
      'Dari mana prakiraannya?',
      'Halcyon memakai Open-Meteo, yang menggabungkan model cuaca nasional beresolusi tinggi (dari layanan seperti ECMWF, NOAA, DWD, dan lainnya) menjadi satu prakiraan sangat lokal. Nilai “sekarang” dikoreksi dengan stasiun cuaca bandara terdekat. Kualitas udara berasal dari pemantau resmi CPCB terdekat di India, dari stasiun pengukuran lain lewat proyek World Air Quality Index, atau dari model atmosfer CAMS jika tidak ada stasiun di dekatmu.',
    ],
    [
      'Bagaimana Halcyon AI bekerja?',
      'Pertanyaan umum dijawab langsung di perangkatmu oleh mesin analisis Halcyon, bahkan saat offline. Dengan AI cloud aktif, pertanyaan terbuka dikirim ke fungsi server yang aman yang menambahkan prakiraanmu saat ini sebagai konteks. Dengan AI cloud mati, pertanyaanmu tidak pernah keluar dari perangkat.',
    ],
    [
      'Apakah lokasiku tetap pribadi?',
      'Lokasimu hanya dipakai untuk mengambil prakiraan. Koordinat dibulatkan sekitar 100 meter sebelum dikirim, dan tempat serta pengaturanmu tetap di browser ini. Hanya jika kamu mengaktifkan peringatan, server Halcyon menyimpan lokasi peringatan (dibulatkan sekitar 1 km) dan pilihanmu, lalu menghapus semuanya saat kamu mematikannya.',
    ],
    [
      'Kenapa peringatannya berbeda dari badan meteorologi nasional?',
      'Peringatan Halcyon dihitung dari data prakiraan untuk membantumu merencanakan. Itu bukan peringatan resmi. Saat cuaca ekstrem, selalu ikuti badan meteorologi nasional dan otoritas setempat.',
    ],
    [
      'Bagaimana cara memasang Halcyon di ponsel?',
      'Di Android, buka menu Chrome dan pilih “Instal aplikasi” atau “Tambahkan ke layar utama”. Di iPhone, ketuk Bagikan di Safari lalu “Tambah ke Layar Utama”. Setelah itu Halcyon terbuka layar penuh seperti aplikasi biasa.',
    ],
    [
      'Apakah bisa dipakai tanpa internet?',
      'Bisa. Aplikasi dan prakiraan terakhirmu tersimpan di perangkat, jadi Halcyon terbuka saat offline dan asisten di perangkat tetap menjawab. Data baru dimuat begitu kamu tersambung lagi.',
    ],
    [
      'Bagaimana cara mengganti bahasa?',
      'Buka Pengaturan dan ketuk Bahasa di paling atas. Pilih salah satu dari 30 bahasa, dan semua layar, tips, peringatan, serta Halcyon AI berubah sekaligus. Bahasa bawaannya Inggris.',
    ],
    [
      'Bagaimana mengganti satuan, tema, atau gaya bicara Halcyon AI?',
      'Buka Pengaturan. Satuan berisi suhu, angin, hujan, tekanan, jarak, skala kualitas udara, dan jam. Tampilan berisi tema (Perangkat, Siang, atau Malam), warna aksen, langit, dan gerakan. Di Halcyon AI kamu memilih nada, bahasa jawaban lain, dan apakah jawaban dibacakan.',
    ],
    [
      'Bagaimana peringatan bekerja? Apakah akan mengganggu?',
      'Mulai kunjungan kedua, sebuah kartu di Hari ini menawarkan untuk mengaktifkan peringatan: paling sering dua minggu sekali, dan tidak pernah lagi setelah kamu menutupnya dua kali. Setelah diizinkan, semua peringatan aktif (di Pengaturan → Peringatan kamu bisa memilih atau mematikannya sama sekali). Kamu mendapat paling banyak dua ringkasan sehari (pukul 07.00 dan 18.00), dan peringatan hujan, petir, atau udara buruk hanya saat sesuatu akan datang, tidak pernah lebih dari empat sehari. Antara pukul 22.00 dan 07.00 hanya hujan petir yang dikirim. Di iPhone, tambahkan Halcyon ke Layar Utama dulu.',
    ],
    [
      'Bagaimana pembaruan bekerja?',
      'Halcyon memperbarui dirinya sendiri. Versi baru diunduh di latar belakang dan terpasang saat kamu membuka aplikasi, atau saat kamu keluar jika sedang sibuk. Di Pengaturan → Pembaruan aplikasi kamu bisa melihat versimu dan memeriksa pembaruan kapan saja.',
    ],
    [
      'Bagaimana cara melaporkan masalah atau mengusulkan ide?',
      'Buka Tanya dan ketuk Laporkan di kanan atas (juga ada di pusat bantuan ini). Pilih topik, ceritakan apa yang terjadi, dan isi emailmu. Tim Halcyon langsung menerimanya, dan kamu mendapat konfirmasi dengan nomor referensi. Emailmu hanya dipakai untuk membalas laporan itu.',
    ],
    [
      'Bagaimana cara menghapus dataku?',
      'Di Pengaturan → Privasi & data kamu bisa menghapus percakapan, menghapus tempat tersimpan, atau mengatur ulang Halcyon sepenuhnya.',
    ],
  ],
};
