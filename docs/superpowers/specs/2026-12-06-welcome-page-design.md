# Welcome page for people who don't know Gig Book

## Why
Someone gets a link to Gig Book and has never seen it. In under a minute they should understand what it does for a gigging musician, try it, and open the app.

## Goals
- One page at `welcome.html` next to the app, in Bulgarian and English (follows the browser language, with a switch).
- Explains what Gig Book is, shows the main things it does, answers the common questions, and ends in "Open the app".
- The demos are the real app embedded in the page, running the example gig, so visitors can tap chords, change the key, start the scroll.

## Non-goals
- Nothing about price, subscriptions or payment.
- No change to the app's address, installs, band links or Android sharing.
- No sign-up on the page.

## Anti-goals
- The demo must never touch a visitor's real data: the embedded app shares the site's storage, so it runs in a demo mode with storage in memory, no sign-in or sync, and no service worker registration.
- No screenshots that go stale; no heavy page (no video, no frameworks).

## Approaches
1. **Separate page next to the app (picked).** A link to send, live demos, nothing existing breaks.
2. Page becomes the main address and the app moves to `/app/`: cleanest for newcomers, but breaks installed apps and existing links.
3. Intro screens inside the app: no link to send, and it gets in the way of band members arriving by link.

The user picked 1.

## Design
- **Page (`welcome.html`, static, same look as the app: its colours, fonts, light/dark).**
  1. Top: name, one line on what it is ("Your gig's chords, lyrics and setlist on your phone, in sync with your band"), buttons Open the app / Try it below.
  2. Live demo: the app in a phone frame, with tabs that jump it to a spot and a one-line "try this" hint each:
     chords and key (a song), on stage (▶ scroll), lyrics for the singer, the gig with sets, breaks and times.
  3. Feature sections, short text each, some with the demo tab they belong to: your songs in fast (PDF songbook, paste from Ultimate Guitar or any chords site, type them), the band (sync, lead/follow, send to a bandmate), on stage (auto-scroll, metronome, pedal, works offline), set lengths and start times.
  4. Questions: Do I need an account? Who sees my songs? Does it work without internet? Phone, tablet, computer, iPhone? How do I get my songs in? Can my bandmates use it without signing in? Which pedals work? How do I put it on my home screen?
  5. Bottom: Open the app.
- **Demo mode in the app (`index.html?demo`).** Storage in memory (starts with only the example gig), sign-in/sync/Lead hidden, no service worker, no first-visit welcome card. Everything else is the real app.
- **App link to the page.** A new visitor (no gigs, hasn't dismissed the welcome card) sees "What is Gig Book?" in the welcome card; Help gets the same link.
- **Offline.** The service worker also caches `welcome.html`.
- **Tests.** UI tests: demo mode keeps real storage untouched and hides sync; the page loads, the tabs move the demo, the language switch works.

## Left to the builder
Exact wording, the order of sections, which songs of the example gig each demo tab opens, the phone-frame look.
