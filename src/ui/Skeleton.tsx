import styles from './Skeleton.module.css';

/** The shape of something still on its way, with the one shimmer of the app. */
export function Skeleton({ height = 16, width = '100%', radius = 10 }: { height?: number | string; width?: number | string; radius?: number }) {
  return <span className={styles.skeleton} style={{ height, width, borderRadius: radius }} aria-hidden="true" />;
}
