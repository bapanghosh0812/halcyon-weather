import type { ClimateDict } from './types.ts';

export const pt: ClimateDict = {
  title: 'Previsão do tempo {city}: hoje, 14 dias e qualidade do ar',
  description: '{city}, {place}: tempo hoje, por hora e para 14 dias, chuva e qualidade do ar. Mês mais quente: {hot} ({high}); mais frio: {cold} ({low}).',
  airTitle: 'Qualidade do ar em {city} hoje: AQI ao vivo e previsão',
  airDescription: 'Qualidade do ar (AQI) ao vivo em {city}, {place}: PM2.5 e PM10 agora, previsão para os próximos dias e quando o ar fica mais limpo.',

  loading: 'Carregando o tempo ao vivo em {city}…',
  failed: 'Não foi possível carregar o tempo ao vivo. Verifique sua conexão e {retry}.',
  retry: 'tente de novo',
  needsScript: 'O tempo ao vivo precisa do JavaScript, que está desativado neste navegador.',

  heading: 'Clima em {city}, mês a mês',
  temperatures: 'Em {city}, o mês mais quente é {hot}, com dias que costumam chegar a {high}, e o mais frio é {cold}, com noites que caem para cerca de {low}.',
  temperaturesEven: 'Em {city}, a temperatura muda pouco ao longo do ano: os dias costumam chegar a {high} e as noites ficam perto de {low}.',
  rain: 'O mês mais chuvoso é {wet}, com cerca de {wetRain}. O mais seco é {dry}, com cerca de {dryRain}.',
  rainRare: 'Quase não chove em {city}: são cerca de {year} no ano inteiro.',
  daylight: 'Os dias mais longos são em {long}, com {longHours} de luz, e os mais curtos em {short}, com {shortHours}.',
  daylightEven: 'Os dias duram cerca de {hours} o ano todo.',
  source: 'Médias de 1961 a 1990 da CRU, University of East Anglia, ajustadas à altitude da cidade. Um morro ou uma rua específica pode ser diferente.',

  month: 'Mês',
  day: 'Dia',
  night: 'Noite',
  rainMonth: 'Chuva',
  humidity: 'Umidade',
  wind: 'Vento',
  daylightShort: 'Luz solar',

  factsTitle: 'Sobre {city}',
  population: 'População',
  height: 'Altitude acima do nível do mar',
  coordinates: 'Coordenadas',

  qBest: 'Qual é a melhor época para visitar {city}?',
  aBest: 'A melhor época é {months}: tempo ameno e quase sempre seco, com dias em torno de {high} e cerca de {rain} de chuva por mês.',
  aBestNone: 'Nenhum mês é ameno e seco ao mesmo tempo. O que chega mais perto é {month}, com dias em torno de {high} e cerca de {rain} de chuva.',
  qHot: 'Qual é o mês mais quente em {city}?',
  aHot: 'O mês mais quente é {hot}. Os dias costumam chegar a {high} e as noites ficam perto de {low}.',
  qCold: 'Qual é o mês mais frio em {city}?',
  aCold: 'O mês mais frio é {cold}. À noite a temperatura costuma cair para {low} e de dia chega a {high}.',
  qWet: 'Qual é o mês mais chuvoso em {city}?',
  aWet: 'O mês mais chuvoso é {wet}, com cerca de {rain} em média. No ano inteiro são cerca de {year}.',

  regionHeading: '{region}: o clima ao longo do ano',
  hottest: 'Mês mais quente',
  coldest: 'Mês mais frio',
  wettest: 'Mês mais chuvoso',
};
