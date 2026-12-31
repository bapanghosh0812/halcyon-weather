import type { ClimateDict } from './types.ts';

export const zh: ClimateDict = {
  title: '{city}今天天气、14 天预报和空气质量 AQI',
  description: '{city}（{place}）实时天气：逐小时和 14 天预报、降雨和空气质量。最热的月份是{hot}（{high}），最冷的是{cold}（{low}）。',
  airTitle: '{city}今日空气质量：实时 AQI、PM2.5 和预报',
  airDescription: '{city}（{place}）实时空气质量指数（AQI）：当前 PM2.5 和 PM10 浓度、未来几天的预报，以及空气最好的时段。',

  loading: '正在获取{city}的实时天气…',
  failed: '实时天气加载失败。请检查网络连接并{retry}。',
  retry: '重试',
  needsScript: '显示实时天气需要 JavaScript，但此浏览器已将其关闭。',

  heading: '{city}各月天气：常年气温与降雨',
  temperatures: '{city}最热的月份是{hot}，白天气温通常达到 {high}；最冷的月份是{cold}，夜间会降到 {low} 左右。',
  temperaturesEven: '{city}全年气温变化不大：白天通常达到 {high}，夜间在 {low} 左右。',
  rain: '{wet}降雨最多，全月约 {wetRain}；{dry}降雨最少，约 {dryRain}。',
  rainRare: '{city}很少下雨，全年降雨量约 {year}。',
  daylight: '{long}白昼最长，为 {longHours}；{short}白昼最短，为 {shortHours}。',
  daylightEven: '全年白昼时长都在 {hours}左右。',
  source: '1961 至 1990 年的平均值，数据来自 CRU, University of East Anglia，并按当地海拔作了修正。个别山坡或街道的情况可能有所不同。',

  month: '月份',
  day: '白天',
  night: '夜间',
  rainMonth: '降雨',
  humidity: '湿度',
  wind: '风速',
  daylightShort: '白昼时长',

  factsTitle: '关于{city}',
  population: '人口',
  height: '海拔',
  coordinates: '经纬度',

  qBest: '什么时候去{city}旅游最好？',
  aBest: '{months}：天气舒适，雨水较少，白天 {high} 左右，每月降雨约 {rain}。',
  aBestNone: '没有哪个月既舒适又少雨。最接近的是{month}，白天 {high} 左右，降雨约 {rain}。',
  qHot: '{city}哪个月最热？',
  aHot: '{hot}。白天通常达到 {high}，夜间在 {low} 左右。',
  qCold: '{city}哪个月最冷？',
  aCold: '{cold}。夜间通常降到 {low}，白天可达 {high}。',
  qWet: '{city}哪个月下雨最多？',
  aWet: '{wet}，平均约 {rain}。全年降雨量约 {year}。',

  regionHeading: '{region}常年天气',
  hottest: '最热月份',
  coldest: '最冷月份',
  wettest: '降雨最多月份',
};
