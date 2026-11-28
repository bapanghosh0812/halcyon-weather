export interface FaqEntry {
  q: string;
  a: string;
}

export const FAQ: FaqEntry[] = [
  {
    q: 'Where does the forecast come from?',
    a: 'Halcyon uses Open-Meteo, which blends high-resolution national weather models (from services such as ECMWF, NOAA, DWD and others) into a single hyper-local forecast. Air quality comes from the CAMS atmospheric model.',
  },
  {
    q: 'How does Halcyon AI work?',
    a: 'Common questions are answered instantly on your device by Halcyon’s insight engine, even offline. When cloud AI is enabled, open-ended questions go to a secure server function that adds the current forecast as context. Your question never leaves the device when cloud AI is off.',
  },
  {
    q: 'Is my location private?',
    a: 'Your location is only used to fetch the forecast. Coordinates are rounded to about 100 metres before they are sent, nothing is stored on a server, and your places and settings live only in this browser.',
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
    q: 'How do I clear my data?',
    a: 'Settings → Privacy & data lets you clear the conversation, remove saved places or reset Halcyon completely.',
  },
];

export const TIPS: { id: string; text: string }[] = [
  { id: 'ask-sparkle', text: 'Tap the sparkle on any card to ask Halcyon about it.' },
  { id: 'explain', text: 'Tap the question mark on a card for a plain-language explanation.' },
  { id: 'pull', text: 'Pull down on Today to refresh the forecast.' },
  { id: 'day-detail', text: 'Open Outlook and tap a day to see it hour by hour.' },
  { id: 'offline', text: 'Halcyon AI answers common questions offline, right on your device.' },
];
