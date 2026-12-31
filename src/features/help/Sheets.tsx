import { BookOpen, Download, Flag, LayoutGrid, Map as MapIcon, RadioTower, Share, ShieldAlert, Sparkles, SquarePlus, SunMedium } from 'lucide-react';
import { CHANGELOG } from '@/content/changelog.ts';
import { faqEntries } from '@/content/help.ts';
import { GLOSSARY_KEYS, glossaryEntry } from '@/content/glossary.ts';
import { useInstall } from '@/hooks/useDevice.ts';
import { useNav } from '@/state/nav.ts';
import { usePrefs } from '@/state/prefs.ts';
import { Accordion } from '@/ui/Accordion.tsx';
import { Button } from '@/ui/Button.tsx';
import { Row, RowGroup } from '@/ui/Rows.tsx';
import { Sheet } from '@/ui/Sheet.tsx';
import { toast } from '@/ui/toast-store.ts';
import styles from './Sheets.module.css';
import { appLocale, fill, t } from '@/i18n/active.ts';
import { useLang, useT } from '@/i18n/react.ts';

interface SheetProps {
  onClose: () => void;
}

/** "3 December 2026" in the active language, from "2026-12-03". */
function releaseDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(appLocale(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
  } catch {
    return iso;
  }
}

export function HelpSheet({ onClose }: SheetProps) {
  const openSheet = useNav((s) => s.openSheet);
  const ask = useNav((s) => s.ask);
  const w = useT().sheets;
  return (
    <Sheet onClose={onClose} title={w.helpTitle} subtitle={w.helpSubtitle}>
      <div className={styles.helpActions}>
        <RowGroup>
          <Row icon={<Sparkles />} title={w.helpAskButton} onOpen={() => ask(w.helpAsk)} />
          <Row icon={<BookOpen />} title={w.openGlossary} onOpen={() => openSheet({ kind: 'glossary' })} />
          <Row icon={<Flag />} title={w.report} onOpen={() => openSheet({ kind: 'report' })} />
        </RowGroup>
      </div>
      <Accordion items={faqEntries()} />
    </Sheet>
  );
}

export function GlossarySheet({ onClose }: SheetProps) {
  const w = useT().sheets;
  const items = GLOSSARY_KEYS.map((key) => glossaryEntry(key)).map((g) => ({ q: g.title, a: `${g.summary} ${g.why}` }));
  return (
    <Sheet onClose={onClose} title={w.glossaryTitle} subtitle={w.glossarySubtitle}>
      <Accordion items={items} />
    </Sheet>
  );
}

export function PrivacySheet({ onClose }: SheetProps) {
  const cloud = usePrefs((s) => s.ai.cloud);
  const w = useT().sheets;
  return (
    <Sheet onClose={onClose} title={w.privacyTitle} subtitle={w.privacySubtitle}>
      <ul className={styles.facts}>
        {w.privacy.map(([lead, rest]) => (
          <li key={lead}>
            <strong>{lead}</strong> {rest}
          </li>
        ))}
        <li>
          <strong>{cloud ? w.cloudOn : w.cloudOff}</strong> {w.cloudText}
        </li>
      </ul>
    </Sheet>
  );
}

export function InstallSheet({ onClose }: SheetProps) {
  const install = useInstall();
  const dismiss = usePrefs((s) => s.dismissInstall);
  const w = useT().sheets;
  const later = () => {
    dismiss();
    onClose();
  };
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      toast(w.linkCopied, 'success');
    } catch {
      toast(w.copyUnavailable);
    }
  };

  return (
    <Sheet onClose={later} title={w.installTitle} subtitle={w.installSubtitle}>
      <div className={styles.installHead}>
        <img src="/pwa-192x192.png" alt="" width={64} height={64} className={styles.installIcon} />
        <ul className={styles.installPerks}>
          <li>{w.perk1}</li>
          <li>{w.perk2}</li>
          <li>{w.perk3}</li>
        </ul>
      </div>
      {install.installed ? (
        <p className={styles.body}>{w.installed}</p>
      ) : install.inApp ? (
        <div className={styles.installCta}>
          <p className={styles.body}>{w.inApp}</p>
          <Button block icon={<Share />} onClick={() => void copyLink()}>
            {w.copyLink}
          </Button>
        </div>
      ) : install.canPrompt ? (
        <div className={styles.installCta}>
          <Button
            variant="primary"
            block
            icon={<Download />}
            onClick={async () => {
              const outcome = await install.install();
              if (outcome === 'accepted') {
                toast(w.installedToast, 'success');
                onClose();
              }
            }}
          >
            {w.installApp}
          </Button>
        </div>
      ) : install.ios ? (
        <ol className={styles.steps}>
          <li>
            <Share aria-hidden="true" /> {w.iosStep1}
          </li>
          <li>
            <SquarePlus aria-hidden="true" /> {w.iosStep2}
          </li>
          <li>
            <Download aria-hidden="true" /> {w.iosStep3}
          </li>
        </ol>
      ) : (
        <ol className={styles.steps}>
          <li>
            <SquarePlus aria-hidden="true" /> {install.android ? w.menuAndroid : w.menuDesktop}
          </li>
          <li>
            <Download aria-hidden="true" /> {w.step2}
          </li>
          <li>
            <Sparkles aria-hidden="true" /> {w.step3}
          </li>
        </ol>
      )}
      {!install.installed ? (
        <div className={styles.installLater}>
          <Button variant="quiet" block onClick={later}>
            {w.continueBrowser}
          </Button>
        </div>
      ) : null}
    </Sheet>
  );
}

/** One picture for each note of the current release, in the order of `whatsNew` in src/i18n. */
const NEWS_ICONS = [MapIcon, RadioTower, ShieldAlert, SunMedium, LayoutGrid, Sparkles];

export function WhatsNewSheet({ onClose }: SheetProps) {
  const w = useT().sheets;
  const lang = useLang();
  // The current release reads in every language; the history before it is kept in English only.
  const current = CHANGELOG[0];
  const releases = lang === 'en' ? CHANGELOG : current ? [{ ...current, items: [...t().whatsNew] }] : [];
  return (
    <Sheet onClose={onClose} title={w.whatsNewTitle} subtitle={`Halcyon ${__APP_VERSION__}`}>
      {releases.map((release) => (
        <section key={release.version} className={styles.release}>
          <h3 className={styles.h3}>{fill(w.release, { version: release.version, date: releaseDate(release.date) })}</h3>
          {release === releases[0] ? (
            <ul className={styles.news}>
              {release.items.map((item, i) => {
                const Icon = NEWS_ICONS[i] ?? Sparkles;
                return (
                  <li key={item}>
                    <span aria-hidden="true">
                      <Icon />
                    </span>
                    <p>{item}</p>
                  </li>
                );
              })}
            </ul>
          ) : (
            <ul className={styles.bullets}>
              {release.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </Sheet>
  );
}
