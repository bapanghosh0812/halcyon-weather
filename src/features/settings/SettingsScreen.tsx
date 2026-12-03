import { BookOpen, ChevronRight, Download, FileText, Gift, HelpCircle, LocateFixed, PlayCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { AI_LANGUAGE_LABELS, AI_LANGUAGES, type AiLanguage } from '@shared/ai-contract.ts';
import { checkForUpdates, installUpdate, useUpdates } from '@/app/updates.ts';
import { alertsSupport, disableAlerts, notificationPermission } from '@/core/notify/push.ts';
import { turnOnAlerts, useAlertPlace, useNotifyStatus } from '@/hooks/useAlerts.ts';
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
import { clearAllAppData } from '@/state/storage.ts';
import { Field, Segmented, Switch } from '@/ui/Controls.tsx';
import { toast } from '@/ui/toast-store.ts';
import { Screen } from '../shell/Screen.tsx';
import styles from './Settings.module.css';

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
function ConfirmRow({ label, confirmLabel, done, onConfirm }: { label: string; confirmLabel: string; done: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  const haptic = useHaptics();
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), 4000);
    return () => window.clearTimeout(timer);
  }, [armed]);
  return (
    <button
      type="button"
      className={armed ? `${styles.danger} ${styles.dangerArmed}` : styles.danger}
      onClick={() => {
        if (!armed) {
          haptic('warning');
          setArmed(true);
          return;
        }
        setArmed(false);
        onConfirm();
        toast(done, 'success');
      }}
    >
      {armed ? confirmLabel : label}
    </button>
  );
}

const ACCENTS: { id: Accent; name: string; color: string }[] = [
  { id: 'halo', name: 'Halo', color: '#f2c98b' },
  { id: 'platinum', name: 'Platinum', color: '#dbe3ec' },
  { id: 'rose', name: 'Rose', color: '#f2b8ae' },
  { id: 'jade', name: 'Jade', color: '#9fd9c3' },
];

function LocationGroup() {
  const permission = useLocationPermission();
  const autoLocate = usePrefs((s) => s.autoLocate);
  const setAutoLocate = usePrefs((s) => s.setAutoLocate);
  const gps = usePlaces((s) => s.gps);
  const updatedAt = usePlaces((s) => s.gpsUpdatedAt);
  const geo = useGeolocation();

  const status =
    permission === 'granted'
      ? 'Allowed'
      : permission === 'denied'
        ? 'Blocked in this browser'
        : permission === 'unsupported'
          ? 'Not available in this browser'
          : 'Not allowed yet';

  return (
    <Group title="Location">
      <div className={styles.locationRow}>
        <div>
          <p className={styles.locationTitle}>{gps ? gps.name : 'Current location'}</p>
          <p className={styles.locationStatus}>
            {status}
            {gps && updatedAt ? `, updated ${relativeFromNow(updatedAt)}` : ''}
          </p>
        </div>
        <Button size="sm" icon={<LocateFixed />} onClick={() => void geo.locate()} disabled={geo.status === 'locating' || permission === 'unsupported'}>
          {geo.status === 'locating' ? 'Locating…' : 'Locate me'}
        </Button>
      </div>
      {geo.message ? <p className={styles.locationHelp}>{geo.message}</p> : null}
      {permission === 'denied' ? (
        <p className={styles.locationHelp}>
          {isIos()
            ? 'To allow it: open iPhone Settings, then Privacy & Security, then Location Services, and set Safari Websites (or Halcyon) to “While Using”.'
            : 'To allow it: tap the icon at the left of the address bar, open Permissions (or Site settings), and set Location to Allow. For the installed app: long-press the Halcyon icon, then App info, then Permissions.'}
        </p>
      ) : null}
      <Switch
        label="Update automatically"
        description="Refresh your position every time Halcyon opens, so the forecast always matches where you are."
        checked={autoLocate}
        onChange={setAutoLocate}
      />
    </Group>
  );
}

function AlertsGroup() {
  const alerts = usePrefs((s) => s.alerts);
  const setAlerts = usePrefs((s) => s.setAlerts);
  const setAlertsSynced = usePrefs((s) => s.setAlertsSynced);
  const place = useAlertPlace();
  const status = useNotifyStatus();
  const openSheet = useNav((s) => s.openSheet);
  const [working, setWorking] = useState(false);
  const support = alertsSupport();
  const permission = notificationPermission();
  const configured = status.data?.enabled === true && Boolean(status.data.publicKey);

  const note = 'At most two briefs a day. Rain, storm and air alerts only when something is about to happen, and nothing between 10 PM and 7 AM except storms.';

  if (support === 'unsupported') {
    return (
      <Group title="Alerts">
        <p className={styles.locationHelp}>This browser can’t show notifications. Install Halcyon from Chrome, Edge, Firefox or Safari to get alerts.</p>
      </Group>
    );
  }
  if (support === 'needs-install') {
    return (
      <Group title="Alerts">
        <p className={styles.locationHelp}>On iPhone and iPad, alerts work once Halcyon is on your Home Screen. Add it, open it from there, then turn alerts on here.</p>
        <LinkRow icon={<Download />} label="Add Halcyon to your Home Screen" onClick={() => openSheet({ kind: 'install' })} />
      </Group>
    );
  }

  const toggle = async (on: boolean) => {
    if (working) return;
    if (!on) {
      setWorking(true);
      await disableAlerts();
      setAlerts({ enabled: false });
      setAlertsSynced(null);
      usePrefs.getState().setAlertsOptedOut(true);
      setWorking(false);
      toast('Alerts turned off');
      return;
    }
    if (!place) {
      toast('Add a place or use your location first, so Halcyon knows where to watch.', 'warning');
      return;
    }
    if (status.data && !configured) {
      toast('Alerts aren’t available on this server yet.', 'warning');
      return;
    }
    setWorking(true);
    try {
      const result = await turnOnAlerts(status.data?.enabled ? status.data.publicKey : undefined);
      if (result.ok) toast(`Alerts are on for ${result.placeName}`, 'success');
      else toast(result.message, 'warning');
    } finally {
      setWorking(false);
    }
  };

  return (
    <Group title="Alerts" note={note}>
      <Switch
        label="Weather alerts"
        description={
          !status.data && status.isError
            ? 'Can’t reach Halcyon’s server right now. It keeps trying by itself.'
            : !status.data
              ? 'Checking availability…'
              : !configured
                ? 'Alerts aren’t set up on this server yet.'
                : place
                ? `For ${place.name}. A morning and evening brief, plus rain, storms and poor air when they matter.`
                : 'Add a place or use your location first.'
        }
        checked={alerts.enabled && permission === 'granted'}
        disabled={working || (status.data !== undefined && !configured && !alerts.enabled)}
        onChange={(on) => void toggle(on)}
      />
      {permission === 'denied' ? (
        <p className={styles.locationHelp}>
          Notifications are blocked. Allow them from the lock icon in the address bar, or for the installed app: long-press the Halcyon icon, then App info, then
          Notifications.
        </p>
      ) : null}
      {alerts.enabled && permission === 'granted' ? (
        <>
          <Switch label="Morning and evening brief" description="7 AM: today’s weather. 6 PM: tomorrow’s outlook." checked={alerts.briefs} onChange={(briefs) => setAlerts({ briefs })} />
          <Switch label="Rain within the hour" description="A heads-up about 15 to 75 minutes before rain starts." checked={alerts.rain} onChange={(rain) => setAlerts({ rain })} />
          <Switch label="Storms and strong winds" description="Thunderstorms within two hours, or gusts above 70 km/h." checked={alerts.severe} onChange={(severe) => setAlerts({ severe })} />
          <Switch label="Poor air quality" description="When the air turns poor or worse on your local scale." checked={alerts.air} onChange={(air) => setAlerts({ air })} />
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

  const detail =
    status === 'checking'
      ? 'Checking for a new version…'
      : status === 'updating'
        ? 'Installing the update…'
        : available
          ? 'A new version is ready to install.'
          : status === 'error'
            ? 'Couldn’t reach the update server. Check your connection and try again.'
            : status === 'unsupported'
              ? 'Updates install automatically in the installed app.'
              : lastCheckedAt
                ? `You’re up to date. Checked ${relativeFromNow(lastCheckedAt)}.`
                : 'Updates install automatically.';

  const onCheck = async () => {
    haptic('tap');
    if (available) {
      void installUpdate();
      return;
    }
    const result = await checkForUpdates({ manual: true });
    if (result === 'available') {
      toast('New version found. Installing it now…', 'success');
      void installUpdate();
    } else if (result === 'current') {
      toast('You’re on the latest version', 'success');
    } else if (result === 'unsupported') {
      toast('Updates install automatically in the installed app');
    } else if (result === 'error') {
      toast('Couldn’t check for updates. Check your connection and try again.', 'warning');
    }
  };

  return (
    <Group title="App updates" note="New versions download in the background and install by themselves, usually the moment you open Halcyon.">
      <div className={styles.locationRow}>
        <div>
          <p className={styles.locationTitle}>Halcyon {__APP_VERSION__}</p>
          <p className={styles.locationStatus} role="status" aria-live="polite">
            {detail}
          </p>
        </div>
        <Button size="sm" icon={<RefreshCw className={busy ? styles.spin : undefined} />} onClick={() => void onCheck()} disabled={busy}>
          {status === 'checking' ? 'Checking…' : status === 'updating' ? 'Updating…' : available ? 'Update now' : 'Check for updates'}
        </Button>
      </div>
      <LinkRow icon={<Gift />} label="What’s new" detail={`Version ${__APP_VERSION__}`} onClick={() => openSheet({ kind: 'whatsnew' })} />
    </Group>
  );
}

export function SettingsScreen() {
  const prefs = usePrefs();
  const openSheet = useNav((s) => s.openSheet);
  const clearChat = useChat((s) => s.clear);
  const clearPlaces = usePlaces((s) => s.clear);
  const queryClient = useQueryClient();
  const status = useAiStatus();
  const install = useInstall();
  const haptic = useHaptics();
  const u = prefs.units;

  const cloudDescription = status.data?.enabled
    ? 'Open-ended questions use the secure cloud model with your live forecast as context.'
    : status.data
      ? 'Cloud AI isn’t configured for this deployment, so the on-device engine answers everything.'
      : status.isError
        ? 'Can’t reach Halcyon’s server right now, so the on-device engine answers. Cloud AI comes back by itself.'
        : 'Checking availability…';

  return (
    <Screen label="Settings">
      <header className={styles.header}>
        <h1 className={styles.title}>Settings</h1>
        <p className={styles.subtitle}>Make Halcyon yours. Changes apply instantly and stay on this device.</p>
      </header>

      <LocationGroup />

      <AlertsGroup />

      <Group title="Units">
        <Field label="Temperature">
          <Segmented label="Temperature unit" value={u.temperature} onChange={(temperature) => prefs.setUnits({ temperature })} options={[{ value: 'c', label: '°C' }, { value: 'f', label: '°F' }]} />
        </Field>
        <Field label="Wind">
          <Segmented
            label="Wind unit"
            value={u.wind}
            onChange={(wind) => prefs.setUnits({ wind })}
            options={[
              { value: 'kmh', label: 'km/h' },
              { value: 'mph', label: 'mph' },
              { value: 'ms', label: 'm/s' },
              { value: 'kn', label: 'knots' },
            ]}
          />
        </Field>
        <Field label="Rain">
          <Segmented label="Rain unit" value={u.precipitation} onChange={(precipitation) => prefs.setUnits({ precipitation })} options={[{ value: 'mm', label: 'Millimetres' }, { value: 'in', label: 'Inches' }]} />
        </Field>
        <Field label="Pressure">
          <Segmented label="Pressure unit" value={u.pressure} onChange={(pressure) => prefs.setUnits({ pressure })} options={[{ value: 'hpa', label: 'hPa' }, { value: 'inhg', label: 'inHg' }, { value: 'mmhg', label: 'mmHg' }]} />
        </Field>
        <Field label="Distance">
          <Segmented label="Distance unit" value={u.distance} onChange={(distance) => prefs.setUnits({ distance })} options={[{ value: 'km', label: 'Kilometres' }, { value: 'mi', label: 'Miles' }]} />
        </Field>
        <Field label="Air quality scale" hint={prefs.aqiScale === 'auto' ? 'Matches the official index of each place' : undefined}>
          <Segmented
            label="Air quality scale"
            value={prefs.aqiScale}
            onChange={prefs.setAqiScale}
            options={[
              { value: 'auto', label: 'Auto' },
              { value: 'in', label: 'India' },
              { value: 'eu', label: 'Europe' },
              { value: 'us', label: 'US' },
            ]}
          />
        </Field>
        <Field label="Clock">
          <Segmented label="Clock format" value={u.timeFormat} onChange={(timeFormat) => prefs.setUnits({ timeFormat })} options={[{ value: '12h', label: '12-hour' }, { value: '24h', label: '24-hour' }]} />
        </Field>
      </Group>

      <Group title="Appearance">
        <Field label="Theme" hint={prefs.theme === 'device' ? 'Follows your phone’s light or dark mode' : undefined}>
          <Segmented
            label="Theme"
            value={prefs.theme}
            onChange={prefs.setTheme}
            options={[
              { value: 'device', label: 'Device' },
              { value: 'day', label: 'Day' },
              { value: 'night', label: 'Night' },
            ]}
          />
        </Field>
        <Field label="Accent">
          <div className={styles.swatches} role="radiogroup" aria-label="Accent colour">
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
                {accent.name}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Sky" hint="Live adds rain, snow, stars and lightning">
          <Segmented label="Sky style" value={prefs.sky} onChange={prefs.setSky} options={[{ value: 'live', label: 'Live' }, { value: 'still', label: 'Still' }]} />
        </Field>
        <Field label="Motion">
          <Segmented label="Motion" value={prefs.motion} onChange={prefs.setMotion} options={[{ value: 'system', label: 'Follow device' }, { value: 'reduced', label: 'Reduced' }]} />
        </Field>
      </Group>

      <Group title="Halcyon AI" note="On-device answers are always available, even offline. Nothing you ask is stored on a server.">
        <Switch label="Cloud AI" description={cloudDescription} checked={prefs.ai.cloud && status.data?.enabled === true} disabled={!status.data?.enabled} onChange={(cloud) => prefs.setAi({ cloud })} />
        <Field label="Tone">
          <Segmented label="Assistant tone" value={prefs.ai.tone} onChange={(tone) => prefs.setAi({ tone })} options={[{ value: 'concise', label: 'Concise' }, { value: 'warm', label: 'Warm' }, { value: 'poetic', label: 'Poetic' }]} />
        </Field>
        <Field label="Reply language" hint="Cloud AI">
          <select className={styles.select} value={prefs.ai.language} onChange={(event) => prefs.setAi({ language: event.target.value as AiLanguage })} aria-label="Reply language">
            {AI_LANGUAGES.map((code) => (
              <option key={code} value={code}>
                {AI_LANGUAGE_LABELS[code]}
              </option>
            ))}
          </select>
        </Field>
        <Switch label="Read replies aloud" description="Uses your device’s built-in voices." checked={prefs.ai.speakReplies} onChange={(speakReplies) => prefs.setAi({ speakReplies })} />
      </Group>

      <Group title="Feel">
        <Switch label="Haptic feedback" description="Subtle vibrations on taps, on devices that support it." checked={prefs.haptics} onChange={prefs.setHaptics} />
      </Group>

      <UpdatesGroup />

      <Group title="Help">
        {!install.installed ? <LinkRow icon={<Download />} label="Install Halcyon" detail="Full-screen, offline, on your home screen" onClick={() => openSheet({ kind: 'install' })} /> : null}
        <LinkRow icon={<HelpCircle />} label="Help centre" detail="Answers to common questions" onClick={() => openSheet({ kind: 'help' })} />
        <LinkRow icon={<BookOpen />} label="Weather glossary" detail="Every reading, explained simply" onClick={() => openSheet({ kind: 'glossary' })} />
        <LinkRow icon={<PlayCircle />} label="Replay introduction" onClick={prefs.restartOnboarding} />
      </Group>

      <Group title="Privacy & data">
        <LinkRow icon={<ShieldCheck />} label="Privacy & security" detail="What Halcyon stores and why" onClick={() => openSheet({ kind: 'privacy' })} />
        <LinkRow icon={<FileText />} label="Privacy policy" detail="The full policy, on halcyonweather.com" onClick={() => window.open('/privacy', '_blank', 'noopener')} />
        <Switch
          label="Anonymous usage and crash reports"
          description="Once a day Halcyon counts that it was opened, with no name, location or ID, and reports crashes so they get fixed."
          checked={prefs.usageStats !== false}
          onChange={prefs.setUsageStats}
        />
        <div className={styles.dangerZone}>
          <ConfirmRow label="Clear conversation" confirmLabel="Tap again to clear the conversation" done="Conversation cleared" onConfirm={clearChat} />
          <ConfirmRow label="Remove all places" confirmLabel="Tap again to remove every place" done="Places removed" onConfirm={clearPlaces} />
          <ConfirmRow
            label="Reset Halcyon"
            confirmLabel="Tap again to erase everything on this device"
            done="Halcyon has been reset"
            onConfirm={() => {
              queryClient.clear();
              clearAllAppData();
              window.location.replace('/');
            }}
          />
        </div>
      </Group>

      <footer className={styles.about}>
        <img src="/logo-mark.png" alt="" width={44} height={44} className={styles.aboutMark} />
        <p className={styles.aboutName}>Halcyon {__APP_VERSION__}</p>
        <p>Designed and engineered by Bapan Ghosh.</p>
        <p className={styles.aboutSources}>
          Forecasts and air quality from{' '}
          <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">
            Open-Meteo
          </a>{' '}
          (CC BY 4.0), including CAMS atmospheric data. Live readings from airport weather stations (METAR, NOAA Aviation
          Weather Center), the Central Pollution Control Board via{' '}
          <a href="https://data.gov.in/" target="_blank" rel="noopener noreferrer">
            data.gov.in
          </a>{' '}
          (Government Open Data License – India) and official air monitors through the{' '}
          <a href="https://waqi.info/" target="_blank" rel="noopener noreferrer">
            World Air Quality Index
          </a>{' '}
          project. Place names from{' '}
          <a href="https://www.bigdatacloud.com/" target="_blank" rel="noopener noreferrer">
            BigDataCloud
          </a>
          , GeoNames and{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
            © OpenStreetMap contributors
          </a>
          .
        </p>
      </footer>
    </Screen>
  );
}
