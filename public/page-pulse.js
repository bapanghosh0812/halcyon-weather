// Counts a visit to a weather page in the owner's daily report, the same anonymous
// way as the app (see shared/usage-contract.ts): once a day per browser, no IDs.
// Crawlers that run the page (search engines, AI bots, automated browsers) are not
// counted: the visit is sent only after a person scrolls, taps or types, or keeps
// the page open and visible for 15 seconds. Nobody is counted who switched the counts
// off in the app's settings or whose browser asks sites not to track.
(() => {
  try {
    const ua = navigator.userAgent;
    if (navigator.webdriver || /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|google-inspectiontool|phantom|puppeteer|playwright|selenium/i.test(ua)) return;
    if (navigator.globalPrivacyControl === true || navigator.doNotTrack === '1') return;
    try {
      if (JSON.parse(localStorage.getItem('halcyon.prefs') || '{}').state?.usageStats === false) return;
    } catch {
      /* no settings saved here */
    }
    // The day in India, as in the app and the daily report.
    const day = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
    if (localStorage.getItem('halcyon-page-pulse') === day) return;

    let sent = false;
    const send = () => {
      if (sent) return;
      sent = true;
      stop();
      const platform = /Android/i.test(ua) ? 'android' : /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /CrOS/.test(ua) ? 'chromeos' : /Windows/.test(ua) ? 'windows' : /Macintosh/.test(ua) ? 'mac' : /Linux/.test(ua) ? 'linux' : 'other';
      const lang = (document.documentElement.lang || 'en').slice(0, 2).toLowerCase();
      const body = JSON.stringify({ kind: 'open', version: '1.0.0-page', surface: 'page', platform, lang: /^[a-z]{2}$/.test(lang) ? lang : 'en', alerts: false });
      fetch('/api/pulse', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).then((r) => {
        if (r.ok) localStorage.setItem('halcyon-page-pulse', day);
      }, () => undefined);
    };

    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart', 'wheel'];
    let visibleMs = 0;
    let since = document.visibilityState === 'visible' ? Date.now() : 0;
    const tick = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (since) visibleMs += Date.now() - since;
      since = Date.now();
      if (visibleMs >= 15000) send();
    }, 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') since = Date.now();
      else if (since) { visibleMs += Date.now() - since; since = 0; }
    };
    function stop() {
      clearInterval(tick);
      events.forEach((e) => removeEventListener(e, send, true));
      document.removeEventListener('visibilitychange', onVisibility);
    }
    events.forEach((e) => addEventListener(e, send, { capture: true, passive: true, once: true }));
    document.addEventListener('visibilitychange', onVisibility);
  } catch {
    /* counting never gets in the way of the page */
  }
})();
