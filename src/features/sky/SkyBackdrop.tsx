import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import { useWeather } from '@/app/WeatherProvider.tsx';
import { computeSky } from '@/core/astro/sky.ts';
import { conditionKind } from '@/core/weather/codes.ts';
import { useReducedMotion, useResolvedTheme } from '@/hooks/useDevice.ts';
import { useNav } from '@/state/nav.ts';
import { usePrefs } from '@/state/prefs.ts';
import { MoonDisc } from '../icons/MoonDisc.tsx';
import { cloudLook } from './clouds.ts';
import { bodyInSky, paintedCover } from './heavens.ts';
import { SkyRenderer, type SkyScene } from './skyRenderer.ts';
import styles from './SkyBackdrop.module.css';

// Before a place is chosen there is no sun position: show a calm sky for the theme.
const FALLBACK = {
  night: computeSky({ sunAltitude: -20, sunAzimuth: 0, cloudCover: 10, kind: 'clear', moonIllumination: 0.5, theme: 'night' }),
  day: computeSky({ sunAltitude: 35, sunAzimuth: 160, cloudCover: 10, kind: 'clear', moonIllumination: 0.5, theme: 'day' }),
};

export function SkyBackdrop() {
  const { analysis } = useWeather();
  const skyMode = usePrefs((s) => s.sky);
  const reduced = useReducedMotion();
  const theme = useResolvedTheme();
  const skyRef = useRef<HTMLDivElement>(null);
  const heavensRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cloudsRef = useRef<HTMLCanvasElement>(null);
  const onToday = useNav((s) => s.tab === 'today');
  const rendererRef = useRef<SkyRenderer | null>(null);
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

  const body = useMemo(
    () => (analysis && current ? bodyInSky(analysis.now, analysis.forecast.latitude, analysis.forecast.longitude, current.cloudCover, kind) : null),
    [analysis, current, kind],
  );

  const scene: SkyScene = useMemo(() => {
    const cover = current ? paintedCover(current.cloudCover, kind, current.weatherCode === 0) : 0;
    const altitude = analysis?.sunAltitude ?? 0;
    // East is on the left, as where the sun comes up, so a west wind blows towards the left.
    const towardsWest = -Math.sin((((current?.windDirection ?? 90) + 180) * Math.PI) / 180);
    return {
      kind,
      stars: palette.stars,
      clouds:
        cover > 0.08
          ? cloudLook({
              cover,
              day: theme === 'day',
              daylight: Math.round(Math.min(1, Math.max(0, (altitude + 8) / 16)) * 4) / 4,
              dark: kind === 'storm' || kind === 'heavy-rain' || kind === 'rain' || kind === 'sleet',
            })
          : null,
      wind: current?.windSpeed ?? 0,
      drift: Math.abs(towardsWest) < 0.35 ? (towardsWest < 0 ? -0.35 : 0.35) : towardsWest,
      precipitation: current?.precipitation ?? 0,
      day: theme === 'day',
    };
  }, [analysis?.sunAltitude, current, kind, palette.stars, theme]);

  // Publish the palette as CSS custom properties (and tint the browser chrome).
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--sky-top', palette.top);
    root.setProperty('--sky-mid', palette.mid);
    root.setProperty('--sky-horizon', palette.horizon);
    root.setProperty('--sky-glow', palette.glow);
    root.setProperty('--sky-glow-strength', palette.glowStrength.toFixed(3));
    root.setProperty('--sky-haze', palette.haze.toFixed(3));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', palette.top);
    // The first colours appear at once; only later changes glide. Otherwise Day opens with dark words on the night sky.
    if (skyRef.current?.dataset.settled === undefined) {
      const frame = window.requestAnimationFrame(() => window.requestAnimationFrame(() => skyRef.current?.setAttribute('data-settled', '')));
      return () => window.cancelAnimationFrame(frame);
    }
  }, [palette]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const clouds = cloudsRef.current;
    if (!canvas || !clouds) return;
    try {
      rendererRef.current = new SkyRenderer(canvas, clouds, scene, animate);
      rendererRef.current.start();
    } catch {
      rendererRef.current = null;
    }
    const onResize = () => rendererRef.current?.resize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      rendererRef.current?.destroy();
      rendererRef.current = null;
    };
    // The renderer is created once; scene changes flow through update().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    rendererRef.current?.update(scene, animate);
  }, [scene, animate]);

  // Sun, moon and clouds belong to the hero: they sink away with it, so no card is ever read against the sun.
  useEffect(() => {
    const onScroll = (event: Event) => {
      const heavens = heavensRef.current;
      const screen = event.target;
      // Only Today itself: neither the ribbon of hours in it, nor a sheet above it, nor another tab.
      if (!heavens || !(screen instanceof HTMLElement) || screen.tagName !== 'SECTION' || useNav.getState().tab !== 'today') return;
      const gone = Math.min(1, Math.max(0, screen.scrollTop / 300));
      heavens.style.opacity = (1 - gone).toFixed(2);
      heavens.style.transform = reduced ? '' : `translate3d(0, ${(-0.5 * Math.min(300, screen.scrollTop)).toFixed(0)}px, 0)`;
    };
    document.addEventListener('scroll', onScroll, { passive: true, capture: true });
    return () => document.removeEventListener('scroll', onScroll, { capture: true });
  }, [reduced]);

  const falling = scene.kind !== 'clear' && scene.kind !== 'partly' && scene.kind !== 'cloudy' && scene.kind !== 'fog';
  const place = { '--body-x': (body?.x ?? palette.glowX).toFixed(3), '--body-h': (body?.height ?? 0).toFixed(3), '--body-strength': (body?.strength ?? 0).toFixed(2), '--clouded': Math.min(1, (scene.clouds?.cover ?? 0) * 2.5).toFixed(2) } as CSSProperties;

  return (
    <div ref={skyRef} className={styles.sky} aria-hidden="true" style={place} data-body={body?.kind} data-away={onToday ? undefined : ''}>
      <div className={styles.gradient} />
      <div className={styles.glow} />
      {/* Stars stand behind the clouds, rain and snow fall in front of them. */}
      <canvas ref={canvasRef} className={falling ? `${styles.canvas} ${styles.front}` : styles.canvas} />
      <div ref={heavensRef} className={styles.heavens}>
        <canvas ref={cloudsRef} className={styles.clouds} data-shown="false" />
        <div className={styles.shade} />
        {/* Last, so it shines through thin clouds; how much of it is left behind thick ones is its own strength. */}
        {body ? <div className={`${styles.body} ${styles[body.kind]}`}>{body.kind === 'moon' && analysis ? <MoonDisc phase={analysis.moon.phase} southern={analysis.forecast.latitude < 0} /> : null}</div> : null}
      </div>
      <div className={styles.haze} />
      <div className={styles.scrim} />
    </div>
  );
}
