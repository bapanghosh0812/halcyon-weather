import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronRight, Map as MapIcon } from 'lucide-react';
import type { Analysis } from '@/core/insights/analyze.ts';
import { beaufort, compassName, compassPoint, dewPointComfort, feelsLikeReason, pressureMeaning, uvLevel, visibilityLevel } from '@/core/insights/comfort.ts';
import { sum } from '@/core/weather/derive.ts';
import { formatDuration } from '@/core/weather/time.ts';
import { sunEvents } from '@/core/astro/sun.ts';
import { convert, round, UNIT_LABELS } from '@/core/weather/units.ts';
import { useNav } from '@/state/nav.ts';
import { Panel } from '@/ui/Panel.tsx';
import styles from './Instruments.module.css';

const polar = (cx: number, cy: number, r: number, deg: number): [number, number] => {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
};

/* ---------------- UV ---------------- */

export function UvTile({ a }: { a: Analysis }) {
  const uv = a.forecast.current.uvIndex;
  const level = uvLevel(uv);
  const position = Math.min(1, uv / 11) * 100;
  return (
    <Panel title="UV index" help="uv" ask="When is the UV safest today?" span={1}>
      <p className={styles.big}>{Math.round(uv)}</p>
      <p className={styles.label}>{level.label}</p>
      <div className={styles.uvBar} aria-hidden="true">
        <span className={styles.uvMarker} style={{ left: `${position}%` }} />
      </div>
      <p className={styles.note}>
        {!a.uv ? 'Low all day' : a.uv.end <= a.now ? 'Low for the rest of today' : `Protect ${a.fmt.hour(Math.max(a.uv.start, a.now))}–${a.fmt.hour(a.uv.end)}`}
      </p>
    </Panel>
  );
}

/* ---------------- Wind ---------------- */

export function WindTile({ a }: { a: Analysis }) {
  const c = a.forecast.current;
  const unit = a.units.wind;
  const speed = round(convert.wind(c.windSpeed, unit), unit === 'ms' ? 1 : 0);
  // Needle shows where the wind is heading (opposite of where it comes from).
  const heading = (c.windDirection + 180) % 360;
  const ticks = Array.from({ length: 48 }, (_, i) => i * 7.5);
  return (
    <Panel title="Wind" help="wind" ask="How windy will it get today?" span={1}>
      <div className={styles.compassWrap}>
        <svg viewBox="0 0 120 120" className={styles.compass} role="img" aria-label={`Wind ${speed} ${UNIT_LABELS.wind[unit]} from the ${compassName(c.windDirection)}`}>
          <circle cx="60" cy="60" r="54" className={styles.dialRing} />
          {ticks.map((deg) => {
            const major = deg % 90 === 0;
            const [x1, y1] = polar(60, 60, major ? 45 : 49, deg);
            const [x2, y2] = polar(60, 60, 53, deg);
            return <line key={deg} x1={x1} y1={y1} x2={x2} y2={y2} className={major ? styles.tickMajor : styles.tick} />;
          })}
          {(['N', 'E', 'S', 'W'] as const).map((letter, i) => {
            const [x, y] = polar(60, 60, 31, i * 90);
            return (
              <text key={letter} x={x} y={y + 3.5} className={letter === 'N' ? styles.cardinalNorth : styles.cardinal} textAnchor="middle">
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
            {UNIT_LABELS.wind[unit]}
          </text>
        </svg>
      </div>
      <p className={styles.note}>
        {compassPoint(c.windDirection)}, gusts {a.fmt.wind(c.windGusts)}
      </p>
      <p className={styles.subtle}>{beaufort(c.windSpeed).label}</p>
    </Panel>
  );
}

/* ---------------- Feels like ---------------- */

export function FeelsTile({ a }: { a: Analysis }) {
  const c = a.forecast.current;
  return (
    <Panel title="Feels like" help="feels" ask="Why does it feel different from the actual temperature?" span={1}>
      <p className={styles.big}>{a.fmt.temp(c.feelsLike)}</p>
      <p className={styles.text}>{feelsLikeReason(c.temperature, c.feelsLike, c.humidity, c.windSpeed)}</p>
    </Panel>
  );
}

/* ---------------- Humidity ---------------- */

export function HumidityTile({ a }: { a: Analysis }) {
  const c = a.forecast.current;
  const comfort = dewPointComfort(c.dewPoint);
  return (
    <Panel title="Humidity" help="humidity" ask="Is it going to feel humid today?" span={1}>
      <div className={styles.split}>
        <p className={styles.big}>
          {Math.round(c.humidity)}
          <span className={styles.unit}>%</span>
        </p>
        <div className={styles.meter} aria-hidden="true">
          <span style={{ height: `${Math.min(100, c.humidity)}%` }} />
        </div>
      </div>
      <p className={styles.label}>{comfort.label}</p>
      <p className={styles.note}>Dew point {a.fmt.temp(c.dewPoint)}</p>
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
  const value = round(convert.pressure(c.pressure, unit), unit === 'inhg' ? 2 : 0);
  return (
    <Panel title="Pressure" help="pressure" ask="What does the pressure trend mean for today?" span={1}>
      <div className={styles.compassWrap}>
        <svg viewBox="0 0 120 104" className={styles.compass} role="img" aria-label={`Pressure ${value} ${UNIT_LABELS.pressure[unit]}, ${a.pressure.trend}`}>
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
            {UNIT_LABELS.pressure[unit]}
          </text>
        </svg>
      </div>
      <p className={styles.trend}>
        <Trend aria-hidden="true" /> {a.pressure.trend[0]?.toUpperCase()}
        {a.pressure.trend.slice(1)}
      </p>
      <p className={styles.subtle}>{pressureMeaning(c.pressure, a.pressure.trend)}</p>
    </Panel>
  );
}

/* ---------------- Visibility ---------------- */

export function VisibilityTile({ a }: { a: Analysis }) {
  const c = a.forecast.current;
  const level = visibilityLevel(c.visibility);
  return (
    <Panel title="Visibility" help="visibility" ask="Will fog affect my commute?" span={1}>
      <p className={styles.big}>{a.fmt.distance(c.visibility).replace(/ \S+$/, '')}<span className={styles.unit}> {UNIT_LABELS.distance[a.units.distance]}</span></p>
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
  return (
    <Panel title="Rain" help="precipitation" ask="Do I need an umbrella today?" span={1}>
      <p className={styles.big}>{a.fmt.precip(next).replace(/ \S+$/, '')}<span className={styles.unit}> {UNIT_LABELS.precipitation[a.units.precipitation]}</span></p>
      <p className={styles.label}>Next 24 hours</p>
      <p className={styles.text}>
        {wettest && wettest.precipProbability >= 20
          ? `Highest chance ${Math.round(wettest.precipProbability)}% around ${a.fmt.hour(wettest.time)}.`
          : 'No meaningful rain expected.'}
      </p>
      <button type="button" className={styles.mapLink} onClick={() => openSheet({ kind: 'rainmap' })}>
        <MapIcon aria-hidden="true" />
        <span>Rain map</span>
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
  return (
    <Panel title="Moon" help="moon" ask="Is tonight good for stargazing?" span={1}>
      <div className={styles.moonRow}>
        <svg viewBox="0 0 64 64" className={styles.moon} role="img" aria-label={`${a.moon.name}, ${Math.round(a.moon.illumination * 100)}% illuminated`}>
          <circle cx="32" cy="32" r="26" className={styles.moonDark} />
          <path d={moonPath(a.moon.phase, 26, 32, 32)} className={styles.moonLit} transform={southern ? 'translate(64 0) scale(-1 1)' : undefined} />
        </svg>
        <p className={styles.mid}>{Math.round(a.moon.illumination * 100)}%</p>
      </div>
      <p className={styles.label}>{a.moon.name}</p>
      <p className={styles.note}>{days <= 0 ? 'Full moon tonight' : `Full moon in ${days} day${days === 1 ? '' : 's'}`}</p>
    </Panel>
  );
}

/* ---------------- Sun arc ---------------- */

export function SunPanel({ a }: { a: Analysis }) {
  const { sunrise, sunset, daylight } = a.today;
  const W = 300;
  const H = 96;
  const horizon = 76;
  const progress = sunset > sunrise ? (a.now - sunrise) / (sunset - sunrise) : 0;
  const up = progress >= 0 && progress <= 1;
  const clamped = Math.min(1, Math.max(0, progress));
  // Parametric half-ellipse from sunrise (left) to sunset (right).
  const x = 20 + clamped * (W - 40);
  const y = horizon - 248 * clamped * (1 - clamped);
  const nextRise = a.tomorrow?.sunrise;
  const tomorrowSun = a.tomorrow ? sunEvents(a.tomorrow.time + 12 * 3600, a.forecast.latitude, a.forecast.longitude) : null;
  let golden: string | null = null;
  if (a.sun.goldenEveningStart && a.now < sunset) {
    golden = `Evening golden hour ${a.fmt.time(a.sun.goldenEveningStart)}–${a.fmt.time(sunset)}${a.sun.dusk ? `, blue hour until ${a.fmt.time(a.sun.dusk)}` : ''}`;
  } else if (tomorrowSun?.sunrise && tomorrowSun.goldenMorningEnd) {
    golden = `Morning golden hour tomorrow ${a.fmt.time(tomorrowSun.sunrise)}–${a.fmt.time(tomorrowSun.goldenMorningEnd)}`;
  }
  const status = up
    ? `Sunset in ${formatDuration(Math.max(0, sunset - a.now))}`
    : a.now < sunrise
      ? `Sunrise in ${formatDuration(sunrise - a.now)}`
      : nextRise
        ? `Sunrise in ${formatDuration(Math.max(0, nextRise - a.now))}`
        : 'The sun has set';

  return (
    <Panel title="Sun" help="sun" ask="When is golden hour today?">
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
      <div className={styles.sunFacts}>
        <div>
          <span className={styles.factLabel}>Sunrise</span>
          <span className={styles.factValue}>{a.fmt.time(sunrise)}</span>
        </div>
        <div className={styles.factCentre}>
          <span className={styles.factLabel}>{status}</span>
          <span className={styles.factValue}>{formatDuration(daylight)} of light</span>
        </div>
        <div className={styles.factEnd}>
          <span className={styles.factLabel}>Sunset</span>
          <span className={styles.factValue}>{a.fmt.time(sunset)}</span>
        </div>
      </div>
      {golden ? <p className={styles.golden}>{golden}</p> : null}
    </Panel>
  );
}
