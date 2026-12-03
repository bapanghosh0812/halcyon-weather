import type { MetricKey } from '@/state/nav.ts';

export interface GlossaryEntry {
  title: string;
  summary: string;
  read: string[];
  why: string;
  ask: string;
  /** Extra questions people ask about this reading. */
  faq?: { q: string; a: string }[];
}

export const GLOSSARY: Record<MetricKey, GlossaryEntry> = {
  feels: {
    title: 'Feels like',
    summary: 'The temperature your body actually experiences once humidity, wind and sunshine are taken into account.',
    read: [
      'Higher than the real temperature: humid air is slowing how fast sweat cools you.',
      'Lower than the real temperature: wind is carrying body heat away (wind chill).',
      'Dress for the feels-like value, not the thermometer.',
    ],
    why: 'It is the best single number for deciding what to wear and how hard to exercise.',
    ask: 'Why does it feel different from the actual temperature?',
  },
  uv: {
    title: 'UV index',
    summary: 'The strength of the sun’s sunburn-causing ultraviolet radiation on a scale from 0 to 11+.',
    read: [
      '0–2 Low: no protection needed.',
      '3–5 Moderate: sunglasses and SPF 30 for long stretches outside.',
      '6–7 High: shade around midday, hat and SPF 30+.',
      '8–10 Very high: skin can burn in under 20 minutes.',
      '11+ Extreme: avoid the midday sun.',
    ],
    why: 'UV can be high even on cool or cloudy days, so temperature alone is not a reliable guide.',
    ask: 'When is the UV safest today?',
  },
  wind: {
    title: 'Wind',
    summary: 'The average wind speed, the direction it is blowing from, and the strongest short gusts.',
    read: [
      'Direction is where the wind comes from: a north wind blows from the north.',
      'Gusts are brief bursts that can be much stronger than the average.',
      'The Beaufort label (for example “fresh breeze”) describes how it feels outside.',
    ],
    why: 'Gusts matter for cycling, driving high-sided vehicles, umbrellas and anything loose outdoors.',
    ask: 'How windy will it get today?',
  },
  humidity: {
    title: 'Humidity & dew point',
    summary: 'Relative humidity is how saturated the air is; the dew point is the temperature at which it would turn to dew.',
    read: [
      'Dew point is the better comfort guide: under 13° feels fresh, 16–18° slightly humid, above 21° sticky.',
      'High relative humidity on a cold morning often means mist or dew, not discomfort.',
    ],
    why: 'Humid air makes heat harder to cope with because sweat evaporates more slowly.',
    ask: 'Is it going to feel humid today?',
  },
  pressure: {
    title: 'Air pressure',
    summary: 'The weight of the atmosphere above you, measured at sea level, and whether it is rising or falling.',
    read: [
      'Rising pressure usually brings settled, drier weather.',
      'Falling pressure often means clouds, wind or rain are on the way.',
      'Typical sea-level pressure is around 1013 hPa.',
    ],
    why: 'The trend is an early clue to changing weather, and some people notice headaches when it drops quickly.',
    ask: 'What does the pressure trend mean for today?',
  },
  visibility: {
    title: 'Visibility',
    summary: 'How far you can clearly see, reduced by fog, mist, haze, heavy rain or snow.',
    read: ['10 km or more: clear.', '1–5 km: haze or mist.', 'Under 1 km: fog; drive with dipped headlights.'],
    why: 'It matters most for driving, flying and photography.',
    ask: 'Will fog affect my commute?',
  },
  precipitation: {
    title: 'Rain & chance of rain',
    summary: 'The chance of measurable rain in each hour, and how much is expected to fall.',
    read: [
      'A 40% chance means rain falls in about 4 of 10 similar situations, not that it rains 40% of the hour.',
      'Amounts: under 1 mm is light, 1–4 mm moderate, above 7.6 mm per hour heavy.',
      'Rain map, on the Rain tile: where the models expect rain within 120 km over the next 12 hours, hour by hour, with what nearby airports report right now.',
    ],
    why: 'Combining chance and amount tells you whether to carry an umbrella or change plans.',
    ask: 'Do I need an umbrella today?',
  },
  sun: {
    title: 'Sun & golden hour',
    summary: 'Sunrise, sunset and the soft-light windows photographers love, calculated from the sun’s real position.',
    read: [
      'Golden hour: the sun is less than 6° above the horizon, giving warm, low light.',
      'Blue hour: just after sunset (or before sunrise) when the sky glows deep blue.',
      'The arc shows where the sun is in its path today.',
    ],
    why: 'Useful for photography, outdoor workouts and planning your evening.',
    ask: 'When is golden hour today?',
  },
  moon: {
    title: 'Moon phase',
    summary: 'How much of the moon is lit and whether it is growing (waxing) or shrinking (waning).',
    read: ['New moon: darkest skies, ideal for stargazing.', 'Full moon: bright nights that wash out faint stars.'],
    why: 'Moonlight is the biggest factor in stargazing after clouds.',
    ask: 'Is tonight good for stargazing?',
  },
  air: {
    title: 'Air quality',
    summary: 'An air-quality index turns several pollutants into one number. Halcyon uses the official scale of each country: India AQI (CPCB) in India, the European AQI in Europe and the US AQI elsewhere.',
    read: [
      'India AQI: 0–50 good, 51–100 satisfactory, 101–200 moderate, 201–300 poor, 301–400 very poor, above 400 severe.',
      'In India the headline is the 24-hour average, exactly as CPCB publishes it. “Latest hour” shows the most recent hourly level, which is often higher in the evening and early morning.',
      'PM2.5 are fine particles from smoke, dust and traffic that reach deep into the lungs.',
      'Pollutant bars compare each reading with the World Health Organization 24-hour guideline.',
    ],
    why: 'It tells you when to move a workout indoors, close windows or wear a mask.',
    ask: 'Is the air safe for exercise today?',
    faq: [
      {
        q: 'Why is this different from Google or another app?',
        a: 'Apps use different scales and sources. The US AQI gives the same air a much higher number than India’s CPCB scale, and Google’s own Universal AQI runs the other way (higher means cleaner). Some apps also show a single hour while CPCB averages 24 hours. Halcyon shows the official CPCB figure from the nearest government monitor when one is within 25 km, and says where every number comes from.',
      },
      {
        q: 'Which source does Halcyon trust most?',
        a: 'First the nearest Central Pollution Control Board monitor (the official national network), then a nearby measured reading from the World Air Quality Index project, and only then the CAMS atmospheric model, which covers about 40 km per grid cell.',
      },
      {
        q: 'How often does it update?',
        a: 'Monitors report every hour. Halcyon checks every 10 minutes while the app is open and as soon as you return to it, so a new reading appears within minutes of being published.',
      },
    ],
  },
  outfit: {
    title: 'What to wear',
    summary: 'A wardrobe suggestion for the next 12 hours, built from feels-like temperature, rain, wind and UV.',
    read: ['Layers are suggested when the day swings by 8° or more.', 'Umbrella advice appears from a 30% rain chance.'],
    why: 'It saves you checking five different numbers before you leave.',
    ask: 'What should I wear today?',
  },
  activities: {
    title: 'Activity planner',
    summary: 'Every hour of the next day and a half scored for your plans, with the best time today, tonight or tomorrow and the readings behind it.',
    read: [
      'Each plan weighs what matters to it: dew point and air quality for running, wind for cycling, cloud and the moon’s position for stargazing, rain ahead and humidity for laundry.',
      'Great means a score of 8 or more out of 10, Good 6, Fair 4; anything lower is Poor. The readings listed first are the ones holding a plan back.',
      'Tap a plan for its hour-by-hour chart, and use Choose activities to pick which plans appear.',
    ],
    why: 'It turns the forecast into a plan, so you know when, not just what, and why.',
    ask: 'What is the best thing to do outdoors today?',
  },
  alerts: {
    title: 'Advisories',
    summary: 'Halcyon flags notable conditions in the next 24 hours: storms, heavy rain, heat, cold, wind, UV, fog and poor air.',
    read: [
      'Advisory: worth knowing. Watch: plan around it. Warning: take action.',
      'These are derived from forecast data, not issued by a government agency.',
    ],
    why: 'For official warnings, always follow your national meteorological service and local authorities.',
    ask: 'Are there any weather risks I should know about?',
  },
};
