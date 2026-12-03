import { ChevronDown, Download, Share, Sparkles, SquarePlus } from 'lucide-react';
import { useState } from 'react';
import { useWeather } from '@/app/WeatherProvider.tsx';
import type { Analysis } from '@/core/insights/analyze.ts';
import { beaufort, compassName, dewPointComfort, feelsLikeReason, pressureMeaning, uvLevel, visibilityLevel } from '@/core/insights/comfort.ts';
import { sum } from '@/core/weather/derive.ts';
import { formatDuration } from '@/core/weather/time.ts';
import { CHANGELOG } from '@/content/changelog.ts';
import { FAQ } from '@/content/help.ts';
import { GLOSSARY } from '@/content/glossary.ts';
import { useInstall } from '@/hooks/useDevice.ts';
import { useNav, type MetricKey } from '@/state/nav.ts';
import { usePrefs } from '@/state/prefs.ts';
import { Button } from '@/ui/Button.tsx';
import { Sheet } from '@/ui/Sheet.tsx';
import { toast } from '@/ui/toast-store.ts';
import styles from './Sheets.module.css';

interface SheetProps {
  onClose: () => void;
}

function readingFor(metric: MetricKey, a: Analysis): string[] {
  const c = a.forecast.current;
  switch (metric) {
    case 'feels':
      return [`Feels like ${a.fmt.temp(c.feelsLike)}; the thermometer reads ${a.fmt.temp(c.temperature)}.`, feelsLikeReason(c.temperature, c.feelsLike, c.humidity, c.windSpeed)];
    case 'uv': {
      const level = uvLevel(c.uvIndex);
      return [`UV ${Math.round(c.uvIndex)} right now (${level.label.toLowerCase()}). ${level.advice}`, a.uv ? `Protection matters from ${a.fmt.hour(a.uv.start)} to ${a.fmt.hour(a.uv.end)}, peaking at ${Math.round(a.uv.peak)}.` : 'UV stays low through the day.'];
    }
    case 'wind':
      return [`${a.fmt.wind(c.windSpeed)} from the ${compassName(c.windDirection)}, gusting ${a.fmt.wind(c.windGusts)}.`, `On the Beaufort scale that is force ${beaufort(c.windSpeed).force}: ${beaufort(c.windSpeed).label.toLowerCase()}.`];
    case 'humidity': {
      const comfort = dewPointComfort(c.dewPoint);
      return [`Humidity ${Math.round(c.humidity)}% with a dew point of ${a.fmt.temp(c.dewPoint)}: ${comfort.label.toLowerCase()}.`, comfort.advice];
    }
    case 'pressure':
      return [`${a.fmt.pressure(c.pressure)}, ${a.pressure.trend}.`, pressureMeaning(c.pressure, a.pressure.trend)];
    case 'visibility': {
      const level = visibilityLevel(c.visibility);
      return [`${a.fmt.distance(c.visibility)}: ${level.label.toLowerCase()}.`, level.advice];
    }
    case 'precipitation': {
      const total = sum(a.hours.map((h) => h.precipitation));
      const peak = a.hours.reduce((x, y) => (y.precipProbability > x.precipProbability ? y : x), a.hours[0]!);
      return [`${a.fmt.precip(total)} expected over the next 24 hours.`, peak.precipProbability >= 20 ? `The best chance is ${Math.round(peak.precipProbability)}% around ${a.fmt.hour(peak.time)}.` : 'Rain chances stay low.'];
    }
    case 'sun':
      return [
        `Sunrise ${a.fmt.time(a.today.sunrise)}, sunset ${a.fmt.time(a.today.sunset)}: ${formatDuration(a.today.daylight)} of daylight.`,
        a.sun.goldenEveningStart ? `Evening golden hour starts at ${a.fmt.time(a.sun.goldenEveningStart)}${a.sun.dusk ? `; blue hour ends around ${a.fmt.time(a.sun.dusk)}` : ''}.` : 'No golden hour at this latitude today.',
      ];
    case 'moon':
      return [`${a.moon.name}, ${Math.round(a.moon.illumination * 100)}% illuminated.`, `Next full moon: ${a.clock.date(a.nextFullMoon)}.`];
    case 'air':
      return a.aqi
        ? [
            `${a.aqi.scaleName} ${a.aqi.value}: ${a.aqi.label.toLowerCase()}${a.aqi.basis === '24h' ? ' (24-hour average)' : ''}.`,
            ...(a.aqi.now ? [`Latest hour: ${a.aqi.now.value}, ${a.aqi.now.label.toLowerCase()}.`] : []),
            a.aqi.advice,
            a.aqi.source === 'official' && a.aqi.station
              ? `Official CPCB monitor at ${a.aqi.station.name}, ${a.aqi.station.distanceKm} km away.`
              : a.aqi.source === 'station' && a.aqi.station
                ? `Measured at ${a.aqi.station.name}, ${a.aqi.station.distanceKm} km away.`
                : 'Estimated from the CAMS air-quality model; no monitoring station reported nearby.',
          ]
        : ['No air quality reading is available for this location right now.'];
    case 'outfit':
      return [a.outfit.headline, a.outfit.items.map((i) => i.label).join(', ')];
    case 'activities':
      return [...a.activities]
        .sort((x, y) => y.score - x.score)
        .slice(0, 3)
        .map((r) => `${r.name}: ${r.verdict.toLowerCase()}. ${r.reason}`);
    case 'alerts':
      return a.alerts.length ? a.alerts.map((alert) => `${alert.title}. ${alert.detail}`) : ['No advisories for the next 24 hours.'];
  }
}

export function MetricSheet({ metric, onClose }: SheetProps & { metric: MetricKey }) {
  const { analysis } = useWeather();
  const ask = useNav((s) => s.ask);
  const entry = GLOSSARY[metric];
  const reading = analysis ? readingFor(metric, analysis) : [];

  return (
    <Sheet
      onClose={onClose}
      title={entry.title}
      footer={
        <Button variant="primary" block icon={<Sparkles />} onClick={() => ask(entry.ask)}>
          Ask Halcyon: {entry.ask}
        </Button>
      }
    >
      {reading.length ? (
        <div className={styles.now}>
          <p className={styles.nowLabel}>{analysis ? `Right now in ${analysis.place.name}` : 'Right now'}</p>
          {reading.map((line) => (
            <p key={line} className={styles.nowLine}>
              {line}
            </p>
          ))}
        </div>
      ) : null}
      <p className={styles.lead}>{entry.summary}</p>
      <h3 className={styles.h3}>How to read it</h3>
      <ul className={styles.bullets}>
        {entry.read.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <h3 className={styles.h3}>Why it matters</h3>
      <p className={styles.body}>{entry.why}</p>
      {entry.faq ? (
        <>
          <h3 className={styles.h3}>Common questions</h3>
          <Accordion items={entry.faq} />
        </>
      ) : null}
    </Sheet>
  );
}

function Accordion({ items }: { items: { q: string; a: string }[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  return (
    <ul className={styles.accordion}>
      {items.map((item, i) => {
        const expanded = openIndex === i;
        return (
          <li key={item.q}>
            <button type="button" className={styles.question} aria-expanded={expanded} onClick={() => setOpenIndex(expanded ? null : i)}>
              <span>{item.q}</span>
              <ChevronDown aria-hidden="true" className={expanded ? `${styles.chev} ${styles.chevOpen}` : styles.chev} />
            </button>
            {expanded ? <p className={styles.answer}>{item.a}</p> : null}
          </li>
        );
      })}
    </ul>
  );
}

export function HelpSheet({ onClose }: SheetProps) {
  const openSheet = useNav((s) => s.openSheet);
  const ask = useNav((s) => s.ask);
  return (
    <Sheet onClose={onClose} title="Help centre" subtitle="Quick answers about Halcyon">
      <Accordion items={FAQ} />
      <div className={styles.helpActions}>
        <Button block icon={<Sparkles />} onClick={() => ask('What can you help me with?')}>
          Ask Halcyon for help
        </Button>
        <Button variant="quiet" block onClick={() => openSheet({ kind: 'glossary' })}>
          Open the weather glossary
        </Button>
        <Button variant="quiet" block onClick={() => openSheet({ kind: 'report' })}>
          Report an issue
        </Button>
      </div>
    </Sheet>
  );
}

export function GlossarySheet({ onClose }: SheetProps) {
  const items = Object.values(GLOSSARY).map((g) => ({ q: g.title, a: `${g.summary} ${g.why}` }));
  return (
    <Sheet onClose={onClose} title="Weather glossary" subtitle="Every reading in Halcyon, in plain language">
      <Accordion items={items} />
    </Sheet>
  );
}

export function PrivacySheet({ onClose }: SheetProps) {
  const cloud = usePrefs((s) => s.ai.cloud);
  return (
    <Sheet onClose={onClose} title="Privacy & security" subtitle="Built to know as little about you as possible">
      <ul className={styles.facts}>
        <li>
          <strong>No account, no tracking.</strong> Halcyon has no sign-in, no cookies and no advertising or tracking identifiers.
        </li>
        <li>
          <strong>Your data stays on this device.</strong> Places, settings and conversations are stored in this browser only, and you can erase them at any time.
        </li>
        <li>
          <strong>Location is rounded.</strong> Coordinates are reduced to roughly 100 m before they are sent to the weather service. Place searches go to Open-Meteo or OpenStreetMap only with the text you type.
        </li>
        <li>
          <strong>Alerts are opt-in.</strong> Only when you turn them on does Halcyon’s server keep your browser’s push address, your alert place rounded to about 1 km and your alert choices. Turning alerts off deletes them.
        </li>
        <li>
          <strong>Reports go by email.</strong> When you report an issue, your message, your email and, if you leave them attached, the app details are emailed to the Halcyon team. They are not stored on Halcyon’s server.
        </li>
        <li>
          <strong>Anonymous counts.</strong> Once a day Halcyon counts that it was opened, with coarse facts such as the type of device and the country, through a one-way hash that is forgotten the next day. Crash reports are cleaned of anything personal. Switch both off in Settings, under Privacy &amp; data.
        </li>
        <li>
          <strong>AI keys never reach the browser.</strong> Cloud AI runs through a server function that holds the provider key, validates every request, limits its size and rate-limits each visitor.
        </li>
        <li>
          <strong>Cloud AI is {cloud ? 'on' : 'off'}.</strong> When it is on, your question and a compact forecast summary (no exact coordinates) are sent to the AI provider to compose the answer. Turn it off in Settings to keep every question on the device.
        </li>
        <li>
          <strong>Hardened delivery.</strong> A strict Content Security Policy, HTTPS-only transport and anti-framing headers protect the app from script injection and clickjacking.
        </li>
      </ul>
    </Sheet>
  );
}

export function InstallSheet({ onClose }: SheetProps) {
  const install = useInstall();
  const dismiss = usePrefs((s) => s.dismissInstall);
  const later = () => {
    dismiss();
    onClose();
  };
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      toast('Link copied. Paste it into Chrome or Safari.', 'success');
    } catch {
      toast('Copy isn’t available here');
    }
  };

  return (
    <Sheet onClose={later} title="Get the Halcyon app" subtitle="Free, no sign-up, and your weather is one tap away">
      <div className={styles.installHead}>
        <img src="/pwa-192x192.png" alt="" width={64} height={64} className={styles.installIcon} />
        <ul className={styles.installPerks}>
          <li>Opens from your home screen: no searching every day</li>
          <li>Rain, storm and air-quality alerts on your phone</li>
          <li>Works offline, updates itself, under 1.5 MB</li>
        </ul>
      </div>
      {install.installed ? (
        <p className={styles.body}>Halcyon is already installed on this device.</p>
      ) : install.inApp ? (
        <div className={styles.installCta}>
          <p className={styles.body}>
            This in-app browser can’t install apps. Tap the <strong>⋮</strong> or <strong>•••</strong> menu and choose <strong>Open in Chrome</strong> (or <strong>Open in Safari</strong>), then install from there.
          </p>
          <Button block icon={<Share />} onClick={() => void copyLink()}>
            Copy link instead
          </Button>
        </div>
      ) : install.canPrompt ? (
        <div className={styles.installCta}>
          <Button
            variant="primary"
            block
            icon={<Download />}
            onClick={async () => {
              const outcome = await install.install();
              if (outcome === 'accepted') {
                toast('Halcyon installed', 'success');
                onClose();
              }
            }}
          >
            Install app
          </Button>
        </div>
      ) : install.ios ? (
        <ol className={styles.steps}>
          <li>
            <Share aria-hidden="true" /> Tap the <strong>Share</strong> button in Safari’s toolbar.
          </li>
          <li>
            <SquarePlus aria-hidden="true" /> Choose <strong>Add to Home Screen</strong>.
          </li>
          <li>
            <Download aria-hidden="true" /> Tap <strong>Add</strong>. Halcyon appears with your other apps.
          </li>
        </ol>
      ) : (
        <ol className={styles.steps}>
          <li>
            <SquarePlus aria-hidden="true" /> Open the browser menu ({install.android ? '⋮ at the top right in Chrome' : 'the install icon in the address bar, or ⋮'}).
          </li>
          <li>
            <Download aria-hidden="true" /> Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.
          </li>
          <li>
            <Sparkles aria-hidden="true" /> Open Halcyon from your home screen or app list.
          </li>
        </ol>
      )}
      {!install.installed ? (
        <div className={styles.installLater}>
          <Button variant="quiet" block onClick={later}>
            Continue in the browser
          </Button>
        </div>
      ) : null}
    </Sheet>
  );
}

export function WhatsNewSheet({ onClose }: SheetProps) {
  return (
    <Sheet onClose={onClose} title="What’s new" subtitle={`Halcyon ${__APP_VERSION__}`}>
      {CHANGELOG.map((release) => (
        <section key={release.version} className={styles.release}>
          <h3 className={styles.h3}>
            Version {release.version}, {release.date}
          </h3>
          <ul className={styles.bullets}>
            {release.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ))}
    </Sheet>
  );
}
