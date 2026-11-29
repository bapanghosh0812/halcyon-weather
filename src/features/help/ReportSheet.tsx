import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Send } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { EMAIL_PATTERN, REPORT_MESSAGE, REPORT_TOPIC_LABELS, REPORT_TOPICS, type ReportContext, type ReportTopic } from '@shared/report-contract.ts';
import { STATUS_QUERY } from '@/core/lib/serverStatus.ts';
import { deviceSummary, fetchReportStatus, ReportError, sendReport } from '@/core/report.ts';
import { isStandalone, useHaptics, useOnline } from '@/hooks/useDevice.ts';
import { selectActivePlace, usePlaces } from '@/state/places.ts';
import { Button } from '@/ui/Button.tsx';
import { Switch } from '@/ui/Controls.tsx';
import { Sheet } from '@/ui/Sheet.tsx';
import styles from './ReportSheet.module.css';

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
    language: (typeof navigator !== 'undefined' ? navigator.language : '').slice(0, 20),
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
      setError(e instanceof ReportError ? e.message : 'Your report could not be sent right now. Please try again in a minute.');
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <Sheet onClose={onClose} title="Report sent" footer={<Button variant="primary" block onClick={onClose}>Done</Button>}>
        <div className={styles.done} role="status">
          <CheckCircle2 aria-hidden="true" className={styles.doneIcon} />
          <p className={styles.doneTitle}>Thank you, it’s with our team</p>
          <p className={styles.reference}>
            Reference <strong>{sent.ticket}</strong>
          </p>
          <p className={styles.muted}>
            {sent.confirmationSent
              ? `A confirmation is on its way to ${sent.email}. If we need more detail, we’ll reply there.`
              : `Your report reached us, but the confirmation email to ${sent.email} could not be sent. Please check the address; we’ll still read your report.`}
          </p>
        </div>
      </Sheet>
    );
  }

  const unavailable = status.data === false;
  const unreachable = status.data === undefined && status.isError;

  return (
    <Sheet
      onClose={onClose}
      title="Report an issue"
      subtitle="Tell us what went wrong or what could be better. We reply by email."
      footer={
        <Button variant="primary" block icon={<Send />} onClick={() => void submit()} disabled={!ready}>
          {sending ? 'Sending…' : 'Send report'}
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
          <legend className={styles.label}>What is it about?</legend>
          <div className={styles.topics} role="radiogroup" aria-label="Topic">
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
                {REPORT_TOPIC_LABELS[t]}
              </button>
            ))}
          </div>
        </fieldset>

        <label className={styles.label} htmlFor={ids.message}>
          What happened?
        </label>
        <textarea
          id={ids.message}
          className={styles.textarea}
          value={message}
          onChange={(event) => setMessage(event.target.value.slice(0, REPORT_MESSAGE.max))}
          placeholder="What did you see, and what did you expect instead?"
          rows={5}
          maxLength={REPORT_MESSAGE.max}
          required
        />
        <p className={styles.counter} aria-live="polite">
          {trimmed.length < REPORT_MESSAGE.min ? `At least ${REPORT_MESSAGE.min} characters` : `${REPORT_MESSAGE.max - message.length} characters left`}
        </p>

        <div className={styles.row}>
          <div>
            <label className={styles.label} htmlFor={ids.email}>
              Your email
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
              Name <span className={styles.optional}>(optional)</span>
            </label>
            <input id={ids.name} className={styles.input} type="text" autoComplete="name" value={name} onChange={(event) => setName(event.target.value.slice(0, 80))} />
          </div>
        </div>

        <Switch
          label="Attach app details"
          description={`Helps us fix it faster: version ${__APP_VERSION__}${placeLabel ? `, ${placeLabel}` : ''}${device ? `, ${device}` : ''}.`}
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
        {!online ? <p className={styles.error}>You’re offline. Connect to the internet to send a report.</p> : null}
        {unavailable ? <p className={styles.error}>Reporting isn’t available right now. Please try again later.</p> : null}
        {online && unreachable ? <p className={styles.error}>Can’t reach Halcyon’s server right now. It keeps trying, so you can finish writing.</p> : null}
        <p className={styles.fine}>We use your email only to reply about this report.</p>
      </form>
    </Sheet>
  );
}
