# Tablature in a song — design (2026-12-10)

## Why
The user writes solos and riffs himself, by ear, **on his phone**, and wants the tab to sit
in the song exactly where the solo is played, so it shows up on stage at the right moment.
Pasted tabs from chord sites should no longer be thrown away.

Decided by the user: he makes the tabs himself; he writes them on a phone.
Everything else below is my call (made overnight while he slept) — open to change.

## Goals
- Write a tab on a phone without typing dashes: tap a string, tap a fret, it lines up.
- The tab shows **in the part it belongs to** (e.g. after the solo's chords), in Chords
  and in Together. Not in Lyrics (the singer doesn't need it).
- Tabs pasted from Ultimate Guitar are kept, in the part they were under.
- Readable on a phone: long tabs wrap into lines that fit the screen, breaking at bar lines.

## Non-goals
- No rhythm/note lengths, no playback, no standard notation.
- Tabs are not transposed by Key ± (fret numbers stay; a small note says so).
- Only standard 6-string guitar names by default (4–7 strings work when pasted).

## Data (song field `tabs`, kept by `sanitizeSong`)
    tabs: [{ l:'Solo',            // its title
             at:'Chorus', n:2,     // shown at the end of the 2nd part named Chorus
             after:'Verse', an:1,  // fallback when that part isn't in this view
             s:['e','B','G','D','A','E'],   // string names, top line first
             cols:[ ['','','5','','',''], '|', ['7h9','','','','',''], ... ] }]
A column is one moment: a cell per string (fret + technique letters) or `'|'` for a bar line.
Placement: (at,n) → end of that part; else (after,an) → after that part; at `'^'` → top; else bottom.

## Approaches considered
1. **Column grid editor (chosen).** Tap a cell, tap a fret button; the cursor moves to the next
   column. Stores columns, renders ASCII tab. Fast on a phone, can't misalign.
2. Plain text box with dashes. Fine on a computer, painful on a phone (the user's device).
3. Fretboard picture you tap. Pretty, but slower to enter melodies and needs more screen.
A text mode is still offered inside the editor (for pasting or a computer), parsed back to columns.

## Editor (a sheet, phone first)
- Title field (Solo), "Where" picker listing the song's parts (Verse, Chorus 2…), plus Top/End.
- The grid: 6 string rows, columns scroll sideways; the selected cell is outlined in amber.
- Fret pad 0–12, a "13–24" switch; technique buttons h p b r / \ ~ x (added to the note just entered).
- ⌫ clears a cell (or removes an empty column), | adds a bar line, ← →, "+ space" inserts a column,
  "Chord" toggle keeps the cursor in the same column to stack notes.
- Text mode toggle: edit the ASCII directly; switching back parses it.
- Save / Cancel / Delete. Saves straight into the song (works for shared gigs like ✎ Edit does).

## Where to start one
- In the song (Chords or Together), at the end: "+ Add tab" (only if you can edit the gig).
- Each tab block has ✎ to edit it.
- Pasting a sheet with tab lines in ✎ Edit keeps them.

## Left to the builder
Exact sizes and colours (follow the app's Stage v2 look: IBM Plex Mono for the tab, amber accents).
