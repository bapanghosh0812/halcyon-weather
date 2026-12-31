import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useWeather } from '@/app/WeatherProvider.tsx';
import { computeSky, mix } from '@/core/astro/sky.ts';
import { sunHourAngle } from '@/core/astro/sun.ts';
import { conditionKind } from '@/core/weather/codes.ts';
import { useReducedMotion, useResolvedTheme } from '@/hooks/useDevice.ts';
import { useNav } from '@/state/nav.ts';
import { usePrefs } from '@/state/prefs.ts';
import { coverOf, filterColour, pickPlates, readingFor, WIDE_FROM } from './choice.ts';
import { bodyInSky, sunLook } from './heavens.ts';
import type { LivingSky, SkyState } from './livingSky.ts';
import { PLATES } from './plates.ts';
import styles from './SkyBackdrop.module.css';

// Before a place is chosen there is no sun position: show a calm sky for the theme.
const FALLBACK = {
  night: computeSky({ sunAltitude: -20, sunAzimuth: 0, cloudCover: 10, kind: 'clear', moonIllumination: 0.5, theme: 'night' }),
  day: computeSky({ sunAltitude: 35, sunAzimuth: 160, cloudCover: 10, kind: 'clear', moonIllumination: 0.5, theme: 'day' }),
};

/** A thunderstorm reported with hail. */
const HAIL_CODES = [96, 99];

/** People who asked for less data, and the slowest lines, get the colours of the sky without its photographs. */
function onSlowLine(): boolean {
  const line = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return line?.saveData === true || /2g/.test(line?.effectiveType ?? '');
}

/** Asked for as soon as the app stands, so it is there by the time the weather is. */
const living = () => import('./livingSky.ts');
/** The same once it has arrived: then the photograph is asked for in the very moment the weather is known. */
let Living: typeof LivingSky | null = null;

/** Asking a page for its size while it is being built makes a slow phone build it twice; so the size is noted in quiet moments. */
const screenSize = () => ({ width: Math.max(1, window.innerWidth), height: Math.max(1, window.innerHeight) });

/**
 * Two skies, one before the other. At the back the quiet colours of the theme,
 * which every page is read on. In front of them, on Today, the real one: at
 * once in the colours of the photograph, then the photograph itself. It
 * scrolls away with the big words, so nothing below is ever read against it.
 */
export function SkyBackdrop() {
  const { analysis } = useWeather();
  const skyMode = usePrefs((s) => s.sky);
  const reduced = useReducedMotion();
  const theme = useResolvedTheme();
  const skyRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const frontRef = useRef<HTMLCanvasElement>(null);
  const livingRef = useRef<LivingSky | null>(null);
  const scrolledRef = useRef(0);
  const onToday = useNav((s) => s.tab === 'today');
  const [size, setSize] = useState(screenSize);
  const wide = size.width / size.height > WIDE_FROM;
  const animate = skyMode === 'live' && !reduced;

  const current = analysis?.forecast.current;
  const kind = current ? conditionKind(current.weatherCode) : 'clear';

  const palette = useMemo(() => {
    if (!analysis || !current) return FALLBACK[theme];
    return computeSky({
      sunAltitude: analysis.sunAltitude,
      sunAzimuth: analysis.sunAzimuth,
      cloudCover: current.cloudCover,
      kind,
      moonIllumination: analysis.moon.illumination,
      theme,
    });
  }, [analysis, current, kind, theme]);

  const state: SkyState | null = useMemo(() => {
    if (!analysis || !current) return null;
    const { latitude, longitude } = analysis.forecast;
    const cover = coverOf({ kind, cloudCover: current.cloudCover, spotless: current.weatherCode === 0, visibility: current.visibility, pm25: analysis.air?.pollutants.pm2_5 ?? null });
    const plates = pickPlates(cover, analysis.sunAltitude, sunHourAngle(analysis.now, longitude) < 0);
    // Looking south, east is on the left, so a west wind blows to the left; in the southern half of the world one looks north.
    const towardsWest = -Math.sin(((current.windDirection + 180) * Math.PI) / 180) * (latitude < 0 ? -1 : 1);
    return {
      plates,
      reading: readingFor(plates, wide, theme),
      kind,
      clouds: cover !== 'clear' && cover !== 'haze',
      murk: cover === 'fog' ? 1 : cover === 'haze' ? 0.6 : 0,
      cloudCover: cover === 'clear' ? 0 : cover === 'overcast' || cover === 'rain' || cover === 'snow' ? 100 : current.cloudCover,
      hail: HAIL_CODES.includes(current.weatherCode),
      precipitation: current.precipitation,
      wind: current.windSpeed,
      drift: Math.abs(towardsWest) < 0.35 ? (towardsWest < 0 ? -0.35 : 0.35) : towardsWest,
      body: bodyInSky(analysis.now, latitude, longitude, current.cloudCover, kind),
      sunAltitude: analysis.sunAltitude,
      moonIllumination: analysis.moon.illumination,
      now: analysis.now,
      latitude,
      longitude,
      rtl: document.documentElement.dir === 'rtl',
      animate,
      frugal: onSlowLine(),
      ...size,
    };
  }, [analysis, current, kind, theme, wide, animate, size]);

  /** The colours the photograph has at its top, in its middle and at the horizon: the sky before it is there. */
  const colours = useMemo(() => {
    if (!state) return null;
    const { a, b, mix: up } = state.plates;
    return PLATES[a].tone.map((from, i) => mix(from, PLATES[b].tone[i]!, up));
  }, [state]);

  // Publish the theme's own colours as CSS custom properties.
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--sky-top', palette.top);
    root.setProperty('--sky-mid', palette.mid);
    root.setProperty('--sky-horizon', palette.horizon);
    // The first colours appear at once; only later changes glide. Otherwise Day opens with dark words on the night sky.
    if (skyRef.current?.dataset.settled === undefined) {
      const frame = window.requestAnimationFrame(() => window.requestAnimationFrame(() => skyRef.current?.setAttribute('data-settled', '')));
      return () => window.cancelAnimationFrame(frame);
    }
  }, [palette]);

  // The big words take the ink that can be read on this sky, and the phone's own bar takes its colour.
  const onSky = onToday && state !== null;
  const ink = state?.reading.ink;
  useEffect(() => {
    const root = document.documentElement;
    if (onSky && ink) root.dataset.sky = ink;
    else delete root.dataset.sky;
    const top = onSky && colours && state ? mix('#0a1634', colours[0]!, state.reading.dim) : palette.top;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', top);
  }, [onSky, ink, colours, state, palette.top]);

  // The photographs, the moon and all that moves are a file of their own.
  // Before the page is painted: on a slow phone the first painting takes a second, in which the photograph can already be on its way.
  const ready = state !== null;
  const latest = useRef(state);
  useLayoutEffect(() => {
    latest.current = state;
    if (state) livingRef.current?.update(state);
  }, [state]);

  useLayoutEffect(() => {
    const scene = sceneRef.current;
    const front = frontRef.current;
    if (!ready || !scene || !front) return;
    let gone = false;
    const begin = (Sky: typeof LivingSky) => {
      if (gone || !latest.current) return;
      try {
        livingRef.current = new Sky(scene, front, latest.current);
        livingRef.current.look(scrolledRef.current, useNav.getState().tab === 'today');
      } catch {
        livingRef.current = null;
      }
    };
    if (Living) begin(Living);
    // Offline before it was ever fetched: the colours of the sky stay.
    else void living().then((file) => begin((Living = file.LivingSky)), () => undefined);
    return () => {
      gone = true;
      livingRef.current?.destroy();
      livingRef.current = null;
    };
  }, [ready]);

  useEffect(() => {
    livingRef.current?.look(scrolledRef.current, onToday);
  }, [onToday]);

  useLayoutEffect(() => {
    void living().then((file) => (Living = file.LivingSky), () => undefined);
  }, []);

  useEffect(() => {
    const onResize = () => {
      setSize(screenSize());
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // The sky belongs to the big words and leaves the screen with them.
  useEffect(() => {
    const onScroll = (event: Event) => {
      const scene = sceneRef.current;
      const screen = event.target;
      // Only Today itself: neither the ribbon of hours in it, nor a sheet above it, nor another tab.
      if (!scene || !(screen instanceof HTMLElement) || screen.tagName !== 'SECTION' || useNav.getState().tab !== 'today') return;
      scrolledRef.current = Math.max(0, screen.scrollTop);
      scene.style.transform = `translate3d(0, ${-Math.min(scene.offsetHeight, scrolledRef.current)}px, 0)`;
      livingRef.current?.look(scrolledRef.current, true);
    };
    document.addEventListener('scroll', onScroll, { passive: true, capture: true });
    return () => document.removeEventListener('scroll', onScroll, { capture: true });
  }, []);

  const body = state?.body ?? null;
  const sun = body?.kind === 'sun' && state ? sunLook(state.sunAltitude, body.strength, state.murk) : null;
  const band = Math.max(0.46, (state?.reading.band ?? 1) * (body?.kind === 'sun' ? 1 - 0.28 * body.strength : 1));
  const place = {
    '--body-x': (body?.x ?? 0.5).toFixed(3),
    '--body-h': (body?.height ?? 0).toFixed(3),
    '--body-strength': (body?.strength ?? 0).toFixed(2),
    '--moonlight': (body?.kind === 'moon' && state ? body.strength * (0.05 + 0.95 * state.moonIllumination ** 1.4) : 0).toFixed(2),
    '--dim': filterColour(state?.reading.dim ?? 1),
    '--veil': (ink === 'dark' ? (state?.reading.shade ?? 0) : 0).toFixed(3),
    '--shade': filterColour(ink === 'light' ? (state?.reading.shade ?? 1) : 1),
    '--band': filterColour(band),
    ...(colours ? { '--scene-top': colours[0], '--scene-mid': colours[1], '--scene-low': colours[2] } : {}),
    ...(sun ? { '--sun-colour': sun.colour, '--sun-burst': sun.burst.toFixed(2), '--sun-glow': sun.glow.toFixed(2), '--sun-size': sun.size.toFixed(2) } : {}),
  } as CSSProperties;

  return (
    <div ref={skyRef} className={styles.sky} aria-hidden="true" style={place} data-body={body?.kind}>
      <div className={styles.gradient} />
      <div ref={sceneRef} className={styles.scene} data-shown={onSky} data-ink={ink}>
        {/* Filters that change nothing are left out: each costs the phone a blend of the whole screen. */}
        <div className={styles.dim} hidden={!state || state.reading.dim > 0.99} />
        <div className={styles.shade} hidden={!state || (ink === 'light' && state.reading.shade > 0.99)} />
        <div className={styles.sun} data-sun="" />
        <div className={styles.moonlight} />
        <div className={styles.band} hidden={ink !== 'light' || band > 0.99} />
      </div>
      <canvas ref={frontRef} className={styles.front} data-shown={onSky} />
      <div className={styles.scrim} />
    </div>
  );
}
