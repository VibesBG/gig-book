# Tab editor v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the grid tab editor with a Songsterr-style staff editor (tap on string lines, rhythm per beat, automatic and hand-editable bars, bar tools, undo) and draw tabs the same way in the song.

**Architecture:** All tab logic that can be pure goes into `src/core.js`: rhythm maths, re-barring, sanitizing, and an editing reducer `tabEdit(state, action)` so every editor action is unit-tested without a browser. `src/template.html` gets one SVG renderer (`tabStaffSVG`) used by both the song view and the editor, and a rewritten `openTabEditor` that only maps taps/keys to `tabEdit` actions, keeps an undo stack and saves.

**Tech Stack:** vanilla JS, inline SVG, existing build (`py -I src/build.py`), Edge-driven tests (`runtest.py`).

**Spec:** `docs/superpowers/specs/2026-12-14-tab-editor-v2-design.md`

## Global Constraints

- Single-file offline PWA, no libraries.
- Old tabs (no `d`) must open, show and save unchanged unless the user edits them.
- Length codes: `'1' '2' '4' '8' '16'`, optional trailing `'.'`. `d[i]` is `null` for a `'|'` column.
- Time signatures: `'4/4'` (default when absent) `'2/4' '3/4' '5/4' '6/8' '12/8'`.
- Phone first: staff and cursor stay visible above the input panel; frame width in tests is 500px.
- Commits as VibesBG, no Co-Authored-By. Bump `sw.js` CACHE and What's new (`NEWS_V` = `ABOUT_V`) on release.
- `.tw`, `.bar`, `.frow` are taken class names — don't reuse them.

## Review Focus

1. Opening an old tab (no `d`) and pressing Save without changes → saved tab identical to before (no `d` added). Test in Task 4.
2. A rhythm tab after a trip through Text mode with the same beat count keeps every length; with a changed count it asks, and Cancel keeps the editor unchanged. Test in Task 1 (helper) and Task 4 (UI).
3. A bandmate's sync while the editor is open: Save still writes into the fresh song (BUG1 must keep passing with the new editor). Task 4.
4. A tab with 4/5/7 strings (bass, 7-string) draws and edits with the right number of lines. Test in Task 3 and Task 2.
5. Very long solo (200+ beats) on a 320px screen: wraps at bar lines, a bar longer than the width is split inside, nothing overflows horizontally. Test in Task 3.

---

### Task 1: Rhythm data, bar maths, sanitize

**Files:**
- Modify: `src/core.js` (next to `sanitizeTab`, `tabParse`)
- Test: `tests/core.test.html`

**Interfaces:**
- Produces:
  - `TAB_TS = ['4/4','2/4','3/4','5/4','6/8','12/8']`
  - `tabLen(code: string) -> number` quarter-note units: `'1'`→4, `'2'`→2, `'4'`→1, `'8'`→0.5, `'16'`→0.25; a dot ×1.5; invalid → 0.
  - `tsBeats(ts?: string) -> number` bar length in quarters: 4/4→4, 2/4→2, 3/4→3, 5/4→5, 6/8→3, 12/8→6; absent/invalid → 4.
  - `tabFill(cols, d, ts) -> Array<{start:number, end:number, len:number, state:'ok'|'short'|'long'}>` one per bar (columns between `'|'`), `end` exclusive; the last bar, if open (no closing `'|'`), is `'short'` only when it has beats and isn't full — callers decide how to show it.
  - `tabRebar(cols, d, ts, from=0) -> {cols, d}` drops `'|'` columns at index ≥ `from`, then walks the beats from `from` and inserts `'|'` each time the running length reaches `tsBeats(ts)` (a beat that crosses the line stays whole; the line goes after it). Counting starts at the bar that contains `from`.
  - `tabKeepD(oldCols, oldD, newCols) -> Array|null` returns `oldD` remapped to `newCols` when both have the same number of beat columns (bar lines may differ), else `null`.
  - `sanitizeTab` also keeps `d` (only when `d.length === cols.length` and each entry is a valid code for beats / `null` for bars; otherwise drops it) and `ts` (only from `TAB_TS`, omitted when `'4/4'`).

- [ ] **Step 1: Write failing tests** in `tests/core.test.html`:
  - `tabLen`: `['1','2','4','8','16','4.','8.','x'].map(tabLen)` → `[4,2,1,0.5,0.25,1.5,0.75,0]`
  - `tsBeats`: `['4/4','3/4','6/8','12/8','2/4','5/4',undefined,'7/9'].map(tsBeats)` → `[4,3,3,6,2,5,4,4]`
  - `tabFill` with `cols=[A,A,A,A,'|',A,A]`, `d=['4','4','4','4',null,'2','4']`, `'4/4'` → states `['ok','short']`; with `d=['2','2','4',...]` first bar → `'long'`.
  - `tabRebar` of 8 eighths and no bars, `'4/4'` → one `'|'` after the 8th beat; of 6 quarters in `'3/4'` → bars after beats 3 and 6; `from` in the middle keeps earlier bars untouched.
  - `tabKeepD`: same beat count with different bars → remapped; different beat count → `null`.
  - `sanitizeTab` keeps `{d,ts:'3/4'}`, drops a `d` of the wrong length, drops `ts:'7/9'`, omits `ts:'4/4'`, leaves a tab without `d` exactly as before (deep-equal to current output).
- [ ] **Step 2: Run** `py -I runtest.py --dom tests/core.test.html 90` → the new tests FAIL (functions undefined).
- [ ] **Step 3: Implement** the interfaces above in `src/core.js`.
- [ ] **Step 4: Run** core tests → `PASS N`; `tests/sheet_cases.html` still 54 `ok`.
- [ ] **Step 5: Commit** `Tab rhythm data: lengths, time signatures, bar fill, re-bar, sanitize`.

### Task 2: The editing reducer `tabEdit`

**Files:**
- Modify: `src/core.js`
- Test: `tests/core.test.html`

**Interfaces:**
- Consumes: Task 1 functions.
- Produces:
  - Editor state `st = {s, cols, d|null, ts, c, r, len:'8', dot:false, pend:null|{c,r,t}}` — `c` column index, `r` string index (0 = top line), `d===null` means a free (old) tab.
  - `tabEditNew(tab|null, strings=TAB_STD) -> st` — from a saved tab (copies arrays) or a new rhythm tab (`d=[]`, `ts='4/4'`). Always leaves one empty beat at the end to type into (`tail` rule, as v31).
  - `tabEdit(st, a) -> st` (returns a new state object; never mutates `st`). Actions `a.k`:
    - `'tap' {c, r}` move cursor; `c >= cols.length` → the empty end beat.
    - `'move' {dc, dr}` by beat (skipping `'|'`) / by string, clamped.
    - `'digit' {v:'0'..'9', t:ms}` writes the fret at the cursor; if `pend` is the same cell and `t - pend.t <= 1000` and the result ≤ 24, appends (1,2 → 12); sets `pend`. In a rhythm tab a beat that gets its first note takes `len + (dot?'.':'')`. Cursor stays.
    - `'x'` muted note at the cursor.
    - `'tech' {v}` `v` in `h p / \ b ~`: needs a note at the cursor (else returns `st` with `err:'note'`). `b ~` append to the note. `h p / \`: free tab → append to the note (old behaviour); rhythm tab → append to the note, then move to a new beat right after (inserted if needed) on the same string.
    - `'len' {v}` set `len` and, if the cursor beat exists, its `d`. `'dot'` toggles `dot` and the cursor beat's dot.
    - `'next'` move to the next beat; at the end, create a new empty beat (a rest in a rhythm tab) with the current length.
    - `'insert'` empty beat before the cursor (rhythm: current length).
    - `'delbeat'` remove the cursor beat (never the last remaining).
    - `'back'` clear the note at the cursor; on an empty beat delete it and move left.
    - `'bar'` toggle a `'|'` at the cursor: on a `'|'` remove it, else insert one before the cursor beat.
    - `'barCopy'` / `'barPaste'` (after the cursor's bar) / `'barDup'` / `'barDel'` / `'barClear'` (keep beats, empty notes) — copy buffer lives in `st.clip`.
    - `'rebar'` = `tabRebar(cols, d, ts, start of the cursor's bar)`; `'ts' {v}` sets `ts` and re-bars from 0.
    - `'rhythm'` free → rhythm: every beat gets `'8'`, bars kept.
  - Automatic bars: after `'digit'`/`'x'`/`'next'` on the **last** beat of a rhythm tab, if the open last bar is now exactly full, append `'|'` before the empty end beat.
  - `tabEditOut(st) -> {s, cols, d?, ts?}` for saving: drops trailing empty beats and trailing/leading `'|'` in a **free** tab (old `clean()`); in a rhythm tab drops only the empty end beat added by `tail` and a trailing `'|'`; adds `ts` only if not `'4/4'`.

- [ ] **Step 1: Write failing tests** (`E=()=>['','','','','','']` helpers), at least:
  - typing `5` on string 2, then `next`, `7` → cols `[[..,'5'..],[..,'7'..]]`, `d=['8','8']`.
  - `1` then `2` 400 ms apart → `'12'`; 1500 ms apart → `'2'`; `2`,`5` → `'5'` (25 > 24).
  - `tech h` in a rhythm tab after `5` → `'5h'` and cursor on a new beat on the same string; in a free tab → `'5h'`, cursor stays.
  - eight eighths typed with `next` in 4/4 → a `'|'` after the 8th beat automatically.
  - `insert`, `delbeat`, `back` on note / on empty beat.
  - `bar` toggles; `barCopy` + `barPaste` duplicates a bar after; `barDel`; `barClear` keeps beat count.
  - `ts '3/4'` re-bars; `rebar` from the middle leaves earlier bars.
  - `rhythm` on a free tab keeps bars and sets all `'8'`.
  - 4-string bass tab: `move dr:+10` clamps to string 3.
  - `tabEditOut(tabEditNew(oldFreeTab))` deep-equals the old tab's `{s, cols}` (no `d`).
  - `tabEdit` never mutates its input (freeze the input with a deep-freeze helper).
- [ ] **Step 2: Run** core tests → FAIL.
- [ ] **Step 3: Implement** in `src/core.js`.
- [ ] **Step 4: Run** core tests → PASS.
- [ ] **Step 5: Commit** `Tab editing model (tabEdit) with rhythm, bars, bar tools`.

### Task 3: The staff renderer

**Files:**
- Modify: `src/template.html` (replace `tabHTML`'s `<pre>`; CSS next to `.tab`)
- Test: `tests/ui.test.html` (TB1 updated, new TB4)

**Interfaces:**
- Consumes: Task 1 (`tabLen`, `tabFill`).
- Produces:
  - `tabStaffSVG(t, width:number, o={}) -> string` — `o.cur={c,r}` draws the cursor box, `o.marks=true` shows bar-fill marks, `o.tap=true` adds `data-c`/`data-r` hit targets per beat×string and `data-end` after the last beat. Systems wrap at bar lines to `width`; a bar wider than the width is split. Beat x-spacing: rhythm tab by length (16th 1, 8th 1.5, quarter 2, half 3, whole 4 units, dot ×1.5); free tab even. Fret numbers on the lines with a background gap; string names at the left of each system; bar numbers above; rhythm tabs get stems under the staff, beams joining 8ths/16ths inside one quarter beat (one beam per beat group in x/8 time: group by dotted quarter), a rest sign for empty beats; red bar number for `'long'`, faint end for `'short'` when `o.marks`.
  - Each beat column group is `<g class="tb" data-c="i">`; numbers are `<text class="tf">`.
  - `tabHTML(t,i,ed,moved,together)` keeps its signature and wraps `tabStaffSVG(t, availableWidth)` instead of `<pre>`; keeps a hidden-but-copyable ASCII (`<pre class="tabpre" hidden>` or `aria` text) so search/copy still work.
- [ ] **Step 1: Update TB1 and write TB4 (failing)**:
  - TB1: `drawn as a tab` → the `.tab svg` exists, its `text.tf` contents in order are `['5','7','8']`, 6 string lines (`line.ts`).
  - TB4 a rhythm tab `d:['8','8','4','2',null,'1']`: stems exist for beats 1–4 and not for the whole note; eighths 1–2 share a beam; the whole bar is wider than one eighth ×4; a 4-string tab draws 4 lines; at frame width 320 (`?w=` not available: set `view.style.width='320px'` then `rerender()`) a 64-beat tab wraps into ≥3 systems and no SVG is wider than the view.
- [ ] **Step 2: Run** ui tests → those FAIL.
- [ ] **Step 3: Implement** `tabStaffSVG` + CSS (`.tab svg{display:block;width:100%}`; colours from CSS vars: lines `--muted`, numbers `--fg`, cursor `--accent`).
- [ ] **Step 4: Run** ui tests → PASS; screenshot `_shot.html?h=sofia-1&view=together` at 390 wide and check it reads as a tab.
- [ ] **Step 5: Commit** `Draw tabs as a real staff with rhythm`.

### Task 4: The new editor UI

**Files:**
- Modify: `src/template.html` (`openTabEditor` rewritten; CSS for `.tabed2`, `.tpanel`; translations)
- Test: `tests/ui.test.html` (TB2 rewritten, PL1/BUG1 adapted, new TB5)

**Interfaces:**
- Consumes: `tabEditNew`, `tabEdit`, `tabEditOut`, `tabKeepD`, `tabStaffSVG`, `tabRender`, `tabParse`.
- Produces: the sheet with ids kept for tests and old flows: `tName`, `tWhere`, `tSave`, `tCancel`, `tDelete`, `tMode`, `tText`; new: `#tStaff` (the SVG host), `#tPanel` with buttons `data-k` = action kind and `data-v` value (`data-k="digit" data-v="5"`, `data-k="len" data-v="8"`, `data-k="dot"`, `data-k="tech" data-v="h"`, `data-k="x"`, `data-k="move" data-dc/-dr`, `next`, `insert`, `delbeat`, `back`, `bar`, `undo`, `redo`, `barmenu`), `#tTs` select (time signature, hidden for free tabs), `#tRhythm` button (“Add rhythm”, only for free tabs).
- Behaviour:
  - Tap on the staff → `tap`. Keys: digits, arrows, Backspace, `|`, `h p b / \ ~ x`, Ctrl+Z / Ctrl+Y.
  - Undo/redo: stack of states (max 100), every action except `tap`/`move` pushes.
  - Bar menu (`barmenu`) opens a small row: Copy bar, Paste after, Duplicate, Clear, Delete, Re-bar from here.
  - `#tTs` change on a tab with notes → `confirm(tr('Re-bar the whole tab for {0}?'))` then `ts`.
  - Text mode: to text = `tabRender(out).join('\n')`; back = `tabParse`, then `d = tabKeepD(...)`; if a rhythm tab gets `null` → `confirm(tr('The number of notes changed, so the rhythm will be dropped. Go on?'))`; Cancel stays in text mode.
  - Leave guard, Save, Delete, `freshSong` — exactly as v31.
  - Panel stays fixed at the bottom of the sheet; staff scrolls so the cursor is visible.
- [ ] **Step 1: Rewrite TB2 and add TB5 (failing)**:
  - TB2: open new tab → `#tStaff svg` and `[data-k="digit"][data-v="5"]` exist; goes to the Solo part; tap string 2 beat 0, `5`, `next`, `7`, `tech h` → beat 2 on the same string; `bar`; save → saved `cols`/`d` as expected; shown in the song (svg numbers `5,7`); edit reopens; Text mode round trip with same count keeps `d`; delete works.
  - TB5: lengths: `len 4`, `dot` → `d` `'4.'`; two-digit fret by keyboard events `1`,`2` → `12`; undo restores, redo re-applies; bar menu Copy + Paste after → bar count +1; time signature 3/4 with confirm → bars every 3 quarters; old free tab: Save without changes → stored tab deep-equals the original; “Add rhythm” → every beat `'8'`.
  - PL1/BUG1: switch their selectors from `.tpad`/`.tgrid` to the new ids; assertions unchanged.
- [ ] **Step 2: Run** ui tests → FAIL.
- [ ] **Step 3: Implement** the editor.
- [ ] **Step 4: Run** all suites: ui, core, welcome, sheet_cases, cloud; Edge count 0; screenshots of the editor at 390×844 (new tab, after typing a few bars, bar menu open).
- [ ] **Step 5: Commit** `New tab editor: staff, rhythm, bar tools, undo`.

### Task 5: Help, What's new, release

**Files:** `src/template.html` (HELP Tabs entry, BG translations), `welcome.html` (news, `NEWS_V`), `sw.js`, memory note.

- [ ] Update the HELP “Tabs” text (EN + BG) for the new editor.
- [ ] News item (EN + BG), `NEWS_V` = `ABOUT_V` = 7; mention that bandmates should update to keep rhythm.
- [ ] Run all suites, Edge count 0, bump sw to the next version, commit, push, check live sw.js.
