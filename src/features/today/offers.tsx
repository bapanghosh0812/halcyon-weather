import { Bell, Download, Languages, LocateFixed, MapPin, Search } from 'lucide-react';
import { LANG_INFO } from '@shared/langs.ts';
import { notificationPermission } from '@/core/notify/push.ts';
import type { Place } from '@/core/weather/model.ts';
import { turnOnAlerts, useAlertsReminder, useNotifyStatus } from '@/hooks/useAlerts.ts';
import { useInstall } from '@/hooks/useDevice.ts';
import { useGeolocation } from '@/hooks/useGeolocation.ts';
import { useNow } from '@/hooks/useNow.ts';
import { fill } from '@/i18n/active.ts';
import { deviceLanguage } from '@/i18n/load.ts';
import { LANGUAGE_OFFER } from '@/i18n/offer.ts';
import { useLang, useT } from '@/i18n/react.ts';
import { useNav } from '@/state/nav.ts';
import { isNearGuess, usePlaces } from '@/state/places.ts';
import { usePrefs } from '@/state/prefs.ts';
import { isReturning } from '@/state/visit.ts';
import type { NoticeProps } from '@/ui/Notice.tsx';
import { toast } from '@/ui/toast-store.ts';
import { chooseLanguage } from '../settings/chooseLanguage.ts';

const HIDE_FOR = 3 * 24 * 60 * 60_000;

/** Under the first forecast of a new visitor: the city is a guess, and one tap makes it exact. */
function useNearOffer(place: Place): NoticeProps | null {
  const keep = usePlaces((s) => s.keepGuess);
  const setTab = useNav((s) => s.setTab);
  const { locate, status, message } = useGeolocation();
  const words = useT();
  if (!isNearGuess(place.id)) return null;
  const locating = status === 'locating';
  return {
    icon: <MapPin />,
    title: words.near.title,
    body: message ?? fill(words.near.text, { place: place.name }),
    actions: [
      { label: locating ? words.shell.findingYou : words.shell.useLocation, icon: <LocateFixed />, onAct: () => void locate(), disabled: locating },
      { label: words.shell.searchCity, icon: <Search />, onAct: () => setTab('places'), quiet: true },
    ],
    closeLabel: fill(words.near.keep, { place: place.name }),
    onClose: keep,
  };
}

/**
 * Once, to people whose phone speaks a language Halcyon has: written in that
 * language, so they can read it before switching. Nothing changes until they tap it.
 */
function useLanguageOffer(): NoticeProps | null {
  const offered = usePrefs((s) => s.languageOffered);
  const onboarded = usePrefs((s) => s.onboarded);
  const markOffered = usePrefs((s) => s.markLanguageOffered);
  const current = useLang();
  const w = useT().common;
  const device = deviceLanguage();
  if (offered || !onboarded || !device || device === current) return null;
  const info = LANG_INFO[device];
  return {
    icon: <Languages />,
    title: info.name,
    body: LANGUAGE_OFFER[device],
    actions: [{ label: info.name, onAct: () => void chooseLanguage(device) }],
    closeLabel: w.hideForNow,
    onClose: markOffered,
    lang: info.tag,
    dir: info.rtl ? 'rtl' : 'ltr',
    closeLang: LANG_INFO[current].tag,
  };
}

/**
 * Weather alerts: from the second visit, now and then, and never again after a
 * second "no" (see useAlerts.ts). When the browser blocks notifications it
 * shows how to allow them instead.
 */
function useAlertsOffer(): NoticeProps | null {
  const visible = useAlertsReminder((s) => s.visible);
  const setVisible = useAlertsReminder((s) => s.setVisible);
  const enabled = usePrefs((s) => s.alerts.enabled);
  const status = useNotifyStatus();
  const setTab = useNav((s) => s.setTab);
  const w = useT();
  if (!visible || enabled) return null;
  const blocked = notificationPermission() === 'denied';
  const turnOn = async () => {
    if (blocked) {
      setVisible(false);
      setTab('settings');
      return;
    }
    const result = await turnOnAlerts(status.data?.publicKey, { all: true });
    if (result.ok) {
      setVisible(false);
      toast(fill(w.reminder.on, { place: result.placeName }), 'success');
    } else {
      toast(result.message, 'warning');
    }
  };
  return {
    label: w.reminder.label,
    icon: <Bell />,
    title: w.reminder.title,
    body: w.reminder.body,
    actions: [{ label: blocked ? w.reminder.howTo : w.reminder.turnOn, onAct: () => void turnOn() }],
    closeLabel: w.common.hideForNow,
    onClose: () => setVisible(false),
  };
}

/** For returning visitors in a browser tab: installed, Halcyon opens from the home screen with no searching. */
function useInstallNotice(): NoticeProps | null {
  const install = useInstall();
  const hiddenAt = usePrefs((s) => s.installBannerHiddenAt);
  const hide = usePrefs((s) => s.hideInstallBanner);
  const openSheet = useNav((s) => s.openSheet);
  const now = useNow() * 1000;
  const w = useT();
  if (!isReturning() || install.installed || (hiddenAt && now - hiddenAt < HIDE_FOR)) return null;
  const onInstall = async () => {
    if (!install.canPrompt) {
      openSheet({ kind: 'install' });
      return;
    }
    if ((await install.install()) === 'accepted') toast(w.install.done, 'success');
  };
  return {
    label: w.install.label,
    icon: <img src="/pwa-192x192.png" alt="" width={24} height={24} />,
    title: w.install.title,
    body: w.install.body,
    actions: [{ label: w.install.action, icon: <Download />, onAct: () => void onInstall() }],
    closeLabel: w.common.hideForNow,
    onClose: hide,
  };
}

/** The one thing Today may ask right now, the most useful first. Never two at once: the next waits for another day. */
export function useOffer(place: Place): NoticeProps | null {
  const near = useNearOffer(place);
  const language = useLanguageOffer();
  const alerts = useAlertsOffer();
  const install = useInstallNotice();
  return near ?? language ?? alerts ?? install;
}
