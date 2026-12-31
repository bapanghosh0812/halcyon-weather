import { useFirstPlace } from '@/app/firstPlace.ts';
import { useWeather } from '@/app/WeatherProvider.tsx';
import { describeFailure } from '@/core/lib/http.ts';
import { FreshnessNote, LoadErrorState, NoPlaceState, TodaySkeleton } from '../shell/States.tsx';
import { Columns, Screen } from '../shell/Screen.tsx';
import { Hero } from './Hero.tsx';
import { AlertsReminder } from './AlertsReminder.tsx';
import { InstallBanner } from './InstallBanner.tsx';
import { LanguageOffer } from './LanguageOffer.tsx';
import { HourlyStrip } from './HourlyPanel.tsx';
import { ActivitiesPanel, AirPanel, AlertStrip, BriefPanel, OutfitPanel, TipCard } from './Insights.tsx';
import { RainSoonCard } from './RainSoon.tsx';
import { NearCard } from './NearCard.tsx';
import { OfficialWarnings } from './OfficialWarnings.tsx';
import { FeelsTile, HumidityTile, MoonTile, PrecipTile, PressureTile, SunPanel, UvTile, VisibilityTile, WindTile } from './Instruments.tsx';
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
      <Columns
        first={
          <>
            <Hero a={a} />
            <NearCard place={a.place} />
            <OfficialWarnings a={a} />
            <AlertStrip alerts={a.alerts} />
            <RainSoonCard a={a} />
            <LanguageOffer />
            <AlertsReminder />
            <InstallBanner />
            <BriefPanel a={a} />
            <HourlyStrip a={a} hours={a.hours} />
            {/* On phones these two come after the tiles (see `later`). */}
            <div className={styles.later}>
              <OutfitPanel a={a} />
              <ActivitiesPanel a={a} />
            </div>
          </>
        }
        second={
          <>
            <div className={styles.grid}>
              <AirPanel a={a} />
              <UvTile a={a} />
              <WindTile a={a} />
              <SunPanel a={a} />
              <FeelsTile a={a} />
              <HumidityTile a={a} />
              <PrecipTile a={a} />
              <PressureTile a={a} />
              <VisibilityTile a={a} />
              <MoonTile a={a} />
            </div>
            <div className={styles.last}>
              <TipCard />
              <FreshnessNote updatedAt={updatedAt} />
            </div>
          </>
        }
      />
    </Screen>
  );
}
