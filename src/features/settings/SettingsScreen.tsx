import { BookOpen, ChevronRight, Download, FileText, Gift, HelpCircle, Languages, LocateFixed, PlayCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { AI_LANGUAGE_LABELS, AI_LANGUAGES, type AiLanguage } from '@shared/ai-contract.ts';
import { LANG_INFO } from '@shared/langs.ts';
import { resetApp } from '@/app/resetApp.ts';
import { checkForUpdates, installUpdate, useUpdates } from '@/app/updates.ts';
import { alertsSupport, notificationPermission } from '@/core/notify/push.ts';
import { stopAlerts, turnOnAlerts, useAlertPlace, useNotifyStatus } from '@/hooks/useAlerts.ts';
import { useAiStatus } from '@/hooks/useAssistant.ts';
import { isIos, useHaptics, useInstall } from '@/hooks/useDevice.ts';
import { useGeolocation } from '@/hooks/useGeolocation.ts';
import { useLocationPermission } from '@/hooks/useLocationSync.ts';
import { relativeFromNow } from '@/core/weather/time.ts';
import { Button } from '@/ui/Button.tsx';
import { useQueryClient } from '@tanstack/react-query';
import { useChat } from '@/state/chat.ts';
import { useNav } from '@/state/nav.ts';
import { usePlaces } from '@/state/places.ts';
import { usePrefs, type Accent } from '@/state/prefs.ts';
import { Field, Segmented, Switch } from '@/ui/Controls.tsx';
import { toast } from '@/ui/toast-store.ts';
import { Screen } from '../shell/Screen.tsx';
import styles from './Settings.module.css';
import { fill } from '@/i18n/active.ts';
import { languageName } from '@/i18n/names.ts';
import { useLang, useT } from '@/i18n/react.ts';
import { unitLabel } from '@/core/weather/units.ts';
import { Linked } from '@/ui/Linked.tsx';

function Group({ title, children, note }: { title: string; children: ReactNode; note?: string }) {
  return (
    <section className={styles.group} aria-label={title}>
      <h2 className={styles.groupTitle}>{title}</h2>
      <div className={styles.card}>{children}</div>
      {note ? <p className={styles.groupNote}>{note}</p> : null}
    </section>
  );
}

function LinkRow({ icon, label, detail, onClick }: { icon: ReactNode; label: string; detail?: string; onClick: () => void }) {
  const haptic = useHaptics();
  return (
    <button
      type="button"
      className={styles.link}
      onClick={() => {
        haptic('tap');
        onClick();
      }}
    >
      <span className={styles.linkIcon} aria-hidden="true">
        {icon}
      </span>
      <span className={styles.linkText}>
        <span>{label}</span>
        {detail ? <span className={styles.linkDetail}>{detail}</span> : null}
      </span>
      <ChevronRight aria-hidden="true" className={styles.chevron} />
    </button>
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

const ACCENTS: { id: Accent; color: string }[] = [
  { id: 'halo', color: '#f2c98b' },
  { id: 'platinum', color: '#dbe3ec' },
  { id: 'rose', color: '#f2b8ae' },
  { id: 'jade', color: '#9fd9c3' },
];

/** The app's language, at the top of Settings: opens the full list. */
function LanguageGroup() {
  const openSheet = useNav((s) => s.openSheet);
  const lang = useLang();
  const w = useT().settings;
  return (
    <Group title={w.languageTitle} note={w.languageNote}>
      <LinkRow icon={<Languages />} label={LANG_INFO[lang].name} detail={lang === 'en' ? undefined : languageName(lang, 'en')} onClick={() => openSheet({ kind: 'language' })} />
    </Group>
  );
}

function LocationGroup() {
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
    <Group title={w.locationTitle}>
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
    </Group>
  );
}

function AlertsGroup() {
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

  const note = w.alertsNote;

  if (support === 'unsupported') {
    return (
      <Group title={w.alertsTitle}>
        <p className={styles.locationHelp}>{w.alertsUnsupported}</p>
      </Group>
    );
  }
  if (support === 'needs-install') {
    return (
      <Group title={w.alertsTitle}>
        <p className={styles.locationHelp}>{w.alertsNeedInstall}</p>
        <LinkRow icon={<Download />} label={w.addToHome} onClick={() => openSheet({ kind: 'install' })} />
      </Group>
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
    <Group title={w.alertsTitle} note={note}>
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
    </Group>
  );
}

function UpdatesGroup() {
  const status = useUpdates((s) => s.status);
  const available = useUpdates((s) => s.available);
  const lastCheckedAt = useUpdates((s) => s.lastCheckedAt);
  const openSheet = useNav((s) => s.openSheet);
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
    <Group title={w.updatesTitle} note={w.updatesNote}>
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
      <LinkRow icon={<Gift />} label={w.whatsNew} detail={fill(w.version, { version: __APP_VERSION__ })} onClick={() => openSheet({ kind: 'whatsnew' })} />
    </Group>
  );
}

/** Who else the numbers, maps and warnings come from. */
const MORE_SOURCES: [name: string, href: string][] = [
  ['NOAA Aviation Weather Center', 'https://aviationweather.gov/'],
  ['RainViewer', 'https://www.rainviewer.com/'],
  ['© EUMETSAT', 'https://www.eumetsat.int/'],
  ['NASA GIBS', 'https://www.earthdata.nasa.gov/gibs'],
  ['CRU, University of East Anglia', 'https://crudata.uea.ac.uk/cru/data/hrg/tmc/'],
  ['NDMA SACHET', 'https://sachet.ndma.gov.in/'],
  ['US National Weather Service', 'https://www.weather.gov/'],
  ['WMO Severe Weather Information Centre', 'https://severeweather.wmo.int/'],
];

export function SettingsScreen() {
  const prefs = usePrefs();
  const openSheet = useNav((s) => s.openSheet);
  const startTour = useNav((s) => s.startTour);
  const clearChat = useChat((s) => s.clear);
  const clearPlaces = usePlaces((s) => s.clear);
  const queryClient = useQueryClient();
  const status = useAiStatus();
  const install = useInstall();
  const haptic = useHaptics();
  const u = prefs.units;
  const lang = useLang();
  const w = useT().settings;

  // Alerts follow a place; without one they stop too.
  const removePlaces = () => {
    clearPlaces();
    return stopAlerts();
  };

  const cloudDescription = status.data?.enabled ? w.cloudOn : status.data ? w.cloudMissing : status.isError ? w.cloudDown : w.checking;

  return (
    <Screen label={w.title}>
      <header className={styles.header}>
        <h1 className={styles.title}>{w.title}</h1>
        <p className={styles.subtitle}>{w.subtitle}</p>
      </header>

      <LanguageGroup />

      <LocationGroup />

      <AlertsGroup />

      <Group title={w.unitsTitle}>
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
      </Group>

      <Group title={w.appearance}>
        <Field label={w.theme} hint={prefs.theme === 'device' ? w.themeHint : undefined}>
          <Segmented
            label={w.theme}
            value={prefs.theme}
            onChange={prefs.setTheme}
            options={[
              { value: 'device', label: w.device },
              { value: 'day', label: w.day },
              { value: 'night', label: w.night },
            ]}
          />
        </Field>
        <Field label={w.accent}>
          <div className={styles.swatches} role="radiogroup" aria-label={w.accentColour}>
            {ACCENTS.map((accent) => (
              <button
                key={accent.id}
                type="button"
                role="radio"
                aria-checked={prefs.accent === accent.id}
                className={prefs.accent === accent.id ? `${styles.swatch} ${styles.swatchActive}` : styles.swatch}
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
      </Group>

      <Group title={w.aiTitle} note={w.aiNote}>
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
      </Group>

      <Group title={w.feel}>
        <Switch label={w.haptics} description={w.hapticsHint} checked={prefs.haptics} onChange={prefs.setHaptics} />
      </Group>

      <UpdatesGroup />

      <Group title={w.helpTitle}>
        {!install.installed ? <LinkRow icon={<Download />} label={w.install} detail={w.installHint} onClick={() => openSheet({ kind: 'install' })} /> : null}
        <LinkRow icon={<HelpCircle />} label={w.helpCentre} detail={w.helpCentreHint} onClick={() => openSheet({ kind: 'help' })} />
        <LinkRow icon={<BookOpen />} label={w.glossary} detail={w.glossaryHint} onClick={() => openSheet({ kind: 'glossary' })} />
        <LinkRow icon={<PlayCircle />} label={w.replay} onClick={startTour} />
      </Group>

      <Group title={w.privacyTitle}>
        <LinkRow icon={<ShieldCheck />} label={w.privacySecurity} detail={w.privacySecurityHint} onClick={() => openSheet({ kind: 'privacy' })} />
        <LinkRow icon={<FileText />} label={w.policy} detail={w.policyHint} onClick={() => window.open('/privacy', '_blank', 'noopener')} />
        <Switch label={w.usage} description={w.usageHint} checked={prefs.usageStats !== false} onChange={prefs.setUsageStats} />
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
      </Group>

      <footer className={styles.about}>
        <img src="/logo-mark.png" alt="" width={44} height={44} className={styles.aboutMark} />
        <p className={styles.aboutName}>Halcyon {__APP_VERSION__}</p>
        <p>{w.madeBy}</p>
        <p className={styles.aboutSources}>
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
        {/* Names only, so they read the same in every language. */}
        <p className={styles.aboutSources}>
          {MORE_SOURCES.map(([name, href], i) => (
            <Fragment key={name}>
              {i ? ' · ' : ''}
              <a href={href} target="_blank" rel="noopener noreferrer">
                {name}
              </a>
            </Fragment>
          ))}
        </p>
      </footer>
    </Screen>
  );
}
