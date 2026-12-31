import { en } from '@/i18n/en.ts';

export interface Release {
  version: string;
  /** The release day, YYYY-MM-DD; shown in the reader's language. */
  date: string;
  items: string[];
}

/** Newest first. Shown once after an update installs. */
export const CHANGELOG: Release[] = [
  {
    version: '2.2.1',
    date: '2026-12-31',
    // The same notes, in every language, are in src/i18n (whatsNew).
    items: [...en.whatsNew],
  },
  {
    version: '2.2.0',
    date: '2026-12-31',
    items: [
      'The rain map now opens at your street, with roads, place names and distance rings. Tap any spot to see how hard it rains there.',
      'Live readings are faster and truer: they come from airport weather stations all over the world, and an old report is never shown as now.',
      'Official warnings from many more countries, with what is coming, how serious it is and until when, in your language.',
      'A new Today: a living sky with the real sun, moon and clouds, the next hours at first sight, and details behind every card. Slide a finger over the charts.',
      'Outlook, Places, Ask and Settings are redesigned: the rain of 14 days at a glance, places painted in the sky they have now, and settings you find at once.',
      'Halcyon AI answers in your language and shows the hours, the days, the rain or the air beside its words.',
    ],
  },
  {
    version: '2.1.0',
    date: '2026-12-31',
    items: [
      'The rain map now shows real rain: what weather radar and satellites measured in the last two hours, then the forecast for the next twelve. Drag and zoom anywhere in the world.',
      'Rain in the next two hours, in 15-minute steps: when it starts, how hard it falls and when it should be over.',
      'Ask Halcyon AI about any city (“Will it rain in Delhi on Monday?”), any day or any hour. It also knows about fog and storms, and replies in the language you write in.',
      'Is today warmer than it should be? Your brief now compares it with what is usual at your place at this time of year.',
      'More accurate: temperatures and rain times now fit India’s half-hour time zone, hill towns no longer get the weather of a valley airport, and advice for the day no longer includes hours that have passed.',
      'In poor air, Halcyon no longer calls a run or a walk a good idea, however nice the weather is.',
      'Kinder to your battery, smoother on small phones, and a proper two-column layout on computers.',
      'Official warnings: when several are in force at the same time, you now see every one of them.',
    ],
  },
  {
    version: '2.0.0',
    date: '2026-12-03',
    items: [
      'Opens on your exact spot: once location is allowed, Halcyon finds you by itself and names your neighbourhood. The location button still works too.',
      'Official weather warnings from India’s disaster alert system (NDMA SACHET) and the US National Weather Service, at the top of Today.',
      'Halcyon now speaks your language: pick any of 30 languages in Settings → Language, and every screen, tip and alert follows.',
      'Halcyon AI knows the whole app. Ask how to change the theme, units or language, turn on alerts or install the app, and it shows the exact steps, in your language.',
      'Alerts and the morning and evening briefs now arrive in your language.',
      'Share today’s weather as a picture, ready for WhatsApp, Instagram and more.',
      'Rain map: where rain is heading over the next 12 hours, with live reports from nearby airports.',
      'Air quality for the next 24 hours as a chart, with the cleanest and the worst hours of each day.',
      'What to wear now and later today, and an activity planner with the best time for a walk, a run, a ride, photos, stargazing, drying laundry and more.',
      'Weather pages for 64,725 towns and cities in 30 languages on halcyonweather.com.',
      'Faster on slow networks, and easier to use with large text and screen readers.',
    ],
  },
  {
    version: '1.4.1',
    date: '2026-11-30',
    items: [
      'When the nearest airport station is closed for the night, the line under the temperature names it and says when it last reported, and keeps that time up to date.',
      'Official CPCB air quality now shows reliably on every device, day and night.',
      'Updates reach desktop apps and browser tabs too: Halcyon switches to the new version when you step away from the window, never while you are typing.',
    ],
  },
  {
    version: '1.4.0',
    date: '2026-11-30',
    items: [
      'Halcyon AI has a new face: a friendly robot on the Ask button and beside its name.',
      'Under the temperature, Halcyon now always names the nearest weather station, and says so plainly when it isn’t reporting (many airports close at night).',
    ],
  },
  {
    version: '1.3.1',
    date: '2026-11-29',
    items: [
      'Cloud AI, alerts and reports reconnect by themselves after a moment without network, instead of staying switched off.',
      'What’s new now opens after every update.',
      'Weather pages for 130 more cities, including Bidhannagar, Bankura, Krishnanagar and 41 places across West Bengal.',
      'Clearer report confirmation emails, and a sharper Halcyon icon in search results.',
    ],
  },
  {
    version: '1.3.0',
    date: '2026-11-29',
    items: [
      'Report an issue right from Halcyon AI: tap Report at the top, and you get an email confirmation with a reference number.',
      'After every update, What’s new opens by itself, in the installed app too, so you always see what changed.',
      'Halcyon has a new home at halcyonweather.com. Your installed app keeps working as before.',
    ],
  },
  {
    version: '1.2.1',
    date: '2026-11-29',
    items: [
      'Notifications are requested with your phone’s own prompt when Halcyon opens, with a gentle reminder at most once an hour until alerts are on.',
      'A “Get the app” card on Today and on every city page, so your weather is one tap away on the home screen.',
      'Official CPCB air quality now loads reliably on the live site.',
      'Safer automatic updates and more dependable alert sign-up on slow connections.',
    ],
  },
  {
    version: '1.2.0',
    date: '2026-11-28',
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
