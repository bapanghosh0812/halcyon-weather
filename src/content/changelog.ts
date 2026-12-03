export interface Release {
  version: string;
  date: string;
  items: string[];
}

/** Newest first. Shown once after an update installs. */
export const CHANGELOG: Release[] = [
  {
    version: '1.6.0',
    date: '3 December 2026',
    items: [
      'Weather pages for every town and city of 5,000 people or more: 64,725 places in 245 countries, each with live weather, air quality and a 7-day forecast.',
      'Pages in 30 languages. Every place has its page in English and in its own language (Bangla for West Bengal, Tamil for Tamil Nadu, Japanese for Japan…), and big cities in all 30.',
      'Each city page now says what to wear, the best time for a walk or a run, and how the air will be over the next days.',
      'Browse places by country and state, and a city page offers itself in your own language when it has one.',
    ],
  },
  {
    version: '1.5.0',
    date: '3 December 2026',
    items: [
      'Rain map: live rain and storm reports from the airport weather stations around you, hour by hour for the next 12 hours.',
      'Air quality for the next 24 hours as a chart, with the cleanest hours and the worst hour of each day.',
      'What to wear now and later today, with the reasons: feels-like temperature, rain, wind, UV and air.',
      'Activity planner: the best time today and tomorrow for a walk, a run, a ride, photos, stargazing, drying laundry and more. Choose the plans you want on Today.',
      'Anonymous usage counts and crash reports help fix problems faster. No name, location or ID is sent, and you can turn it off in Settings.',
    ],
  },
  {
    version: '1.4.1',
    date: '30 November 2026',
    items: [
      'When the nearest airport station is closed for the night, the line under the temperature names it and says when it last reported, and keeps that time up to date.',
      'Official CPCB air quality now shows reliably on every device, day and night.',
      'Updates reach desktop apps and browser tabs too: Halcyon switches to the new version when you step away from the window, never while you are typing.',
    ],
  },
  {
    version: '1.4.0',
    date: '30 November 2026',
    items: [
      'Halcyon AI has a new face: a friendly robot on the Ask button and beside its name.',
      'Under the temperature, Halcyon now always names the nearest weather station, and says so plainly when it isn’t reporting (many airports close at night).',
    ],
  },
  {
    version: '1.3.1',
    date: '29 November 2026',
    items: [
      'Cloud AI, alerts and reports reconnect by themselves after a moment without network, instead of staying switched off.',
      'What’s new now opens after every update.',
      'Weather pages for 130 more cities, including Bidhannagar, Bankura, Krishnanagar and 41 places across West Bengal.',
      'Clearer report confirmation emails, and a sharper Halcyon icon in search results.',
    ],
  },
  {
    version: '1.3.0',
    date: '29 November 2026',
    items: [
      'Report an issue right from Halcyon AI: tap Report at the top, and you get an email confirmation with a reference number.',
      'After every update, What’s new opens by itself, in the installed app too, so you always see what changed.',
      'Halcyon has a new home at halcyonweather.com. Your installed app keeps working as before.',
    ],
  },
  {
    version: '1.2.1',
    date: '29 November 2026',
    items: [
      'Notifications are requested with your phone’s own prompt when Halcyon opens, with a gentle reminder at most once an hour until alerts are on.',
      'A “Get the app” card on Today and on every city page, so your weather is one tap away on the home screen.',
      'Official CPCB air quality now loads reliably on the live site.',
      'Safer automatic updates and more dependable alert sign-up on slow connections.',
    ],
  },
  {
    version: '1.2.0',
    date: '28 November 2026',
    items: [
      'Air quality in India now shows the official 24-hour AQI from the nearest government (CPCB) monitor, with the latest hour beside it.',
      'Weather, air quality and live stations refresh every 10 minutes, and the moment you come back to the app.',
      'Weather alerts: allow notifications when Halcyon opens and you get a morning and evening brief, plus rain, storm and poor-air warnings only when they matter.',
      'Updates now install by themselves. You can also check from Settings at any time.',
      'Pull down on any tab to refresh, with a smoother loading animation.',
      'A sharper app icon that fits every phone’s icon shape.',
    ],
  },
];
