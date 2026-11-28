import type { IconKey } from '@/core/weather/codes.ts';
import styles from './WeatherIcon.module.css';

interface WeatherIconProps {
  icon: IconKey;
  size?: number;
  animated?: boolean;
  title?: string;
  className?: string;
}

const CLOUD = 'M14.5 37h20a8 8 0 0 0 .9-15.95A11 11 0 0 0 14.6 23.6 6.75 6.75 0 0 0 14.5 37z';
const CLOUD_HIGH = 'M14.5 30h20a8 8 0 0 0 .9-15.95A11 11 0 0 0 14.6 16.6 6.75 6.75 0 0 0 14.5 30z';
const MOON = 'M33.6 27.2A11.5 11.5 0 1 1 20.8 14.4a9 9 0 0 0 12.8 12.8z';

function Sun({ cx = 24, cy = 24, r = 8, rays = true }: { cx?: number; cy?: number; r?: number; rays?: boolean }) {
  const rayIn = r + 4;
  const rayOut = r + 7.5;
  return (
    <g>
      <circle cx={cx} cy={cy} r={r + 5} className={styles.sunGlow} />
      {rays ? (
        <g className={styles.rays} style={{ transformOrigin: `${cx}px ${cy}px` }}>
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i * Math.PI) / 4;
            return (
              <line
                key={i}
                x1={cx + Math.cos(a) * rayIn}
                y1={cy + Math.sin(a) * rayIn}
                x2={cx + Math.cos(a) * rayOut}
                y2={cy + Math.sin(a) * rayOut}
                className={styles.ray}
              />
            );
          })}
        </g>
      ) : null}
      <circle cx={cx} cy={cy} r={r} className={styles.sun} />
    </g>
  );
}

function Moon({ transform }: { transform?: string }) {
  return (
    <g transform={transform}>
      <path d={MOON} className={styles.moon} />
    </g>
  );
}

function Drops({ count, heavy = false }: { count: number; heavy?: boolean }) {
  const xs = count === 2 ? [19, 29] : count === 3 ? [17, 24, 31] : [14, 19.5, 25, 30.5, 36];
  return (
    <g className={styles.drops}>
      {xs.slice(0, count).map((x, i) => (
        <line key={x} x1={x} y1={34} x2={x - 2.2} y2={heavy ? 42 : 40} className={styles.drop} style={{ animationDelay: `${i * 0.22}s` }} />
      ))}
    </g>
  );
}

function Flakes() {
  return (
    <g className={styles.flakes}>
      {[17, 24, 31].map((x, i) => (
        <g key={x} transform={`translate(${x} ${37 + (i % 2) * 3})`}>
          <g className={styles.flake} style={{ animationDelay: `${i * 0.5}s` }}>
            <line x1={-2.6} y1={0} x2={2.6} y2={0} />
            <line x1={-1.3} y1={-2.25} x2={1.3} y2={2.25} />
            <line x1={-1.3} y1={2.25} x2={1.3} y2={-2.25} />
          </g>
        </g>
      ))}
    </g>
  );
}

export function WeatherIcon({ icon, size = 40, animated = false, title, className }: WeatherIconProps) {
  const classes = [styles.icon, animated ? styles.animated : '', className ?? ''].join(' ');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={classes} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {icon === 'sun' && <Sun />}
      {icon === 'moon' && <Moon />}
      {icon === 'sun-cloud' && (
        <>
          <Sun cx={18} cy={18} r={6.5} />
          <path d={CLOUD} className={styles.cloud} transform="translate(3 0)" />
        </>
      )}
      {icon === 'moon-cloud' && (
        <>
          <Moon transform="translate(-6 -6) scale(0.82)" />
          <path d={CLOUD} className={styles.cloud} transform="translate(3 0)" />
        </>
      )}
      {icon === 'cloud' && (
        <>
          <path d={CLOUD} className={styles.cloudBack} transform="translate(-5 -7) scale(0.85)" />
          <path d={CLOUD} className={`${styles.cloud} ${styles.drift}`} />
        </>
      )}
      {icon === 'fog' && (
        <>
          <path d={CLOUD_HIGH} className={styles.cloudDim} />
          <g className={styles.fog}>
            <line x1={11} y1={34} x2={37} y2={34} />
            <line x1={15} y1={39} x2={33} y2={39} />
            <line x1={19} y1={44} x2={29} y2={44} />
          </g>
        </>
      )}
      {icon === 'drizzle' && (
        <>
          <path d={CLOUD_HIGH} className={styles.cloud} />
          <g className={styles.drizzle}>
            {[18, 24, 30].map((x, i) => (
              <line key={x} x1={x} y1={35} x2={x - 1} y2={37.5} className={styles.drop} style={{ animationDelay: `${i * 0.3}s` }} />
            ))}
          </g>
        </>
      )}
      {icon === 'rain' && (
        <>
          <path d={CLOUD_HIGH} className={styles.cloud} />
          <Drops count={3} />
        </>
      )}
      {icon === 'heavy-rain' && (
        <>
          <path d={CLOUD_HIGH} className={styles.cloudHeavy} />
          <Drops count={5} heavy />
        </>
      )}
      {icon === 'sleet' && (
        <>
          <path d={CLOUD_HIGH} className={styles.cloud} />
          <Drops count={2} />
          <circle cx={24} cy={41} r={1.6} className={styles.pellet} />
        </>
      )}
      {icon === 'snow' && (
        <>
          <path d={CLOUD_HIGH} className={styles.cloud} />
          <Flakes />
        </>
      )}
      {icon === 'storm' && (
        <>
          <path d={CLOUD_HIGH} className={styles.cloudHeavy} />
          <path d="M25.5 29 19 38.5h5l-2.5 8 8.5-11h-5.2l2.7-6.5z" className={styles.bolt} />
          <line x1={14} y1={34} x2={12.6} y2={38.5} className={styles.drop} />
          <line x1={35} y1={34} x2={33.6} y2={38.5} className={styles.drop} style={{ animationDelay: '0.4s' }} />
        </>
      )}
    </svg>
  );
}
