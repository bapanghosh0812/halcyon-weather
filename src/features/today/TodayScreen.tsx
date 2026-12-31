import { useFirstPlace } from '@/app/firstPlace.ts';
import { useWeather } from '@/app/WeatherProvider.tsx';
import type { Analysis } from '@/core/insights/analyze.ts';
import { describeFailure } from '@/core/lib/http.ts';
import { CardGrid } from '@/ui/Card.tsx';
import { Notice } from '@/ui/Notice.tsx';
import { FreshnessNote, LoadErrorState, NoPlaceState } from '../shell/States.tsx';
import { Columns, Screen } from '../shell/Screen.tsx';
import { Hero } from './Hero.tsx';
import { HourlyStrip } from './HourlyPanel.tsx';
import { DaysPreview } from './DaysPreview.tsx';
import { ActivitiesPanel, AirPanel, AlertStrip, BriefPanel, OutfitPanel, TipCard } from './Insights.tsx';
import { FeelsTile, HumidityTile, MoonTile, PressureTile, RainCard, SunTile, UvTile, VisibilityTile, WindTile } from './Instruments.tsx';
import { useOffer } from './offers.tsx';
import { OfficialWarnings } from './OfficialWarnings.tsx';
import { RainSoonCard } from './RainSoon.tsx';
import { TodaySkeleton } from './TodaySkeleton.tsx';
import styles from './TodayScreen.module.css';
import { fill } from '@/i18n/active.ts';
import { useT } from '@/i18n/react.ts';

export function TodayScreen() {
  const { analysis: a, isLoading, error, refetch, updatedAt, hasPlace } = useWeather();
  const asking = useFirstPlace((s) => s.asking);
  const w = useT();

  if (!hasPlace && asking) {
    return (
      <Screen label={w.tabs.today}>
        <TodaySkeleton />
      </Screen>
    );
  }
  if (!hasPlace) {
    return (
      <Screen label={w.tabs.today}>
        <NoPlaceState />
      </Screen>
    );
  }
  if (!a) {
    return (
      <Screen label={w.tabs.today} onRefresh={refetch}>
        {isLoading || !error ? <TodaySkeleton /> : <LoadErrorState message={describeFailure(error)} onRetry={() => void refetch()} />}
      </Screen>
    );
  }

  return (
    <Screen label={fill(w.hero.todayIn, { place: a.place.name })} onRefresh={refetch} wide>
      <Today a={a} updatedAt={updatedAt} />
    </Screen>
  );
}

/**
 * The order of the page: what the sky does now, what is dangerous or wet in
 * the next hours, the hours, then the day in words and everything else. The
 * first three fit on one phone screen.
 */
function Today({ a, updatedAt }: { a: Analysis; updatedAt: number | null }) {
  const offer = useOffer(a.place);
  // An official warning already stands on top, and its sheet lists these as well: then the hours come first.
  const urgent = a.alerts[0]?.level === 'warning' && a.officialWarnings.length === 0;
  return (
    <Columns
      first={
        <>
          <Hero a={a} />
          <OfficialWarnings a={a} />
          <RainSoonCard a={a} />
          {urgent ? <AlertStrip alerts={a.alerts} /> : null}
          <HourlyStrip a={a} hours={a.hours} />
          {urgent ? null : <AlertStrip alerts={a.alerts} />}
          {offer ? <Notice {...offer} /> : null}
          <BriefPanel a={a} />
          <DaysPreview a={a} />
          {/* On phones these two come after the instruments (see `later`). */}
          <div className={styles.later}>
            <OutfitPanel a={a} />
            <ActivitiesPanel a={a} />
          </div>
        </>
      }
      second={
        <>
          <CardGrid>
            <AirPanel a={a} />
            <RainCard a={a} />
            <FeelsTile a={a} />
            <HumidityTile a={a} />
            <UvTile a={a} />
            <WindTile a={a} />
            <SunTile a={a} />
            <MoonTile a={a} />
            <PressureTile a={a} />
            <VisibilityTile a={a} />
          </CardGrid>
          <div className={styles.last}>
            {offer ? null : <TipCard />}
            <FreshnessNote updatedAt={updatedAt} source={a.forecast.source} />
          </div>
        </>
      }
    />
  );
}
