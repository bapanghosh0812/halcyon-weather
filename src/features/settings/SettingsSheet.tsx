import { Download, LocateFixed, Moon, RefreshCw, SunMedium } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AI_LANGUAGE_LABELS, AI_LANGUAGES, type AiLanguage } from '@shared/ai-contract.ts';
import { LANG_INFO } from '@shared/langs.ts';
import { resetApp } from '@/app/resetApp.ts';
import { checkForUpdates, installUpdate, useUpdates } from '@/app/updates.ts';
import { alertsSupport, notificationPermission } from '@/core/notify/push.ts';
import { relativeFromNow } from '@/core/weather/time.ts';
import { unitLabel } from '@/core/weather/units.ts';
import { stopAlerts, turnOnAlerts, useAlertPlace, useNotifyStatus } from '@/hooks/useAlerts.ts';
import { useAiStatus } from '@/hooks/useAssistant.ts';
import { isIos, useHaptics } from '@/hooks/useDevice.ts';
import { useGeolocation } from '@/hooks/useGeolocation.ts';
import { useLocationPermission } from '@/hooks/useLocationSync.ts';
import { useChat } from '@/state/chat.ts';
import { useNav, type SettingsPart } from '@/state/nav.ts';
import { usePlaces } from '@/state/places.ts';
import { usePrefs, type Accent, type ThemePref } from '@/state/prefs.ts';
import { Button } from '@/ui/Button.tsx';
import { Field, Segmented, Switch } from '@/ui/Controls.tsx';
import { Linked } from '@/ui/Linked.tsx';
import { Row, RowGroup } from '@/ui/Rows.tsx';
import { Sheet } from '@/ui/Sheet.tsx';
import { toast } from '@/ui/toast-store.ts';
import styles from './Settings.module.css';
import { fill } from '@/i18n/active.ts';
import { useLang, useT } from '@/i18n/react.ts';

const PARTS: Record<SettingsPart, () => ReactNode> = {
  location: LocationPart,
  alerts: AlertsPart,
  units: UnitsPart,
  appearance: AppearancePart,
  ai: AssistantPart,
  updates: UpdatesPart,
  data: DataPart,
  sources: SourcesPart,
};

/** The choices behind one row of Settings. Every change applies at once; closing the sheet is all there is to do. */
export function SettingsSheet({ part, onClose }: { part: SettingsPart; onClose: () => void }) {
  const w = useT().settings;
  const title = { location: w.locationTitle, alerts: w.alertsTitle, units: w.unitsTitle, appearance: w.appearance, ai: w.aiTitle, updates: w.updatesTitle, data: w.privacyTitle, sources: w.sourcesTitle }[part];
  const Part = PARTS[part];
  return (
    <Sheet onClose={onClose} title={title}>
      <div className={styles.part}>
        <Part />
      </div>
    </Sheet>
  );
}

function LocationPart() {
  const permission = useLocationPermission();
  const autoLocate = usePrefs((s) => s.autoLocate);
  const setAutoLocate = usePrefs((s) => s.setAutoLocate);
  const gps = usePlaces((s) => s.gps);
  const updatedAt = usePlaces((s) => s.gpsUpdatedAt);
  const geo = useGeolocation();
  const w = useT().settings;
  const words = useT();

  const status =
    permission === 'granted' ? w.allowed : permission === 'denied' ? w.blocked : permission === 'unsupported' ? w.unsupported : w.notYet;

  return (
    <>
      <div className={styles.locationRow}>
        <div>
          <p className={styles.locationTitle}>{gps ? gps.name : words.places.current}</p>
          <p className={styles.locationStatus}>{gps && updatedAt ? fill(w.updatedAgo, { status, time: relativeFromNow(updatedAt) }) : status}</p>
        </div>
        <Button size="sm" icon={<LocateFixed />} onClick={() => void geo.locate()} disabled={geo.status === 'locating' || permission === 'unsupported'}>
          {geo.status === 'locating' ? w.locating : w.locateMe}
        </Button>
      </div>
      {geo.message ? <p className={styles.locationHelp}>{geo.message}</p> : null}
      {permission === 'denied' ? (
        <p className={styles.locationHelp}>
          {isIos() ? w.iosHelp : w.androidHelp}
        </p>
      ) : null}
      <Switch
        label={w.autoLocate}
        description={w.autoLocateHint}
        checked={autoLocate}
        onChange={setAutoLocate}
      />
    </>
  );
}

function AlertsPart() {
  const alerts = usePrefs((s) => s.alerts);
  const setAlerts = usePrefs((s) => s.setAlerts);
  const place = useAlertPlace();
  const status = useNotifyStatus();
  const openSheet = useNav((s) => s.openSheet);
  const [working, setWorking] = useState(false);
  const support = alertsSupport();
  const permission = notificationPermission();
  const configured = status.data?.enabled === true && Boolean(status.data.publicKey);
  const words = useT();
  const w = words.settings;

  if (support === 'unsupported') {
    return (
      <>
        <p className={styles.locationHelp}>{w.alertsUnsupported}</p>
      </>
    );
  }
  if (support === 'needs-install') {
    return (
      <>
        <p className={styles.locationHelp}>{w.alertsNeedInstall}</p>
        <Row icon={<Download />} title={w.addToHome} onOpen={() => openSheet({ kind: 'install' })} />
      </>
    );
  }

  const toggle = async (on: boolean) => {
    if (working) return;
    if (!on) {
      setWorking(true);
      await stopAlerts();
      usePrefs.getState().setAlertsOptedOut(true);
      setWorking(false);
      toast(w.alertsOff);
      return;
    }
    if (!place) {
      toast(words.alertsOn.noPlace, 'warning');
      return;
    }
    if (status.data && !configured) {
      toast(words.alertsOn.notOnServer, 'warning');
      return;
    }
    setWorking(true);
    try {
      const result = await turnOnAlerts(status.data?.enabled ? status.data.publicKey : undefined);
      if (result.ok) toast(fill(w.alertsOnFor, { place: result.placeName }), 'success');
      else toast(result.message, 'warning');
    } finally {
      setWorking(false);
    }
  };

  return (
    <>
      <Switch
        label={w.weatherAlerts}
        description={
          !status.data && status.isError
            ? w.serverDown
            : !status.data
              ? w.checking
              : !configured
                ? w.notSetUp
                : place
                ? fill(w.alertsFor, { place: place.name })
                : w.addPlaceFirst
        }
        checked={alerts.enabled && permission === 'granted'}
        disabled={working || (status.data !== undefined && !configured && !alerts.enabled)}
        onChange={(on) => void toggle(on)}
      />
      {permission === 'denied' ? (
        <p className={styles.locationHelp}>{w.notificationsBlocked}</p>
      ) : null}
      {alerts.enabled && permission === 'granted' ? (
        <>
          <Switch label={w.briefs} description={w.briefsHint} checked={alerts.briefs} onChange={(briefs) => setAlerts({ briefs })} />
          <Switch label={w.rainSoon} description={w.rainSoonHint} checked={alerts.rain} onChange={(rain) => setAlerts({ rain })} />
          <Switch label={w.storms} description={w.stormsHint} checked={alerts.severe} onChange={(severe) => setAlerts({ severe })} />
          <Switch label={w.poorAir} description={w.poorAirHint} checked={alerts.air} onChange={(air) => setAlerts({ air })} />
        </>
      ) : null}
      <p className={styles.fine}>{w.alertsNote}</p>
    </>
  );
}

function UnitsPart() {
  const prefs = usePrefs();
  const u = prefs.units;
  const w = useT().settings;
  return (
    <>
      <Field label={w.temperature}>
        <Segmented label={w.temperatureUnit} value={u.temperature} onChange={(temperature) => prefs.setUnits({ temperature })} options={[{ value: 'c', label: '°C' }, { value: 'f', label: '°F' }]} />
      </Field>
      <Field label={w.wind}>
        <Segmented
          label={w.windUnit}
          value={u.wind}
          onChange={(wind) => prefs.setUnits({ wind })}
          options={[
            { value: 'kmh', label: unitLabel('kmh') },
            { value: 'mph', label: unitLabel('mph') },
            { value: 'ms', label: unitLabel('ms') },
            { value: 'kn', label: w.knots },
          ]}
        />
      </Field>
      <Field label={w.rain}>
        <Segmented label={w.rainUnit} value={u.precipitation} onChange={(precipitation) => prefs.setUnits({ precipitation })} options={[{ value: 'mm', label: w.millimetres }, { value: 'in', label: w.inches }]} />
      </Field>
      <Field label={w.pressure}>
        <Segmented label={w.pressureUnit} value={u.pressure} onChange={(pressure) => prefs.setUnits({ pressure })} options={[{ value: 'hpa', label: unitLabel('hpa') }, { value: 'inhg', label: unitLabel('inhg') }, { value: 'mmhg', label: unitLabel('mmhg') }]} />
      </Field>
      <Field label={w.distance}>
        <Segmented label={w.distanceUnit} value={u.distance} onChange={(distance) => prefs.setUnits({ distance })} options={[{ value: 'km', label: w.kilometres }, { value: 'mi', label: w.miles }]} />
      </Field>
      <Field label={w.aqiScale} hint={prefs.aqiScale === 'auto' ? w.aqiAutoHint : undefined}>
        <Segmented
          label={w.aqiScale}
          value={prefs.aqiScale}
          onChange={prefs.setAqiScale}
          options={[
            { value: 'auto', label: w.auto },
            { value: 'in', label: w.india },
            { value: 'eu', label: w.europe },
            { value: 'us', label: w.us },
          ]}
        />
      </Field>
      <Field label={w.clock}>
        <Segmented label={w.clockFormat} value={u.timeFormat} onChange={(timeFormat) => prefs.setUnits({ timeFormat })} options={[{ value: '12h', label: w.hour12 }, { value: '24h', label: w.hour24 }]} />
      </Field>
    </>
  );
}

const ACCENTS: { id: Accent; color: string }[] = [
  { id: 'halo', color: '#f2c98b' },
  { id: 'platinum', color: '#dbe3ec' },
  { id: 'rose', color: '#f2b8ae' },
  { id: 'jade', color: '#9fd9c3' },
];

const THEMES: ThemePref[] = ['device', 'day', 'night'];

function AppearancePart() {
  const prefs = usePrefs();
  const haptic = useHaptics();
  const w = useT().settings;
  return (
    <>
      <Field label={w.theme} hint={prefs.theme === 'device' ? w.themeHint : undefined}>
        <div className={styles.themes} role="radiogroup" aria-label={w.theme}>
          {THEMES.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={prefs.theme === id}
              className={prefs.theme === id ? `${styles.theme} ${styles.chosen}` : styles.theme}
              onClick={() => {
                haptic('select');
                prefs.setTheme(id);
              }}
            >
              <span className={styles.themeSky} data-sky={id} aria-hidden="true">
                {id === 'night' ? null : <SunMedium />}
                {id === 'day' ? null : <Moon />}
              </span>
              {w[id]}
            </button>
          ))}
        </div>
      </Field>
      <Field label={w.accent}>
        <div className={styles.swatches} role="radiogroup" aria-label={w.accentColour}>
          {ACCENTS.map((accent) => (
            <button
              key={accent.id}
              type="button"
              role="radio"
              aria-checked={prefs.accent === accent.id}
              className={prefs.accent === accent.id ? `${styles.swatch} ${styles.chosen}` : styles.swatch}
              onClick={() => {
                haptic('select');
                prefs.setAccent(accent.id);
              }}
            >
              <span className={styles.swatchColor} style={{ background: accent.color }} />
              {w.accents[accent.id]}
            </button>
          ))}
        </div>
      </Field>
      <Field label={w.sky} hint={w.skyHint}>
        <Segmented label={w.skyStyle} value={prefs.sky} onChange={prefs.setSky} options={[{ value: 'live', label: w.live }, { value: 'still', label: w.still }]} />
      </Field>
      <Field label={w.motion}>
        <Segmented label={w.motion} value={prefs.motion} onChange={prefs.setMotion} options={[{ value: 'system', label: w.followDevice }, { value: 'reduced', label: w.reduced }]} />
      </Field>
      <Switch label={w.haptics} description={w.hapticsHint} checked={prefs.haptics} onChange={prefs.setHaptics} />
    </>
  );
}

function AssistantPart() {
  const prefs = usePrefs();
  const status = useAiStatus();
  const lang = useLang();
  const w = useT().settings;
  const cloudDescription = status.data?.enabled ? w.cloudOn : status.data ? w.cloudMissing : status.isError ? w.cloudDown : w.checking;
  return (
    <>
      <Switch label={w.cloudAi} description={cloudDescription} checked={prefs.ai.cloud && status.data?.enabled === true} disabled={!status.data?.enabled} onChange={(cloud) => prefs.setAi({ cloud })} />
      <Field label={w.tone}>
        <Segmented label={w.assistantTone} value={prefs.ai.tone} onChange={(tone) => prefs.setAi({ tone })} options={[{ value: 'concise', label: w.tones.concise }, { value: 'warm', label: w.tones.warm }, { value: 'poetic', label: w.tones.poetic }]} />
      </Field>
      <Field label={w.replyLanguage}>
        <select className={styles.select} value={prefs.ai.language} onChange={(event) => prefs.setAi({ language: event.target.value as AiLanguage | 'app' })} aria-label={w.replyLanguage}>
          <option value="app">{fill(w.sameAsApp, { language: LANG_INFO[lang].name })}</option>
          {AI_LANGUAGES.map((code) => (
            <option key={code} value={code}>
              {AI_LANGUAGE_LABELS[code]}
            </option>
          ))}
        </select>
      </Field>
      <Switch label={w.readAloud} description={w.readAloudHint} checked={prefs.ai.speakReplies} onChange={(speakReplies) => prefs.setAi({ speakReplies })} />
      <p className={styles.fine}>{w.aiNote}</p>
    </>
  );
}

function UpdatesPart() {
  const status = useUpdates((s) => s.status);
  const available = useUpdates((s) => s.available);
  const lastCheckedAt = useUpdates((s) => s.lastCheckedAt);
  const haptic = useHaptics();
  const busy = status === 'checking' || status === 'updating';
  const w = useT().settings;

  const detail =
    status === 'checking'
      ? w.checkingVersion
      : status === 'updating'
        ? w.installing
        : available
          ? w.ready
          : status === 'error'
            ? w.updateError
            : status === 'unsupported'
              ? w.autoInstalled
              : lastCheckedAt
                ? fill(w.upToDate, { time: relativeFromNow(lastCheckedAt) })
                : w.autoUpdates;

  const onCheck = async () => {
    haptic('tap');
    if (available) {
      void installUpdate();
      return;
    }
    const result = await checkForUpdates({ manual: true });
    if (result === 'available') {
      toast(w.foundInstalling, 'success');
      void installUpdate();
    } else if (result === 'current') {
      toast(w.latest, 'success');
    } else if (result === 'unsupported') {
      toast(w.autoInstalled);
    } else if (result === 'error') {
      toast(w.checkFailed, 'warning');
    }
  };

  return (
    <>
      <div className={styles.locationRow}>
        <div>
          <p className={styles.locationTitle}>Halcyon {__APP_VERSION__}</p>
          <p className={styles.locationStatus} role="status" aria-live="polite">
            {detail}
          </p>
        </div>
        <Button size="sm" icon={<RefreshCw className={busy ? styles.spin : undefined} />} onClick={() => void onCheck()} disabled={busy}>
          {status === 'checking' ? w.checkingShort : status === 'updating' ? w.updatingShort : available ? w.updateNow : w.checkUpdates}
        </Button>
      </div>
      <p className={styles.fine}>{w.updatesNote}</p>
    </>
  );
}

/** Destructive action that asks for a second tap instead of a modal. */
function ConfirmRow({ label, confirmLabel, done, onConfirm }: { label: string; confirmLabel: string; done: string; onConfirm: () => void | Promise<void> }) {
  const [armed, setArmed] = useState(false);
  const [working, setWorking] = useState(false);
  const haptic = useHaptics();
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), 4000);
    return () => window.clearTimeout(timer);
  }, [armed]);
  return (
    <button
      type="button"
      className={armed || working ? `${styles.danger} ${styles.dangerArmed}` : styles.danger}
      disabled={working}
      onClick={async () => {
        if (!armed) {
          haptic('warning');
          setArmed(true);
          return;
        }
        setArmed(false);
        setWorking(true);
        try {
          await onConfirm();
          toast(done, 'success');
        } finally {
          setWorking(false);
        }
      }}
    >
      {armed ? confirmLabel : label}
    </button>
  );
}

function DataPart() {
  const usageStats = usePrefs((s) => s.usageStats);
  const setUsageStats = usePrefs((s) => s.setUsageStats);
  const clearChat = useChat((s) => s.clear);
  const clearPlaces = usePlaces((s) => s.clear);
  const queryClient = useQueryClient();
  const w = useT().settings;

  // Alerts follow a place; without one they stop too.
  const removePlaces = () => {
    clearPlaces();
    return stopAlerts();
  };

  return (
    <>
      <Switch label={w.usage} description={w.usageHint} checked={usageStats !== false} onChange={setUsageStats} />
      <div className={styles.dangerZone}>
        <ConfirmRow label={w.clearChat} confirmLabel={w.clearChatConfirm} done={w.chatCleared} onConfirm={clearChat} />
        <ConfirmRow label={w.removePlaces} confirmLabel={w.removePlacesConfirm} done={w.placesRemoved} onConfirm={removePlaces} />
        <ConfirmRow
          label={w.reset}
          confirmLabel={w.resetConfirm}
          done={w.resetDone}
          onConfirm={async () => {
            queryClient.clear();
            await resetApp();
          }}
        />
      </div>
    </>
  );
}

/** Who the numbers, maps and warnings come from. Names only, so they read the same in every language. */
const SOURCES: [name: string, href: string][] = [
  ['Open-Meteo', 'https://open-meteo.com/'],
  ['MET Norway (CC BY 4.0)', 'https://www.met.no/'],
  ['NOAA Aviation Weather Center', 'https://aviationweather.gov/'],
  ['US National Weather Service', 'https://www.weather.gov/'],
  ['WMO Severe Weather Information Centre', 'https://severeweather.wmo.int/'],
  ['NDMA SACHET', 'https://sachet.ndma.gov.in/'],
  ['RainViewer', 'https://www.rainviewer.com/'],
  ['© EUMETSAT', 'https://www.eumetsat.int/'],
  ['NASA GIBS', 'https://www.earthdata.nasa.gov/gibs'],
  ['Poly Haven', 'https://polyhaven.com/hdris/skies'],
  ['NASA Scientific Visualization Studio', 'https://svs.gsfc.nasa.gov/'],
  ['OpenFreeMap', 'https://openfreemap.org/'],
  ['© OpenMapTiles', 'https://www.openmaptiles.org/'],
  ['© OpenStreetMap contributors', 'https://www.openstreetmap.org/copyright'],
  ['CRU, University of East Anglia', 'https://crudata.uea.ac.uk/cru/data/hrg/tmc/'],
];

function SourcesPart() {
  const w = useT().settings;
  return (
    <>
      <p className={styles.sources}>
        <Linked
          template={w.sources}
          links={{
            openMeteo: ['https://open-meteo.com/', 'Open-Meteo'],
            dataGov: ['https://data.gov.in/', 'data.gov.in'],
            waqi: ['https://waqi.info/', 'World Air Quality Index'],
            bigDataCloud: ['https://www.bigdatacloud.com/', 'BigDataCloud'],
            osm: ['https://www.openstreetmap.org/copyright', '© OpenStreetMap'],
          }}
        />
      </p>
      <RowGroup>
        {SOURCES.map(([name, href]) => (
          <Row key={name} title={name} href={href} />
        ))}
      </RowGroup>
    </>
  );
}
