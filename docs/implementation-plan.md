# Implementation plan

Status: **draft for approval.** Requirements: [requirements.md](requirements.md). Data shape: [data-model.md](data-model.md). The clickable prototype is `src/ui-prototype/index.html`.

## 1. Goal and scope

Deliver the SAFe roadmap tool as **one self-contained HTML file** (no server, no build step, no external dependencies) that plans epics, features, technical enablers, milestones and deliverables for a single PI, a 3-PI roadmap and a longer-term product roadmap.

**In scope (v1):** everything the prototype demonstrates, plus auto-save, hardening, accessibility basics and automated tests.

**Out of scope (v1):** multi-user or cloud sync, dependencies between features, WSJF/size fields, undo history beyond a single step, mobile touch dragging, printing/PDF export. Team swimlanes are a **future version, Single PI view only**; they will never apply to the 3-PI or Product views.

## 2. Starting point

The prototype already implements: the five rows, three views, PI-snapping epics, one-PI features, funding-source fills and settings, status icons (Single PI only), need-by with hover connector and LATE flag, highlight-on-select, add/edit/delete dialogs, descriptions, JSON export/import with validation.

It is a single ~40 KB script written for exploration. v1 is a **restructure and hardening**, not a rewrite of behaviour: the agreed rules in `CLAUDE.md` must not change.

## 3. Architecture

Single file, `dist/safe-roadmap.html`, assembled from source modules so the code stays maintainable.

| Decision | Choice | Why |
|---|---|---|
| Delivery | One HTML file with inline CSS and JS | Opens by double-click; easy to email or host anywhere |
| Source layout | `src/app/` modules concatenated into `dist/` by a tiny Node script (no bundler) | Keeps the "no dependencies in the shipped file" rule while avoiding a 3,000-line file |
| Language | Plain JavaScript (ES2020), JSDoc types | No toolchain needed to run; types still checked in the editor |
| Rendering | Re-render the board from state on every change (current approach) | Simple and fast enough at the expected size (hundreds of items) |
| State | One plain object matching `data-model.md`; all mutation through small functions | Single source of truth, easy to test and to serialise |

Proposed source modules (all under `src/app/`):

```
state.js        state object, ID generation, selectors (late, PI of date, linked items)
rules.js        pure rules: snapping, fitting features into a PI, validation
storage.js      localStorage load/save, JSON export, import + validation
view.js         view definitions (range, scale), date <-> pixel mapping
render.js       builds the board HTML for the current view
interact.js     drag, resize, click highlight, hover tooltip and connector
dialogs.js      item dialog, PI dates dialog, funding sources dialog, import dialog
main.js         wiring, toolbar, startup
styles.css
```

`rules.js` and the validation in `storage.js` must stay **pure** (no DOM) so they can be unit-tested in Node.

## 4. State and persistence

- **Auto-save:** write the full state to `localStorage` (`safeRoadmap.v1`) after every change, debounced (300 ms). On load, validate before use; if invalid, keep the stored copy under `safeRoadmap.v1.broken`, start with sample data and show a banner.
- **Export / import:** as built in the prototype. File name `safe-roadmap-YYYY-MM-DD.json`. Import validates fully and replaces the roadmap only after confirmation.
- **Schema version:** `version: 1` now; later versions add a `migrate(n -> n+1)` step before validation.
- **First run:** start with a small sample roadmap and a dismissible "this is sample data" note, plus a **New empty roadmap** action.
- **Title:** editable in the header; stored as `title` in the state and in the export/import data (optional on import); used for the tab title and file names.
- **Built-in default data:** a **Save as HTML** action downloads a copy of the page with the current roadmap embedded as an `application/json` script block (`id="embedded-data"`, `<` escaped). The build script's output page must keep this block position and id stable. Startup order: built-in data (validated; on failure show a banner and fall back to sample data), then auto-saved browser data per the resolution rule below. A page cannot overwrite its own file, so this is always a **copy**, and edits after opening are not written back to the file.
- **Conflict rule (decided):** if the browser already has auto-saved data for the same file, the **saved data wins**. A **Reset to built-in data** button (with a confirmation) discards the saved data and reloads the embedded roadmap. The button is shown only when the file has built-in data. The localStorage key must be derived from something stable per file (for example a short hash of the embedded data's `title` plus a random `fileId` written by Save as HTML) so two different shared files in one browser do not overwrite each other.
- **Storage failure** (private mode, quota): show a visible warning and prompt the user to export.
- **View settings** (current view, starting PI) are saved separately from roadmap data and are not part of the export.

## 5. Rendering

- Rows: month/year, PI, milestones & deliverables, epics, features & enablers (lanes packed automatically).
- Views: Single PI (weeks and sprints, status icons), 3-PI (months), Product (quarters). The product view range is configurable (3 to 12 PIs) so it covers the 18-36 month target.
- **PIs with no data are always shown** (header, dates, empty rows), so the user can plan into them. A PI is defined in the PI dates dialog, not by having items.
- Single PI view shows sprint boundaries as well as weeks.
- All positions come from one date-to-percent function so rows always align.
- Items clipped by the visible range show ‹ and › markers.
- Fill colour = funding source (text colour flips for contrast); technical enablers use the faint white cross-hatch; IDs are shown for all item types.
- Large datasets: render only items intersecting the visible range.

## 6. Interaction

| Action | Rule |
|---|---|
| Drag epic | Moves by whole PIs; edges snap to PI start/end |
| Drag/resize feature or enabler | Single PI view: **snaps to whole sprints**. 3-PI and Product views: by day (assumption, see section 12). Always clamped inside one PI; dragging across a PI boundary moves it to the next PI |
| Drag milestone/deliverable | By day |
| Click | Highlights linked items; click again to clear |
| Double-click | Opens the details dialog |
| Hover | Tooltip (ID, name, PI, dates, funding source, status in Single PI, need-by, LATE warning, description); need-by connector drawn for features/milestones |
| Add | Buttons in each row label open the dialog; Cancel discards |

Improvements over the prototype:
- Pointer events with `setPointerCapture` so dragging works over the toolbar and outside the board.
- `Escape` clears the current selection (highlight). A mistaken drag is reversed with undo (`Ctrl+Z`), so there is no separate cancel-drag gesture.
- Keyboard: items focusable; `Enter` opens details, `Delete` removes (with confirm), arrow keys nudge.
- One-step **undo/redo** (`Ctrl+Z`, `Ctrl+Y`) for moves, edits and deletes.

## 7. Dialogs

- **Item details:** **ID** (editable, must be unique across all epics, features, enablers and milestones; checked as the user types), **Jira key** (separate optional field, free text such as `PROJ-123`, up to 40 characters; **not checked for uniqueness**), name, description, dates (epics: start PI / end PI), funding source, type (F/T), status (Single PI only), need-by + linked milestone, supported epics. Changing type suggests a matching ID (F1 to T3) only while the ID still looks auto-generated; a custom ID is never changed automatically.
- **PI dates:** add, remove, rename, edit dates; on save, epics re-snap and features are fitted. Show a preview of what will move **before** saving (the prototype only does it silently).
- **Funding sources:** add, rename, recolour; a source in use cannot be removed; unique names.
- **Import:** summary and warning; failure list (first 10 errors).
- Deleting a milestone clears links on features; deleting an epic removes it from features' epic lists (warn if a feature would end up with none).

## 8. Validation rules (single source: `rules.js`)

1. PIs: valid dates, end not before start, no overlaps.
2. Epics: start = a PI start, end = a PI end, start not after end.
3. Features/enablers: start and end inside the **same** PI.
4. Funding sources: unique names (case-insensitive); every epic and feature references an existing one.
5. Links: epics and milestones referenced must exist. **IDs are unique across all item types (case-insensitive), 1 to 30 characters of letters, digits, dots, dashes and underscores (no spaces)**; renaming an ID updates every link that points to it (epic links on features, milestone links on features, the current selection). The ID prefix is a suggestion only (EP, F, T, M), not enforced when the user types their own. Jira key is optional and not validated for uniqueness.
6. Status is one of `ns, ip, dn, ar`; type is `F` or `T`.
7. Late = feature end date after need-by date.

**Advisory (warnings, never errors):** a feature or enabler overlapping the IP sprint; a feature that is off a sprint boundary is not flagged at all (it is simply displayed as is). Warnings are computed, not stored, and never block a save, import or load.

The same functions run on dialog save, import, localStorage load and in the tests.

## 9. Testing

| Layer | Tool | Covers |
|---|---|---|
| Unit | Node built-in test runner | `rules.js`, validation, import/export round trip, ID generation |
| End-to-end | Playwright (dev dependency only; not shipped) | Views, drag/resize with snapping, dialogs, import/export, persistence across reload |
| Manual | Checklist in `tests/manual-checklist.md` | Visual checks: colours, hatch legibility, alignment across views |

Acceptance tests are derived directly from `requirements.md`; each rule in section 8 gets at least one failing-input test. The prototype's Node round-trip script becomes the first unit test.

## 10. Delivery milestones

| # | Milestone | Done when |
|---|---|---|
| M1 | Project scaffold | **Done.** Module layout, build script producing `dist/safe-roadmap.html`, test runner wired up, CI-free local `npm test` |
| M2 | Core domain | **Done.** Pure modules for constants, PIs/sprints/snapping, validation, selectors, edit operations and import/export, with unit tests and a parity test against the prototype; import/export round trip passes |
| M3 | Static board | **Done.** All five rows render in all three views from state, matching the prototype's positions; view tabs and pickers work; read-only |
| M4 | Interaction | Drag, resize, snapping, highlight, hover, connector, LATE flag; undo/redo |
| M5 | Dialogs and settings | Item, PI, funding and import dialogs with validation and PI-change preview |
| M6 | Persistence | Auto-save, load, broken-data recovery, sample data and empty roadmap |
| M7 | Hardening | Keyboard support, contrast check, large-data check (500+ items), cross-browser pass |
| M8 | Release | README user guide, sample JSON in `docs/`, version tag |

M2 can proceed in parallel with M3 once the data model is frozen; M4 onwards is sequential.

### M1 as built

- **Module list:** `src/app/modules.js` is the single list of source files, in load order, each marked `pure: true` (no DOM, unit-tested in Node) or `pure: false` (browser only). The build and the tests both read it, so they cannot disagree.
- **Build:** `scripts/build.js` (no dependencies) inlines `styles.css` and every module into `index.template.html`, wrapping the code in one strict-mode function so nothing leaks to `window`. It refuses to build if source contains a literal `</script` or `<!--`, if a module is missing or listed twice, or if a template placeholder is missing or duplicated. Output is deterministic (CRLF is normalised to LF).
- **Tests:** Node's built-in runner, nothing to install (`npm test`; 24 tests at M1, 146 after M2). Pure modules are loaded into an empty sandbox, so a "pure" module that touches the DOM fails. `purity.test.js` also fails if a `.js` file in `src/app/` is not in `modules.js`.
- **`dist/` is not committed** (build output). How the finished file is published (committed, GitHub release, or Pages) is decided at M8.
- **`dates.js`** was the first pure module (day arithmetic in UTC, so time zones and daylight saving cannot shift dates). The rest arrived in M2 (below).
- **Not yet in M1:** Playwright end-to-end tests (planned for M4 when there is interaction to test).

### M2 as built

All modules below are pure (no DOM) and listed in `src/app/modules.js` in load order.

| Module | Responsibility |
|---|---|
| `constants.js` | Schema version, status codes, type and kind lists, ID pattern, size limits, date window (2000-01-01 to 2099-12-31) |
| `dates.js` | UTC day arithmetic (from M1) |
| `pis.js` | Finding PIs, sprint layout (2-week default, IP sprint last), the IP-sprint overlap test, and all drag/resize snapping: features to sprints (Single PI view), features by day (other views), epics to whole PIs, fitting items after PI edits |
| `rules.js` | `validateRoadmap` (the single validation function), PI validation, item lookup, ID uniqueness, ID suggestion, funding-source usage |
| `selectors.js` | Late test, selection links, feature lane packing, how many PIs each view shows, the visible range |
| `ops.js` | Edits as functions that never change their input: title, new item, add, update (with ID rename that repoints links), delete (with an impact preview), drag, PI changes (with a preview), funding sources |
| `serialize.js` | Export, import parsing, summary, safe file names, and the escaped text used for the embedded "Save as HTML" data |
| `sample.js` | The sample roadmap (same data as the prototype) and an empty roadmap |

Design decisions made while building M2:
- **Every edit returns `{ ok, data }` or `{ ok:false, errors }`, and a successful result has always passed `validateRoadmap`.** A bad edit cannot reach the screen or storage. Because inputs are never changed, undo/redo (M4) is just keeping old copies.
- **One validation function** serves import, loading saved data and every edit, so the rules cannot drift apart.
- **Drags are computed from the dates the drag began with** (`originalDates`), so a drag is repeatable and reversible.
- **Deleting an epic that is a feature's only epic is allowed**; the feature is left with no epic. `deleteImpact` lists those features so the UI can warn first. Deleting a milestone unlinks features but keeps their need-by dates.
- **When PI dates change,** an epic whose end is no longer inside a PI snaps to the *nearest* PI end (not the new end of the PI it used to be in). `previewPiChange` lists every item that would move so the dialog can show it before saving.
- **Funding sources in use cannot be removed**, and the error names the epics and features using them.
- **Limits added** (not in the prototype): names 200 characters, descriptions 5,000, Jira keys 40, imported files 10 million characters, error lists capped at 25.
- **Reading files, downloads and localStorage stay in browser-only modules** (M3 onwards); `serialize.js` only deals with text.

Verification:
- **146 tests** pass (`npm test`), including thousands of generated cases.
- **Parity test** (`tests/unit/parity.test.js`) pulls the prototype's own rule functions out of `src/ui-prototype/index.html` and compares them with the new code over about 5,000 snapping cases, sprint layouts for many PI lengths, and IP-warning ranges. It also checks the sample data matches the prototype's.
- **Random-drag test:** 1,500 random drags across all kinds, views and modes never produced invalid data.
- **Mutation check:** 15 deliberate bugs were introduced one at a time (weaker uniqueness, features spanning PIs, epics ending mid-PI, wrong late rule, overlapping lanes, no IP sprint, renames not updating links, dangling milestone links, removable used funding sources, ignored highlighted epic, unescaped embedded data, colours not lower-cased, impossible dates accepted); the tests caught every one.

Known differences from the prototype (intentional): every edit is validated; day numbers count from 1970 and the allowed date window is 2000 to 2099 (the prototype used 2025 to 2029); a feature may have no epic.

### M3 as built

The board is drawn in three layers, so almost all the logic can be tested without a browser:

| Module | Pure? | Responsibility |
|---|---|---|
| `format.js` | yes | `escapeHtml`, `safeColour`, readable text colour, locale-independent date text, short stable CSS numbers |
| `layout.js` | yes | `buildBoard(data, view, startIndex, productCount)` returns a **model**: every position as a percentage of the visible range, vertical positions in pixels, flags for clipped bars, LATE and IP warnings, the header strips, the guide lines and the picker options |
| `render.js` | yes | Turns the model into HTML text only. It never touches the page |
| `main.js` | no | The only browser-only file: holds the view state, writes the HTML into the page, wires the tabs and pickers |

What M3 delivers:
- **Five rows in all three views:** month/year (quarter/year in the product view), PI, milestones and deliverables, epics, features and enablers.
- **Single PI view:** weeks and sprints in the header, a shaded IP band, status icons and IP warnings. Other views omit them.
- **Product view length** is configurable (3 to 12 PIs) with a "Show" picker; the "Starting PI" picker appears whenever the view does not already show every PI.
- **PIs with no data are shown** with an "empty" note in the rows.
- **Items running past the visible range** are clipped and marked with a ‹ or › arrow.
- **Milestone labels near an edge** are anchored to that edge so they cannot spill off the board (a fix found while checking the first build in a browser).
- **Very long PIs** (over 1,000 days) leave out the week and sprint strips rather than drawing thousands of cells.
- **Colours and text:** fills come from the funding source; text is black or white by luminance.

Safety rules for drawing (enforced by tests):
1. Every piece of user text (names, IDs, PI and funding names, title) goes through `escapeHtml` in `render.js`, which also escapes quotes so text cannot break out of an attribute.
2. Colours go through `safeColour` (exactly `#rrggbb`, otherwise grey) and numbers through `cssNumber`, so a `style` attribute can only ever hold numbers and validated colours.
3. The rendered HTML may contain only the elements and attributes the app writes itself. A test fails if any other element or attribute appears, even when hostile text is placed in ids, names and colours that validation would normally refuse.

Verification:
- **201 tests** pass (146 after M2).
- **Position check against the prototype in a real browser:** the built page and the prototype were loaded with the same data and 119 measured positions compared (every bar, milestone and PI block, in all three views, plus every feature's vertical row). All agree to within 0.06 percentage points, and every item the prototype drew is drawn.
- **Mutation check:** `node tests/helpers/mutate.js` introduces 21 deliberate bugs one at a time (position maths, missing warnings, range filtering, each place text is escaped, colour validation); all 21 are caught. It runs the unmodified tests first and fails loudly if a listed edit cannot be found, so it cannot pass by accident.
- **Two bugs found by looking at the first build in a browser** and fixed: the LATE tag's style was also applied to the need-by triangle (making it larger and the wrong shape), and a milestone label near the right edge spilled outside the board.

Not in M3 (by design): hover tooltips and the need-by connector, selection highlighting, dragging, dialogs, and saving (M4 onwards). Keyboard focus and screen-reader roles for board items arrive in M7.

## 11. Risks

| Risk | Mitigation |
|---|---|
| Rule regressions while restructuring | Rules extracted as pure functions with tests **before** touching the UI (M2) |
| Date arithmetic across time zones/DST | Use UTC day numbers only (as the prototype does); never local `Date` maths |
| Dense roadmaps get unreadable | Lane packing, range-based rendering, configurable product range; revisit zoom if needed |
| Data loss (cleared browser storage) | Persistent reminder to export; export includes everything |
| Funding colours failing contrast (e.g. yellow) | Automatic black/white text; contrast check in M7 |
| Scope creep (dependencies, teams, WSJF) | Explicitly out of scope for v1; list in section 12 |

## 12. Decisions and remaining questions

**Decided:**
1. A new feature or enabler defaults to the **currently highlighted epic** (if one is selected), otherwise the first epic. Its funding source follows that epic.
2. Users can **set their own item ID**; uniqueness is enforced. A **separate Jira key field** holds external references.
3. In the **Single PI view, drag and resize snap to sprints**.
4. PIs with no data are **always shown**.
5. Epics **always end at the end of a PI** (and start at the start of one). No mid-PI epics.
6. `Escape` clears the selection. There is no cancel-drag gesture; undo covers mistakes.
7. Team swimlanes: future version, **Single PI view only**.

8. Sprints are **2 weeks** by default, with an **Innovation and Planning (IP) sprint** as the last sprint of every PI. Work planned in the IP sprint **gives a warning but is allowed**.
9. A feature or enabler that is **off a sprint boundary** (from an import or a move in the 3-PI view) is **shown exactly as it is** in the Single PI view and only snaps to sprints the next time it is moved or resized.

**Sprint definition:**
- Each PI is split into sprints of a configurable length (default **2 weeks**, set per PI in the PI dates dialog), counted from the PI start.
- The **last sprint of the PI is the IP sprint** and is the final `sprintWeeks` before the PI end date. Delivery sprints run from the PI start; any leftover days (when the PI is not a whole number of sprints) are absorbed by the last delivery sprint, so sprints always fill the PI exactly. A PI too short to hold at least one delivery sprint plus the IP sprint has no IP sprint.
- Features snap to whole sprints in the Single PI view. A feature can span several sprints but not leave its PI.
- In the 3-PI and Product views dragging stays **by day** (nothing was specified). Easy to change to weeks if you prefer.

**IP sprint warning behaviour:**
- The Single PI view shows the IP sprint as a labelled, lightly shaded band ("IP") in the week/sprint header and across the board.
- A feature or enabler that **overlaps the IP sprint** gets a warning marker (⚠) and a tooltip line "Planned in the IP sprint". Saving or dropping it is **never blocked**.
- The warning is advisory only: it is not a validation error, so it never blocks import, save or auto-load. The item dialog shows the same message as a non-blocking notice.
- The warning is shown in the Single PI view only (sprints are not shown in the other views). Epics and milestones never trigger it.

10. The roadmap has an **editable title**, included in export/import.
11. **Save as HTML** produces a copy of the page with the current (or just-imported) roadmap built in as default data.

12. **Conflict between built-in and saved data:** saved data wins, with a **Reset to built-in data** button.

**Still open:** none. Confirm the plan is approved to start building.

**Later ideas (not v1):** dependencies as arrows, team swimlanes (Single PI only), WSJF/size fields, CSV import from Jira, print/PDF export, shareable read-only snapshot.
