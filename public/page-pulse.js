// Counts a visit to a weather page in the owner's daily report, the same anonymous
// way as the app (see shared/usage-contract.ts): once a day per browser, no IDs.
(() => {
  try {
    const day = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem('halcyon-page-pulse') === day) return;
    const ua = navigator.userAgent;
    const platform = /Android/i.test(ua) ? 'android' : /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /CrOS/.test(ua) ? 'chromeos' : /Windows/.test(ua) ? 'windows' : /Macintosh/.test(ua) ? 'mac' : /Linux/.test(ua) ? 'linux' : 'other';
    const lang = (document.documentElement.lang || 'en').slice(0, 2).toLowerCase();
    const body = JSON.stringify({ kind: 'open', version: '1.0.0-page', surface: 'page', platform, lang: /^[a-z]{2}$/.test(lang) ? lang : 'en', alerts: false });
    fetch('/api/pulse', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).then((r) => {
      if (r.ok) localStorage.setItem('halcyon-page-pulse', day);
    }, () => undefined);
  } catch {
    /* counting never gets in the way of the page */
  }
})();
