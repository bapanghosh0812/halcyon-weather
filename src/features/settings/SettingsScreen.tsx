import { BookOpen, ChevronRight, Download, HelpCircle, LocateFixed, PlayCircle, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { AI_LANGUAGE_LABELS, AI_LANGUAGES, type AiLanguage } from '@shared/ai-contract.ts';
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

  const cloudDescription = status.isLoading
    ? 'Checking availability…'
    : status.data?.enabled
      ? 'Open-ended questions use the secure cloud model with your live forecast as context.'
      : 'Cloud AI isn’t configured for this deployment, so the on-device engine answers everything.';

  return (
    <Screen label="Settings">
      <header className={styles.header}>
        <h1 className={styles.title}>Settings</h1>
        <p className={styles.subtitle}>Make Halcyon yours. Changes apply instantly and stay on this device.</p>
      </header>

      <LocationGroup />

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

      <Group title="Help">
        {!install.installed ? <LinkRow icon={<Download />} label="Install Halcyon" detail="Full-screen, offline, on your home screen" onClick={() => openSheet({ kind: 'install' })} /> : null}
        <LinkRow icon={<HelpCircle />} label="Help centre" detail="Answers to common questions" onClick={() => openSheet({ kind: 'help' })} />
        <LinkRow icon={<BookOpen />} label="Weather glossary" detail="Every reading, explained simply" onClick={() => openSheet({ kind: 'glossary' })} />
        <LinkRow icon={<PlayCircle />} label="Replay introduction" onClick={prefs.restartOnboarding} />
      </Group>

      <Group title="Privacy & data">
        <LinkRow icon={<ShieldCheck />} label="Privacy & security" detail="What Halcyon stores and why" onClick={() => openSheet({ kind: 'privacy' })} />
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
          Weather Center) and official air monitors through the{' '}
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
