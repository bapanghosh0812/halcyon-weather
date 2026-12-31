import { AnimatePresence } from 'motion/react';
import { Suspense, type ReactNode } from 'react';
import { lazyRetry } from '@/app/lazyRetry.ts';
import { PartBoundary } from '@/app/PartBoundary.tsx';
import { t } from '@/i18n/active.ts';
import { useNav, type Sheet } from '@/state/nav.ts';
import { SheetSkeleton } from '@/ui/Sheet.tsx';
import { toast } from '@/ui/toast-store.ts';

// Every sheet is its own file, fetched the first time it opens (and kept for offline use by the service worker).
const sheets = () => import('./Sheets.tsx');
const MetricSheet = lazyRetry(() => import('../today/MetricSheet.tsx').then((m) => ({ default: m.MetricSheet })));
const HelpSheet = lazyRetry(() => sheets().then((m) => ({ default: m.HelpSheet })));
const GlossarySheet = lazyRetry(() => sheets().then((m) => ({ default: m.GlossarySheet })));
const PrivacySheet = lazyRetry(() => sheets().then((m) => ({ default: m.PrivacySheet })));
const InstallSheet = lazyRetry(() => sheets().then((m) => ({ default: m.InstallSheet })));
const WhatsNewSheet = lazyRetry(() => sheets().then((m) => ({ default: m.WhatsNewSheet })));
const DaySheet = lazyRetry(() => import('../forecast/DaySheet.tsx').then((m) => ({ default: m.DaySheet })));
const ReportSheet = lazyRetry(() => import('./ReportSheet.tsx').then((m) => ({ default: m.ReportSheet })));
const activity = () => import('../today/ActivitySheet.tsx');
const ActivitySheet = lazyRetry(() => activity().then((m) => ({ default: m.ActivitySheet })));
const ActivitiesPickerSheet = lazyRetry(() => activity().then((m) => ({ default: m.ActivitiesPickerSheet })));
const RainMapSheet = lazyRetry(() => import('../rainmap/RainMapSheet.tsx').then((m) => ({ default: m.RainMapSheet })));
const LanguageSheet = lazyRetry(() => import('../settings/LanguageSheet.tsx').then((m) => ({ default: m.LanguageSheet })));
const SettingsSheet = lazyRetry(() => import('../settings/SettingsSheet.tsx').then((m) => ({ default: m.SettingsSheet })));

function sheetBody(sheet: Sheet, onClose: () => void): ReactNode {
  switch (sheet.kind) {
    case 'metric':
      return <MetricSheet metric={sheet.metric} at={sheet.at} onClose={onClose} />;
    case 'day':
      return <DaySheet dayIndex={sheet.dayIndex} onClose={onClose} />;
    case 'help':
      return <HelpSheet onClose={onClose} />;
    case 'glossary':
      return <GlossarySheet onClose={onClose} />;
    case 'privacy':
      return <PrivacySheet onClose={onClose} />;
    case 'install':
      return <InstallSheet onClose={onClose} />;
    case 'whatsnew':
      return <WhatsNewSheet onClose={onClose} />;
    case 'report':
      return <ReportSheet onClose={onClose} />;
    case 'activity':
      return <ActivitySheet id={sheet.id} onClose={onClose} />;
    case 'activities':
      return <ActivitiesPickerSheet onClose={onClose} />;
    case 'rainmap':
      return <RainMapSheet onClose={onClose} />;
    case 'language':
      return <LanguageSheet onClose={onClose} />;
    case 'settings':
      return <SettingsSheet part={sheet.part} onClose={onClose} />;
  }
}

/** Renders the sheet stack held by the navigation store, animating each in and out. */
export function SheetHost() {
  const stack = useNav((s) => s.sheets);
  const closeSheet = useNav((s) => s.closeSheet);
  const onFail = () => {
    toast(t().shell.partFailed, 'warning');
    closeSheet();
  };
  return (
    <AnimatePresence>
      {stack.map((sheet, index) => (
        <PartBoundary key={`${index}-${sheet.kind}`} onFail={onFail}>
          <Suspense fallback={<SheetSkeleton onClose={closeSheet} />}>{sheetBody(sheet, closeSheet)}</Suspense>
        </PartBoundary>
      ))}
    </AnimatePresence>
  );
}
