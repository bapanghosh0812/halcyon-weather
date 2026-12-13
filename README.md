<div align="center">

<img src="public/logo-mark.png" alt="Halcyon" width="96" height="96" />

# Halcyon

**The sky, interpreted.**

An installable, offline-first weather app that turns hyper-local forecasts into plain-language decisions, anchors them to live station measurements, and pairs them with a built-in weather concierge and a security-first serverless backend.

<a href="https://halcyonweather.com"><img src="https://img.shields.io/badge/LIVE%20APP-Open-f2c98b?style=for-the-badge&labelColor=0b1430" alt="LIVE APP: Open" height="44" /></a>

<sub>Open it on your phone and tap <b>Install</b>: Halcyon lives on your home screen, updates itself and works offline.</sub>

<br /><br />

<img src="docs/screenshots/showcase.jpg" alt="Halcyon on three phones: the Outlook, Today at night and Today in the Day theme" width="900" />

<br /><br />

![React](https://img.shields.io/badge/React-19-0b1430?logo=react&logoColor=f2c98b)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-0b1430?logo=typescript&logoColor=f2c98b)
![Vite](https://img.shields.io/badge/Vite-7-0b1430?logo=vite&logoColor=f2c98b)
![PWA](https://img.shields.io/badge/PWA-installable-0b1430?logo=pwa&logoColor=f2c98b)
![Cloudflare](https://img.shields.io/badge/Cloudflare-Workers-0b1430?logo=cloudflare&logoColor=f2c98b)
![Web Push](https://img.shields.io/badge/Alerts-Web%20Push-0b1430?logo=googlechrome&logoColor=f2c98b)
![Tests](https://img.shields.io/badge/tests-510%20passing-0b1430)
![License](https://img.shields.io/badge/license-MIT-0b1430)

</div>

---

## Contents

- [Overview](#overview)
- [Live app](#live-app)
- [Screenshots](#screenshots)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [How it works](#how-it-works)
- [Security model](#security-model)
- [Design language](#design-language)
- [Engineering decisions](#engineering-decisions)
- [Getting started](#getting-started)
- [Deployment](#deployment)
- [Configuration](#configuration)
- [Quality](#quality)
- [Project structure](#project-structure)
- [Roadmap](#roadmap)
- [Data sources and attribution](#data-sources-and-attribution)
- [License](#license)

---

## Overview

Most weather apps hand you numbers. Halcyon answers the question behind them: *what does this mean for my day?*

It reads a 14-day hourly forecast, air quality and the sun's real position for any place on Earth, corrects the present moment with the nearest official weather and air-quality stations, then runs everything through an **insight engine** that writes a daily brief, flags risks, picks an outfit and scores nine everyday activities with their best time window. A **weather concierge** answers questions in natural language, on the device by default and through a cloud language model when one is configured.

The whole experience is a **Progressive Web App**: it installs to the home screen, opens full-screen like a native app, follows the Android back button, keeps working offline with the last forecast, and updates itself the moment a new version ships.

## Live app

<a href="https://halcyonweather.com"><img src="https://img.shields.io/badge/LIVE%20APP-Open-f2c98b?style=for-the-badge&labelColor=0b1430" alt="LIVE APP: Open" height="40" /></a>

| Where | How |
| --- | --- |
| Android (Chrome, Edge, Samsung Internet) | Open the link, then tap **Install** on the banner or the welcome sheet. |
| iPhone and iPad (Safari) | Open the link, tap **Share**, then **Add to Home Screen**. Alerts work once it is on the Home Screen. |
| Windows, macOS, Linux (Chrome, Edge) | Open the link and choose **Install Halcyon** from the address bar. |
| Weather pages for 64,725 places in 30 languages | [halcyonweather.com/weather](https://halcyonweather.com/weather) |

## Screenshots

| Today | Air quality | Instruments | Outlook |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/today.jpg" alt="Today at night: live sky, temperature, station line and the daily brief" width="200" /> | <img src="docs/screenshots/air.jpg" alt="Air quality card with the official CPCB 24-hour AQI and the latest hour" width="200" /> | <img src="docs/screenshots/instruments.jpg" alt="UV gauge, wind compass and sun arc instruments" width="200" /> | <img src="docs/screenshots/outlook.jpg" alt="Week ahead, 48-hour trend chart and 14-day forecast" width="200" /> |
| **Halcyon AI** | **Places** | **Settings** | **Day theme** |
| <img src="docs/screenshots/assistant.jpg" alt="Halcyon AI answering whether an umbrella is needed" width="200" /> | <img src="docs/screenshots/places.jpg" alt="Saved places with live temperature and local time" width="200" /> | <img src="docs/screenshots/settings.jpg" alt="Settings with location, alerts and units" width="200" /> | <img src="docs/screenshots/today-day.jpg" alt="Today in the Day theme" width="200" /> |

<sub>Captured from the running app at phone size (390 × 844), with live data for Kolkata.</sub>

## Features

### Forecast and sky

- **Living sky.** The background gradient is computed from the sun's actual altitude and azimuth at the selected location, then weathered by cloud cover and precipitation. A canvas renderer adds stars on clear nights, rain, snow, drifting cloud and lightning, and pauses itself when the app is hidden.
- **Prose forecast.** The headline under the temperature describes how the sky will change ("Sunny until 4 PM, then thunderstorms likely") instead of a single condition label.
- **Next 24 hours** with a smooth temperature curve, rain probability and sunrise or sunset markers placed at their exact minute.
- **14-day outlook** with temperature range bars on a shared scale, the current temperature marked on today's bar, and a day sheet with an hour-by-hour breakdown.
- **48-hour trend chart** switchable between temperature (with feels-like), rain, wind (with gusts), UV and humidity.
- **Instrument panel** drawn like watch complications: UV gauge with protection window, wind compass with Beaufort description, barometer with pressure trend, humidity with dew-point comfort, visibility, rainfall, feels-like explanation, a sun arc with golden and blue hours, and a true moon-phase disc.
- **Air quality on your country's own scale.** India AQI (CPCB), European AQI or US AQI, chosen automatically from the location and adjustable in Settings. In India the headline is the **official 24-hour AQI published by the nearest Central Pollution Control Board monitor**, with the latest hourly reading beside it; elsewhere a measured station within 25 km comes first; the CAMS model is the clearly labelled fallback. Each pollutant is also compared with the WHO 24-hour guideline, with pollen where available.
- **Air quality ahead.** A 24-hour chart on the local scale with the cleanest stretch of the day and the worst hour of each of the next days, from the CAMS model matched to the measured reading so the curve starts where the real air is.
- **Rain map.** The 120 km around the place, with the models' rain forecast hour by hour for the next 12 hours, live present-weather reports from the nearby airport stations (rain, showers, drizzle, snow, hail and thunderstorms, with their intensity) and the biggest towns labelled. No borders are drawn, only towns and reports.
- **Live, all the time.** Forecast, air quality and station readings refresh every 10 minutes while the app is open and the moment it returns to the foreground, pausing in the background to save battery. The hero shows "Updated 2 min ago" and pulses while new data arrives.
- **Measured, not just modelled.** "Now" comes from the nearest airport weather station (METAR) when one has reported in the last 100 minutes; the model's error at that moment is carried into the next hours and faded out over six, the same nowcasting correction used by professional forecasters. Every reading says where it came from, and when the nearest airport isn't reporting (many close at night), Today still names it and says the reading is from the forecast.
- **Advisories** for storms, heavy rain, heat, cold and frost, damaging gusts, very high UV, poor air and fog, ranked by severity.

### Halcyon AI

- **A face for the assistant.** Halcyon AI appears as a friendly robot on the centre Ask button and beside its name, and nods along while it thinks.
- **Hybrid intelligence.** An on-device engine answers common questions instantly, offline and privately. When a cloud model is configured, open-ended conversation goes through a secure server function that adds the live forecast as context, with automatic fallback to the on-device engine if the cloud is unavailable.
- **Understands intent and time.** Umbrella, outfit, running, walks, cycling, hiking, photography, stargazing, beach, laundry, dining outdoors, commute hazards, UV, air, wind, humidity, pressure, sunrise and sunset, tomorrow, the weekend and the week ahead. Common Hinglish phrasing ("kal barish hogi kya?") is understood too.
- **Streaming replies** with a typing indicator, stop button, copy, read-aloud and suggested follow-up questions.
- **Voice input** through the Web Speech API where the browser supports it.
- **Nine reply languages** for the cloud model (English, Hindi, Hinglish, Bengali, Spanish, French, German, Arabic, Japanese) and three tones (concise, warm, poetic).
- **"Ask Halcyon" everywhere.** Every card has a sparkle button that sends a relevant question straight to the assistant.

### Planning tools

- **Daily brief** composed from the data: now, the day's arc, rain timing and how tomorrow compares.
- **What to wear** now and through the rest of the day, part by part (this afternoon, tonight, tomorrow morning), each with the reasons behind it: feels-like range, rain timing, gusts, UV and air.
- **Activity planner** scoring walking, running, cycling, hiking, photography, stargazing, drying laundry, dining outdoors and the beach hour by hour for the next day and a half, from the forecast, the sun's and the moon's positions and the air-quality forecast. Each plan shows its best time today, tonight or tomorrow with the readings behind it, and a sheet explains what it weighs; choose which plans appear on Today.

### Help at every step

- A three-step **onboarding** that explains the app, asks for location with a clear privacy note and confirms units.
- A **question-mark button on every card** opens a plain-language explainer with the current reading for that place.
- A **help centre**, a **weather glossary**, rotating tips, empty states that say what to do next, and error states that explain what went wrong and how to recover.
- **Problems found before they are reported.** Once a day the app counts that it was opened, with no name, location or ID, and crashes are reported with the version, the screen and the error, so they get fixed quickly; one switch in Settings turns both off. The owner gets a short morning email with yesterday's visitors, installs, alert devices, reports and crashes, after which the day's random salt is deleted so no visitor can be linked across days. The [privacy policy](https://halcyonweather.com/privacy) and an [about page](https://halcyonweather.com/about) say exactly what is kept.
- **Report an issue** from the top of Halcyon AI (or the help centre). Choose a topic, describe what happened and add an email: the report reaches the Halcyon team's inbox at once, and the reporter receives a branded confirmation with a reference number and an **Open Halcyon** button. App details (version, place, device) are attached only while that switch is on.

### Native-app feel

- A welcome **install offer** for first-time visitors: one-tap install on Android and desktop Chrome, guided steps on iPhone, and an "open in Chrome or Safari" helper inside social-app browsers that cannot install apps.
- **Made to be kept, not searched for.** A quiet "Get the app" card on Today for anyone still in a browser tab (hidden for three days when dismissed), "Get the free app" on every city page that opens the install sheet directly, and an install link (`/?install=1`) for sharing.
- Installable PWA with app shortcuts (Ask Halcyon AI, 14-day outlook, saved places) and offline launch.
- **Updates install themselves.** Every installed copy checks for a new version on launch, on return and every 30 minutes; a version found at launch installs at once, one found mid-use installs when the app is next left (on a desktop, also after a few seconds in another window or two minutes untouched), and never while something is being typed. Settings → App updates shows the version, the last check and a "Check for updates" button, and a "What's new" sheet opens by itself on the first launch after every update: a new version, any change to the app's code or styles, or an update the update manager has just installed (the installed app keeps its own record, so visiting the site in a browser tab first never uses it up).
- **An icon that fits every phone.** Maskable icons keep the sun and cloud inside the safe zone, so circle, squircle, rounded-square and teardrop launchers all show the whole mark, plus a monochrome icon for Android themed icons and a status-bar badge for notifications.
- **Server features recover by themselves.** Cloud AI, alerts and reports check the server again within a minute, whenever the app returns to the foreground and as soon as the connection is back, so a moment without network never leaves them switched off; Settings says plainly when the server can't be reached.
- **Pull down on any tab to refresh**, with one loader everywhere: the skeleton shimmer used while loading also sweeps over cards while they refresh.
- Bottom tab bar with a central assistant orb, bottom sheets with drag-to-dismiss, haptic feedback, swipe between saved places, safe-area support for notched phones, and the **Android back button closes sheets and returns to Today** instead of leaving the app.
- Fully responsive: on large screens the app becomes a centred column floating in its own sky.

### Personalisation

- Units for temperature, wind, rain, pressure, distance and clock, auto-detected from the device locale.
- **Day, Night or Device theme.** Day paints a luminous sky with ink type and porcelain glass; Night keeps the deep midnight look; Device follows the phone's light or dark mode.
- Four accent finishes (Halo, Platinum, Rose, Jade), live or still sky, and reduced motion.
- Up to 12 saved places with live temperature and local time, plus the device location.

### Found on search, rich when shared

- **A real page for every town.** Every town and city of 5,000 people or more, 64,725 places in 245 countries, has a `/weather/<place>` page rendered on the server with live conditions corrected by the nearest station, local AQI and its forecast for the next days, what to wear, the best time for a walk or a run, a 12-hour table, the 7-day outlook, sunrise and sunset, answers to common questions and links to nearby places. They load without JavaScript, so every crawler and link preview can read them, and open the full app on the same place with one tap.
- **In 30 languages, in each place's own.** Every place has its page in English and in the languages of its own state or country (Bangla for West Bengal, Tamil for Tamil Nadu, Japanese for Japan, French and Dutch for Brussels…); capitals and cities of half a million people have pages in all 30: Hindi, Bangla, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, Spanish, Portuguese, French, German, Italian, Dutch, Polish, Russian, Ukrainian, Turkish, Arabic, Persian, Urdu, Indonesian, Vietnamese, Thai, Chinese, Japanese and Korean. 138,410 pages in all, each with its place's real name in that language (from Wikidata and GeoNames, never machine-transliterated), written by hand per language (right to left for Arabic, Persian and Urdu) with `hreflang` links between them, and a one-line offer to switch when the visitor's browser prefers another language the page exists in.
- **Browse by country and state.** `/weather` lists every country and the most-visited cities; each country page lists its states with their biggest towns, and each state page lists every place in it, in every language they exist in.
- **Structured data** (WebSite with the site name, Organization with the logo, WebApplication, WebPage with Place, BreadcrumbList and FAQPage) so search engines understand the content, plus a 48 px icon and a 192 px PNG icon on every page, the sizes Google uses for the logo beside search results.
- **Generated sitemaps and `robots.txt`**: a sitemap index at `/sitemap.xml` pointing to one file of country and state pages and to each language's city pages in files of 40,000 addresses, plus canonical links and Search Console verification from an environment variable.
- **Link previews everywhere.** Open Graph and Twitter cards with a 1200 × 630 preview image, so a shared link shows a card in WhatsApp, Telegram, X, LinkedIn, Slack and iMessage instead of a bare URL.

### Alerts that respect your day

- **Opt-in Web Push alerts** for the device location (or the first saved place): a morning brief at 7 AM and tomorrow's outlook at 6 PM, local time.
- **Asked for when the app opens**, with the browser's own permission prompt: straight away in Chrome and Edge (Android and desktop), and on the first tap in Safari and Firefox, which only allow the prompt from a tap. Allowing it turns every alert on. Until alerts are on, the request comes back whenever the app opens or returns to the foreground, at most once an hour; when the browser will not prompt (notifications blocked or quieted), a reminder on Today shows how to turn them on. Anyone who switches alerts off in Settings is never reminded.
- **Only when it matters:** rain starting within the next 15 to 75 minutes, thunderstorms within two hours, gusts above 70 km/h and air turning poor on the local scale.
- **Calm by design:** per-kind cooldowns, at most four urgent alerts a day, and quiet hours from 10 PM to 7 AM in which only storms come through. Tapping an alert opens the right tab.

### Location that just works

- **Automatic on launch.** When location access is allowed, Halcyon refreshes your position every time it opens (and when it returns from the background), names the exact neighbourhood, and keeps everything saved on the device so nothing needs to be set up twice.
- **Smart permissions.** First-time users are asked once, in context; if access is blocked, Settings shows the status and the exact steps to re-enable it for Android, iPhone or desktop.
- **Search anything.** City names, neighbourhoods, landmarks and postal codes such as Indian PIN codes, with results from your own country listed first.
- **Units that fit the place.** Until you choose your own, units follow the country of your first location (°C and km/h in India, °F and mph in the United States).

## Tech stack

| Layer | Choice | Purpose |
| --- | --- | --- |
| UI | React 19, TypeScript (strict) | Component model with strict typing, including `noUncheckedIndexedAccess` |
| Build | Vite 7 with Rollup (WebAssembly build) | Fast builds that run anywhere, including locked-down Windows machines |
| Server state | TanStack Query with a persisted cache | Caching, retries, background refresh and offline-first hydration |
| Client state | Zustand with validated persistence | Preferences, places, navigation and conversation |
| Motion | Motion (`motion/react`) | Sheets, drag gestures and transitions |
| Styling | CSS Modules with design tokens | Full control of the visual language, no UI kit |
| Typography | Bodoni Moda, Instrument Sans and Manrope (self-hosted) | Editorial headings, a clean interface face and light, highly legible numerals |
| Icons | Custom animated SVG weather set, Lucide for interface icons | A coherent, hand-tuned look |
| Offline | `vite-plugin-pwa` (Workbox) | Precached app shell, runtime font cache, update flow |
| Backend | One Cloudflare Worker (streaming) with Cron Triggers, Workers KV and the edge cache | AI gateway, live stations and official warnings, rain reports, weather pages in 30 languages, alert subscriptions, anonymous counts and crash reports, and the scheduled warnings, CPCB, alert and morning-report runs |
| CPCB relay | Supabase Edge Functions (Deno), invoked in Mumbai | Reaches data.gov.in, which accepts only Indian networks; the key stays secret |
| Alerts | Web Push (RFC 8291 encryption and VAPID signing on the Web Crypto API), Workers KV | Standard browser push on Android, desktop and iOS Home Screen apps; no push library and no database to run |
| Email | A small SMTP client over a TLS socket (Cloudflare `connect()`), Google Workspace Gmail with an app password | Issue reports, branded confirmations and the morning report, with no email vendor |
| AI providers | Groq (default), Google Gemini or Anthropic Claude | Pluggable through one provider interface; the key's prefix selects the provider |
| Data | Open-Meteo forecast, air quality and geocoding; CPCB via data.gov.in; NOAA Aviation Weather Center (METAR); World Air Quality Index; BigDataCloud; OpenStreetMap Nominatim; GeoNames and Wikidata for the place catalogue | High-resolution models corrected by official measurements, and every place named in its own languages |
| Quality | Vitest, ESLint, typescript-eslint, GitHub Actions | Tests, linting and CI on every push |

## Architecture

The codebase is layered so that the weather logic has no knowledge of React, and the React layer has no knowledge of any server.

```mermaid
flowchart TB
  subgraph Browser["Browser (installable PWA)"]
    direction TB
    UI["Screens and UI<br/>src/features, src/ui"]
    Hooks["Hooks and providers<br/>src/hooks, src/app"]
    State["State stores<br/>src/state (Zustand, validated persistence)"]
    Core["Domain core, framework-free<br/>src/core: weather, astro, insights, assistant"]
    Cache["Persisted query cache<br/>TanStack Query"]
    SW["Service worker<br/>precache and updates"]
    UI --> Hooks
    Hooks --> State
    Hooks --> Core
    Hooks --> Cache
  end

  subgraph Edge["Cloudflare (one Worker, worker/app.ts)"]
    CDN["Static files with security headers<br/>public/_headers"]
    Fn["AI gateway<br/>/api/ai"]
    St["Stations and official warnings<br/>/api/station"]
    City["Weather pages in 30 languages<br/>/weather, /aqi (full build)"]
    Rain["Rain reports<br/>/api/rain"]
    Notify["Alert subscriptions<br/>/api/notify"]
    Alerts["Alert run, every 15 min<br/>Cron Trigger"]
    Refresh["CPCB and warnings refresh<br/>Cron Triggers, every 10 to 15 min"]
    Report["Issue reports<br/>/api/report"]
    Usage["Anonymous counts and crashes<br/>/api/pulse, /api/crash"]
    Daily["Morning report, 09:00 IST<br/>Cron Trigger"]
    Blobs[("Workers KV and the edge cache<br/>subscriptions, CPCB snapshot, warnings,<br/>page data, daily counts, report limits")]
  end

  Crawler["Search engines and link previews"]
  Mumbai["CPCB relay in Mumbai<br/>Supabase Edge Function"]
  CPCB["CPCB via data.gov.in<br/>official India AQI"]
  Push["Browser push services<br/>FCM, Mozilla, Apple, Microsoft"]
  Gmail["Google Workspace Gmail<br/>SMTP over TLS"]
  METAR["NOAA Aviation Weather Center<br/>airport observations"]
  WAQI["World Air Quality Index<br/>official air monitors"]

  Contract["Shared contract and schemas<br/>shared/"]
  OM["Open-Meteo<br/>forecast, air quality, geocoding"]
  BDC["BigDataCloud<br/>reverse geocoding"]
  OSM["OpenStreetMap Nominatim<br/>PIN code and locality search"]
  LLM["Groq, Gemini or Claude"]

  Cache -->|HTTPS, keyless| OM
  Hooks -->|HTTPS, keyless| BDC
  Hooks -->|HTTPS, keyless| OSM
  Hooks -->|POST /api/ai, same origin| Fn
  Hooks -->|GET /api/station, same origin| St
  Fn -->|server-side key| LLM
  St --> METAR
  St -->|server-side token| WAQI
  Crawler -->|GET /weather/place, /hi/weather/place …| City
  City --> OM
  City --> METAR
  City --> WAQI
  St -->|reads snapshot| Blobs
  City -->|CPCB snapshot, cached page data| Blobs
  Hooks -->|GET /api/rain, same origin| Rain
  Rain --> METAR
  Hooks -->|POST /api/pulse and /api/crash| Usage
  Usage -->|daily hashed counts| Blobs
  Daily -->|reads counts| Blobs
  Daily -->|app password| Gmail
  Hooks -->|POST /api/notify, same origin| Notify
  Notify --> Blobs
  Alerts --> Blobs
  Alerts --> OM
  Refresh -->|token, x-region ap-south-1| Mumbai
  Mumbai --> CPCB
  Refresh --> Blobs
  Alerts -->|VAPID-signed| Push
  Hooks -->|POST /api/report, same origin| Report
  Report -->|app password| Gmail
  Report -->|daily limits| Blobs
  Push -.->|notification| SW
  Core -.-> Contract
  Fn -.-> Contract
  CDN --> SW
```

| Layer | Responsibility | Depends on |
| --- | --- | --- |
| `shared/` | Runtime schema toolkit, the AI, station, rain, alerts, usage and report contracts, the page languages and the place catalogue | Nothing |
| `src/core/` | Fetching and validating data, units and time zones, astronomy, insight engine, on-device assistant, push subscription | `shared/` |
| `src/state/` | Preferences, places, navigation, conversation | `shared/`, `src/core/` types |
| `src/hooks/`, `src/app/` | Wiring: queries, analysis memo, device APIs, providers | Everything above |
| `src/ui/` | Design-system primitives: buttons, controls, panels, sheets, toasts | Hooks |
| `src/features/` | Screens and feature components | Everything above |
| `server/` | AI gateway, station and rain services, official warnings, weather pages, alerts service, issue reports, anonymous counts, and the scheduled alert, CPCB, warnings and morning-report runs | `shared/`, pure modules of `src/core/` |
| `worker/` | The Cloudflare Worker: routes, edge cache, Cron Triggers, KV storage and mail sockets, in a full and a Free-plan build | `server/` |

## How it works

### 1. Launch and offline-first hydration

1. `index.html` paints a branded splash from a static stylesheet before any JavaScript runs.
2. The persisted query cache (forecasts, air quality and place snapshots up to 24 hours old) hydrates immediately, so a returning user sees their weather at once, even offline.
3. Stale data is refreshed in the background. Forecast, air quality and station readings (including India's official CPCB AQI) count as fresh for 5 minutes, refresh every 10 minutes while the app is visible, and refresh at once when the app returns after more than 5 minutes away. Nothing is fetched while the app is hidden.
4. The service worker precaches the app shell and fonts. New versions install themselves (see [Updates that install themselves](#9-updates-that-install-themselves)).

### 2. The forecast pipeline

```mermaid
sequenceDiagram
  participant UI as Screen
  participant Q as Query cache
  participant API as core/weather/api
  participant OM as Open-Meteo
  participant A as core/insights/analyze

  UI->>Q: useForecast(place)
  Q->>API: fetchForecast(lat, lon)
  API->>API: round coordinates to about 100 m
  API->>OM: GET forecast (14 days + yesterday, unix time, local timezone)
  OM-->>API: JSON
  API->>API: validate shape, fill gaps, normalise to the domain model
  API-->>Q: Forecast
  Q-->>A: forecast + air quality + units + current minute
  A-->>UI: Analysis (brief, alerts, outfit, activities, sun, moon, sky)
```

- Every response is validated by `shared/schema.ts` before use; a malformed payload becomes a typed, user-friendly error instead of a crash.
- Times are Unix seconds and always formatted in the **location's** time zone, so Tokyo shows Tokyo time even when viewed from Kolkata.
- `analyze()` is a pure function memoised once per minute for the whole app, which keeps every screen consistent and testable.

### 3. The living sky

1. `core/astro/sun.ts` computes solar altitude and azimuth for the location and moment (NOAA/Meeus algorithms), plus sunrise, sunset, golden hour and blue hour.
2. `core/astro/sky.ts` interpolates hand-tuned colour keyframes by sun altitude in the **OKLab** colour space, so twilight stays luminous rather than muddy, then blends toward slate for cloud, rain and storms.
3. The palette is published as CSS custom properties (registered with `@property` so they animate), and the browser's theme colour follows the sky.
4. `features/sky/skyRenderer.ts` draws particles on a canvas with no per-frame allocation and stops when the tab is hidden or motion is reduced.

### 4. The insight engine

| Module | What it produces |
| --- | --- |
| `briefing.ts` | The prose headline and a three-to-four sentence brief built from rain onset and end, the day's peak or low, and tomorrow versus today |
| `alerts.ts` | Severity-ranked advisories for the next 24 hours, formatted in the user's units |
| `outfit.ts` | Wardrobe items from the feels-like range, rain probability, storms, snow, wind, UV and air quality |
| `activities.ts` | For each activity and each hour: a comfort band score minus weighted penalties (rain, wind, UV, air, cloud, moonlight, humidity, darkness). The best hour is widened into a window of up to four hours, and the largest penalty becomes the plain-language reason |
| `comfort.ts` | UV, dew point, visibility, Beaufort, compass, pressure trend and AQI scales |

### 5. A question to Halcyon AI

```mermaid
sequenceDiagram
  participant U as User
  participant H as useAssistant
  participant L as On-device engine
  participant G as /api/ai gateway
  participant P as Groq, Gemini or Claude

  U->>H: "Do I need an umbrella tonight?"
  H->>L: answerLocally() (always prepared as a fallback)
  alt Cloud AI enabled, configured and online
    H->>G: POST messages + compact forecast context + tone + language
    G->>G: origin, content type, size, rate limit, schema checks
    G->>P: system rules + weather data + conversation (streaming)
    P-->>G: text chunks (private reasoning filtered out)
    G-->>H: streamed text/plain
    H-->>U: reply appears as it is written
  else Offline, not configured or any failure
    H-->>U: on-device answer, with a short note explaining why
  end
```

- The client sends **numbers, not prose**: a compact context with every reading converted to the user's units and validated against strict ranges on the server.
- The gateway pulls the first token before committing to a `200`, so early provider failures become clean JSON errors rather than broken streams.
- With Gemini, the gateway tries the primary model and falls back to a lighter model when quota or availability errors occur. With Claude, it uses low effort for quick conversational replies and server-side refusal fallback.

### 6. Accuracy: models corrected by measurements

Forecast models are excellent at what happens next and weaker at what is happening right now in one street. Halcyon combines both.

```mermaid
sequenceDiagram
  participant App as App
  participant S as /api/station
  participant M as NOAA METAR
  participant W as World Air Quality Index
  participant C as CPCB (data.gov.in)
  participant A as analyze()

  App->>S: lat, lon (rounded to about 1 km)
  par Weather
    S->>M: reports within about 35 km, last 2 hours
    M-->>S: nearest report under 30 km and 100 minutes old
  and Air
    S->>W: every monitor within about 25 km
    W-->>S: closest monitor that reported in the last 3 hours
  and Official India AQI
    S->>S: read the shared CPCB snapshot (refreshed every 15 minutes)
    S-->>S: nearest CPCB monitor under 25 km and 3 hours old
  end
  S-->>App: weather + air + official AQI (cached 5 to 10 minutes at the edge)
  App->>A: model forecast + station + local AQI scale
  A-->>App: measured "now", bias faded over 6 hours, AQI on the local scale with its source
```

- **Weather.** Temperature, dew point, wind, gusts, visibility, pressure and significant weather (rain, thunder, fog) come from the station. The difference between station and model at the time of the report, clamped to ±6 °C, is added to the next hours with a linearly decreasing weight, and today's high and low are widened to include the measurement. Humidity and feels-like are recomputed physically (Magnus and Steadman).
- **Air.** In India the headline is the CPCB monitor's own 24-hour AQI: the highest pollutant sub-index, reported only when at least three pollutants including PM2.5 or PM10 are available, exactly as the national network publishes it. The latest hour comes from the World Air Quality Index feed, whose US-scale sub-indices are converted back to concentrations with the feed's own (2012 EPA) breakpoint table and re-expressed on the CPCB scale. Hourly and 24-hour values can differ widely in the evening; showing both, labelled, is what makes the number match official sources. Without any station, the CAMS model's hourly concentrations are averaged over the windows each scale requires.
- **A snapshot from Mumbai, not a request per visitor.** data.gov.in (hosted by NIC) accepts connections only from Indian networks: tested from 40 countries, every foreign server was refused, while AWS Mumbai, AWS Hyderabad, Google Cloud Mumbai and Oracle Mumbai all connected. Cloudflare's scheduled jobs do not run from an Indian network either, so a small relay on Supabase Edge Functions, invoked in Mumbai (`x-region: ap-south-1`), downloads the whole network (about 540 stations) in parallel pages with only the needed columns. A Cron Trigger calls it every 15 minutes and stores the result in Workers KV. The key lives only in the relay's and the Worker's secrets. Every station response carries an `x-halcyon-cpcb` header describing the pipeline's health (for example `ok: 540 stations, 6 min old, via mumbai (ap-south-1)`), so it can be checked from outside without logs.
- **Honesty.** The interface always states the source: "Live from Kolkata/Bose Intl station, 12.5 km away", "Official CPCB monitor at Victoria, Kolkata (WBPCB), 3.5 km away" or "Estimated by the CAMS atmospheric model (about 40 km resolution)".

### 7. Search pages and link previews

`/weather/…` in English and `/<lang>/weather/…` in 29 more languages are rendered by the Cloudflare Worker (the full build, on the Workers Paid plan) and kept in the edge cache. For a city it fetches the hourly forecast, air quality and nearest stations in parallel, reads the CPCB snapshot for Indian cities, and runs the app's own logic over them: the station correction, the local AQI scale and its forecast, the outfit planner and the walk and run scores. The data is kept in the edge cache for half an hour per place, so a city's pages in every language share one set of upstream calls (and a failing upstream shows the last good data, with its own time, for up to six hours rather than an error). Each page is plain HTML written from that language's own templates, with dates, times, numbers, units, country and list formatting from the runtime's CLDR data and Latin digits throughout; English pages follow the country's units (°F and mph in the United States). Pages are cached at the edge for 15 minutes with a day of stale-while-revalidate, carry the same strict CSP as the app with one small first-party script (the language offer), give unknown places and languages a place has no page in a `noindex` 404, and answer other spellings of an address with a 301 to the one canonical form.

The place catalogue (`shared/cities-data.js`, `shared/city-names-data.js`) is generated by `scripts/build-cities.mjs` from GeoNames' list of every town of 5,000 people or more, joined to Wikidata by GeoNames id (and, for towns GeoNames doesn't link, by English name in the same country within 10 km). Names come from Wikidata first, then GeoNames, cleaned of district words and asides; an item whose English name isn't the town's is not trusted, implausible district-sized populations are checked against Wikidata, and a page in a language with its own script exists only where the place has a real name in that script. Addresses in use never change: every rebuild keeps the slugs already published.

### 8. Alerts

```mermaid
sequenceDiagram
  participant U as User
  participant App as App
  participant N as /api/notify
  participant B as Workers KV
  participant R as Alert run (every 15 min)
  participant P as Push service
  participant SW as Service worker

  App->>U: browser permission prompt on open (first tap in Safari and Firefox), at most hourly
  U->>App: Allow
  App->>App: PushManager.subscribe(VAPID public key), every alert on
  App->>N: subscription + place (≈1 km) + choices + units
  N->>N: origin, size, schema and push-host checks
  N->>B: store
  N->>P: "Alerts are on" confirmation
  loop every 15 minutes
    R->>B: subscribers, grouped by location
    R->>R: forecast + air per location, planAlerts() per subscriber
    R->>P: VAPID-signed, encrypted message (TTL, urgency, topic)
    P->>SW: push
    SW->>U: notification; tap opens the right tab
  end
```

- `planAlerts()` is a pure function: briefs at 7 AM and 6 PM local time; rain from the 15-minute precipitation series within 75 minutes (falling back to a confident hourly signal); storms and gusts within two to three hours; air only when the level rises to poor or very poor.
- Cooldowns (rain 3 h, storms 4 h, air 12 h), a ceiling of four urgent alerts per local day and quiet hours keep it calm. Push messages carry a TTL so stale warnings are never delivered late, and a topic so a newer alert replaces an older one.
- Subscriptions the push service reports as gone (404/410) are deleted on the spot. The app re-syncs its settings after a change of place, units or choices, and once per launch, which also restores a subscription the browser dropped.

### 9. Updates that install themselves

`src/app/updates.ts` owns the service-worker lifecycle. It checks for a new version on launch, whenever the app returns to the foreground and every 30 minutes. A version found within 15 seconds of opening installs immediately behind a short "Updating Halcyon…" screen; one found mid-use shows a calm banner and installs when the app is next sent to the background, so nobody loses what they were doing. `sw.js`, `index.html` and the manifest are served with `no-cache`, so every check sees the latest deployment. The first launch on a new version shows a toast and the release notes.

### 10. Navigation that behaves like a native app

Each sheet and each move away from Today pushes a history entry that records its depth. On `popstate`, the navigation store reconciles to that depth: the top sheet closes first, then the app returns to Today. Jumps across several entries (for example, "Ask Halcyon" from inside a sheet) are resolved in one step.

## Security model

| Threat | Mitigation |
| --- | --- |
| Leaked API keys | Keys exist only as server-side secrets: Cloudflare Worker secrets, and the CPCB key also as a Supabase secret for the Mumbai relay. The client bundle contains no secrets, and the local development bridge reads keys only from the project's own `.env.local`. |
| Cross-site scripting | Strict CSP with `script-src 'self'` and `style-src 'self'`; no inline scripts or styles; no `dangerouslySetInnerHTML`; AI replies rendered as React elements by `RichText`. Weather pages escape every value and every translated text before it reaches HTML; their one script (the language offer) builds its element with `textContent`, reads only the page's own links and sends nothing anywhere. |
| Clickjacking | `frame-ancestors 'none'`, `X-Frame-Options: DENY`. |
| Abuse of the CPCB relay | The Mumbai relay answers only requests carrying a token derived from the CPCB key (SHA-256, so the key never travels); anything else gets a 404. It returns only the public station rows, never caches, and its URL is kept in a server-side variable. |
| Abuse of the alerts service | Same-origin check, 4 KB JSON ceiling, strict schema, a Cloudflare rate-limiting rule on `/api/*` per IP, and push endpoints restricted to the known browser push services so the server can never be pointed at an arbitrary URL. Subscriptions are keyed by a hash of the endpoint; VAPID private key held only server-side. |
| Abuse of the report form | Same-origin check, 8 KB JSON ceiling, strict schema, a Cloudflare rate-limiting rule on `/api/*` per IP, a hidden honeypot field and a minimum fill time, and at most 3 reports per address and 300 in total per day. The confirmation never repeats the message and keeps the name only when it reads like a name, so the form cannot carry text to someone else. Every value is HTML-escaped, and the mailbox's app password is a server-side secret. |
| Abuse of the station and rain services and the weather pages | A Cloudflare rate-limiting rule on `/api/*` per IP, the edge cache in front of every page, coordinate validation, CDN caching keyed only on rounded coordinates, a server-side token that never reaches the browser, validated, size-limited upstream responses, and page data cached per place so repeated requests in any language never multiply upstream calls. |
| Abuse of the usage and crash endpoints | Same-origin check, 512-byte and 2 KB ceilings, strict schemas with allow-listed values, an a Cloudflare rate-limiting rule on `/api/*` per IP, at most one count per visitor per day and capped crash storage, so the counters can't be flooded or used to store text. |
| Abuse and runaway AI costs | A Cloudflare rate-limiting rule on `/api/*` per IP, an in-Worker limiter (8 per minute and 120 per day per IP), 32 KB body ceiling enforced while reading, 12-message and 800-character limits, upstream timeout and cancellation when the visitor leaves. |
| Cross-origin misuse | The gateway rejects requests without an `Origin` header or from any origin other than the site itself or explicitly allowed ones. |
| Prompt injection | Rules are server-side and separated from data; data fields are typed and range-checked; only `user` and `assistant` roles are accepted; the model is told to treat data and messages as information, not instructions. |
| Tampered storage or API data | All persisted state and third-party responses pass schema validation. Unknown keys are dropped (blocking prototype pollution); control, zero-width and bidi-override characters are stripped. |
| Information leakage | Generic error messages; upstream details stay in the function; no source maps in production. |
| Privacy | No accounts, cookies or third-party analytics; the daily count of opens carries no name, location or ID and is kept as a one-way hash whose daily salt is deleted after the morning report, and it can be switched off in Settings; coordinates rounded to about 100 m; nothing stored on a server unless alerts are turned on, and then only the push address, the alert place rounded to about 1 km and the alert choices, deleted when alerts are turned off; issue reports travel by email to the team's inbox and are not stored on the server (only daily counters keyed by a hash of the address); one-tap data erasure. |
| Supply chain | Small dependency footprint, lockfile, `npm audit` in CI, overrides for vulnerable transitive build tools. |

The full policy, including how to report a vulnerability, is in [SECURITY.md](SECURITY.md).

## Design language

- **Concept.** A quiet instrument laid over a living sky. The sky carries the colour; the interface stays restrained.
- **Typography.** Bodoni Moda, a high-contrast Didone with optical sizing, sets headings with the poise of a fashion masthead. Readings use Manrope at a light weight, so the temperature is unmistakable at a glance. Instrument Sans handles the interface.
- **Palette.** Midnight ink `#0B1430`, porcelain `#F4F3EF` for text, hairline borders at 13% white, and a single warm accent (Halo `#F2C98B`) echoing sunlight. Data colours are reserved for meaning: rain blue, AQI scale, temperature ramp.
- **Instrument motif.** Wind, pressure, UV and moon readings are drawn as dials with fine tick marks, like watch complications.
- **Shape hierarchy.** Sheets 30 px, panels 24 px, tiles 18 px, controls 14 px, pills fully rounded.
- **One loader.** The same skeleton shimmer appears while a screen loads and sweeps across cards while they refresh, so waiting always looks the same.
- **Calm prompts.** Install, alert and update notices are compact cards in the content flow, never interstitials, and each remembers when it was last shown.
- **Motion.** One orchestrated entrance for the hero; everything else responds to the user. All motion respects the system's reduced-motion setting and an in-app override.
- **Accessibility.** Semantic landmarks, labelled controls, radio-group and switch semantics with keyboard support, focus trapping in sheets, visible focus rings, live regions for streaming replies, and text alternatives for every chart and dial.

## Engineering decisions

| Decision | Rationale |
| --- | --- |
| Progressive Web App instead of a store app | One codebase, instant updates, no store review, installable on Android, iOS and desktop, offline support. |
| Open-Meteo for data | High-resolution national models, generous free access, no API key in the browser, permissive CC BY 4.0 licence. |
| Hybrid AI | The on-device engine guarantees instant, private, offline answers and zero running cost; the cloud model adds open-ended conversation only when configured. |
| Provider interface for AI | Swapping Groq, Gemini and Claude is a configuration change, not a code change. |
| Groq as the default provider | A free tier, no training on API data, and optional Zero Data Retention, with fast open models such as GPT-OSS 120B. |
| Station correction instead of trusting one model | A model grid cell averages a whole neighbourhood; an official measurement a few kilometres away is closer to what people feel. Fading the correction over six hours keeps the model's skill for later hours. |
| Local AQI scales | The same air is "Satisfactory 92" in India and "Unhealthy 154" in the US. Showing the national scale matches local news and health advice; the scale is switchable for travellers. |
| Server-rendered city pages instead of rendering the whole app on the server | The app stays a fast, offline-first PWA; search engines and link previews get small HTML with real data. Each side does what it is best at. |
| Weather pages written per language instead of a translation widget | Text translated in the browser is invisible to search engines and needs a third-party script; pages written in each language are found by people searching in it, carry `hreflang` so each searcher gets their own language, and keep the CSP strict. Sentences keep the place name in its dictionary form, so languages that decline names (Russian, Polish, Turkish, Tamil, Malayalam…) still read correctly. |
| Pages in each place's own languages, all 30 only for big cities | A page in a language exists only where people search in it and where the place has a real name in that script; 138,410 meaningful pages instead of two million thin ones. |
| Official CPCB data first in India | The national network's 24-hour AQI is what newspapers, government bulletins and most search results show. One shared snapshot of the whole network, refreshed every 15 minutes, serves every request and alert. |
| Web Push from a Cron Trigger, written on the Web Crypto API, with Workers KV | Standard, free push on every major platform without a notification vendor, a push library, a database or an always-on server. |
| Updates installed at launch or when the app is left | Users always run the latest version without an update ever interrupting what they are doing. |
| Hybrid geocoding | Open-Meteo resolves place names; OpenStreetMap covers postal codes, neighbourhoods and landmarks, throttled to its fair-use limit of one request per second. |
| Custom schema toolkit instead of a validation library | Around 150 lines, no dependency, shared by the client and the server, and it sanitises strings as it validates. |
| TanStack Query plus a persister | Mature caching semantics and offline-first start-up with very little code. |
| Zustand | Minimal API, selector-based rendering and middleware for validated persistence. |
| CSS Modules and tokens, no UI kit | A distinctive visual identity without fighting a framework's defaults. |
| Vite 7 with Rollup's WebAssembly build | Identical, portable builds on Cloudflare, CI and developer machines where native binaries are restricted by application-control policies. |
| Pure `analyze()` function | Every screen reads one consistent interpretation; the logic is unit-tested without a browser. |

## Getting started

### Prerequisites

- Node.js 22 or newer (24 recommended, see `.nvmrc`)
- npm 10 or newer

### Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. The app works fully without any keys: weather data is keyless and the assistant runs on the device.

To try the cloud assistant locally, copy `.env.example` to `.env.local` and add a key:

```bash
GROQ_API_KEY=your-key-here
```

Restart `npm run dev`; the development server runs the same server code the Cloudflare Worker runs. In India, adding `CPCB_API_KEY` to `.env.local` also shows the official CPCB AQI locally: your own network can reach data.gov.in directly, so no relay is needed. With `SMTP_USER` and `SMTP_PASS` in `.env.local`, the report form sends real email from your machine too.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Development server with hot reload and the local AI gateway |
| `npm run build` | Type-check and create the production build in `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | TypeScript project references check |
| `npm run lint` | ESLint |
| `npm test` | Unit tests with Vitest |
| `npm run check` | Typecheck, lint and test together |
| `npm run icons` | Regenerate every app icon from `brand/halcyon-icon-source.webp` |
| `npm run vapid` | Create the key pair for push alerts |
| `npm run deploy` | Deploy to Cloudflare: the Free-plan build, or the full build when `HALCYON_BUILD` is `full` (run by Cloudflare after each push) |
| `node scripts/generate-og.mjs` | Regenerate the 1200 × 630 link-preview image |
| `node scripts/build-cities.mjs --geonames <folder> [--wikidata]` | Rebuild the place catalogue behind the weather pages from the GeoNames dumps (`--wikidata` fetches missing names from Wikidata into a local cache first) |

## Deployment

Halcyon runs on **Cloudflare Workers**: Cloudflare serves the app's static files with the security headers in `public/_headers`, and one Worker answers `/api/*`, renders the weather pages and runs the scheduled jobs. Every push to `main` builds and deploys by itself.

1. In Cloudflare, open **Workers & Pages → Create → Import a repository** and pick the repository (the live project is `halcyon-weather`).
2. Build command `npm run build`, deploy command `npm run deploy`.
3. Create a KV namespace (**Storage & databases → Workers KV**; the live one is `halcyon-store`) and put its ID in `scripts/worker-config.mjs` (`KV_ID`).
4. Add the keys under **Settings → Builds → Variables and secrets**, each as type *Secret* (see [Configuration](#configuration)), then retry the deployment. Every deploy copies them into the Worker's own secrets (`wrangler secret bulk`), so they are kept in one place and only their names appear in the build log.
5. For the official India AQI, set up the [CPCB relay in Mumbai](#cpcb-relay-in-mumbai).

**Free and Paid plans.** `npm run deploy` ([`scripts/deploy.mjs`](scripts/deploy.mjs)) deploys the Free-plan build (`wrangler.free.jsonc`, [`worker/free.ts`](worker/free.ts), about 1.2 MB) unless the build variable `HALCYON_BUILD` is `full`: the app, cloud AI, live stations, CPCB, official warnings, alerts, issue reports and the morning report all keep working, while weather-page addresses open the app at that place and `robots.txt` keeps search engines away from them. Cloudflare does accept the full build (`wrangler.jsonc`, [`worker/full.ts`](worker/full.ts)) on the Free plan, but crawlers then push its 64,725 city pages past the Free plan's 10 ms of CPU per request and through the Open-Meteo free quota, so it is opt-in. After upgrading to Workers Paid, add `HALCYON_BUILD` = `full` under **Settings → Builds → Variables and secrets** and retry the latest deployment: the full build, weather pages included, goes live with no code change (and if Cloudflare still refuses it because of the plan, the Free-plan build is deployed instead).

| Scheduled job (Cron Trigger) | When |
| --- | --- |
| Official warnings (India SACHET) | Every 10 minutes |
| CPCB network snapshot | Every 15 minutes |
| Weather alerts | Every 15 minutes (:05, :20, :35, :50) |
| Morning report email | 09:00 India time |

Storage is Workers KV (subscriptions, the CPCB snapshot, warnings, daily counts, crash reports and report limits) plus the edge cache (page data, pages and station answers).

## Configuration

All variables are read on the server: in production they are entered once under the Worker's **Settings → Builds → Variables and secrets** and copied into its secrets on every deploy; in development they come from `.env.local`. Only the VAPID public key and the Search Console token, both public by design, ever reach the browser.

| Variable | Required | Description |
| --- | --- | --- |
| `GROQ_API_KEY` | Recommended | Groq key (free tier). Enables cloud AI with Groq. |
| `GEMINI_API_KEY` | Optional | Google AI Studio key. Enables cloud AI with Gemini. |
| `ANTHROPIC_API_KEY` | Optional | Anthropic key. Enables cloud AI with Claude. |
| `AI_API_KEY` | Optional | Any one of the keys above; its provider is detected from the key's prefix. |
| `AI_PROVIDER` | Optional | `groq`, `gemini` or `anthropic`, to choose when several keys are present. |
| `AI_MODEL` | Optional | Overrides the default model of the chosen provider. |
| `ALLOWED_ORIGINS` | Optional | Extra comma-separated origins allowed to call the gateway, such as a custom domain alias. The site's own URLs are allowed automatically. |
| `WAQI_TOKEN` | Recommended | Free [World Air Quality Index token](https://aqicn.org/data-platform/token). Enables measured AQI from the nearest monitoring station in the app and on city pages. |
| `SITE_URL` | Optional | Public address for canonical links, the sitemap, previews and the links in emails and alerts. Defaults to `https://halcyonweather.com` (in `shared/site.ts`); set it when deploying under another address. |
| `GOOGLE_SITE_VERIFICATION` | Optional | The `content` value of Google Search Console's HTML-tag verification; injected into the home page at build time. |
| `CPCB_API_KEY` | Recommended for India | Free [data.gov.in](https://data.gov.in) API key. Enables the official CPCB 24-hour AQI from the nearest government monitor. Kept secret on the server. |
| `CPCB_RELAY_URL` | With `CPCB_API_KEY` | URL of the Supabase relay that downloads CPCB data from Mumbai, such as `https://<project>.supabase.co/functions/v1/cpcb-relay`. See [CPCB relay](#cpcb-relay-in-mumbai). |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | For alerts | The key pair that signs push messages; create one with `npm run vapid`. Without them the Alerts switch explains that alerts are not set up. |
| `VAPID_SUBJECT` | Optional | Contact for push services (`mailto:` or `https:`); defaults to the site URL. |
| `SMTP_USER` | For reports | The mailbox that sends report emails, such as a Google Workspace address. Reports are delivered to this mailbox as well, unless `REPORT_TO` is set. |
| `SMTP_PASS` | For reports | An app password for that mailbox (Google Account → Security → 2-Step Verification → App passwords), never the account password. Without `SMTP_USER` and `SMTP_PASS`, the report form says reporting is unavailable. |
| `REPORT_TO` | Optional | A different inbox for incoming reports. |
| `SMTP_HOST`, `SMTP_PORT` | Optional | Another SMTP server; defaults to `smtp.gmail.com` on port 465. Only implicit TLS (port 465) is supported. |

Without any key, Halcyon runs entirely on the device and the Settings screen explains that cloud AI is not configured. Live weather stations need no key; without `WAQI_TOKEN`, air quality falls back to the labelled model estimate. In India, `CPCB_API_KEY` with `CPCB_RELAY_URL` puts the official CPCB 24-hour AQI first.

### CPCB relay in Mumbai

data.gov.in only accepts Indian networks, so the official India AQI is downloaded by a tiny Supabase Edge Function invoked in Mumbai.

1. Create a free project on [Supabase](https://supabase.com) (sign in with GitHub; no card needed). Choose the region **South Asia (Mumbai)**.
2. Open **Edge Functions → Deploy a new function → Via Editor**, name it `cpcb-relay`, replace the sample with [`supabase/functions/cpcb-relay/index.ts`](supabase/functions/cpcb-relay/index.ts) and deploy.
3. In the function's settings, turn **Verify JWT** off (requests carry their own token instead).
4. Under **Edge Functions → Secrets**, add `CPCB_API_KEY` with the same data.gov.in key.
5. Add the function URL to the Worker as the secret `CPCB_RELAY_URL` and retry the deployment. Within a minute the `x-halcyon-cpcb` header of `/api/station` reads `ok: …, via mumbai (ap-south-1)`.

### Search engines

1. Deploy, then open [Google Search Console](https://search.google.com/search-console), add the site as a **URL prefix** property and choose **HTML tag**.
2. Copy only the `content` value into `GOOGLE_SITE_VERIFICATION`, redeploy, and press **Verify**.
3. Submit `https://<your-site>/sitemap.xml` under **Sitemaps**: it is a sitemap index, so Search Console finds every page file through it. Bing Webmaster Tools can import the property and its sitemaps from Search Console.

## Quality

- **510 unit tests** across 30 suites: the Cloudflare Worker (routing, the Free-plan fallback for weather pages, robots.txt and sitemap, security headers on every answer, KV storage, schedules and deploy configuration); Web Push encryption checked byte for byte against RFC 8291's worked example and VAPID signatures; the SMTP client and message builder; the weather pages in all 30 languages (every language has every text, uses only the placeholders the English text has and names the place in every title and question; pages render with live-shaped data without a leftover placeholder, right to left where needed, with canonical, `hreflang` and valid structured data; routing, canonical redirects, 404s and the no-cache 503; sitemaps list every page once in files the format allows); the rain-report reader and the map's town labels; the outfit planner, the activity planner and the air-quality forecast; anonymous counts and crash reports; moon phases; schema hardening and the AI contract; units, codes and series helpers; astronomy checked against published sunrise and sunset times and known lunar phases; the insight engine and on-device assistant; accuracy (CPCB sub-indices against the published breakpoints, station-index inversion against the network's own calculator, the official 24-hour reading with the latest hour beside it, the six-hour observation fade, stale-report rejection, nearest-station selection and naming the nearest station when it is closed for the night, a short cache when the airport service or the CPCB snapshot could not be read); the CPCB network parser and download (IST timestamps, the three-pollutant rule, nearest fresh monitor, slim parallel paging, failure reasons that never reveal the key, the Mumbai relay route with its region header and token, misconfiguration messages, background refresh of a stale snapshot, the health line); the alert planner (brief timing, rain lead time, cooldowns, quiet hours, storms at night, air re-arming, the daily ceiling); the alerts service (push-host allow-list, origin checks, rounding, one confirmation, deletion, removal of expired subscriptions); the report service (team email first with Reply-To, the logo carried inside the email, a confirmation that never repeats the message and avoids phishing-style wording, auto-reply headers, name filtering, HTML escaping, honeypot and fill-time traps, the per-address daily limit, and failures that are reported rather than lost); release notes (every shipped version has its own, newest first) and the What's new trigger (after every update, once, with a separate record for the installed app); server status checks (a real "off" is shown, while offline, redirects and server errors are retried instead of being taken for "off"); and the AI gateway's security behaviour with a mocked provider (origin checks, size limits, schema rejection, streaming, hidden reasoning, model fallback, safe error mapping, the Groq stream and key-prefix detection), plus PIN-code search through OpenStreetMap.
- **Continuous integration** on every push and pull request: typecheck, lint, tests, production build and dependency audit.
- **Strict TypeScript** across client, shared code and server.
- **Performance**: vendor code is split into stable chunks for long-term caching, fonts are self-hosted and subset by Unicode range, the canvas pauses when hidden, and the analysis runs once per minute for the whole app.

## Project structure

```text
.
├── worker/
│   ├── app.ts                    Routes, edge cache, Free-plan page fallback and the Cron Trigger jobs
│   ├── full.ts                   Full build: everything, weather pages included (Workers Paid)
│   ├── free.ts                   Free-plan build: everything except the weather pages
│   ├── headers.ts                Security headers on every Worker answer
│   └── socket.ts                 TLS sockets for email (Cloudflare connect())
├── server/
│       ├── station.ts            Nearest METAR report and air-quality monitor
│       ├── cpcb-core.ts          CPCB parsing, AQI rules and the direct download used in development
│       ├── cpcb.ts               Stored CPCB snapshot, refresh routes and health line
│       ├── alerts.ts             Alert planner and its data
│       ├── push.ts               Subscriptions, Web Push delivery and the scheduled run
│       ├── report.ts             Issue reports: validation, abuse limits and delivery
│       ├── reportEmails.ts       The team email and the branded confirmation
│       ├── blobs.ts              Workers KV and edge-cache stores with an in-memory fallback
│       ├── warnings.ts           Official warnings: India SACHET index and US National Weather Service
│       ├── webPush.ts            Web Push encryption and VAPID signing on Web Crypto
│       ├── smtp.ts               SMTP client and MIME message builder
│       ├── rain.ts               METAR present-weather reader and the map's town labels
│       ├── usage.ts              Daily hashed counts, crash storage and their limits
│       ├── dailyReport.ts        The owner's morning summary email
│       ├── weatherPages/         Weather pages: routes, data cache, content, rendering,
│       │                         country and state pages, and i18n/ with the words of all 30 languages
│       ├── gateway.ts            Request lifecycle and streaming
│       ├── guard.ts              Origin, content type, body ceiling, sliding-window limiter
│       ├── prompt.ts             Operating rules and weather-data rendering
│       ├── errors.ts             Safe error responses and security headers
│       └── providers/            Groq, Gemini and Claude adapters behind one interface
├── shared/
│   ├── schema.ts                 Runtime validation and sanitisation toolkit
│   ├── ai-contract.ts            Client-to-gateway contract and limits
│   ├── station-contract.ts       Station service contract
│   ├── notify-contract.ts        Alerts contract
│   ├── report-contract.ts        Issue report contract
│   ├── rain-contract.ts          Rain service contract
│   ├── usage-contract.ts         Anonymous counts and crash report contract
│   ├── langs.ts                  The 30 page languages
│   ├── cities.ts                 The place catalogue as typed objects
│   └── cities-data.js, city-names-data.js   64,725 places and their names (generated)
├── src/
│   ├── app/                      App shell, providers, update manager, error boundary, weather context
│   ├── core/
│   │   ├── weather/              API clients, domain model, codes, units, time zones
│   │   ├── astro/                Sun position and events, moon phase, sky palette
│   │   ├── insights/             Analysis, local AQI scales, station correction, brief, alerts,
│   │   │                         outfit, activities, comfort scales
│   │   ├── assistant/            On-device engine, AI context builder, streaming client
│   │   ├── notify/               Notification permission, push subscription and sync
│   │   └── lib/                  HTTP with timeouts and typed failures
│   ├── features/                 Today, Outlook, Assistant, Places, Settings, onboarding,
│   │                             help sheets, report form, sky renderer, icon set, app shell
│   ├── hooks/                    Data, device, speech, geolocation, alerts and assistant hooks
│   ├── state/                    Preferences, places, navigation and chat stores
│   ├── ui/                       Design-system primitives
│   ├── content/                  Glossary, help centre and tips
│   └── styles/                   Design tokens and base styles
├── supabase/functions/cpcb-relay/ CPCB relay invoked in Mumbai (Supabase Edge Function, Deno)
├── public/                       Icons, splash, share image, weather-page stylesheet and language offer,
│                                 privacy and about pages, push handler
├── scripts/                      Deploy (full or Free-plan build), Worker config, IndexNow, VAPID keys,
│                                 icon, share-image and place-catalogue generators
├── dev/
│   ├── ai-gateway-dev.ts         Runs the AI gateway, the services and the weather pages inside the dev server
│   ├── node-socket.ts            TLS sockets for email in development
│   ├── seo-plugin.ts             Site address, Search Console tag, sitemaps and robots.txt
│   └── sitemaps.ts               The sitemap index and its files
├── docs/screenshots/             README imagery
├── wrangler.jsonc                Worker config, full build (generated by scripts/worker-config.mjs)
├── wrangler.free.jsonc           Worker config, Free-plan build
└── vite.config.ts                Build, PWA manifest, caching and test configuration
```

## Roadmap

- Weather pages back on the Workers Paid plan (set `HALCYON_BUILD` to `full` and redeploy, no code change)
- Official warnings for Europe (MeteoAlarm)
- Home-screen widgets through the Web App Manifest widgets proposal
- Android app on Google Play as a Trusted Web Activity

## Data sources and attribution

- Weather and air-quality data by [Open-Meteo.com](https://open-meteo.com/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Air quality includes data from the Copernicus Atmosphere Monitoring Service (CAMS).
- Place search by the Open-Meteo geocoding API, based on [GeoNames](https://www.geonames.org/).
- Reverse geocoding by [BigDataCloud](https://www.bigdatacloud.com/).
- Postal-code and locality search by [OpenStreetMap](https://www.openstreetmap.org/copyright) Nominatim, © OpenStreetMap contributors, licensed under the ODbL.
- Airport weather observations (METAR) from the [NOAA Aviation Weather Center](https://aviationweather.gov/).
- Official India AQI from the Central Pollution Control Board's real-time dataset on [data.gov.in](https://data.gov.in/), under the Government Open Data License – India.
- Measured air quality from the [World Air Quality Index project](https://waqi.info/) and the official networks it relays.
- Place catalogue derived from [GeoNames](https://www.geonames.org/) (CC BY 4.0), with place names in 30 languages from [Wikidata](https://www.wikidata.org/) (CC0) and GeoNames.

Halcyon's advisories are interpretations of forecast data. For official warnings, always follow your national meteorological service.

## Live

<a href="https://halcyonweather.com"><img src="https://img.shields.io/badge/LIVE%20APP-Open-f2c98b?style=for-the-badge&labelColor=0b1430" alt="LIVE APP: Open" height="40" /></a>

## License

[MIT](LICENSE) © 2026 Bapan Ghosh

<div align="center">
<sub>Designed and engineered by Bapan Ghosh.</sub>
</div>
