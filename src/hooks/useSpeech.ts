import { useCallback, useEffect, useRef, useState } from 'react';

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

const SPEECH_LANG: Record<string, string> = {
  en: 'en-GB',
  hi: 'hi-IN',
  hinglish: 'en-IN',
  bn: 'bn-IN',
  es: 'es-ES',
  fr: 'fr-FR',
  de: 'de-DE',
  ar: 'ar-SA',
  ja: 'ja-JP',
};

export function speechLang(language: string): string {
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
      setError(event.error === 'not-allowed' ? 'Microphone access is blocked for this site.' : 'Voice input stopped. Try again.');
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
