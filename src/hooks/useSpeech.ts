import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from '@/i18n/active.ts';

/* Minimal typings for the (still prefixed) Web Speech recognition API. */
interface RecognitionResultEvent extends Event {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}
interface Recognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: ((event: Event & { error?: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** The voice for each language: the variant most people who read it speak. */
const SPEECH_LANG: Record<string, string> = {
  en: 'en-GB',
  hinglish: 'en-IN',
  hi: 'hi-IN',
  bn: 'bn-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  mr: 'mr-IN',
  gu: 'gu-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
  pa: 'pa-IN',
  or: 'or-IN',
  es: 'es-ES',
  pt: 'pt-BR',
  fr: 'fr-FR',
  de: 'de-DE',
  it: 'it-IT',
  nl: 'nl-NL',
  pl: 'pl-PL',
  ru: 'ru-RU',
  uk: 'uk-UA',
  tr: 'tr-TR',
  ar: 'ar-SA',
  fa: 'fa-IR',
  ur: 'ur-PK',
  id: 'id-ID',
  vi: 'vi-VN',
  th: 'th-TH',
  zh: 'zh-CN',
  ja: 'ja-JP',
  ko: 'ko-KR',
};

export function speechLang(language: string): string {
  // English readers keep their own accent (en-IN, en-US…) when the device says so.
  if (language === 'en' && typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('en-')) return navigator.language;
  return SPEECH_LANG[language] ?? 'en-GB';
}

/** Voice input: dictate a question. */
export function useDictation(language: string, onFinal: (text: string) => void) {
  const Ctor = recognitionCtor();
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<Recognition | null>(null);
  const finalRef = useRef(onFinal);
  useEffect(() => {
    finalRef.current = onFinal;
  });

  const stop = useCallback(() => {
    ref.current?.stop();
  }, []);

  const start = useCallback(() => {
    if (!Ctor) return;
    setError(null);
    setInterim('');
    const recognition = new Ctor();
    recognition.lang = speechLang(language);
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      let text = '';
      let final = false;
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result) continue;
        text += result[0]?.transcript ?? '';
        if (result.isFinal) final = true;
      }
      setInterim(text);
      if (final && text.trim()) finalRef.current(text.trim());
    };
    recognition.onerror = (event) => {
      setError(event.error === 'not-allowed' ? t().assistant.micBlocked : t().assistant.voiceStopped);
    };
    recognition.onend = () => {
      setListening(false);
      setInterim('');
    };
    ref.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }, [Ctor, language]);

  useEffect(() => () => ref.current?.abort(), []);

  return { supported: Ctor !== null, listening, interim, error, start, stop };
}

/** Voice output: read an answer aloud with the best matching system voice. */
export function useSpeaker(language: string) {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const stop = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    setSpeakingId(null);
  }, [supported]);

  const speak = useCallback(
    (id: string, text: string) => {
      if (!supported) return;
      window.speechSynthesis.cancel();
      const clean = text.replace(/\*\*/g, '').replace(/^- /gm, '').slice(0, 1500);
      const utterance = new SpeechSynthesisUtterance(clean);
      const lang = speechLang(language);
      utterance.lang = lang;
      utterance.rate = 1;
      utterance.pitch = 1;
      const voices = window.speechSynthesis.getVoices();
      const voice = voices.find((v) => v.lang === lang && /natural|premium|enhanced|google/i.test(v.name)) ?? voices.find((v) => v.lang === lang) ?? voices.find((v) => v.lang.startsWith(lang.slice(0, 2)));
      if (voice) utterance.voice = voice;
      utterance.onend = () => setSpeakingId((current) => (current === id ? null : current));
      utterance.onerror = () => setSpeakingId(null);
      setSpeakingId(id);
      window.speechSynthesis.speak(utterance);
    },
    [language, supported],
  );

  useEffect(() => () => {
    if (supported) window.speechSynthesis.cancel();
  }, [supported]);

  return { supported, speakingId, speak, stop };
}
