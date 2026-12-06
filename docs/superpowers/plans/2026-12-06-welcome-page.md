# Welcome Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `welcome.html` page for people who don't know Gig Book, with the real app embedded as a safe live demo.

**Architecture:** The app gets a demo mode (`index.html?demo`) whose storage lives in memory and which never signs in, syncs, leads, or registers the service worker. `welcome.html` is a static page beside the app that embeds `index.html?demo&lang=..#...` in a phone frame and switches it between spots with tabs.

**Tech Stack:** Plain HTML/CSS/JS, no build step for the page; the app is built with `py -I src/build.py`. Tests run in headless Edge against `py http.server` (core on :8731) and the scratchpad `cloud_server.py` (:8732, POST /result) via `scratchpad/runtest.py <page>`.

**Spec:** `docs/superpowers/specs/2026-12-06-welcome-page-design.md`

## Global Constraints

- Nothing about price, subscriptions or payment anywhere on the page or in new app text.
- App address, installed apps, band links (`#join-…`) and Android share keep working unchanged.
- Demo mode must never read or write the visitor's real `localStorage` and never load Firebase.
- Bulgarian and English for every new string (app strings go in the `bg` dictionary; the page has its own two-language dictionary).
- No video, no frameworks, no screenshots; same colours/fonts/light-dark as the app (`--bg`, `--panel`, `--chip`, `--line`, Big Shoulders Display / Archivo).
- Commits as VibesBG with no Claude attribution; repo is public, so no private gigs or lyrics.

## Review Focus

- A visitor who already uses Gig Book opens `welcome.html` on the same phone: their gigs, prefs and sign-in must be untouched after playing with every demo tab (T-D1 asserts all `ag-*` keys identical).
- Demo iframe and a real app tab open at the same time: the demo must not register/replace the service worker or start Firebase (T-D2 asserts no `firebase` script import and `navigator.serviceWorker.register` not called).
- Page opened offline after one visit: `welcome.html` comes from the cache (`sw.js` list includes it).
- Narrow phone (360 px): the phone frame and the tabs fit without sideways scroll (W3 asserts `scrollWidth<=innerWidth`).
- Language: Bulgarian browser gets Bulgarian page and Bulgarian demo; the switch changes both (W2).

---

### Task 1: Demo mode in the app, example gig with times, links to the page

**Files:**
- Modify: `src/template.html` (store ~l.278, boot ~l.1508-1520, `showList` welcome card ~l.567, options Sync row ~l.738, Lead button, `HELP` en/bg, `bg` strings)
- Modify: `src/example.json` (add `start` and `dur`)
- Test: `tests/ui.test.html`

**Interfaces:**
- Produces: `DEMO` (boolean const, true when the query has `demo`); URL params read in demo: `lang=bg|en`, `view=lyrics` (already exists). `welcome.html` relies on these and on hashes `#example`, `#example-1` (Knockin'), `#example-3` (Amazing Grace, has lyrics).

- [ ] **Step 1: Write the failing tests** in `tests/ui.test.html`, appended to `run([...])`:
  - `D1 demo keeps real storage untouched`: open `'&demo#example-1'` with `{'ag-gigs':BAR,'ag-prefs':{lang:'en',speed:7}}`; snapshot all `ag-*` keys; click `[data-act="t+"]`-equivalent key-up button, tap a chord, open Settings and change a segment, go to `#example`, click `[data-act="newgig"]` if present; assert the snapshot equals `localStorage` afterwards; assert the gig switcher shows only `example` (`!d.querySelector('.sw[data-gig="mybar"]')`).
  - `D2 demo never signs in or leads`: open `'&demo#example'` with `{'ag-cloud':true}`; assert `!d.getElementById('oSync')` after `openOptions()`, no Lead button (`![...d.querySelectorAll('button')].some(b=>/Lead/.test(b.textContent))`), no `#welcome` card, `frame.contentWindow.cloud.ready===null`.
  - `D3 demo language`: open `'&demo&lang=bg#example'`; assert `d.documentElement.lang==='bg'`.
  - `D4 example gig has times`: open `''` with `{'ag-seenWelcome':true}`; assert `.gigtime` contains `21:00`.
  - `D5 welcome card links to the page`: open `''`; assert `#welcome a[href="welcome.html"]` exists; `openHelp()` sheet contains `a[href="welcome.html"]`.
- [ ] **Step 2: Run** `py -I src/build.py` then `py -I scratchpad/runtest.py tests/ui.test.html 240`. Expected: FAIL lines for D1–D5.
- [ ] **Step 3: Implement.**
  - `const DEMO=/[?&]demo\b/.test(location.search)` before `store`; in demo, `store` reads/writes a `Map` (start empty) instead of `localStorage`. Grep the template for any other direct `localStorage` use (e.g. `migrateLyricsApp`) and skip it when `DEMO`.
  - Demo: `lang` param sets `prefs.lang` (in memory); skip `cloudLoad`, service-worker registration, the Android share handler, the welcome card (treat as seen), the Sync option row and the Lead button. `#join-` links do nothing in demo.
  - `example.json`: `"start":"21:00"`; `dur` 300 (Knockin'), 245 (Let It Be), 240 (Amazing Grace). Check `EXAMPLE` keeps `start` (it is parsed raw, not through `sanitizeGig`).
  - Welcome card and Help: add a link `<a href="welcome.html">What is Gig Book?</a>` / `Какво е Gig Book?`.
- [ ] **Step 4: Run** build, ui tests (expect `PASS <n>` with no FAIL), core tests on :8731 (expect `PASS 84`), `tests/sheet_cases.html` (no `FAIL`).
- [ ] **Step 5: Commit** `src/template.html src/example.json index.html tests/ui.test.html` — "Demo mode for the welcome page; example gig with times".

### Task 2: welcome.html

**Files:**
- Create: `welcome.html`
- Create: `tests/welcome.test.html` (uses its own iframe like `ui.js`, POSTs `/result`)
- Modify: `sw.js` (add `'welcome.html'` to the install list; bump `CACHE` to `gig-book-v13`)

**Interfaces:**
- Consumes: Task 1 demo URL `index.html?demo&lang=<bg|en>[&view=lyrics]#<hash>`.
- Produces: element ids the test uses: `#demo` (iframe), `.dtab[data-tab]` with tabs `chords` (`#example-1`), `stage` (`#example-1`, hint tells to press ▶), `lyrics` (`#example-3` + `view=lyrics`), `gig` (`#example`); `#dhint` (current hint); `#langSw [data-l]`; `.faq details`; `a.open` (→ `./`).

- [ ] **Step 1: Write the failing tests** in `tests/welcome.test.html` (loads `../welcome.html` in a 390×900 iframe):
  - `W1 tabs move the demo`: click each `.dtab`; assert the inner iframe's `location.hash` is the tab's hash and `#dhint` text changes; for `lyrics` assert the demo shows `.lyrics`.
  - `W2 language`: with `localStorage`/navigator unchanged, click `#langSw [data-l="bg"]`; assert `document.documentElement.lang==='bg'`, the h1 is Bulgarian, the demo `src` contains `lang=bg`; click `en` and assert back.
  - `W3 fits a phone`: frame width 360; assert `scrollWidth<=innerWidth`.
  - `W4 questions and the way in`: at least 8 `.faq details`; every `a.open` has `href="./"`; page text has no `€`, `price`, `цена`, `абонамент`.
- [ ] **Step 2: Run** `py -I scratchpad/runtest.py tests/welcome.test.html 120`. Expected: FAIL (page missing).
- [ ] **Step 3: Write `welcome.html`.** Sections in order: hero (name, one line, buttons Open the app / Try it ↓), live demo (phone frame + 4 tabs + hint), features (get songs in fast; your band; on stage; how long the gig runs), questions (the 8 from the spec), closing Open the app. Language: `localStorage['ag-prefs'].lang` if set, else `navigator.language` starting with `bg`, else `en`; the switch stores nothing in the app's prefs (page-only key `gb-welcome-lang`). Demo iframe `loading="lazy"`, `title` set for screen readers.
- [ ] **Step 4: Run** welcome tests (expect `PASS`), and ui/core again.
- [ ] **Step 5: Commit** `welcome.html tests/welcome.test.html sw.js` — "Welcome page with a live demo".

### Task 3: Release

- [ ] **Step 1:** Look at the page in headless Edge screenshots at 390 px and 1280 px, light and dark; fix anything clipped or unreadable.
- [ ] **Step 2:** `git push`; wait until `https://vibesbg.github.io/gig-book/welcome.html` returns 200 and `sw.js` has `gig-book-v13`.
- [ ] **Step 3:** Update memory `gig-setlists-page.md` (welcome page + demo mode).
