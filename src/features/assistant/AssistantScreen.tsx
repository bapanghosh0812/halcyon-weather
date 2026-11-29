import {
  ArrowUp,
  Bike,
  Camera,
  Car,
  Check,
  Copy,
  Flag,
  Mic,
  MicOff,
  Shirt,
  Square,
  Telescope,
  Trash2,
  Umbrella,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { useEffect, useRef, useState, type ComponentType, type SVGProps } from 'react';
import { AI_LIMITS } from '@shared/ai-contract.ts';
import { useAssistant } from '@/hooks/useAssistant.ts';
import { useHaptics } from '@/hooks/useDevice.ts';
import { useDictation, useSpeaker } from '@/hooks/useSpeech.ts';
import { useChat, type ChatMessage } from '@/state/chat.ts';
import { useNav } from '@/state/nav.ts';
import { usePrefs } from '@/state/prefs.ts';
import { toast } from '@/ui/toast-store.ts';
import robot from '@/assets/halcyon-ai-192.png';
import { RichText } from './RichText.tsx';
import styles from './Assistant.module.css';

const TOOLS: { label: string; prompt: string; Icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { label: 'Outfit', prompt: 'What should I wear today?', Icon: Shirt },
  { label: 'Umbrella', prompt: 'Do I need an umbrella today?', Icon: Umbrella },
  { label: 'Commute', prompt: 'Any weather hazards for my commute?', Icon: Car },
  { label: 'Workout', prompt: 'When is the best time for a run today?', Icon: Bike },
  { label: 'Photo light', prompt: 'When is the best light for photography today?', Icon: Camera },
  { label: 'Stargazing', prompt: 'Is tonight good for stargazing?', Icon: Telescope },
  { label: 'Air', prompt: 'Is the air safe for exercise today?', Icon: Wind },
];

const STARTERS = ['How does my weekend look?', 'Plan a perfect evening outdoors', 'Explain today’s weather like a meteorologist', 'Will it be colder tomorrow?'];

function Orb({ active }: { active: boolean }) {
  return <img src={robot} alt="" width={46} height={46} decoding="async" className={active ? `${styles.orb} ${styles.orbActive}` : styles.orb} />;
}

function Message({ message, speakingId, onSpeak, onFollowUp, isLast }: { message: ChatMessage; speakingId: string | null; onSpeak: (m: ChatMessage) => void; onFollowUp: (q: string) => void; isLast: boolean }) {
  const [copied, setCopied] = useState(false);
  if (message.role === 'user') {
    return (
      <li className={styles.userRow}>
        <p className={styles.user}>{message.content}</p>
      </li>
    );
  }
  const streaming = message.status === 'streaming';
  return (
    <li className={styles.assistantRow}>
      {message.content ? <RichText text={message.content} className={styles.assistant} /> : <span className={styles.typing} aria-label="Halcyon is thinking"><i /><i /><i /></span>}
      {!streaming && message.content ? (
        <div className={styles.meta}>
          <span className={styles.source}>{message.source === 'cloud' ? 'Cloud AI' : 'On-device'}</span>
          {message.placeName ? <span className={styles.metaPlace}>{message.placeName}</span> : null}
          <button type="button" className={styles.metaButton} onClick={() => onSpeak(message)} aria-label={speakingId === message.id ? 'Stop reading' : 'Read aloud'}>
            {speakingId === message.id ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
          </button>
          <button
            type="button"
            className={styles.metaButton}
            aria-label="Copy answer"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(message.content);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1400);
              } catch {
                toast('Copy isn’t available here');
              }
            }}
          >
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          </button>
        </div>
      ) : null}
      {message.note ? <p className={styles.note}>{message.note}</p> : null}
      {isLast && !streaming && message.followUps?.length ? (
        <div className={styles.followUps}>
          {message.followUps.map((q) => (
            <button key={q} type="button" className={styles.chip} onClick={() => onFollowUp(q)}>
              {q}
            </button>
          ))}
        </div>
      ) : null}
    </li>
  );
}

export function AssistantScreen() {
  const { messages, send, stop, busy, mode, cloudConfigured, hasWeather } = useAssistant();
  const ai = usePrefs((s) => s.ai);
  const clear = useChat((s) => s.clear);
  const pendingPrompt = useNav((s) => s.pendingPrompt);
  const consumePrompt = useNav((s) => s.consumePrompt);
  const openSheet = useNav((s) => s.openSheet);
  const haptic = useHaptics();
  const speaker = useSpeaker(ai.language);
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const spokenRef = useRef<string | null>(null);

  const submit = (text: string) => {
    const value = text.trim();
    if (!value || busy) return;
    haptic('select');
    setDraft('');
    void send(value);
  };

  const dictation = useDictation(ai.language, (text) => submit(text));

  // Questions queued from elsewhere in the app ("Ask Halcyon" buttons).
  useEffect(() => {
    if (!pendingPrompt || busy) return;
    const prompt = consumePrompt();
    if (prompt) void send(prompt);
  }, [pendingPrompt, busy, consumePrompt, send]);

  // Keep the newest message in view.
  const last = messages[messages.length - 1];
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages.length, last?.content]);

  // Optionally read finished answers aloud.
  useEffect(() => {
    if (!ai.speakReplies || !last || last.role !== 'assistant' || last.status !== 'done' || !last.content) return;
    if (spokenRef.current === last.id) return;
    spokenRef.current = last.id;
    if (Date.now() - last.createdAt < 60_000) speaker.speak(last.id, last.content);
  }, [ai.speakReplies, last, speaker]);

  // Grow the composer with its content (up to ~5 lines).
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(140, el.scrollHeight)}px`;
  }, [draft]);

  const onSpeak = (m: ChatMessage) => (speaker.speakingId === m.id ? speaker.stop() : speaker.speak(m.id, m.content));
  const empty = messages.length === 0;
  const remaining = AI_LIMITS.maxMessageChars - draft.length;

  return (
    <section className={styles.screen} aria-label="Halcyon AI">
      <header className={styles.header}>
        <Orb active={busy} />
        <div className={styles.heading}>
          <h1 className={styles.title}>Halcyon AI</h1>
          <p className={styles.status}>
            <span className={mode === 'cloud' ? styles.dotCloud : styles.dotDevice} aria-hidden="true" />
            {mode === 'cloud' ? 'Cloud AI with live forecast context' : cloudConfigured && !ai.cloud ? 'On-device only (cloud AI off in Settings)' : 'On-device intelligence, works offline'}
          </p>
        </div>
        <div className={styles.actions}>
          {!empty ? (
            <button
              type="button"
              className={styles.clear}
              onClick={() => {
                stop();
                speaker.stop();
                clear();
                toast('Conversation cleared');
              }}
              aria-label="Clear conversation"
            >
              <Trash2 aria-hidden="true" />
            </button>
          ) : null}
          <button
            type="button"
            className={empty ? styles.report : `${styles.report} ${styles.reportCompact}`}
            onClick={() => openSheet({ kind: 'report' })}
            aria-label="Report an issue"
          >
            <Flag aria-hidden="true" />
            <span>Report</span>
          </button>
        </div>
      </header>

      <div className={styles.tools} role="toolbar" aria-label="Quick questions">
        {TOOLS.map(({ label, prompt, Icon }) => (
          <button key={label} type="button" className={styles.tool} onClick={() => submit(prompt)} disabled={busy}>
            <Icon aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      <div ref={listRef} className={styles.thread} aria-live="polite" aria-busy={busy}>
        {empty ? (
          <div className={styles.welcome}>
            <p className={styles.welcomeTitle}>Ask anything about the sky.</p>
            <p className={styles.welcomeText}>
              {hasWeather
                ? 'I read the live forecast for your location, so answers are specific to you: what to wear, when it will rain, the best hour for a run.'
                : 'Choose a location first, then ask me what to wear, when it will rain or the best hour for a run.'}
            </p>
            <div className={styles.starters}>
              {STARTERS.map((q) => (
                <button key={q} type="button" className={styles.starter} onClick={() => submit(q)}>
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ol className={styles.messages}>
            {messages.map((m, i) => (
              <Message key={m.id} message={m} speakingId={speaker.speakingId} onSpeak={onSpeak} onFollowUp={submit} isLast={i === messages.length - 1} />
            ))}
          </ol>
        )}
      </div>

      <form
        className={styles.composer}
        onSubmit={(event) => {
          event.preventDefault();
          submit(draft);
        }}
      >
        <label htmlFor="halcyon-ask" className="visually-hidden">
          Ask Halcyon
        </label>
        <textarea
          id="halcyon-ask"
          ref={inputRef}
          className={styles.input}
          rows={1}
          value={dictation.listening ? dictation.interim || draft : draft}
          maxLength={AI_LIMITS.maxMessageChars}
          placeholder={dictation.listening ? 'Listening…' : 'Ask about rain, outfits, plans…'}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              submit(draft);
            }
          }}
          enterKeyHint="send"
          autoComplete="off"
        />
        {remaining < 120 ? <span className={styles.counter}>{remaining}</span> : null}
        {dictation.supported ? (
          <button
            type="button"
            className={dictation.listening ? `${styles.mic} ${styles.micOn}` : styles.mic}
            onClick={() => (dictation.listening ? dictation.stop() : dictation.start())}
            aria-label={dictation.listening ? 'Stop voice input' : 'Ask with your voice'}
            aria-pressed={dictation.listening}
            disabled={busy}
          >
            {dictation.listening ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
          </button>
        ) : null}
        {busy ? (
          <button type="button" className={styles.send} onClick={stop} aria-label="Stop answering">
            <Square aria-hidden="true" />
          </button>
        ) : (
          <button type="submit" className={styles.send} disabled={!draft.trim()} aria-label="Send question">
            <ArrowUp aria-hidden="true" />
          </button>
        )}
      </form>
      {dictation.error ? (
        <p className={styles.micError} role="alert">
          {dictation.error}
        </p>
      ) : null}
    </section>
  );
}
