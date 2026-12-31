import { ChevronDown, Download, Share, Sparkles, SquarePlus } from 'lucide-react';
import { useState } from 'react';
import { useWeather } from '@/app/WeatherProvider.tsx';
import type { Analysis } from '@/core/insights/analyze.ts';
import { beaufort, compassName, dewPointComfort, feelsLikeReason, pressureMeaning, uvLevel, visibilityLevel } from '@/core/insights/comfort.ts';
import { sum, sunRisesAndSets } from '@/core/weather/derive.ts';
import { formatDuration } from '@/core/weather/time.ts';
import { CHANGELOG } from '@/content/changelog.ts';
import { faqEntries } from '@/content/help.ts';
import { GLOSSARY_KEYS, glossaryEntry } from '@/content/glossary.ts';
import { useInstall } from '@/hooks/useDevice.ts';
import { useNav, type MetricKey } from '@/state/nav.ts';
import { usePrefs } from '@/state/prefs.ts';
import { Button } from '@/ui/Button.tsx';
import { Sheet } from '@/ui/Sheet.tsx';
import { toast } from '@/ui/toast-store.ts';
import styles from './Sheets.module.css';
import { appLocale, fill, inSentence, listOf, num, t } from '@/i18n/active.ts';
import { useLang, useT } from '@/i18n/react.ts';
import { verdictLabel } from '../today/activityUi.ts';

interface SheetProps {
  onClose: () => void;
}

/** "3 December 2026" in the active language, from "2026-12-03". */
function releaseDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(appLocale(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
  } catch {
    return iso;
  }
}

function readingFor(metric: MetricKey, a: Analysis): string[] {
  const c = a.forecast.current;
  const words = t();
  const w = words.readings;
  switch (metric) {
    case 'feels':
      return [fill(w.feels, { feels: a.fmt.temp(c.feelsLike), temp: a.fmt.temp(c.temperature) }), feelsLikeReason(c.temperature, c.feelsLike, c.humidity, c.windSpeed)];
    case 'uv': {
      const level = uvLevel(c.uvIndex);
      return [
        fill(w.uv, { uv: Math.round(c.uvIndex), label: inSentence(level.label), advice: level.advice }),
        a.uv ? fill(w.uvWindow, { from: a.fmt.hour(a.uv.start), to: a.fmt.hour(a.uv.end), peak: Math.round(a.uv.peak) }) : w.uvLow,
      ];
    }
    case 'wind': {
      const scale = beaufort(c.windSpeed);
      return [
        fill(w.wind, { speed: a.fmt.wind(c.windSpeed), direction: compassName(c.windDirection), gusts: a.fmt.wind(c.windGusts) }),
        fill(w.beaufort, { force: scale.force, label: inSentence(scale.label) }),
      ];
    }
    case 'humidity': {
      const comfort = dewPointComfort(c.dewPoint);
      return [fill(w.humidity, { percent: Math.round(c.humidity), dew: a.fmt.temp(c.dewPoint), label: inSentence(comfort.label) }), comfort.advice];
    }
    case 'pressure':
      return [fill(w.pressure, { value: a.fmt.pressure(c.pressure), trend: inSentence(words.tiles.trends[a.pressure.trend]) }), pressureMeaning(c.pressure, a.pressure.trend)];
    case 'visibility': {
      const level = visibilityLevel(c.visibility);
      return [fill(w.visibility, { distance: a.fmt.distance(c.visibility), label: inSentence(level.label) }), level.advice];
    }
    case 'precipitation': {
      const total = sum(a.hours.map((h) => h.precipitation));
      const peak = a.hours.reduce((x, y) => (y.precipProbability > x.precipProbability ? y : x), a.hours[0]!);
      return [
        fill(w.rainTotal, { amount: a.fmt.precip(total) }),
        peak.precipProbability >= 20 ? fill(w.rainBest, { percent: Math.round(peak.precipProbability), time: a.fmt.hour(peak.time) }) : w.rainLow,
      ];
    }
    case 'sun':
      return [
        sunRisesAndSets(a.today)
          ? fill(w.sun, { sunrise: a.fmt.time(a.today.sunrise), sunset: a.fmt.time(a.today.sunset), duration: formatDuration(a.today.daylight) })
          : a.today.daylight > 43_200
            ? t().tiles.sunUpAllDay
            : t().tiles.sunDownAllDay,
        a.sun.goldenEveningStart
          ? a.sun.dusk
            ? fill(w.goldenBlue, { time: a.fmt.time(a.sun.goldenEveningStart), blue: a.fmt.time(a.sun.dusk) })
            : fill(w.golden, { time: a.fmt.time(a.sun.goldenEveningStart) })
          : w.noGolden,
      ];
    case 'moon':
      return [fill(w.moon, { phase: a.moon.name, percent: Math.round(a.moon.illumination * 100) }), fill(w.nextFull, { date: a.clock.date(a.nextFullMoon) })];
    case 'air':
      return a.aqi
        ? [
            fill(a.aqi.basis === '24h' ? w.air24h : w.air, { scale: a.aqi.scaleName, value: a.aqi.value, label: inSentence(a.aqi.label) }),
            ...(a.aqi.now ? [fill(w.airLatest, { value: a.aqi.now.value, label: inSentence(a.aqi.now.label) })] : []),
            a.aqi.advice,
            a.aqi.source === 'official' && a.aqi.station
              ? fill(w.airOfficial, { station: a.aqi.station.name, distance: num(a.aqi.station.distanceKm) })
              : a.aqi.source === 'station' && a.aqi.station
                ? fill(w.airStation, { station: a.aqi.station.name, distance: num(a.aqi.station.distanceKm) })
                : w.airModel,
          ]
        : [w.airNone];
    case 'outfit':
      return [a.outfit.headline, listOf(a.outfit.items.map((i) => i.label))];
    case 'activities':
      return [...a.activities]
        .sort((x, y) => y.score - x.score)
        .slice(0, 3)
        .map((r) => fill(w.plan, { name: r.name, verdict: inSentence(verdictLabel(r.verdict)), reason: r.reason }));
    case 'alerts': {
      // Government warnings first, as published; then Halcyon's own advisories.
      const lines = [
        ...a.officialWarnings.map((o) => fill(w.alert, { title: `${o.event} (${o.sender})`, detail: o.headline })),
        ...a.alerts.map((alert) => fill(w.alert, { title: alert.title, detail: alert.detail })),
      ];
      return lines.length ? lines : [w.noAlerts];
    }
  }
}

export function MetricSheet({ metric, onClose }: SheetProps & { metric: MetricKey }) {
  const { analysis } = useWeather();
  const ask = useNav((s) => s.ask);
  const w = useT().sheets;
  const entry = glossaryEntry(metric);
  const reading = analysis ? readingFor(metric, analysis) : [];

  return (
    <Sheet
      onClose={onClose}
      title={entry.title}
      footer={
        <Button variant="primary" block icon={<Sparkles />} onClick={() => ask(entry.ask)}>
          {fill(w.ask, { question: entry.ask })}
        </Button>
      }
    >
      {reading.length ? (
        <div className={styles.now}>
          <p className={styles.nowLabel}>{analysis ? fill(w.rightNowIn, { place: analysis.place.name }) : w.rightNow}</p>
          {reading.map((line) => (
            <p key={line} className={styles.nowLine}>
              {line}
            </p>
          ))}
        </div>
      ) : null}
      <p className={styles.lead}>{entry.summary}</p>
      <h3 className={styles.h3}>{w.howToRead}</h3>
      <ul className={styles.bullets}>
        {entry.read.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <h3 className={styles.h3}>{w.whyMatters}</h3>
      <p className={styles.body}>{entry.why}</p>
      {entry.faq ? (
        <>
          <h3 className={styles.h3}>{w.commonQuestions}</h3>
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
  const w = useT().sheets;
  return (
    <Sheet onClose={onClose} title={w.helpTitle} subtitle={w.helpSubtitle}>
      <Accordion items={faqEntries()} />
      <div className={styles.helpActions}>
        <Button block icon={<Sparkles />} onClick={() => ask(w.helpAsk)}>
          {w.helpAskButton}
        </Button>
        <Button variant="quiet" block onClick={() => openSheet({ kind: 'glossary' })}>
          {w.openGlossary}
        </Button>
        <Button variant="quiet" block onClick={() => openSheet({ kind: 'report' })}>
          {w.report}
        </Button>
      </div>
    </Sheet>
  );
}

export function GlossarySheet({ onClose }: SheetProps) {
  const w = useT().sheets;
  const items = GLOSSARY_KEYS.map((key) => glossaryEntry(key)).map((g) => ({ q: g.title, a: `${g.summary} ${g.why}` }));
  return (
    <Sheet onClose={onClose} title={w.glossaryTitle} subtitle={w.glossarySubtitle}>
      <Accordion items={items} />
    </Sheet>
  );
}

export function PrivacySheet({ onClose }: SheetProps) {
  const cloud = usePrefs((s) => s.ai.cloud);
  const w = useT().sheets;
  return (
    <Sheet onClose={onClose} title={w.privacyTitle} subtitle={w.privacySubtitle}>
      <ul className={styles.facts}>
        {w.privacy.map(([lead, rest]) => (
          <li key={lead}>
            <strong>{lead}</strong> {rest}
          </li>
        ))}
        <li>
          <strong>{cloud ? w.cloudOn : w.cloudOff}</strong> {w.cloudText}
        </li>
      </ul>
    </Sheet>
  );
}

export function InstallSheet({ onClose }: SheetProps) {
  const install = useInstall();
  const dismiss = usePrefs((s) => s.dismissInstall);
  const w = useT().sheets;
  const later = () => {
    dismiss();
    onClose();
  };
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      toast(w.linkCopied, 'success');
    } catch {
      toast(w.copyUnavailable);
    }
  };

  return (
    <Sheet onClose={later} title={w.installTitle} subtitle={w.installSubtitle}>
      <div className={styles.installHead}>
        <img src="/pwa-192x192.png" alt="" width={64} height={64} className={styles.installIcon} />
        <ul className={styles.installPerks}>
          <li>{w.perk1}</li>
          <li>{w.perk2}</li>
          <li>{w.perk3}</li>
        </ul>
      </div>
      {install.installed ? (
        <p className={styles.body}>{w.installed}</p>
      ) : install.inApp ? (
        <div className={styles.installCta}>
          <p className={styles.body}>{w.inApp}</p>
          <Button block icon={<Share />} onClick={() => void copyLink()}>
            {w.copyLink}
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
                toast(w.installedToast, 'success');
                onClose();
              }
            }}
          >
            {w.installApp}
          </Button>
        </div>
      ) : install.ios ? (
        <ol className={styles.steps}>
          <li>
            <Share aria-hidden="true" /> {w.iosStep1}
          </li>
          <li>
            <SquarePlus aria-hidden="true" /> {w.iosStep2}
          </li>
          <li>
            <Download aria-hidden="true" /> {w.iosStep3}
          </li>
        </ol>
      ) : (
        <ol className={styles.steps}>
          <li>
            <SquarePlus aria-hidden="true" /> {install.android ? w.menuAndroid : w.menuDesktop}
          </li>
          <li>
            <Download aria-hidden="true" /> {w.step2}
          </li>
          <li>
            <Sparkles aria-hidden="true" /> {w.step3}
          </li>
        </ol>
      )}
      {!install.installed ? (
        <div className={styles.installLater}>
          <Button variant="quiet" block onClick={later}>
            {w.continueBrowser}
          </Button>
        </div>
      ) : null}
    </Sheet>
  );
}

export function WhatsNewSheet({ onClose }: SheetProps) {
  const w = useT().sheets;
  const lang = useLang();
  // The current release reads in every language; the history before it is kept in English only.
  const current = CHANGELOG[0];
  const releases = lang === 'en' ? CHANGELOG : current ? [{ ...current, items: [...t().whatsNew] }] : [];
  return (
    <Sheet onClose={onClose} title={w.whatsNewTitle} subtitle={`Halcyon ${__APP_VERSION__}`}>
      {releases.map((release) => (
        <section key={release.version} className={styles.release}>
          <h3 className={styles.h3}>{fill(w.release, { version: release.version, date: releaseDate(release.date) })}</h3>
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
