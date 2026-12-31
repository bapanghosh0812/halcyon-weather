import { useT } from '@/i18n/react.ts';
import { CardGrid } from '@/ui/Card.tsx';
import { Skeleton } from '@/ui/Skeleton.tsx';
import styles from './TodayScreen.module.css';

const CARD = 22;

/** Today before its first forecast, in the shape of what is coming: place, temperature, hours, cards. */
export function TodaySkeleton() {
  const w = useT().shell;
  return (
    <div className={styles.skeleton} aria-busy="true" aria-label={w.loadingForecast}>
      <div className={styles.skeletonHero}>
        <Skeleton width={148} height={30} />
        <Skeleton width={210} height={13} radius={7} />
        <Skeleton width={170} height={106} radius={CARD} />
        <Skeleton width="74%" height={22} />
        <Skeleton width="56%" height={18} />
      </div>
      <Skeleton height={176} radius={CARD} />
      <Skeleton height={190} radius={CARD} />
      <Skeleton height={226} radius={CARD} />
      <CardGrid>
        <Skeleton height={196} radius={CARD} />
        <Skeleton height={196} radius={CARD} />
      </CardGrid>
    </div>
  );
}
