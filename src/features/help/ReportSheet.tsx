import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Send } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { EMAIL_PATTERN, REPORT_MESSAGE, REPORT_TOPICS, type ReportContext, type ReportTopic } from '@shared/report-contract.ts';
import { STATUS_QUERY } from '@/core/lib/serverStatus.ts';
import { deviceSummary, fetchReportStatus, ReportError, sendReport } from '@/core/report.ts';
import { isStandalone, useHaptics, useOnline } from '@/hooks/useDevice.ts';
import { selectActivePlace, usePlaces } from '@/state/places.ts';
import { Button } from '@/ui/Button.tsx';
import { Switch } from '@/ui/Controls.tsx';
import { Sheet } from '@/ui/Sheet.tsx';
import styles from './ReportSheet.module.css';
import { fill, shortList } from '@/i18n/active.ts';
import { useLang, useT } from '@/i18n/react.ts';

interface Sent {
  ticket: string;
  email: string;
  confirmationSent: boolean;
}

/** "Report an issue": a short form whose reports reach the Halcyon team by email. */
export function ReportSheet({ onClose }: { onClose: () => void }) {
  const status = useQuery({ queryKey: ['report-status'], queryFn: ({ signal }) => fetchReportStatus(signal), ...STATUS_QUERY });
  const place = usePlaces(selectActivePlace);
  const online = useOnline();
  const haptic = useHaptics();
  const ids = { message: useId(), email: useId(), name: useId(), honeypot: useId() };

  const [topic, setTopic] = useState<ReportTopic | null>(null);
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [attach, setAttach] = useState(true);
  const [website, setWebsite] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const openedAt = useRef(0);
  const [device] = useState(deviceSummary);
  const w = useT().report;
  const lang = useLang();

  useEffect(() => {
    openedAt.current = Date.now();
  }, []);

  const trimmed = message.trim();
  const emailOk = EMAIL_PATTERN.test(email.trim());
  const ready = topic !== null && trimmed.length >= REPORT_MESSAGE.min && emailOk && status.data === true && online && !sending;
  const placeLabel = place ? [place.name, place.region].filter(Boolean).join(', ') : undefined;
  const context: ReportContext = {
    version: __APP_VERSION__,
    screen: 'Halcyon AI',
    ...(placeLabel ? { place: placeLabel.slice(0, 120) } : {}),
    ...(device ? { device } : {}),
    // The app's language first, then the device's, so the team can reply in it.
    language: `${lang}${typeof navigator !== 'undefined' ? ` / ${navigator.language}` : ''}`.slice(0, 20),
    online,
    installed: isStandalone(),
  };

  const submit = async () => {
    if (!ready || topic === null) return;
    setSending(true);
    setError(null);
    try {
      const result = await sendReport({
        topic,
        message: trimmed,
        email: email.trim(),
        ...(name.trim() ? { name: name.trim() } : {}),
        ...(attach ? { context } : {}),
        ...(website ? { website } : {}),
        elapsedMs: Math.max(0, Date.now() - openedAt.current),
      });
      haptic('success');
      setSent({ ticket: result.ticket, email: email.trim(), confirmationSent: result.confirmationSent });
    } catch (e) {
      haptic('warning');
      setError(e instanceof ReportError ? e.message : w.failed);
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <Sheet onClose={onClose} title={w.sentTitle} footer={<Button variant="primary" block onClick={onClose}>{w.done}</Button>}>
        <div className={styles.done} role="status">
          <CheckCircle2 aria-hidden="true" className={styles.doneIcon} />
          <p className={styles.doneTitle}>{w.thanks}</p>
          <p className={styles.reference}>
            {w.reference} <strong>{sent.ticket}</strong>
          </p>
          <p className={styles.muted}>{fill(sent.confirmationSent ? w.confirmation : w.noConfirmation, { email: sent.email })}</p>
        </div>
      </Sheet>
    );
  }

  const unavailable = status.data === false;
  const unreachable = status.data === undefined && status.isError;

  return (
    <Sheet
      onClose={onClose}
      title={w.title}
      subtitle={w.subtitle}
      footer={
        <Button variant="primary" block icon={<Send />} onClick={() => void submit()} disabled={!ready}>
          {sending ? w.sending : w.send}
        </Button>
      }
    >
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <fieldset className={styles.fieldset}>
          <legend className={styles.label}>{w.about}</legend>
          <div className={styles.topics} role="radiogroup" aria-label={w.topic}>
            {REPORT_TOPICS.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={topic === t}
                className={topic === t ? `${styles.topic} ${styles.topicOn}` : styles.topic}
                onClick={() => {
                  haptic('select');
                  setTopic(t);
                }}
              >
                {w.topics[t]}
              </button>
            ))}
          </div>
        </fieldset>

        <label className={styles.label} htmlFor={ids.message}>
          {w.happened}
        </label>
        <textarea
          id={ids.message}
          className={styles.textarea}
          value={message}
          onChange={(event) => setMessage(event.target.value.slice(0, REPORT_MESSAGE.max))}
          placeholder={w.placeholder}
          rows={5}
          maxLength={REPORT_MESSAGE.max}
          required
        />
        <p className={styles.counter} aria-live="polite">
          {trimmed.length < REPORT_MESSAGE.min ? fill(w.atLeast, { n: REPORT_MESSAGE.min }) : fill(w.left, { n: REPORT_MESSAGE.max - message.length })}
        </p>

        <div className={styles.row}>
          <div>
            <label className={styles.label} htmlFor={ids.email}>
              {w.email}
            </label>
            <input
              id={ids.email}
              className={styles.input}
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value.slice(0, 120))}
              placeholder="you@example.com"
              required
              aria-invalid={email.length > 0 && !emailOk}
            />
          </div>
          <div>
            <label className={styles.label} htmlFor={ids.name}>
              {w.name} <span className={styles.optional}>{w.optional}</span>
            </label>
            <input id={ids.name} className={styles.input} type="text" autoComplete="name" value={name} onChange={(event) => setName(event.target.value.slice(0, 80))} />
          </div>
        </div>

        <Switch
          label={w.attach}
          description={fill(w.attachHint, { details: shortList([fill(w.versionDetail, { version: __APP_VERSION__ }), ...(placeLabel ? [placeLabel] : []), ...(device ? [device] : [])]) })}
          checked={attach}
          onChange={setAttach}
        />

        {/* Hidden from people; bots tend to fill it in. */}
        <div className={styles.honeypot} aria-hidden="true">
          <label htmlFor={ids.honeypot}>Website</label>
          <input id={ids.honeypot} type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} />
        </div>

        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        {!online ? <p className={styles.error}>{w.offline}</p> : null}
        {unavailable ? <p className={styles.error}>{w.unavailable}</p> : null}
        {online && unreachable ? <p className={styles.error}>{w.unreachable}</p> : null}
        <p className={styles.fine}>{w.fine}</p>
      </form>
    </Sheet>
  );
}
