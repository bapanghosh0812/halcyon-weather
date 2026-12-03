import { AnimatePresence } from 'motion/react';
import { useNav, type Sheet } from '@/state/nav.ts';
import { DaySheet } from '../forecast/DaySheet.tsx';
import { RainMapSheet } from '../rainmap/RainMapSheet.tsx';
import { ActivitiesPickerSheet, ActivitySheet } from '../today/ActivitySheet.tsx';
import { ReportSheet } from './ReportSheet.tsx';
import { GlossarySheet, HelpSheet, InstallSheet, MetricSheet, PrivacySheet, WhatsNewSheet } from './Sheets.tsx';

function renderSheet(sheet: Sheet, key: string, onClose: () => void) {
  switch (sheet.kind) {
    case 'metric':
      return <MetricSheet key={key} metric={sheet.metric} onClose={onClose} />;
    case 'day':
      return <DaySheet key={key} dayIndex={sheet.dayIndex} onClose={onClose} />;
    case 'help':
      return <HelpSheet key={key} onClose={onClose} />;
    case 'glossary':
      return <GlossarySheet key={key} onClose={onClose} />;
    case 'privacy':
      return <PrivacySheet key={key} onClose={onClose} />;
    case 'install':
      return <InstallSheet key={key} onClose={onClose} />;
    case 'whatsnew':
      return <WhatsNewSheet key={key} onClose={onClose} />;
    case 'report':
      return <ReportSheet key={key} onClose={onClose} />;
    case 'activity':
      return <ActivitySheet key={key} id={sheet.id} onClose={onClose} />;
    case 'activities':
      return <ActivitiesPickerSheet key={key} onClose={onClose} />;
    case 'rainmap':
      return <RainMapSheet key={key} onClose={onClose} />;
  }
}

/** Renders the sheet stack held by the navigation store, animating each in and out. */
export function SheetHost() {
  const sheets = useNav((s) => s.sheets);
  const closeSheet = useNav((s) => s.closeSheet);
  return <AnimatePresence>{sheets.map((sheet, index) => renderSheet(sheet, `${index}-${sheet.kind}`, closeSheet))}</AnimatePresence>;
}
