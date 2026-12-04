import { AnimatePresence } from 'motion/react';
import { lazy, Suspense, type ReactNode } from 'react';
import { useNav, type Sheet } from '@/state/nav.ts';

// Every sheet is its own file, fetched the first time it opens (and kept for offline use by the service worker).
const sheets = () => import('./Sheets.tsx');
const MetricSheet = lazy(() => sheets().then((m) => ({ default: m.MetricSheet })));
const HelpSheet = lazy(() => sheets().then((m) => ({ default: m.HelpSheet })));
const GlossarySheet = lazy(() => sheets().then((m) => ({ default: m.GlossarySheet })));
const PrivacySheet = lazy(() => sheets().then((m) => ({ default: m.PrivacySheet })));
const InstallSheet = lazy(() => sheets().then((m) => ({ default: m.InstallSheet })));
const WhatsNewSheet = lazy(() => sheets().then((m) => ({ default: m.WhatsNewSheet })));
const DaySheet = lazy(() => import('../forecast/DaySheet.tsx').then((m) => ({ default: m.DaySheet })));
const ReportSheet = lazy(() => import('./ReportSheet.tsx').then((m) => ({ default: m.ReportSheet })));
const activity = () => import('../today/ActivitySheet.tsx');
const ActivitySheet = lazy(() => activity().then((m) => ({ default: m.ActivitySheet })));
const ActivitiesPickerSheet = lazy(() => activity().then((m) => ({ default: m.ActivitiesPickerSheet })));
const RainMapSheet = lazy(() => import('../rainmap/RainMapSheet.tsx').then((m) => ({ default: m.RainMapSheet })));
const LanguageSheet = lazy(() => import('../settings/LanguageSheet.tsx').then((m) => ({ default: m.LanguageSheet })));

function sheetBody(sheet: Sheet, onClose: () => void): ReactNode {
  switch (sheet.kind) {
    case 'metric':
      return <MetricSheet metric={sheet.metric} onClose={onClose} />;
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
  }
}

/** Renders the sheet stack held by the navigation store, animating each in and out. */
export function SheetHost() {
  const stack = useNav((s) => s.sheets);
  const closeSheet = useNav((s) => s.closeSheet);
  return (
    <AnimatePresence>
      {stack.map((sheet, index) => (
        <Suspense key={`${index}-${sheet.kind}`} fallback={null}>
          {sheetBody(sheet, closeSheet)}
        </Suspense>
      ))}
    </AnimatePresence>
  );
}
