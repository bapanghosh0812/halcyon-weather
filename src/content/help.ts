export interface FaqEntry {
  q: string;
  a: string;
}

export const FAQ: FaqEntry[] = [
  {
    q: 'Where does the forecast come from?',
    a: 'Halcyon uses Open-Meteo, which blends high-resolution national weather models (from services such as ECMWF, NOAA, DWD and others) into a single hyper-local forecast. “Now” is corrected with the nearest airport weather station. Air quality comes from the nearest official CPCB monitor in India, other measured stations through the World Air Quality Index project, or the CAMS atmospheric model where no station is close.',
  },
  {
    q: 'How does Halcyon AI work?',
    a: 'Common questions are answered instantly on your device by Halcyon’s insight engine, even offline. When cloud AI is enabled, open-ended questions go to a secure server function that adds the current forecast as context. Your question never leaves the device when cloud AI is off.',
  },
  {
    q: 'Is my location private?',
    a: 'Your location is only used to fetch the forecast. Coordinates are rounded to about 100 metres before they are sent, and your places and settings live only in this browser. Only if you turn on alerts does Halcyon’s server keep your alert place (rounded to about 1 km) and your alert choices, and it deletes them when you turn alerts off.',
  },
  {
    q: 'Why do advisories differ from my national weather service?',
    a: 'Halcyon’s advisories are calculated from forecast data to help you plan. They are not official warnings. Always follow your national meteorological service and local authorities during severe weather.',
  },
  {
    q: 'How do I install Halcyon on my phone?',
    a: 'On Android, open the menu in Chrome and choose “Install app” or “Add to Home screen”. On iPhone, tap Share in Safari, then “Add to Home Screen”. Halcyon then opens full-screen like a native app.',
  },
  {
    q: 'Does it work without internet?',
    a: 'Yes. The app and your most recent forecast are saved on the device, so Halcyon opens offline and the on-device assistant keeps answering. Fresh data loads as soon as you reconnect.',
  },
  {
    q: 'How do I change units or the assistant’s language?',
    a: 'Open Settings. Units covers temperature, wind, rain, pressure, distance and the clock. Under Assistant you can choose the reply language, tone and whether answers are read aloud.',
  },
  {
    q: 'How do alerts work, and will they disturb me?',
    a: 'Halcyon asks for notification permission when it opens, and reminds you at most once an hour until alerts are on. Allow it and every alert is on (Settings → Alerts lets you choose, or switch them off for good). You get at most two briefs a day (7 AM and 6 PM), and rain, storm or poor-air alerts only when something is about to happen, never more than four a day. Between 10 PM and 7 AM only storms can come through. On iPhone, add Halcyon to your Home Screen first.',
  },
  {
    q: 'How do updates work?',
    a: 'Halcyon updates itself. New versions download in the background and install the moment you open the app, or when you leave it if you were busy. Settings → App updates shows your version and lets you check at any time.',
  },
  {
    q: 'How do I report a problem or suggest an idea?',
    a: 'Open Ask and tap Report at the top right (it is also in this help centre). Choose a topic, say what happened and add your email. The Halcyon team receives it straight away, and you get a confirmation email with a reference number. Your email is used only to reply about that report.',
  },
  {
    q: 'How do I clear my data?',
    a: 'Settings → Privacy & data lets you clear the conversation, remove saved places or reset Halcyon completely.',
  },
];

export const TIPS: { id: string; text: string }[] = [
  { id: 'ask-sparkle', text: 'Tap the sparkle on any card to ask Halcyon about it.' },
  { id: 'explain', text: 'Tap the question mark on a card for a plain-language explanation.' },
  { id: 'pull', text: 'Pull down on any tab to refresh. Halcyon also updates itself every 10 minutes.' },
  { id: 'day-detail', text: 'Open Outlook and tap a day to see it hour by hour.' },
  { id: 'offline', text: 'Halcyon AI answers common questions offline, right on your device.' },
  { id: 'install', text: 'Install Halcyon and your weather is one tap away on the home screen, no searching.' },
];
