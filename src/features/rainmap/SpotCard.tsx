import { useQuery, useQueryClient } from '@tanstack/react-query';
import { spotOrBackup } from './backup.ts';
import { X } from 'lucide-react';
import type { Analysis } from '@/core/insights/analyze.ts';
import { between, mmOf, rainCodeAt, SNOW_BIT, type RainFrame } from '@/core/weather/radar.ts';
import { amountText, directionName, isSnowCode, spotText } from '@/core/weather/rain.ts';
import { fill } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';
import type { Spot } from './streetMap.ts';
import styles from './RainMapSheet.module.css';

/** What a tap on the map answers: where that is, whether it rains there, and what the next hours bring. */
export function SpotCard({ a, spot, frame, hour, hourLabel, onClose }: { a: Analysis; spot: Spot; frame: RainFrame | null; hour: number; hourLabel: (time: number) => string; onClose: () => void }) {
  const words = useT();
  const w = words.rainMap;
  const key = [spot.latitude.toFixed(2), spot.longitude.toFixed(2)];
  const client = useQueryClient();
  const hours = useQuery({
    queryKey: ['rain-spot', ...key, hour],
    queryFn: ({ signal }) => spotOrBackup(client, spot.latitude, spot.longitude, hour, signal),
    staleTime: 15 * 60_000,
    gcTime: 15 * 60_000,
    retry: 1,
    meta: { persist: false },
  });
  const radar = frame?.kind === 'radar' ? frame : null;
  const measured = useQuery({
    queryKey: ['rain-spot-now', ...key, radar?.time],
    queryFn: ({ signal }) => rainCodeAt(radar as RainFrame, spot.latitude, spot.longitude, signal),
    enabled: radar !== null,
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    meta: { persist: false },
  });

  const { distanceKm, bearing } = between(a.place, spot);
  const code = measured.data ?? null;
  const next = hours.data;
  const now = code !== null ? amountText(mmOf(code), (code & SNOW_BIT) > 0) : next ? amountText(next.rain[0] ?? 0, isSnowCode(next.codes[0] ?? -1)) : null;
  const most = Math.max(4, ...(next?.rain ?? []));
  return (
    <div className={styles.card} role="status">
      <div className={styles.cardHead}>
        <div>
          <p className={styles.cardName}>{spot.name ? fill(w.near, { place: spot.name }) : `${spot.latitude.toFixed(2)}, ${spot.longitude.toFixed(2)}`}</p>
          {distanceKm >= 1 ? <p className={styles.cardWhere}>{fill(words.rain.where, { distance: a.fmt.distance(Math.round(distanceKm) * 1000), direction: directionName(bearing) })}</p> : null}
        </div>
        <button type="button" aria-label={words.common.close} onClick={onClose}>
          <X aria-hidden="true" />
        </button>
      </div>
      <p className={styles.cardNow}>{now ? `${words.common.now}: ${now}` : hours.isError ? w.failed : w.reading}</p>
      {next ? (
        <>
          <p className={styles.cardNext}>{spotText(next, { distance: a.fmt.distance, hour: hourLabel }, code === null ? null : code > 0)}</p>
          {next.rain.some((mm) => mm >= 0.1) ? (
            <div className={styles.cardBars} dir="ltr" aria-hidden="true">
              {next.rain.map((mm, i) => (
                <span key={next.times[i]} style={{ height: `${mm < 0.1 ? 0 : Math.max(8, Math.sqrt(mm / most) * 100)}%` }} />
              ))}
              <small>{hourLabel(next.times[0] as number)}</small>
              <small>{hourLabel(next.times[next.times.length - 1] as number)}</small>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
