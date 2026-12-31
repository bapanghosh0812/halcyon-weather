import type { ClimateDict } from './types.ts';

export const ko: ClimateDict = {
  title: '{city} 날씨: 오늘·14일 예보, 대기질 AQI',
  description: '{city}({place}) 실시간 날씨: 시간별·14일 예보, 비, 미세먼지와 대기질. 가장 더운 달 {hot}({high}), 가장 추운 달 {cold}({low}).',
  airTitle: '{city} 오늘 미세먼지: 실시간 AQI와 예보',
  airDescription: '{city}({place}) 실시간 대기질 지수(AQI): 현재 PM2.5와 PM10 미세먼지 농도, 앞으로 며칠간의 예보, 공기가 가장 깨끗한 시간.',

  loading: '{city} 실시간 날씨를 불러오는 중입니다…',
  failed: '실시간 날씨를 불러오지 못했습니다. 인터넷 연결을 확인하고 {retry}.',
  retry: '다시 시도해 주세요',
  needsScript: '실시간 날씨를 보려면 JavaScript가 필요한데, 이 브라우저에서는 꺼져 있습니다.',

  heading: '{city} 월별 평균 날씨',
  temperatures: '{city}에서 가장 더운 달은 {hot}로, 낮 기온이 보통 {high}까지 오릅니다. 가장 추운 달은 {cold}로, 밤 기온이 {low} 안팎까지 내려갑니다.',
  temperaturesEven: '{city}의 기온은 일 년 내내 큰 차이가 없습니다. 낮에는 보통 {high}까지 오르고 밤에는 {low} 안팎입니다.',
  rain: '비가 가장 많은 달은 {wet}로, 한 달 강수량이 약 {wetRain}입니다. 가장 적은 달은 {dry}로, 약 {dryRain}입니다.',
  rainRare: '{city}에는 비가 거의 오지 않습니다. 연간 강수량은 약 {year}입니다.',
  daylight: '낮이 가장 긴 달은 {long}({longHours}), 가장 짧은 달은 {short}({shortHours})입니다.',
  daylightEven: '낮의 길이는 일 년 내내 약 {hours}입니다.',
  source: 'CRU, University of East Anglia의 1961~1990년 평균값을 도시의 해발 고도에 맞춰 보정했습니다. 언덕이나 거리에 따라 실제와 다를 수 있습니다.',

  month: '월',
  day: '낮',
  night: '밤',
  rainMonth: '강수량',
  humidity: '습도',
  wind: '바람',
  daylightShort: '낮 길이',

  factsTitle: '{city} 정보',
  population: '인구',
  height: '해발 고도',
  coordinates: '좌표',

  qBest: '{city} 여행하기 가장 좋은 시기는 언제인가요?',
  aBest: '{months}입니다. 날씨가 온화하고 비가 적으며, 낮 기온은 {high} 안팎, 강수량은 한 달에 약 {rain}입니다.',
  aBestNone: '온화하면서 비도 적은 달은 없습니다. 그나마 가장 나은 달은 {month}로, 낮 기온은 {high} 안팎, 강수량은 약 {rain}입니다.',
  qHot: '{city}에서 가장 더운 달은 언제인가요?',
  aHot: '{hot}입니다. 낮에는 보통 {high}까지 오르고 밤에는 {low} 안팎입니다.',
  qCold: '{city}에서 가장 추운 달은 언제인가요?',
  aCold: '{cold}입니다. 밤에는 보통 {low}까지 내려가고 낮에는 {high}까지 오릅니다.',
  qWet: '{city}에 비가 가장 많이 오는 달은 언제인가요?',
  aWet: '{wet}입니다. 평균 강수량은 약 {rain}이고, 연간 강수량은 약 {year}입니다.',

  regionHeading: '{region} 평균 날씨',
  hottest: '가장 더운 달',
  coldest: '가장 추운 달',
  wettest: '비가 가장 많은 달',
};
