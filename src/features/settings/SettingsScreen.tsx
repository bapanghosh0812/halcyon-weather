import { Bell, BookOpen, Database, Download, FileText, Flag, Gift, HelpCircle, Languages, MapPin, Palette, PlayCircle, RefreshCw, Ruler, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { LANG_INFO } from '@shared/langs.ts';
import { useUpdates } from '@/app/updates.ts';
import { notificationPermission } from '@/core/notify/push.ts';
import { unitLabel } from '@/core/weather/units.ts';
import { useAiStatus } from '@/hooks/useAssistant.ts';
import { useAlertPlace } from '@/hooks/useAlerts.ts';
import { useInstall } from '@/hooks/useDevice.ts';
import { useLocationPermission } from '@/hooks/useLocationSync.ts';
import { useNav, type SettingsPart } from '@/state/nav.ts';
import { usePlaces } from '@/state/places.ts';
import { usePrefs } from '@/state/prefs.ts';
import { Row, RowGroup } from '@/ui/Rows.tsx';
import { PageHeader, Screen } from '../shell/Screen.tsx';
import styles from './Settings.module.css';
import { leftToRight } from '@/i18n/active.ts';
import { useLang, useT } from '@/i18n/react.ts';

/** Every setting on one screen: what it is and how it stands now. A row opens its choices. */
export function SettingsScreen() {
  const { units, theme, accent, alerts, ai } = usePrefs();
  const openSheet = useNav((s) => s.openSheet);
  const startTour = useNav((s) => s.startTour);
  const gps = usePlaces((s) => s.gps);
  const permission = useLocationPermission();
  const alertPlace = useAlertPlace();
  const status = useAiStatus();
  const updateReady = useUpdates((s) => s.available);
  const install = useInstall();
  const lang = useLang();
  const words = useT();
  const w = words.settings;

  const open = (part: SettingsPart) => () => openSheet({ kind: 'settings', part });
  const location = gps ? gps.name : permission === 'granted' ? w.allowed : w.off;
  const alertsOn = alerts.enabled && notificationPermission() === 'granted';

  return (
    <Screen label={w.title} wide>
      <PageHeader title={w.title} />
      <div className={styles.layout}>
        <div className={styles.stack}>
          <RowGroup>
            <Row icon={<Languages />} title={w.languageTitle} value={LANG_INFO[lang].name} onOpen={() => openSheet({ kind: 'language' })} />
            <Row icon={<MapPin />} title={w.locationTitle} value={location} onOpen={open('location')} />
            <Row icon={<Bell />} title={w.alertsTitle} value={alertsOn ? (alertPlace?.name ?? w.on) : w.off} onOpen={open('alerts')} />
          </RowGroup>
          <RowGroup>
            <Row icon={<Ruler />} title={w.unitsTitle} value={`${leftToRight(`°${units.temperature.toUpperCase()}`)} · ${units.wind === 'kn' ? w.knots : unitLabel(units.wind)} · ${unitLabel(units.precipitation)}`} onOpen={open('units')} />
            <Row icon={<Palette />} title={w.appearance} value={`${w[theme]} · ${w.accents[accent]}`} onOpen={open('appearance')} />
            <Row icon={<Sparkles />} title={w.aiTitle} value={ai.cloud && status.data?.enabled ? words.assistant.cloud : words.assistant.device} onOpen={open('ai')} />
          </RowGroup>
          <RowGroup>
            <Row icon={<ShieldCheck />} title={w.privacySecurity} note={w.privacySecurityHint} onOpen={() => openSheet({ kind: 'privacy' })} />
            <Row icon={<Trash2 />} title={w.privacyTitle} note={`${w.clearChat} · ${w.reset}`} onOpen={open('data')} />
            <Row icon={<FileText />} title={w.policy} href="/privacy" />
            <Row icon={<Database />} title={w.sourcesTitle} onOpen={open('sources')} />
          </RowGroup>
        </div>
        <div className={styles.stack}>
          <RowGroup>
            <Row icon={<RefreshCw />} title={w.updatesTitle} value={updateReady ? w.updateNow : __APP_VERSION__} lit={updateReady} onOpen={open('updates')} />
            <Row icon={<Gift />} title={w.whatsNew} onOpen={() => openSheet({ kind: 'whatsnew' })} />
          </RowGroup>
          <RowGroup title={w.helpTitle}>
            {!install.installed ? <Row icon={<Download />} title={w.install} note={w.installHint} onOpen={() => openSheet({ kind: 'install' })} /> : null}
            <Row icon={<HelpCircle />} title={w.helpCentre} note={w.helpCentreHint} onOpen={() => openSheet({ kind: 'help' })} />
            <Row icon={<BookOpen />} title={w.glossary} note={w.glossaryHint} onOpen={() => openSheet({ kind: 'glossary' })} />
            <Row icon={<PlayCircle />} title={w.replay} onOpen={startTour} />
            <Row icon={<Flag />} title={words.sheets.report} onOpen={() => openSheet({ kind: 'report' })} />
          </RowGroup>
          <footer className={styles.about}>
            <img src="/logo-mark.png" alt="" width={44} height={44} className={styles.aboutMark} />
            <p className={styles.aboutName}>Halcyon {__APP_VERSION__}</p>
            <p>{w.madeBy}</p>
          </footer>
        </div>
      </div>
    </Screen>
  );
}
