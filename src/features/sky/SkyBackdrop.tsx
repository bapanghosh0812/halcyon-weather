import { useEffect, useMemo, useRef } from 'react';
import { useWeather } from '@/app/WeatherProvider.tsx';
import { computeSky } from '@/core/astro/sky.ts';
import { conditionKind } from '@/core/weather/codes.ts';
import { useReducedMotion, useResolvedTheme } from '@/hooks/useDevice.ts';
import { usePrefs } from '@/state/prefs.ts';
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
  const canvasRef = useRef<HTMLCanvasElement>(null);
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

  const scene: SkyScene = useMemo(
    () => ({
      kind,
      stars: palette.stars,
      cloud: (current?.cloudCover ?? 10) / 100,
      wind: current?.windSpeed ?? 0,
      precipitation: current?.precipitation ?? 0,
      night: palette.isNight,
      day: theme === 'day',
    }),
    [kind, palette.stars, palette.isNight, current?.cloudCover, current?.windSpeed, current?.precipitation, theme],
  );

  // Publish the palette as CSS custom properties (and tint the browser chrome).
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--sky-top', palette.top);
    root.setProperty('--sky-mid', palette.mid);
    root.setProperty('--sky-horizon', palette.horizon);
    root.setProperty('--sky-glow', palette.glow);
    root.setProperty('--sky-glow-strength', palette.glowStrength.toFixed(3));
    root.setProperty('--sky-glow-x', `${(palette.glowX * 100).toFixed(1)}%`);
    root.setProperty('--sky-glow-y', `${(palette.glowY * 100).toFixed(1)}%`);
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
    if (!canvas) return;
    try {
      rendererRef.current = new SkyRenderer(canvas, scene, animate);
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

  return (
    <div ref={skyRef} className={styles.sky} aria-hidden="true">
      <div className={styles.gradient} />
      <div className={styles.glow} />
      <canvas ref={canvasRef} className={styles.canvas} />
      <div className={styles.haze} />
      <div className={styles.scrim} />
    </div>
  );
}
