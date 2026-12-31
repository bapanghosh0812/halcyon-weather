import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronRight, Map as MapIcon } from 'lucide-react';
import type { Analysis } from '@/core/insights/analyze.ts';
import { beaufort, compassName, compassPoint, dewPointComfort, feelsLikeReason, pressureMeaning, uvLevel, visibilityLevel } from '@/core/insights/comfort.ts';
import { sum, sunRisesAndSets } from '@/core/weather/derive.ts';
import { formatDuration } from '@/core/weather/time.ts';
import { sunEvents } from '@/core/astro/sun.ts';
import { convert, round, unitLabel } from '@/core/weather/units.ts';
import { useNav } from '@/state/nav.ts';
import { Panel } from '@/ui/Panel.tsx';
import styles from './Instruments.module.css';
import { activeLang, fill, inDays, inSentence, num, percent, percentParts } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';

const polar = (cx: number, cy: number, r: number, deg: number): [number, number] => {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
};

/* ---------------- UV ---------------- */

export function UvTile({ a }: { a: Analysis }) {
  const uv = a.forecast.current.uvIndex;
  const level = uvLevel(uv);
  const position = Math.min(1, uv / 11) * 100;
  const w = useT().tiles;
  return (
    <Panel title={w.uvTitle} help="uv" ask={w.uvAsk} span={1}>
      <p className={styles.big}>{Math.round(uv)}</p>
      <p className={styles.label}>{level.label}</p>
      <div className={styles.uvBar} aria-hidden="true">
        <span className={styles.uvMarker} style={{ left: `${position}%` }} />
      </div>
      <p className={styles.note}>
        {!a.uv ? w.uvLowAllDay : a.uv.end <= a.now ? w.uvLowRest : fill(w.uvProtect, { from: a.fmt.hour(Math.max(a.uv.start, a.now)), to: a.fmt.hour(a.uv.end) })}
      </p>
    </Panel>
  );
}

/* ---------------- Wind ---------------- */

/** Persian, Urdu and Thai have no short compass letters of their own ("NNE"), so they get the full name. */
const windFrom = (degrees: number) => (['fa', 'ur', 'th'].includes(activeLang()) ? compassName(degrees) : compassPoint(degrees));

export function WindTile({ a }: { a: Analysis }) {
  const c = a.forecast.current;
  const unit = a.units.wind;
  const speed = round(convert.wind(c.windSpeed, unit), unit === 'ms' ? 1 : 0);
  // Needle shows where the wind is heading (opposite of where it comes from).
  const heading = (c.windDirection + 180) % 360;
  const ticks = Array.from({ length: 48 }, (_, i) => i * 7.5);
  const words = useT();
  const w = words.tiles;
  const cardinals = [0, 4, 8, 12].map((i) => words.comfort.compass[i] ?? '');
  return (
    <Panel title={w.windTitle} help="wind" ask={w.windAsk} span={1}>
      <div className={styles.compassWrap}>
        <svg viewBox="0 0 120 120" className={styles.compass} role="img" aria-label={fill(w.windLabel, { speed: a.fmt.wind(c.windSpeed), direction: compassName(c.windDirection) })}>
          <circle cx="60" cy="60" r="54" className={styles.dialRing} />
          {ticks.map((deg) => {
            const major = deg % 90 === 0;
            const [x1, y1] = polar(60, 60, major ? 45 : 49, deg);
            const [x2, y2] = polar(60, 60, 53, deg);
            return <line key={deg} x1={x1} y1={y1} x2={x2} y2={y2} className={major ? styles.tickMajor : styles.tick} />;
          })}
          {cardinals.map((letter, i) => {
            const [x, y] = polar(60, 60, 31, i * 90);
            return (
              <text key={i} x={x} y={y + 3.5} className={i === 0 ? styles.cardinalNorth : styles.cardinal} textAnchor="middle">
                {letter}
              </text>
            );
          })}
          <g transform={`rotate(${heading} 60 60)`}>
            <path d="M60 7 L64.5 20 L60 17.5 L55.5 20 Z" className={styles.needleHead} />
            <line x1="60" y1="19" x2="60" y2="41" className={styles.needle} />
            <line x1="60" y1="79" x2="60" y2="101" className={styles.needle} />
            <circle cx="60" cy="103" r="2.4" className={styles.needleTail} />
          </g>
          <circle cx="60" cy="60" r="19" className={styles.hub} />
          <text x="60" y="63" textAnchor="middle" className={styles.hubValue}>
            {speed}
          </text>
          <text x="60" y="73" textAnchor="middle" className={styles.hubUnit}>
            {unitLabel(unit)}
          </text>
        </svg>
      </div>
      <p className={styles.note}>
        {fill(w.windGusts, { direction: windFrom(c.windDirection), gusts: a.fmt.wind(c.windGusts) })}
      </p>
      <p className={styles.subtle}>{beaufort(c.windSpeed).label}</p>
    </Panel>
  );
}

/* ---------------- Feels like ---------------- */

export function FeelsTile({ a }: { a: Analysis }) {
  const c = a.forecast.current;
  const w = useT().tiles;
  return (
    <Panel title={w.feelsTitle} help="feels" ask={w.feelsAsk} span={1}>
      <p className={styles.big}>{a.fmt.temp(c.feelsLike)}</p>
      <p className={styles.text}>{feelsLikeReason(c.temperature, c.feelsLike, c.humidity, c.windSpeed)}</p>
    </Panel>
  );
}

/* ---------------- Humidity ---------------- */

export function HumidityTile({ a }: { a: Analysis }) {
  const c = a.forecast.current;
  const comfort = dewPointComfort(c.dewPoint);
  const w = useT().tiles;
  return (
    <Panel title={w.humidityTitle} help="humidity" ask={w.humidityAsk} span={1}>
      <div className={styles.split}>
        <p className={styles.big}>
          {percentParts(c.humidity).map((part) => (part.sign ? <span key={part.text} className={styles.unit}>{part.text}</span> : part.text))}
        </p>
        <div className={styles.meter} aria-hidden="true">
          <span style={{ height: `${Math.min(100, c.humidity)}%` }} />
        </div>
      </div>
      <p className={styles.label}>{comfort.label}</p>
      <p className={styles.note}>{fill(w.dewPoint, { temp: a.fmt.temp(c.dewPoint) })}</p>
    </Panel>
  );
}

/* ---------------- Pressure ---------------- */

export function PressureTile({ a }: { a: Analysis }) {
  const c = a.forecast.current;
  const min = 960;
  const max = 1060;
  const sweep = 240;
  const startDeg = -120;
  const t = Math.min(1, Math.max(0, (c.pressure - min) / (max - min)));
  const needleDeg = startDeg + t * sweep;
  const ticks = Array.from({ length: 21 }, (_, i) => startDeg + (i * sweep) / 20);
  const Trend = a.pressure.trend === 'rising' ? ArrowUpRight : a.pressure.trend === 'falling' ? ArrowDownRight : ArrowRight;
  const unit = a.units.pressure;
  const value = num(round(convert.pressure(c.pressure, unit), unit === 'inhg' ? 2 : 0), unit === 'inhg' ? 2 : 0);
  const w = useT().tiles;
  const trend = w.trends[a.pressure.trend];
  return (
    <Panel title={w.pressureTitle} help="pressure" ask={w.pressureAsk} span={1}>
      <div className={styles.compassWrap}>
        <svg viewBox="0 0 120 104" className={styles.compass} role="img" aria-label={fill(w.pressureLabel, { value: a.fmt.pressure(c.pressure), trend: inSentence(trend) })}>
          {ticks.map((deg, i) => {
            const major = i % 5 === 0;
            const [x1, y1] = polar(60, 60, major ? 41 : 45, deg);
            const [x2, y2] = polar(60, 60, 50, deg);
            return <line key={deg} x1={x1} y1={y1} x2={x2} y2={y2} className={major ? styles.tickMajor : styles.tick} />;
          })}
          <g transform={`rotate(${needleDeg} 60 60)`}>
            <line x1="60" y1="60" x2="60" y2="16" className={styles.baroNeedle} />
          </g>
          <circle cx="60" cy="60" r="3.4" className={styles.needleTail} />
          <text x="60" y="86" textAnchor="middle" className={styles.hubValue}>
            {value}
          </text>
          <text x="60" y="98" textAnchor="middle" className={styles.hubUnit}>
            {unitLabel(unit)}
          </text>
        </svg>
      </div>
      <p className={styles.trend}>
        <Trend aria-hidden="true" /> {trend}
      </p>
      <p className={styles.subtle}>{pressureMeaning(c.pressure, a.pressure.trend)}</p>
    </Panel>
  );
}

/* ---------------- Visibility ---------------- */

export function VisibilityTile({ a }: { a: Analysis }) {
  const c = a.forecast.current;
  const level = visibilityLevel(c.visibility);
  const w = useT().tiles;
  return (
    <Panel title={w.visibilityTitle} help="visibility" ask={w.visibilityAsk} span={1}>
      <p className={styles.big}>{a.fmt.distance(c.visibility).replace(/ \S+$/, '')}<span className={styles.unit}> {unitLabel(a.units.distance)}</span></p>
      <p className={styles.label}>{level.label}</p>
      <p className={styles.text}>{level.advice}</p>
    </Panel>
  );
}

/* ---------------- Precipitation ---------------- */

export function PrecipTile({ a }: { a: Analysis }) {
  const openSheet = useNav((s) => s.openSheet);
  const next = sum(a.hours.map((h) => h.precipitation));
  const wettest = a.hours.reduce((x, y) => (y.precipProbability > x.precipProbability ? y : x), a.hours[0]!);
  const w = useT().tiles;
  return (
    <Panel title={w.rainTitle} help="precipitation" ask={w.rainAsk} span={1}>
      <p className={styles.big}>{a.fmt.precip(next).replace(/ \S+$/, '')}<span className={styles.unit}> {unitLabel(a.units.precipitation)}</span></p>
      <p className={styles.label}>{w.next24}</p>
      <p className={styles.text}>
        {wettest && wettest.precipProbability >= 20
          ? fill(w.rainHighest, { percent: Math.round(wettest.precipProbability), time: a.fmt.hour(wettest.time) })
          : w.rainNone}
      </p>
      <button type="button" className={styles.mapLink} onClick={() => openSheet({ kind: 'rainmap' })}>
        <MapIcon aria-hidden="true" />
        <span>{w.rainMap}</span>
        <ChevronRight aria-hidden="true" className={styles.mapChevron} />
      </button>
    </Panel>
  );
}

/* ---------------- Moon ---------------- */

function moonPath(phase: number, r: number, cx: number, cy: number): string {
  const k = Math.cos(2 * Math.PI * phase);
  const rx = Math.abs(k) * r;
  const waxing = phase < 0.5;
  const crescent = k > 0;
  const top = `${cx},${cy - r}`;
  const bottom = `${cx},${cy + r}`;
  if (waxing) {
    return `M${top} A${r},${r} 0 0 1 ${bottom} A${rx},${r} 0 0 ${crescent ? 0 : 1} ${top} Z`;
  }
  return `M${top} A${r},${r} 0 0 0 ${bottom} A${rx},${r} 0 0 ${crescent ? 1 : 0} ${top} Z`;
}

export function MoonTile({ a }: { a: Analysis }) {
  const days = Math.max(0, Math.round((a.nextFullMoon - a.now) / 86_400));
  const southern = a.forecast.latitude < 0;
  const w = useT().tiles;
  return (
    <Panel title={w.moonTitle} help="moon" ask={w.moonAsk} span={1}>
      <div className={styles.moonRow}>
        <svg viewBox="0 0 64 64" className={styles.moon} role="img" aria-label={fill(w.moonLabel, { phase: a.moon.name, percent: Math.round(a.moon.illumination * 100) })}>
          <circle cx="32" cy="32" r="26" className={styles.moonDark} />
          <path d={moonPath(a.moon.phase, 26, 32, 32)} className={styles.moonLit} transform={southern ? 'translate(64 0) scale(-1 1)' : undefined} />
        </svg>
        <p className={styles.mid}>{percent(a.moon.illumination * 100)}</p>
      </div>
      <p className={styles.label}>{a.moon.name}</p>
      <p className={styles.note}>{days <= 0 ? w.fullTonight : fill(w.fullIn, { when: inDays(days) })}</p>
    </Panel>
  );
}

/* ---------------- Sun arc ---------------- */

export function SunPanel({ a }: { a: Analysis }) {
  const { sunrise, sunset, daylight } = a.today;
  const W = 300;
  const H = 96;
  const horizon = 76;
  // Far north and south the sun may stay up or down for weeks: there is no sunrise to count down to.
  const allDay = !sunRisesAndSets(a.today) && daylight > 43_200;
  const allNight = !sunRisesAndSets(a.today) && !allDay;
  const progress = allDay ? 0.5 : sunset > sunrise ? (a.now - sunrise) / (sunset - sunrise) : 0;
  const up = allDay || (!allNight && progress >= 0 && progress <= 1);
  const clamped = Math.min(1, Math.max(0, progress));
  // Parametric half-ellipse from sunrise (left) to sunset (right).
  const x = 20 + clamped * (W - 40);
  const y = horizon - 248 * clamped * (1 - clamped);
  const nextRise = a.tomorrow?.sunrise;
  const tomorrowSun = a.tomorrow ? sunEvents(a.tomorrow.time + 12 * 3600, a.forecast.latitude, a.forecast.longitude) : null;
  const w = useT().tiles;
  let golden: string | null = null;
  if (allDay || allNight) golden = null;
  else if (a.sun.goldenEveningStart && a.now < sunset) {
    const vars = { from: a.fmt.time(a.sun.goldenEveningStart), to: a.fmt.time(sunset) };
    golden = a.sun.dusk ? fill(w.goldenEveningBlue, { ...vars, blue: a.fmt.time(a.sun.dusk) }) : fill(w.goldenEvening, vars);
  } else if (tomorrowSun?.sunrise && tomorrowSun.goldenMorningEnd) {
    golden = fill(w.goldenMorning, { from: a.fmt.time(tomorrowSun.sunrise), to: a.fmt.time(tomorrowSun.goldenMorningEnd) });
  }
  const status = allDay || allNight
    ? allDay ? w.sunUpAllDay : w.sunDownAllDay
    : up
    ? fill(w.sunsetIn, { duration: formatDuration(Math.max(0, sunset - a.now)) })
    : a.now < sunrise
      ? fill(w.sunriseIn, { duration: formatDuration(sunrise - a.now) })
      : nextRise
        ? fill(w.sunriseIn, { duration: formatDuration(Math.max(0, nextRise - a.now)) })
        : w.sunSet;

  return (
    <Panel title={w.sunTitle} help="sun" ask={w.sunAsk}>
      <svg viewBox={`0 0 ${W} ${H}`} className={styles.sunArc} role="img" aria-label={status}>
        <defs>
          <linearGradient id="sun-arc" x1="0" x2="1">
            <stop offset="0" style={{ stopColor: 'var(--accent-text)', stopOpacity: 0.2 }} />
            <stop offset="0.5" style={{ stopColor: 'var(--accent-text)', stopOpacity: 0.85 }} />
            <stop offset="1" style={{ stopColor: 'var(--accent-text)', stopOpacity: 0.2 }} />
          </linearGradient>
        </defs>
        <path d={`M20 ${horizon} Q ${W / 2} ${horizon - 124} ${W - 20} ${horizon}`} className={styles.arcPath} stroke="url(#sun-arc)" />
        <line x1="8" y1={horizon} x2={W - 8} y2={horizon} className={styles.horizon} />
        {up ? (
          <>
            <circle cx={x} cy={y} r="13" className={styles.sunHalo} />
            <circle cx={x} cy={y} r="6.5" className={styles.sunDot} />
          </>
        ) : (
          <circle cx={a.now < sunrise ? 20 : W - 20} cy={horizon + 9} r="5" className={styles.sunDown} />
        )}
      </svg>
      {/* The arc runs east to west on screen in every language, so its labels keep that order. */}
      <div className={styles.sunFacts} dir="ltr">
        <div>
          <span className={styles.factLabel} dir="auto">{w.sunrise}</span>
          <span className={styles.factValue} dir="auto">{allDay || allNight ? '–' : a.fmt.time(sunrise)}</span>
        </div>
        <div className={styles.factCentre}>
          <span className={styles.factLabel} dir="auto">{status}</span>
          <span className={styles.factValue} dir="auto">{fill(w.ofLight, { duration: formatDuration(daylight) })}</span>
        </div>
        <div className={styles.factEnd}>
          <span className={styles.factLabel} dir="auto">{w.sunset}</span>
          <span className={styles.factValue} dir="auto">{allDay || allNight ? '–' : a.fmt.time(sunset)}</span>
        </div>
      </div>
      {golden ? <p className={styles.golden}>{golden}</p> : null}
    </Panel>
  );
}
