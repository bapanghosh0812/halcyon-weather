import type { Lang } from '@shared/langs.ts';

/**
 * "Use Halcyon in <language>", written in that language. Shown once to people
 * whose phone speaks a language the app has, before its dictionary is loaded,
 * so these few words ship with the app.
 */
export const LANGUAGE_OFFER: Record<Lang, string> = {
  en: 'Use Halcyon in English',
  hi: 'Halcyon हिन्दी में देखें',
  bn: 'Halcyon বাংলায় দেখুন',
  ta: 'Halcyon-ஐ தமிழில் பயன்படுத்துங்கள்',
  te: 'Halcyon‌ను తెలుగులో చూడండి',
  mr: 'Halcyon मराठीत पाहा',
  gu: 'Halcyon ગુજરાતીમાં જુઓ',
  kn: 'Halcyon ಅನ್ನು ಕನ್ನಡದಲ್ಲಿ ನೋಡಿ',
  ml: 'Halcyon മലയാളത്തിൽ കാണുക',
  pa: 'Halcyon ਪੰਜਾਬੀ ਵਿੱਚ ਵੇਖੋ',
  or: 'Halcyon ଓଡ଼ିଆରେ ଦେଖନ୍ତୁ',
  es: 'Usar Halcyon en español',
  pt: 'Usar o Halcyon em português',
  fr: 'Utiliser Halcyon en français',
  de: 'Halcyon auf Deutsch nutzen',
  it: 'Usa Halcyon in italiano',
  nl: 'Halcyon in het Nederlands gebruiken',
  pl: 'Używaj Halcyon po polsku',
  ru: 'Открыть Halcyon на русском',
  uk: 'Відкрити Halcyon українською',
  tr: 'Halcyon’u Türkçe kullan',
  ar: 'استخدم Halcyon بالعربية',
  fa: 'Halcyon را به فارسی ببینید',
  ur: 'Halcyon اردو میں دیکھیں',
  id: 'Gunakan Halcyon dalam Bahasa Indonesia',
  vi: 'Dùng Halcyon bằng tiếng Việt',
  th: 'ใช้ Halcyon เป็นภาษาไทย',
  zh: '使用简体中文版 Halcyon',
  ja: 'Halcyon を日本語で使う',
  ko: 'Halcyon을 한국어로 사용',
};
