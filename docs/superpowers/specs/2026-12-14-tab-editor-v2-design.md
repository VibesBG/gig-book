# Tab editor v2 — write tabs like on Songsterr (design)

Date: 2026-12-14. Replaces the editor part of `2026-12-10-tablature-design.md` (placement in the song, paste from UG and the text mode stay as they are).

## Why

The owner writes solos on a phone. The v31 editor (a grid of cells + a 0–24 fret pad) works, but all four things about it bother him:
1. the fret pad takes the screen; he wants to write straight on the string line, like Songsterr;
2. there is no rhythm — you can't see when a note is played, only its order;
3. while writing it doesn't look like a tab (cells, not lines);
4. fixing is clumsy (insert, delete, move notes and whole bars).

Success: he can write a whole solo with rhythm on a phone without fighting the editor, and it reads like a real tab in the song.

## Goals

- The editor draws a real tab: 6 (or 4/5/7) horizontal string lines, fret numbers sitting on the lines, bar lines, and rhythm stems under the staff (Songsterr style).
- Tap any place on a string to put the cursor there; type the fret.
- Every beat has a length: whole, half, quarter, eighth, sixteenth, each with an optional dot. Beats are spaced by length, so the eye sees the rhythm.
- Bars fill by themselves: when a bar reaches its time signature (default 4/4; 2/4, 3/4, 5/4, 6/8, 12/8 to pick), the next beat starts a new bar.
- Easy fixing: change a note in place, insert a beat before, delete a beat, copy / paste / delete a whole bar, undo / redo.
- The song view (Chords, Together) shows tabs with the same look (lines, numbers, stems), wrapped at bar lines to the screen width.
- Old tabs (no rhythm) open and show as before; rhythm can be added to them beat by beat.

## Non-goals

- Playing the tab back (▶ like Songsterr). Possible later; nothing here should block it.
- Standard notation (the five-line staff with notes), triplets/tuplets, ties across bars, multiple voices, tempo changes. (Triplets are the first thing to add later.)
- Transposing tabs with Key/Capo (tabs keep their frets, as now).

## Anti-goals

- Losing what's already there: old tabs, their bar lines and their placement in the song must survive opening and saving.
- An editor that only works on a computer. Phone first; a keyboard is a bonus.
- A keypad that hides the tab: the staff and the cursor must stay visible while typing.

## Constraints

- Single-file PWA (template.html + core.js → index.html), no libraries, works offline.
- Tabs sync to bandmates through Firestore inside the song (`song.tabs`). A bandmate on an old cached version drops fields it doesn't know when it saves the song — acceptable (they update on the next reload); noted in What's new.
- Tab data is sanitized in `sanitizeTab` (core.js); new fields must pass it with limits.

## Approaches (picked: A)

- **A. Songsterr-style staff editor** — a drawn tab you tap on, a slim digit strip, rhythm per beat, automatic bars, bar copy/paste, undo. Fixes all four complaints; the biggest job. **Picked by the owner.**
- B. Keep the grid, restyle it as lines and add a rhythm row. Faster, but fixing stays clumsy and it doesn't feel like Songsterr.
- C. Text-first editor with helper buttons. Fine on a computer, painful on a phone.

## Data

A tab stays `{l, at, n, after, an, s, cols}`; `cols` keeps its meaning (an array with one cell per string, or `'|'` for a bar line). New, optional:

- `d`: an array as long as `cols`; for a beat column a length code `'1' '2' '4' '8' '16'`, with `'.'` appended for a dot (`'4.'`); `null` for a `'|'`. A tab **with** `d` is a rhythm tab; **without** `d` it's an old/free tab and behaves exactly as today.
- `ts`: time signature `'4/4'` (default when absent), `'2/4' '3/4' '5/4' '6/8' '12/8'`.
- `sanitizeTab` keeps `d` only when its length matches `cols` and every code is valid (else drops `d`), keeps `ts` only from the list.
- Bar lines stay explicit `'|'` columns (so old tabs keep theirs). In a rhythm tab the editor inserts the `'|'` itself when a bar fills.

## The editor (phone first)

```
 ┌ Solo ▾ ────────── 4/4 ▾ ── ↶ ↷ ── ✓ Save ┐
 │ 1                         2               │
 │ e|-----------------|------------12-----|  │
 │ B|---5-----8----5--|--[ ]-----------15-|  │  ← cursor: a lit box on a string
 │ G|-------------------------------------|  │
 │ …                                         │
 │     |    ┌─┐  |  |      |  ┌───┐          │  ← stems / beams = rhythm
 ├───────────────────────────────────────────┤
 │ 0 1 2 3 4 5 6 7 8 9  ⌫                    │  digit strip
 │ 𝅝  𝅗𝅥  ♩  ♪  𝅘𝅥𝅯  ·      h p / \ b ~ x      │  length + dot | techniques
 │ ◀ ▲ ▼ ▶   ＋beat  ⇤insert  ✕beat  ▤ bar…   │  moving and fixing
 └───────────────────────────────────────────┘
```

- **The staff** is drawn in HTML/SVG, wrapped into systems at bar lines to fit the width, bar numbers above. It scrolls; the cursor is always kept in view above the input panel.
- **Cursor** = one beat × one string. Tap a place on a line to move there (tapping right of the last beat goes to a new beat at the end). ◀ ▶ move by beat, ▲ ▼ by string; on a keyboard the arrows do the same.
- **Typing a fret**: a digit writes the fret on the cursor's string in the current beat. A second digit within ~1 s makes two digits (1 then 2 = 12, up to 24); otherwise it replaces. The cursor **stays** on the beat (so chords/double stops are just more strings in the same beat); ▶ or ＋beat goes on. ⌫ clears the note at the cursor; on an empty beat it deletes the beat.
- **Length**: tapping a length sets it for the current beat and for the next new beats (the last used length is remembered, default ♪). `·` toggles the dot. New beats take the remembered length.
- **Bars**: in a rhythm tab, when the beats since the last `'|'` fill the time signature, a `'|'` is inserted after them. A bar that is too short shows faint at its end; too long shows its bar number in red (it can happen after fixing); the editor never moves notes by itself to fix it.
- **Techniques**: h p / \ b ~ x attach to the note at the cursor (as now in the cell text, e.g. `5h7`, `7b`, `x`).
- **Fixing**: ⇤insert puts an empty beat before the cursor; ✕beat deletes the cursor's beat; ▤ bar… opens: copy bar, paste bar after, duplicate bar, delete bar, clear bar. ↶ ↷ undo/redo (in-editor history, ~100 steps, reset when closed).
- **Settings strip on top**: name, where it goes (part + nth, as now), strings/tuning (as now), time signature, Text mode (as now).
- **Leaving** keeps today's guard (unsaved changes → confirm).
- **Old tab opened**: shown as a free tab (no stems, beats spaced evenly, its own bar lines). "Add rhythm" turns it into a rhythm tab: every beat gets ♪, existing bar lines stay where they are, then bar fill marks show where lengths need changing.

## Settled after the builder check (designer's calls, owner to confirm)

- **Rests**: an empty beat with a length is a rest and is drawn with a rest sign; it counts as time in bar filling. ＋beat makes one. ⌫ on an empty beat still deletes it (deleting a rest = deleting that beat). Saving a rhythm tab does not trim empty beats; a free tab trims trailing empty beats as today.
- **h p / \ (Songsterr way)**: in a rhythm tab a technique belongs to a note and links it to the next note on that string, which is in a later beat with its own length. Typing `h` marks the cursor's note and moves to a new beat on the same string, so `5`, `h`, `7` gives two beats. `b ~ x` stay on the note. Drawn as the letter between the two numbers (an arc is optional). Old cells like `5h7` stay one beat (with "Add rhythm" too) and draw as text.
- **Bar lines by hand**: yes. A `|` button adds or removes a bar line at the cursor, as on the v31 pad. The bar menu gets **Re-bar from here**: it drops the bar lines after the cursor and places them again from the lengths. Automatic bars only happen while you type new beats at the end. The editor never moves notes by itself.
- **Changing the time signature** on a tab with notes asks once, then re-bars the whole tab (Re-bar from the start). Undo brings back the old one.
- **Text mode on a rhythm tab**: the ASCII keeps no rhythm. Coming back from Text mode keeps `d` if the number of beats is unchanged; otherwise it says the rhythm will be dropped and asks first. Pasting a tab from UG over a rhythm tab works the same way. Copied ASCII has no rhythm.

## The song view

- Tabs are drawn with the same renderer (read-only): lines, numbers, stems for rhythm tabs, wrapped at bar lines to the screen; the ✎ button opens the editor as now.
- The ASCII text (`tabRender`) stays for the Text mode and for copying; free tabs may keep the current `<pre>` look if the drawn one is no better for them (builder's call after seeing both).

## Left to the builder

- Exact spacing per length (suggested widths: 16th 1, 8th 1.5, quarter 2, half 3, whole 4 units, a dot ×1.5), stem/beam drawing (beams group eighths/sixteenths within a beat of the time signature), SVG vs. positioned HTML.
- The two-digit timeout, and how h/p/b look on the drawn staff (letters between numbers like Songsterr's arcs are optional).
- Tests: core tests for `d`/`ts` sanitize, bar filling, bar copy/paste/delete, undo; UI tests for tapping, typing two-digit frets, lengths, the guard; screenshots at phone width for both editor and view.

## Addendum (2026-12-14, night): input v2.1 — a fretboard instead of a keypad

Owner's feedback on v38: he likes the editor much more, but the input "feels like a Nokia with buttons". He doesn't like the arrows, and finds it ugly: some arrows blue, others white (emoji glyphs), plus a huge keypad. He asked for something more interactive and left the design to me while he sleeps (my calls, to confirm in the morning):

- **A fretboard replaces the digits and the arrows.**
  - What it is: a small guitar neck under the staff, with strings drawn in the staff's order, frets 0–24, a nut, and inlay dots at 3 5 7 9 12 15 17 19 21 24. It scrolls sideways.
  - Tapping string × fret puts that fret on that string at the cursor's beat (reducer action `set {r, v}`). Tapping the same fret again takes it off.
  - Several strings on one beat make a chord, and the neck shows the beat's notes as dots, so you see the shape.
  - Physical keyboard digits and arrows still work.
- **Moving around**: tap the staff, plus one big **Next ›** button. The ◀ ▲ ▼ ▶ buttons are gone.
- **One compact row**: note-length icons (whole … sixteenth, dot), Rest, Next ›.
- **One thin technique row**: h p / \ b ~ x.
- **A ⋯ menu** holds the rarely used actions: insert beat, delete beat, bar line, copy / paste / duplicate / clear / delete bar, re-bar.
- **Undo / redo** sit as icons in the top row.
- **Same style everywhere**: every icon is drawn as SVG in the text colour (no emoji, so nothing comes out blue on Windows/Android).
