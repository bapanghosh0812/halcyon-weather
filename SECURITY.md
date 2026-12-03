# Security policy

Halcyon is built to hold as little data as possible and to fail safely. This document describes how to report a vulnerability and summarises the controls in place.

## Reporting a vulnerability

Please report security issues privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability**. Include the steps to reproduce, the impact you observed and, if possible, a suggested fix.

Please do not open a public issue for a security problem. Reports are acknowledged within a few days, and fixes are released as quickly as the severity requires.

## Supported versions

Only the latest release on the `main` branch receives security fixes.

## Security model at a glance

| Area | Control |
| --- | --- |
| Secrets | AI provider keys, the air-quality network keys and the VAPID private key that signs push alerts exist only as server-side environment variables of the Netlify Functions (the CPCB key also as a Supabase secret for the Mumbai relay). Only the VAPID public key and the Search Console verification token, both public by design, reach browsers. No other key, token or secret is ever bundled into the browser code or the generated pages. |
| Script injection (XSS) | Strict Content-Security-Policy (`script-src 'self'`, `style-src 'self'`, `object-src 'none'`, `base-uri 'none'`). React escapes all output; AI replies are rendered by a purpose-built formatter that creates React elements only, never `innerHTML`. |
| Clickjacking | `frame-ancestors 'none'` and `X-Frame-Options: DENY`. |
| Transport | HTTPS only, HSTS for two years, `upgrade-insecure-requests`. |
| AI gateway abuse | Same-origin enforcement, JSON-only, 32 KB body ceiling enforced while streaming the body, strict schema validation, Netlify edge rate limit (20 requests per minute per IP) plus an in-function burst and daily limiter, upstream timeout and client-disconnect cancellation. |
| Station and rain services and weather pages | GET only, coordinates validated and rounded, edge rate limits (60 station, 60 rain and 120 page requests per minute per IP), CDN caching so repeated requests never reach upstream services, page data cached per place in Netlify Blobs so a city's pages in all 30 languages share one set of upstream calls, size-limited and validated upstream data, and HTML-escaped output (every value and every translated text). Generated pages keep the strict CSP; their only script is a first-party file (`/lang-hint.js`) that builds its element with `textContent`, reads the page's own language links and sends nothing anywhere. Unknown places, and languages a place has no page in, return `noindex` 404 pages; other spellings of an address redirect to the canonical one. |
| Anonymous counts and crash reports | Same-origin, JSON-only, 512-byte and 2 KB ceilings, strict schemas with allow-listed values and length limits, edge rate limit (30 requests per minute per IP). A visit is stored only as a daily one-way hash, once per device per day; the day's salt is deleted after the morning report, so visits can't be linked across days or traced back. At most 300 crash fingerprints are kept per day. Both can be switched off in Settings. |
| Alerts service | Opt-in only. Same-origin, JSON-only, 4 KB ceiling, strict schema, edge rate limit (12 requests per minute per IP). Push endpoints must belong to a known browser push service (Google, Mozilla, Apple, Microsoft), which rules out server-side request forgery. Subscriptions are stored under a hash of the endpoint and deleted on opt-out or when the push service reports them expired. Messages are encrypted end to end by the Web Push protocol and carry a short TTL. |
| Report form | Same-origin, JSON-only, 8 KB ceiling, strict schema, edge rate limit (5 requests per minute per IP), a honeypot field and a minimum fill time, and at most 3 reports per address and 300 in total per day. Every value is HTML-escaped in the emails. The reporter's confirmation never repeats the message and keeps the name only when it reads like a name, so the form cannot be used to send arbitrary text to someone else. The sending mailbox uses an app password held only as a server-side variable. |
| CPCB relay (Supabase, Mumbai) | Answers only requests carrying a SHA-256 token derived from the CPCB key (the key itself never travels); everything else receives a 404. The key is stored as a Supabase secret and a Netlify variable, never in the app. Returns only public station rows and is never cached. |
| Prompt injection | Operating rules live server-side and are kept separate from the weather data. Every field of the forecast context is typed and range-checked, so free text cannot be smuggled in through numbers. User roles are restricted to `user` and `assistant`. |
| Error handling | Upstream errors are mapped to generic messages; provider internals and stack traces never reach the client. |
| Untrusted input | Third-party API responses and everything read back from `localStorage` are validated by the same schema layer before use. Unknown keys are dropped, which also blocks prototype-pollution payloads. Control, zero-width and bidi-override characters are stripped from all strings. |
| Privacy | No accounts, cookies, ad identifiers or third-party analytics. The anonymous daily count of opens carries the app version, the kind of device and its language, never a name, location or ID, and can be switched off in Settings. Coordinates are rounded to roughly 100 m before leaving the device. Places, settings and chat history stay in the user's browser and can be erased from Settings. Only users who turn on alerts have data on the server: the browser's push address and keys, the alert place rounded to about 1 km, the alert choices and units, and the counters that limit alerts. Turning alerts off deletes it. An issue report is emailed to the team's inbox and not stored on the server; only a daily counter keyed by a hash of the address is kept. |
| Browser capabilities | `Permissions-Policy` allows only geolocation and microphone (for voice questions) on the app's own origin and disables everything else. Notification permission is requested with the browser's own prompt when the app opens (on the first tap in Safari and Firefox), at most once an hour until alerts are on, and never again after alerts are switched off in Settings. |
| Supply chain | A deliberately small dependency set, a committed lockfile, `npm audit` in CI and pinned overrides for transitive build-tool advisories. |

## Out of scope

- Denial-of-service against third-party data providers (Open-Meteo, BigDataCloud, OpenStreetMap, NOAA, World Air Quality Index, data.gov.in, GeoNames, Wikidata), browser push services and the email provider.
- Issues that require a compromised device, browser extension or physically unlocked phone.
- Weather accuracy. Halcyon's advisories are interpretations of forecast data, not official warnings.
