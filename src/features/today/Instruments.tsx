import { Map as MapIcon } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import type { Analysis } from '@/core/insights/analyze.ts';
import { beaufort, compassName, dewPointComfort, feelsLikeReason, pressureMeaning, uvLevel, visibilityLevel } from '@/core/insights/comfort.ts';
import { hourAt, hourIndexAt, sunRisesAndSets } from '@/core/weather/derive.ts';
import { formatDuration } from '@/core/weather/time.ts';
import { useNav, type MetricKey } from '@/state/nav.ts';
import { Card, CardNote, CardValue } from '@/ui/Card.tsx';
import { smoothPath, type Point } from '@/ui/curve.ts';
import { tempColor } from '../forecast/tempColor.ts';
import { MoonDisc } from '../icons/MoonDisc.tsx';
import styles from './Instruments.module.css';
import { rainAhead, splitUnit, sunWords, windFrom } from './readings.ts';
import { fill, inDays, percent } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';

interface InstrumentProps {
  title: string;
  metric: MetricKey;
  /** The reading with its unit, "6 km/h". */
  reading: string;
  /** A small truthful drawing: `round` stands beside the value, a strip runs below it. */
  drawing: ReactNode;
  round?: boolean;
  /** The verdict in a word or two. */
  verdict?: string;
  note?: string | null;
}

/** One reading: label, value, drawing, verdict and note, always in the same places, so a row reads across. */
function Instrument({ title, metric, reading, drawing, round = false, verdict, note }: InstrumentProps) {
  const openSheet = useNav((s) => s.openSheet);
  const { value, unit } = splitUnit(reading);
  // A percent sign belongs to its number; "km/h" goes under it where a dial stands beside.
  const sign = /[%٪]/.test(unit ?? '');
  return (
    <Card title={title} size="standard" onOpen={() => openSheet({ kind: 'metric', metric })}>
      <div className={round ? styles.round : styles.strip}>
        <CardValue unit={unit} stacked={round && !sign} long={value.length > (sign ? 2 : 4)}>
          {value}
        </CardValue>
        <div className={styles.drawing} dir="ltr">
          {drawing}
        </div>
      </div>
      <div className={styles.words}>
        {verdict ? <CardNote strong>{verdict}</CardNote> : null}
        {note ? <CardNote>{note}</CardNote> : null}
      </div>
    </Card>
  );
}

export function UvTile({ a }: { a: Analysis }) {
  const uv = a.forecast.current.uvIndex;
  const w = useT().tiles;
  return (
    <Instrument
      title={w.uvTitle}
      metric="uv"
      reading={String(Math.round(uv))}
      verdict={uvLevel(uv).label}
      note={!a.uv ? w.uvLowAllDay : a.uv.end <= a.now ? w.uvLowRest : fill(w.uvProtect, { from: a.fmt.hour(Math.max(a.uv.start, a.now)), to: a.fmt.hour(a.uv.end) })}
      drawing={
        <div className={styles.uvScale}>
          <span className={styles.marker} style={{ left: `${Math.min(1, Math.max(0, uv / 11)) * 100}%` }} />
        </div>
      }
    />
  );
}

const TICKS = Array.from({ length: 36 }, (_, i) => i * 10);

export function WindTile({ a }: { a: Analysis }) {
  const c = a.forecast.current;
  const words = useT();
  const w = words.tiles;
  return (
    <Instrument
      title={w.windTitle}
      metric="wind"
      reading={a.fmt.wind(c.windSpeed)}
      round
      verdict={beaufort(c.windSpeed).label}
      note={fill(w.windGusts, { direction: windFrom(c.windDirection), gusts: a.fmt.wind(c.windGusts) })}
      drawing={
        <svg viewBox="-50 -50 100 100" className={styles.dial} role="img" aria-label={fill(w.windLabel, { speed: a.fmt.wind(c.windSpeed), direction: compassName(c.windDirection) })}>
          <circle r="48" className={styles.face} />
          {TICKS.map((deg) => (
            <line key={deg} y1="-46" y2={deg % 90 ? -42 : -38} transform={`rotate(${deg})`} className={deg % 90 ? styles.tick : styles.tickMajor} />
          ))}
          {/* The arrow points where the wind is heading, the opposite of where it comes from. */}
          <g transform={`rotate(${(c.windDirection + 180) % 360})`}>
            <line y1="30" y2="-20" className={styles.needle} />
            <path d="M0 -35 L8 -17 L0 -21 L-8 -17Z" className={styles.needleHead} />
            <circle cy="31" r="3.4" className={styles.needleHead} />
          </g>
          <text y="-22" textAnchor="middle" className={styles.north}>
            {words.comfort.compass[0]}
          </text>
        </svg>
      }
    />
  );
}

export function FeelsTile({ a }: { a: Analysis }) {
  const c = a.forecast.current;
  const w = useT().tiles;
  const low = Math.min(a.today.tempMin, c.feelsLike, c.temperature);
  const high = Math.max(a.today.tempMax, c.feelsLike, c.temperature);
  const at = (temp: number) => `${((temp - low) / Math.max(1, high - low)) * 100}%`;
  return (
    <Instrument
      title={w.feelsTitle}
      metric="feels"
      reading={a.fmt.temp(c.feelsLike)}
      note={feelsLikeReason(c.temperature, c.feelsLike, c.humidity, c.windSpeed)}
      drawing={
        // Today from its coldest to its warmest: the ring is the thermometer, the dot what it feels like.
        <div className={styles.warmth} style={{ background: `linear-gradient(90deg, ${tempColor(low)}, ${tempColor((low + high) / 2)}, ${tempColor(high)})` }}>
          <span className={styles.ring} style={{ left: at(c.temperature) }} />
          <span className={styles.marker} style={{ left: at(c.feelsLike) }} />
        </div>
      }
    />
  );
}

const DROP = 'M32 3C32 3 9 30 9 47a23 23 0 0 0 46 0C55 30 32 3 32 3Z';

export function HumidityTile({ a }: { a: Analysis }) {
  const c = a.forecast.current;
  const w = useT().tiles;
  const clip = `drop-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const level = 70 - (Math.min(100, Math.max(0, c.humidity)) / 100) * 67;
  return (
    <Instrument
      title={w.humidityTitle}
      metric="humidity"
      reading={percent(c.humidity)}
      round
      verdict={dewPointComfort(c.dewPoint).label}
      note={fill(w.dewPoint, { temp: a.fmt.temp(c.dewPoint) })}
      drawing={
        <svg viewBox="0 0 64 74" className={styles.dial} aria-hidden="true">
          <defs>
            <clipPath id={clip}>
              <path d={DROP} />
            </clipPath>
          </defs>
          <path d={DROP} className={styles.face} />
          <path d={`M0 ${level}q8 -3.5 16 0t16 0t16 0t16 0V74H0Z`} clipPath={`url(#${clip})`} className={styles.water} />
        </svg>
      }
    />
  );
}

export function PressureTile({ a }: { a: Analysis }) {
  const c = a.forecast.current;
  const w = useT().tiles;
  // Six hours back and eighteen ahead: where it comes from and where it is going.
  const now = hourIndexAt(a.forecast, a.now);
  const from = Math.max(0, now - 6);
  const values = Array.from({ length: 25 }, (_, i) => hourAt(a.forecast, from + i).pressure).filter((p) => p > 0);
  const low = Math.min(...values);
  // A flat day is drawn flat: less than 6 hPa never fills the height.
  const span = Math.max(6, Math.max(...values) - low);
  const middle = (span - (Math.max(...values) - low)) / 2;
  const points: Point[] = values.map((v, i) => [(i / Math.max(1, values.length - 1)) * 100, 92 - ((v - low + middle) / span) * 84]);
  const here = points[Math.min(points.length - 1, now - from)];
  return (
    <Instrument
      title={w.pressureTitle}
      metric="pressure"
      reading={a.fmt.pressure(c.pressure)}
      note={pressureMeaning(c.pressure, a.pressure.trend)}
      drawing={
        <div className={styles.spark}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path d={smoothPath(points)} />
          </svg>
          {here ? <span className={styles.sparkDot} style={{ left: `${here[0]}%`, top: `${here[1]}%` }} /> : null}
        </div>
      }
    />
  );
}

/** Ranges of hills, each further away and higher: distance in metres, outline. */
const HILLS: [metres: number, outline: string][] = [
  [20_000, 'M0 17L13 9L22 14L41 2L55 12L66 7L84 15L101 4L117 13L132 8V44H0Z'],
  [10_000, 'M0 24Q12 14 26 21Q42 12 58 21Q76 13 92 22Q112 13 132 20V44H0Z'],
  [5_000, 'M0 29Q24 22 46 28Q74 20 98 29Q116 24 132 28V44H0Z'],
  [1_500, 'M0 36Q34 28 70 35Q104 30 132 34V44H0Z'],
];

export function VisibilityTile({ a }: { a: Analysis }) {
  const metres = a.forecast.current.visibility;
  const level = visibilityLevel(metres);
  const w = useT().tiles;
  // No figure from the source: no card, rather than a card about nothing.
  if (metres < 0) return null;
  return (
    <Instrument
      title={w.visibilityTitle}
      metric="visibility"
      reading={a.fmt.distance(metres)}
      verdict={level.label}
      drawing={
        // Each range of hills fades as the air takes it: at 2 km only the nearest is left.
        <svg viewBox="0 0 132 44" preserveAspectRatio="none" className={styles.hills} aria-hidden="true">
          {HILLS.map(([distance, outline], i) => (
            <path key={distance} d={outline} style={{ opacity: Math.min(1, metres / distance) ** 1.4 * (0.2 + i * 0.12) }} />
          ))}
        </svg>
      }
    />
  );
}

export function SunTile({ a }: { a: Analysis }) {
  const { sunrise, sunset, daylight } = a.today;
  const w = useT().tiles;
  const { status, rises } = sunWords(a);
  const allDay = !rises && daylight > 43_200;
  const progress = allDay ? 0.5 : rises ? (a.now - sunrise) / (sunset - sunrise) : -1;
  const up = progress >= 0 && progress <= 1;
  const next = up || a.now < sunrise ? (a.now < sunrise ? sunrise : sunset) : a.tomorrow && sunRisesAndSets(a.tomorrow) ? a.tomorrow.sunrise : null;
  const x = 8 + Math.min(1, Math.max(0, progress)) * 116;
  const y = 38 - 128 * Math.min(1, Math.max(0, progress)) * (1 - Math.min(1, Math.max(0, progress)));
  return (
    <Instrument
      title={w.sunTitle}
      metric="sun"
      reading={rises && next ? a.fmt.time(next) : formatDuration(daylight)}
      verdict={status}
      note={rises ? fill(w.ofLight, { duration: formatDuration(daylight) }) : null}
      drawing={
        <svg viewBox="0 0 132 44" className={styles.arc} aria-hidden="true">
          <path d="M8 38Q66 -26 124 38" className={styles.arcPath} />
          {up ? <path d="M8 38Q66 -26 124 38" className={styles.arcDone} pathLength={1} style={{ strokeDasharray: `${progress} 1` }} /> : null}
          <line x1="0" x2="132" y1="38" y2="38" className={styles.horizon} />
          {up ? (
            <>
              <circle cx={x} cy={y} r="9" className={styles.sunHalo} />
              <circle cx={x} cy={y} r="5" className={styles.sunDot} />
            </>
          ) : (
            <circle cx={a.now < sunrise ? 8 : 124} cy="38" r="3.4" className={styles.sunDown} />
          )}
        </svg>
      }
    />
  );
}

export function MoonTile({ a }: { a: Analysis }) {
  const days = Math.max(0, Math.round((a.nextFullMoon - a.now) / 86_400));
  const w = useT().tiles;
  const lit = Math.round(a.moon.illumination * 100);
  return (
    <Instrument
      title={w.moonTitle}
      metric="moon"
      reading={percent(lit)}
      round
      verdict={a.moon.name}
      note={days <= 0 ? w.fullTonight : fill(w.fullIn, { when: inDays(days) })}
      drawing={<MoonDisc phase={a.moon.phase} southern={a.forecast.latitude < 0} className={styles.dial} label={fill(w.moonLabel, { phase: a.moon.name, percent: lit })} />}
    />
  );
}

/** Under this, no hour is worth drawing: the card says it is dry and stays small. */
const DRY = 10;

/** Rain in the next 24 hours, hour by hour, and the way into the rain map. */
export function RainCard({ a }: { a: Analysis }) {
  const openSheet = useNav((s) => s.openSheet);
  const words = useT();
  const w = words.tiles;
  const { total, peak } = rainAhead(a);
  const { value, unit } = splitUnit(a.fmt.precip(total));
  return (
    <Card
      title={w.rainTitle}
      onOpen={() => openSheet({ kind: 'metric', metric: 'precipitation' })}
      aside={
        <button type="button" className={styles.mapLink} onClick={() => openSheet({ kind: 'rainmap' })}>
          <MapIcon aria-hidden="true" />
          <span>{w.rainMap}</span>
        </button>
      }
    >
      <div className={styles.rainRow}>
        <CardValue unit={unit}>{value}</CardValue>
        <div className={styles.rainWords}>
          <CardNote strong>{w.next24}</CardNote>
          {peak.precipProbability < 0 && a.hours.some((h) => h.precipitation >= 0.1) ? null : (
            <CardNote>{peak.precipProbability >= 20 ? fill(w.rainHighest, { percent: Math.round(peak.precipProbability), time: a.fmt.hour(peak.time) }) : w.rainNone}</CardNote>
          )}
        </div>
      </div>
      {peak.precipProbability >= DRY ? (
        <div className={styles.rainChart} dir="ltr" aria-hidden="true">
          <div className={styles.rainBars}>
            {a.hours.map((h) => (
              <span key={h.time}>
                <span style={{ height: `${Math.max(3, h.precipProbability)}%`, opacity: 0.4 + h.precipProbability / 170 }} />
              </span>
            ))}
          </div>
          <div className={styles.rainAxis}>
            {[0, 6, 12, 18].map((i) => (
              <span key={i} dir="auto">{i === 0 ? words.common.now : a.hours[i] ? a.fmt.hour(a.hours[i].time) : ''}</span>
            ))}
          </div>
        </div>
      ) : null}
    </Card>
  );
}
