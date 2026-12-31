import type { ClimateDict } from './types.ts';

export const ja: ClimateDict = {
  title: '{city}の天気：今日と14日間の予報、AQI',
  description: '{city}（{place}）の現在の天気、1時間ごとの予報と14日間予報、雨、大気質。最も暑い月は{hot}（{high}）、最も寒い月は{cold}（{low}）。',
  airTitle: '{city}の大気汚染：今日のAQI・PM2.5と予報',
  airDescription: '{city}（{place}）の空気の質（AQI）をリアルタイムで表示。現在の PM2.5 と PM10、数日先までの予報、空気が最もきれいな時間。',

  loading: '{city}の現在の天気を読み込んでいます…',
  failed: '現在の天気を読み込めませんでした。インターネット接続を確認して、{retry}。',
  retry: 'もう一度お試しください',
  needsScript: '現在の天気の表示には JavaScript が必要ですが、このブラウザではオフになっています。',

  heading: '{city}の例年の天気：月別の気温と降水量',
  temperatures: '{city}で最も暑いのは{hot}で、日中の気温は例年 {high} ほどになります。最も寒いのは{cold}で、夜は {low} 前後まで下がります。',
  temperaturesEven: '{city}の気温は一年を通してあまり変わりません。日中は例年 {high} ほど、夜は {low} 前後です。',
  rain: '雨が最も多いのは{wet}で、1か月に約 {wetRain} 降ります。最も少ないのは{dry}で、約 {dryRain} です。',
  rainRare: '{city}ではめったに雨が降りません。年間の降水量は約 {year} です。',
  daylight: '昼の長さは{long}が最も長く {longHours}、{short}が最も短く {shortHours}です。',
  daylightEven: '昼の長さは一年を通して約 {hours}です。',
  source: '1961年から1990年までの平均値です（出典：CRU, University of East Anglia）。街の標高に合わせて補正しています。丘の上や通りによっては異なることがあります。',

  month: '月',
  day: '日中',
  night: '夜',
  rainMonth: '降水量',
  humidity: '湿度',
  wind: '風',
  daylightShort: '昼の長さ',

  factsTitle: '{city}について',
  population: '人口',
  height: '標高',
  coordinates: '緯度・経度',

  qBest: '{city}のベストシーズンはいつですか？',
  aBest: '{months}です。過ごしやすく雨も少なめで、日中は {high} 前後、降水量は1か月に約 {rain} です。',
  aBestNone: '過ごしやすく雨も少ない、という月はありません。最も近いのは{month}で、日中は {high} 前後、降水量は約 {rain} です。',
  qHot: '{city}で最も暑いのは何月ですか？',
  aHot: '{hot}です。日中は例年 {high} ほどになり、夜は {low} 前後です。',
  qCold: '{city}で最も寒いのは何月ですか？',
  aCold: '{cold}です。夜は例年 {low} 前後まで下がり、日中は {high} ほどです。',
  qWet: '{city}で雨が最も多いのは何月ですか？',
  aWet: '{wet}で、平均して約 {rain} 降ります。年間の降水量は約 {year} です。',

  regionHeading: '{region}の例年の天気',
  hottest: '最も暑い月',
  coldest: '最も寒い月',
  wettest: '最も雨が多い月',
};
