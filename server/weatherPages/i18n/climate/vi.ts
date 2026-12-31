import type { ClimateDict } from './types.ts';

export const vi: ClimateDict = {
  title: 'Thời tiết {city} hôm nay, dự báo 14 ngày và AQI',
  description: 'Thời tiết {city}, {place}: hiện tại, theo giờ và 14 ngày tới, mưa, chất lượng không khí. Nóng nhất {hot} ({high}), lạnh nhất {cold} ({low}).',
  airTitle: 'Chất lượng không khí {city} hôm nay: AQI và dự báo',
  airDescription: 'Chỉ số chất lượng không khí (AQI) tại {city}, {place}: PM2.5 và PM10 lúc này, dự báo những ngày tới và khi nào không khí sạch nhất.',

  loading: 'Đang tải thời tiết hiện tại ở {city}…',
  failed: 'Không tải được thời tiết hiện tại. Hãy kiểm tra kết nối mạng và {retry}.',
  retry: 'thử lại',
  needsScript: 'Cần có JavaScript để hiển thị thời tiết hiện tại, nhưng trình duyệt này đang tắt JavaScript.',

  heading: 'Thời tiết thường thấy ở {city} theo từng tháng',
  temperatures: '{city} nóng nhất vào {hot}, ban ngày thường lên tới {high}, và lạnh nhất vào {cold}, ban đêm xuống khoảng {low}.',
  temperaturesEven: 'Nhiệt độ ở {city} ít thay đổi quanh năm: ban ngày thường lên tới {high}, ban đêm khoảng {low}.',
  rain: 'Mưa nhiều nhất vào {wet}, khoảng {wetRain} cả tháng, và ít nhất vào {dry}, khoảng {dryRain}.',
  rainRare: '{city} hiếm khi có mưa: cả năm chỉ khoảng {year}.',
  daylight: 'Ban ngày dài nhất vào {long}, kéo dài {longHours}, và ngắn nhất vào {short}, chỉ {shortHours}.',
  daylightEven: 'Ban ngày dài khoảng {hours} quanh năm.',
  source: 'Số liệu trung bình từ năm 1961 đến 1990 của CRU, University of East Anglia, đã điều chỉnh theo độ cao của địa phương. Từng ngọn đồi hay con phố có thể khác đôi chút.',

  month: 'Tháng',
  day: 'Ban ngày',
  night: 'Ban đêm',
  rainMonth: 'Mưa',
  humidity: 'Độ ẩm',
  wind: 'Gió',
  daylightShort: 'Độ dài ngày',

  factsTitle: 'Thông tin về {city}',
  population: 'Dân số',
  height: 'Độ cao so với mực nước biển',
  coordinates: 'Tọa độ',

  qBest: 'Đi {city} tháng nào đẹp nhất?',
  aBest: '{months}: thời tiết dễ chịu, ít mưa, ban ngày khoảng {high}, lượng mưa khoảng {rain} mỗi tháng.',
  aBestNone: 'Không có tháng nào vừa dễ chịu vừa ít mưa. Phù hợp nhất là {month}, ban ngày khoảng {high}, lượng mưa khoảng {rain}.',
  qHot: 'Tháng nào nóng nhất ở {city}?',
  aHot: '{hot}. Ban ngày thường lên tới {high}, ban đêm khoảng {low}.',
  qCold: 'Tháng nào lạnh nhất ở {city}?',
  aCold: '{cold}. Ban đêm thường xuống {low}, ban ngày lên tới {high}.',
  qWet: 'Tháng nào mưa nhiều nhất ở {city}?',
  aWet: '{wet}, trung bình khoảng {rain}. Lượng mưa cả năm khoảng {year}.',

  regionHeading: 'Thời tiết thường thấy ở {region}',
  hottest: 'Tháng nóng nhất',
  coldest: 'Tháng lạnh nhất',
  wettest: 'Tháng mưa nhiều nhất',
};
