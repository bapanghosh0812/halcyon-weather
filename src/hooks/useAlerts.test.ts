import { beforeEach, describe, expect, it } from 'vitest';
import { usePrefs } from '@/state/prefs.ts';
import { alertsOfferDue, useAlertsReminder } from './useAlerts.ts';

const DAY = 24 * 60 * 60_000;
const NOW = Date.UTC(2026, 11, 31);

beforeEach(() => {
  usePrefs.getState().reset();
  useAlertsReminder.setState({ visible: false });
});

describe('the offer to turn alerts on', () => {
  const due = (now = NOW, returning = true) => alertsOfferDue(usePrefs.getState(), returning, now);

  it('waits for the second visit', () => {
    expect(due(NOW, false)).toBe(false);
    expect(due()).toBe(true);
  });

  it('returns after two weeks, not after an hour', () => {
    usePrefs.setState({ alertsOfferedAt: NOW });
    expect(due(NOW + 2 * 60 * 60_000)).toBe(false);
    expect(due(NOW + 13 * DAY)).toBe(false);
    expect(due(NOW + 14 * DAY)).toBe(true);
  });

  it('is over once alerts are on, or were switched off in Settings', () => {
    usePrefs.getState().setAlerts({ enabled: true });
    expect(due()).toBe(false);
    usePrefs.getState().setAlerts({ enabled: false });
    usePrefs.getState().setAlertsOptedOut(true);
    expect(due()).toBe(false);
  });

  it('never comes back after it was closed twice', () => {
    const close = () => {
      useAlertsReminder.getState().setVisible(true);
      useAlertsReminder.getState().setVisible(false);
    };
    close();
    expect(due()).toBe(true);
    close();
    expect(due()).toBe(false);
  });

  it('counts no refusal when the card goes away because alerts are on', () => {
    useAlertsReminder.getState().setVisible(true);
    usePrefs.getState().setAlerts({ enabled: true });
    useAlertsReminder.getState().setVisible(false);
    expect(usePrefs.getState().alertsDismissed).toBe(0);
  });
});
