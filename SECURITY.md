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
| Secrets | AI provider keys and the air-quality network token exist only as server-side environment variables of the Netlify Functions. No key, token or secret is ever bundled into the browser code or the generated pages. |
| Script injection (XSS) | Strict Content-Security-Policy (`script-src 'self'`, `style-src 'self'`, `object-src 'none'`, `base-uri 'none'`). React escapes all output; AI replies are rendered by a purpose-built formatter that creates React elements only, never `innerHTML`. |
| Clickjacking | `frame-ancestors 'none'` and `X-Frame-Options: DENY`. |
| Transport | HTTPS only, HSTS for two years, `upgrade-insecure-requests`. |
| AI gateway abuse | Same-origin enforcement, JSON-only, 32 KB body ceiling enforced while streaming the body, strict schema validation, Netlify edge rate limit (20 requests per minute per IP) plus an in-function burst and daily limiter, upstream timeout and client-disconnect cancellation. |
| Station service and city pages | GET only, coordinates validated and rounded, edge rate limits (60 station and 120 page requests per minute per IP), CDN caching so repeated requests never reach upstream services, size-limited and validated upstream data, HTML-escaped output, and a script-free CSP on every generated page. Unknown city paths return `noindex` 404 pages. |
| Prompt injection | Operating rules live server-side and are kept separate from the weather data. Every field of the forecast context is typed and range-checked, so free text cannot be smuggled in through numbers. User roles are restricted to `user` and `assistant`. |
| Error handling | Upstream errors are mapped to generic messages; provider internals and stack traces never reach the client. |
| Untrusted input | Third-party API responses and everything read back from `localStorage` are validated by the same schema layer before use. Unknown keys are dropped, which also blocks prototype-pollution payloads. Control, zero-width and bidi-override characters are stripped from all strings. |
| Privacy | No accounts, analytics, cookies or ad identifiers. Coordinates are rounded to roughly 100 m before leaving the device. Places, settings and chat history stay in the user's browser and can be erased from Settings. |
| Browser capabilities | `Permissions-Policy` allows only geolocation and microphone (for voice questions) on the app's own origin and disables everything else. |
| Supply chain | A deliberately small dependency set, a committed lockfile, `npm audit` in CI and pinned overrides for transitive build-tool advisories. |

## Out of scope

- Denial-of-service against third-party data providers (Open-Meteo, BigDataCloud, OpenStreetMap, NOAA, World Air Quality Index).
- Issues that require a compromised device, browser extension or physically unlocked phone.
- Weather accuracy. Halcyon's advisories are interpretations of forecast data, not official warnings.
