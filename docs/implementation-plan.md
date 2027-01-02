# Implementation plan

Status: **approved, v0.1.0 released.** M1 to M4 are done (Playwright and the storage check, drag, resize, undo/redo, highlight, tooltip, need-by connector and keyboard nudging; all Playwright specs pass in Chromium, Firefox and WebKit); M5 (dialogs: item, funding sources, PI dates, import and export) is done (section 10, "M5 stages"; all Playwright specs pass in Chromium, Firefox and WebKit). M6 (persistence) is done (section 10, "M6 design" and "M6 as built"). Week snapping in the 3-PI and Product views is done (21 December 2026). **M7 (hardening) is done (23 December 2026):** contrast (text colour chosen by APCA, at least Lc 54 on any funding colour), the large-data check (600 features), keyboard-only operation (`tests/e2e/keyboard.spec.js`) and the manual Chrome and Edge checks (storage, import and export) all pass. **M8 (release) is done (23 December 2026):** tag `v0.1.0` is published on GitHub with the user guide (`docs/user-guide.md`, 13 pictures taken from the real page), `safe-roadmap.html`, `user-guide.html` and the sample roadmap (`docs/sample-roadmap.json`) attached; the released file was checked to open with the sample roadmap. **Themes (24 December 2026, branch `feature/themes`):** Light, Dark, Terminal and Atomic, chosen in the header and remembered per browser; see requirements.md "Themes". **Sticky header (issue #4, 28 to 29 December 2026, branch `sticky-header`):** the header and PI rows are always pinned; Milestones and Epics can be pinned per browser (`safeRoadmap.pins`), within `PINNED_MAX_FRACTION` of the window; the need-by connector is drawn over pinned rows and follows the scroll; see requirements.md "Pinned rows". **User settings (M9) is done (2 January 2027, branch `user-settings`):** a Settings dialog behind a gear in the header holds Theme, gap between feature lanes (default 0 px), pinned rows limit (default 70%) and the length of a new feature or enabler. The user guide and its pictures are updated, and the version is 0.3.0, ready to merge and release. See section 10, "M9 design", "M9 stages" and the "as built" notes. Screen-reader support is out of scope (decided 22 December 2026). Manual storage checks in real Chrome and Edge profiles passed ([storage-findings.md](storage-findings.md)). Requirements: [requirements.md](requirements.md). Data shape: [data-model.md](data-model.md). The clickable prototype is `src/ui-prototype/index.html`.

## 1. Goal and scope

Deliver the SAFe roadmap tool as **one self-contained HTML file** (no server, no external dependencies; the shipped file needs no build step to run, although it is assembled from source modules by `scripts/build.js`) that plans epics, features, technical enablers, milestones and deliverables for a single PI, a 3-PI roadmap and a longer-term product roadmap.

**In scope (v1):** everything the prototype demonstrates, plus auto-save, hardening, accessibility basics and automated tests.

**Out of scope (v1):** multi-user or cloud sync, dependencies between features, WSJF/size fields, undo history that survives a page reload, mobile touch dragging, printing/PDF export. Team swimlanes are a **future version, Single PI view only**; they will never apply to the 3-PI or Product views.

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

Source modules (all under `src/app/`, listed in load order in `modules.js`). Details of each are in the "as built" notes in section 10.

```
Built (M1 to M4 so far)
  constants.js   pure   schema version, codes, ID pattern, limits, date window
  dates.js       pure   UTC day arithmetic
  pis.js         pure   PIs, sprints, IP sprint, all drag/resize snapping
  rules.js       pure   validateRoadmap and the rules it uses
  selectors.js   pure   late test, selection links, lane packing, visible range
  ops.js         pure   every edit; returns {ok, data} or {ok:false, errors}
  serialize.js   pure   export, import parsing, embedded-data text
  sample.js      pure   sample and empty roadmaps
  format.js      pure   escapeHtml, safeColour, cssNumber, date text
  layout.js      pure   data -> positioned board model
  render.js      pure   model -> HTML text
  drag.js        pure   pointer pixels -> days, click/drag threshold, drag preview and notice
  history.js     pure   undo/redo stack of past roadmap copies (50 steps)
  inspect.js     pure   selection links, need-by connector pairs, hover tooltip text (escaped)
  forms.js       pure   dialog HTML (escaped), reading form values back, delete warnings
  dialogs.js     page   shows the <dialog>s, reads fields, hands edits to main.js as one undo step
  main.js        page   view state, writes the board, pointer drag, keyboard, highlight, tooltip, connector
  styles.css, index.template.html

Planned (names may change when built)
  storage code   page   localStorage, file reading, downloads, Save as HTML (M6)
```

Pure modules must not touch the DOM or browser globals (a test enforces this), so all rules stay unit-testable in Node. Browser-only code is kept as thin as possible.

## 4. State and persistence

- **Auto-save:** write the full state to `localStorage` (key per file, see section 10 "M6 design") after every change, debounced (300 ms). On load, validate before use; if invalid, keep the stored copy under the `.broken` key, start with sample data and show a banner.
- **Export / import:** as built in the prototype. File name `safe-roadmap-YYYY-MM-DD.json`. Import validates fully and replaces the roadmap only after confirmation.
- **Schema version:** `version: 1` now; later versions add a `migrate(n -> n+1)` step before validation.
- **First run:** start with a small sample roadmap and a dismissible "this is sample data" note, plus a **New empty roadmap** action.
- **Title:** editable in the header; stored as `title` in the state and in the export/import data (optional on import); used for the tab title and file names.
- **Built-in default data:** a **Save as HTML** action downloads a copy of the page with the current roadmap embedded as an `application/json` script block (`id="embedded-data"`, `<` escaped). The build script's output page must keep this block position and id stable. Startup order: built-in data (validated; on failure show a banner and fall back to sample data), then auto-saved browser data per the resolution rule below. A page cannot overwrite its own file, so this is always a **copy**, and edits after opening are not written back to the file.
- **Conflict rule (decided):** if the browser already has auto-saved data for the same file, the **saved data wins**. A **Reset to built-in data** button (with a confirmation) discards the saved data and reloads the embedded roadmap. The button is shown only when the file has built-in data. The localStorage key must be derived from something stable per file (for example a short hash of the embedded data's `title` plus a random `fileId` written by Save as HTML) so two different shared files in one browser do not overwrite each other.
- **Storage failure** (private mode, quota): show a visible warning and prompt the user to export.
- **View settings** (current view, starting PI) are saved separately from roadmap data and are not part of the export.
- **Released file vs shared copies:** the file published in a GitHub release has **no built-in data** (an empty `embedded-data` block), so it opens with the sample roadmap. Save as HTML copies carry one user's roadmap and are for sharing between users; they are never published in a release or committed to the repository.

### 4.1 Browser storage check (before the M6 design is fixed)

The persistence design assumes that a page opened by double-click (a `file://` address) can keep data in `localStorage` reliably. Browsers differ here, so this is checked first, at the start of M4, and the results decide the storage key and any warnings before M6 is built.

Questions to answer for each browser: current Chrome, Edge and Firefox. Safari is not supported for now (decided 21 December 2026; see section 12.4):

1. Does saved data survive a reload, and a full browser restart?
2. Do two different files in different folders share one storage area, or is each file separate?
3. Is the data still there after the file is moved or renamed?
4. Does a Save as HTML copy opened from the Downloads folder behave the same way (for example, is it blocked or restricted because it was downloaded)?
5. What happens in a private window (no storage, or storage lost on close)?

Method: a small throwaway test page, automated with Playwright where possible, then confirmed by hand in the browsers actually installed, because real profiles and company policies can differ from Playwright's fresh profiles.

Output: `docs/storage-findings.md` with a table of results per browser, and a decision on the storage key (section 4 conflict rule) and on any warning the page should show when storage is unreliable. If storage turns out to be unreliable in a supported browser, export/import becomes the main way to keep work and the page says so.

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
| Drag/resize feature or enabler | Single PI view: **snaps to whole sprints**. 3-PI and Product views: snaps to weeks (see section 12.2). Always kept inside one PI. **Move:** the item goes into the PI nearest its new start (which may be a PI further away when PIs have gaps between them), and is pushed back inside that PI if it would run past either end. If the item is longer than the target PI it is **shortened** to fit; dropping it then shows a notice ("Shortened to fit PI x") so the change is not silent, and undo restores it. **Resize:** an edge can only move within the item's own PI, and only the dragged edge snaps; the other edge stays where it was |
| Drag milestone/deliverable | By day |
| Click | Highlights linked items; click again to clear |
| Double-click | Opens the details dialog |
| Hover | Tooltip (ID, name, PI, dates, funding source, status in Single PI, need-by, LATE warning, description); need-by connector drawn for features/milestones |
| Add | Buttons in each row label open the dialog; Cancel discards |

Improvements over the prototype:
- Pointer events with `setPointerCapture` so dragging works over the toolbar and outside the board.
- `Escape` clears the current selection (highlight). A mistaken drag is reversed with undo (`Ctrl+Z`), so there is no separate cancel-drag gesture.
- Keyboard: items focusable; `Enter` opens details, `Delete` removes (with confirm), arrow keys nudge.
- Multi-step **undo/redo** (`Ctrl+Z`, `Ctrl+Y`) for moves, edits and deletes, keeping the last **50** steps. Edits never change their input, so each step is just the previous roadmap copy. A whole drag counts as one step. Any new edit clears the redo list. History is kept in memory only and is lost on reload.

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
| End-to-end | Playwright (dev dependency only; not shipped) | Views, drag/resize with snapping, dialogs, import/export, persistence across reload, the browser storage check (section 4.1) |
| Manual | Checklist in `tests/manual-checklist.md` | Visual checks: colours, hatch legibility, alignment across views |

**Playwright (decided):**
- Installed as a dev dependency (`@playwright/test`), with `package-lock.json` committed. It is never part of the shipped file; the build test that forbids external requests still applies.
- `npm test` stays as it is: unit and build tests only, nothing to install, fast. End-to-end tests run separately with `npm run test:e2e`, which builds first and then opens `dist/safe-roadmap.html` as a `file://` page, the same way users open it.
- Tests live in `tests/e2e/`. Browsers: Chromium, Firefox and WebKit from Playwright, plus installed Edge (`channel: 'msedge'`) when present.
- Set up at the **start of M4**, so drag and resize are tested as they are built. The scripted position check used in M3 is moved into a Playwright test so it can be rerun.

Acceptance tests are derived directly from `requirements.md`; each rule in section 8 gets at least one failing-input test. The prototype's Node round-trip script becomes the first unit test.

## 10. Delivery milestones

| # | Milestone | Done when |
|---|---|---|
| M1 | Project scaffold | **Done.** Module layout, build script producing `dist/safe-roadmap.html`, test runner wired up, CI-free local `npm test` |
| M2 | Core domain | **Done.** Pure modules for constants, PIs/sprints/snapping, validation, selectors, edit operations and import/export, with unit tests and a parity test against the prototype; import/export round trip passes |
| M3 | Static board | **Done.** All five rows render in all three views from state, matching the prototype's positions; view tabs and pickers work; read-only |
| M4 | Interaction | **Done.** First: Playwright set up (section 9) and the browser storage check done (section 4.1). Then drag, resize, snapping, highlight, hover, connector, LATE flag; multi-step undo/redo, all covered by Playwright tests |
| M5 | Dialogs and settings | **Done.** Item, funding sources, PI dates (with the change preview), and import and export dialogs, all with validation and one undo step each |
| M6 | Persistence | **Done.** Auto-save, load, broken-data recovery, sample data and empty roadmap, designed from `docs/storage-findings.md` |
| M7 | Hardening | **Done (23 December 2026).** Keyboard support, contrast (done with APCA instead of the WCAG 2 ratio, decided 22 December 2026; at least Lc 54 on any colour), large-data check (500+ items, 600 features tested), cross-browser pass (Chrome and Edge). **No screen-reader work** (decided 22 December 2026) |
| M8 | Release | **Done (23 December 2026).** Released as `v0.1.0` on GitHub, with `dist/safe-roadmap.html` (no built-in data), `dist/user-guide.html` and `docs/sample-roadmap.json` attached. Release notes list the changes since the start of the project (no earlier release). Earlier work: the user guide (`docs/user-guide.md`, including how to share a roadmap with Save as HTML, with pictures), the README link to it, and the sample JSON in `docs/`. |
| M9 | User settings | **Done (2 January 2027), ready to release as v0.3.0.** A Settings dialog (gear in the header) with Theme (moved from the header), gap between features and enablers, pinned rows limit and length of a new feature or enabler; per browser; need-by marker overlaps the bar edge in small gaps (option C). See "M9 design" and "M9 stages" |

Milestones run in order.

**M7 large-data results (22 December 2026, 600 features and about 690 items, Playwright on the built page):**

| Measure | Chromium | Firefox | WebKit |
|---|---|---|---|
| Drag, average per pointer step | 58 ms | 51 ms | 102 ms |
| Switch to 3-PI view | 75 ms | 337 ms | 276 ms |
| Switch to Product view | 132 ms | 445 ms | 390 ms |
| Switch to Single PI view | 67 ms | 131 ms | 120 ms |
| Import and first draw | 306 ms | 568 ms | 292 ms |

Saved size is about 283,000 characters (0.28 MB, far below the browser storage limit). Before the layout fix in `fitFeatureBars` (it read and wrote each bar's size one at a time, forcing a re-layout per bar), a drag step took 149, 95 and 166 ms. A drag with 690 items is now about 17 to 20 frames a second on Chromium and Firefox and about 10 on WebKit. **Known limit:** each pointer step still rebuilds the whole board's HTML. If larger roadmaps need smoother drags, the next step is to move only the dragged bar during a drag and rebuild the board on drop (it must also handle lane stacking, wrapped text heights and the need-by marker, so it needs its own tests). Sample-size roadmaps are unaffected.

### M9 design (decided 31 December 2026, detailed 1 January 2027)

Rules are in requirements.md "User settings". They were checked with a working prototype: the real page plus a thin layer that drove the layout through its globals. That prototype is not in the repository. It showed the rules work at every gap from 0 to 18 px with no overlapping bars, and that the lengths and pin limit behave as specified. This section says how to build them in the real code.

**Principle.** Settings are browser preferences, not roadmap data. They never go through `ops.js` or the undo history, and they never reach `serialize.js`, `persist.js` data keys or Save as HTML. Every pure function that uses one takes it as an **argument with today's value as the default**, so existing calls and tests keep their meaning. A setting can only change how things are drawn or what a new item starts as.

**Stored values.** One JSON object under `safeRoadmap.settings`:

| Key | Type and range | Default | Source of the default |
|---|---|---|---|
| `featureGap` | integer px, 0 to 18 | 0 (decided 2 January 2027) | `DEFAULT_FEATURE_GAP` in `layout.js` |
| `pinnedMaxPercent` | integer, 30 to 70, multiple of 5 | 70 (tested 1 January 2027) | `PINNED_MAX_FRACTION` × 100 (changed from 0.45 to 0.70) |
| `newFeatureLength` | `'1sprint'`, `'2sprints'`, `'halfpi'` or `'1pi'` | `'2sprints'` | `DEFAULT_NEW_FEATURE_LENGTH` |

The percent is stored as a whole number, so no rounding errors. Each key is checked on its own, and a missing, wrong-type or out-of-range value falls back to its default. Unknown keys are ignored and dropped on the next write. The theme stays under `safeRoadmap.theme` and is not in this object.

**Per file**

- **`constants.js`**: `NEW_FEATURE_LENGTHS = ['1sprint', '2sprints', 'halfpi', '1pi']`, `DEFAULT_NEW_FEATURE_LENGTH = '2sprints'`, `NEED_BY_MARKER_HEIGHT = 10`.
- **`pis.js`**: new `newFeatureEnd(pi, length)`, which returns an ISO date. It takes the delivery sprints from `sprintsOf(pi)` (they are all the sprints when the PI has no IP sprint) and counts `n` of them:
  - 1 sprint: `n` = 1
  - 2 sprints: `n` = 2
  - half a PI: `n` = max(1, floor(count / 2))
  - whole PI: `n` = all delivery sprints

  It returns the end of sprint min(`n`, count). An unknown length counts as `'2sprints'`. The result can never pass the PI end, because `sprintsOf` fills the PI exactly.
- **`ops.js`**: `newItem(data, kind, options)` reads `options.length` for features and enablers, and the end becomes `newFeatureEnd(pi, options.length)`. This replaces `start + 27` days. It gives the same result for 2-week sprints, except when sprint 2 is the PI's last delivery sprint (it also takes the leftover days) or the PI has only one delivery sprint. Epics and milestones don't change.
- **`layout.js`**:
  - `BOARD_ROWS.featureMarkerTop` and `featureStep` are removed, so the same fact isn't stored twice. `featureBarTop` was also removed when the default gap became 0 px (2 January 2027); the default is `DEFAULT_FEATURE_GAP`.
  - New `featureGeometry(gap)` returns `{ barTop, step, markerTop, lift }`:
    - `barTop = gap`
    - `step = gap + FEATURE_MIN_HEIGHT`
    - `markerTop = max(gap − 10, min(gap − 5, 0))` (10 is `NEED_BY_MARKER_HEIGHT`)
    - `lift = max(0, −markerTop)`, the extra space at the top of the row (5 − gap when the gap is under 5 px)

    A gap that is missing or isn't a whole number from 0 to 18 gives the default (0 px: 0 / 28 / −5 / 5). At 18 px this reproduces the pre-M9 18 / 46 / 8 / 0.
  - `buildBoard(data, view, startIndex, productCount, themeId, featureGap)` places feature bars at `lift + barTop + lane × step` and markers at `lift + markerTop + lane × step`. The row height becomes `lift + lanes × step + featurePad`.
  - `fitFeatureLanes(bars, featureGap)` uses the same geometry. Each lane gains `marker` (its marker top), so `main.js` no longer adds `BOARD_ROWS.featureMarkerTop` itself. With every bar at the minimum height it must still match `buildBoard`, which `lanes.test.js` already checks, now at several gaps.
  - `fitPins(want, heights, windowHeight, hold, maxFraction)` takes an optional `maxFraction`. If it's missing or not a number from 0 to 1 (0 excluded), it uses `PINNED_MAX_FRACTION`.
- **`settings.js`** (new, pure, in `modules.js` straight after `layout.js`):
  - `SETTINGS_KEY`
  - `SETTING_LIMITS` (the min, max and step for the gap and the pin percent, the one place to narrow the pin range after testing)
  - `defaultSettings()` (a fresh object each time)
  - `readSettings(text)`
  - `settingsText(settings)`
  - `sameSettings(a, b)`
- **`forms.js`**: `settingsFormHtml(themes, labels)`. Every label goes through `escapeHtml()`.
  - The field ids are `theme-select` (kept, so the theme code and tests find it), `set-gap` and `set-gap-out`, `set-pin` and `set-pin-out`, `set-len`, `set-reset` and `set-close`.
  - The two sliders are `<input type="range">` with an `<output>` showing "N px" and "N%", and a short help line under each.
  - The length choices read "1 sprint", "2 sprints", "Half a PI" and "Whole PI (up to the IP sprint)".
  - A hint says the settings are kept in this browser only and apply at once.
- **`render.js`**: `ICON_GEAR`, the Tabler "settings" outline icon, next to `ICON_PLUS` and `ICON_PIN` and under the same note about the MIT icons.
- **`index.template.html`**:
  - Remove `#theme-wrap`.
  - Add `<button type="button" id="settings-btn" title="Settings" aria-label="Settings"></button>` after the `.history` span, so it sits at the right end of the header.
  - Add `<dialog id="settings-dialog" aria-labelledby="set-title"><form method="dialog" id="settings-form" novalidate></form></dialog>`.
  - The head boot script doesn't change.
- **`dialogs.js`**: `initSettings()` fills the form once at start-up. It's never rebuilt while open, so a slider keeps focus and its drag. `openSettings()` copies the current values in and calls `showModal()`. Each `input` or `change` calls `app.setSetting(key, value)` or `app.setTheme(id)`. **Restore defaults** calls `app.restoreSettings()`. **Close** and `Escape` close it, and the focus goes back to the gear. `anyOpen()` includes this dialog, so Ctrl+Z does nothing while it's open.
- **`main.js`**:
  - At start: `var settings = readSettings(store.get(SETTINGS_KEY))`. The gear gets `ICON_GEAR`, and the theme option list is now made by `settingsFormHtml`.
  - Four call sites pass a setting: `buildBoard` (`settings.featureGap`), `fitFeatureBars` → `fitFeatureLanes` (`settings.featureGap`), both `fitPins` calls (`settings.pinnedMaxPercent / 100`), and `addNew` → `newItem` (`length: settings.newFeatureLength`).
  - `setSetting` checks the value through `readSettings` rules, saves (a blocked store still applies the setting for this visit), then calls `draw()` for the gap or pin limit. A new-item length needs no redraw.
  - `restoreSettings` resets all three, removes `SETTINGS_KEY` and `THEME_KEY`, sets `themeChosen = false` and shows the system theme. So the page follows the system setting live again, as before a theme was first chosen.
  - Settings aren't synced live between tabs; another tab picks them up when it's reloaded, like the theme and pins today.
- **`styles.css`** (variables only):
  - `#settings-btn`: a square icon button the same height as the header buttons, with focus ring `--focus`.
  - `dialog#settings-dialog`: width 380 px, `margin: 56px 16px auto auto` (top right). On a narrow window it falls back to the normal `max-width`.
  - `dialog .range` (a slider and its value on one line), and `dialog .sub` for the help lines.
  - `.nb` gains `pointer-events: none`, `z-index: 7` (above bars, highlight and focus at 5 to 6, below the pinned rows at 22 to 24) and `filter: drop-shadow(0 0 1px var(--panel)) drop-shadow(0 0 1px var(--panel))` for the outline. Check this in all four themes, including Terminal's glow and the Atomic outlines.
- **Connector.** No change: it already starts at the marker's top (`a.top` in `showConnectors`), the wide side of the triangle, wherever the marker is drawn.
- **Print.** Nothing extra: the board is drawn with the gap, and `beforeprint` still switches to Light. Dialogs aren't printed.
- **Legend and user text.** The legend keeps "▼ Need-by". The footer help note gains one sentence about the gear.

**Tests that must change because of the refactor, not the behaviour:**
- `lanes.test.js` (`TOP = 18` stays as the default, with new cases for other gaps)
- `pins.test.js` (the constant test becomes 0.70; the limit cases that divide by 0.45 pass `maxFraction: 0.45` so they keep testing the same edges, plus cases at 0.70)
- `themes.spec.js` and `sticky.spec.js` (`#theme-select` is now inside the dialog, so the test opens it first)
- `tests/helpers/mutate.js` (two entries quote `top += BOARD_ROWS.featureBarTop + h;`; rewrite them to the new line and add entries for the marker formula, the lift and the half-PI rounding)

### M9 stages

1. **Settings core (pure):** `constants.js` additions, `newFeatureEnd`, `newItem` length, `featureGeometry`, gap arguments in `buildBoard` and `fitFeatureLanes`, `maxFraction` in `fitPins`, and `settings.js`.
   - Unit tests:
     - `settings.test.js`: defaults, bad JSON, each key wrong or out of range on its own, off-step percent, unknown keys
     - `pis.test.js`: each length with 2- and 3-week sprints, PI 07 (7 delivery sprints: 14 Oct, 28 Oct, 11 Nov, 17 Jan), a PI with no IP sprint, a one-sprint PI
     - `ops.test.js`: default length unchanged for the sample
     - `lanes.test.js` and `layout.test.js`: gaps 0, 4, 5, 10 and 18 (bar tops, marker tops, lift, row height, no bars overlapping, `fitFeatureLanes` matches `buildBoard`)
     - `pins.test.js`
   - Nothing visible changes yet, and the existing tests pass untouched apart from the refactor list above.
2. **Settings dialog and header:** template, gear, `settingsFormHtml`, `dialogs.js`, `main.js` wiring, CSS, and `forms.test.js` cases for the form HTML (escaping, ids, values).
   - The e2e updates listed above.
   - New `tests/e2e/settings.spec.js`:
     - each setting applies at once and survives a reload
     - nothing appears in an Export or Save as HTML copy
     - bad stored settings fall back
     - Restore defaults goes back to following the system theme
     - keyboard only: Tab to the gear, Enter, arrow keys on the sliders, Escape returns focus
     - a bar with a marker over its top edge can still be dragged and double-clicked at gap 0
     - the connector meets the marker at gap 0
     - printing (`emulateMedia('print')`) keeps the gap and uses Light
3. **Pin limit (done 1 January 2027, by testing the prototype):** default 70%, range 30% to 70%. Nothing to build beyond stages 1 and 2.
4. **Docs and release:**
   - The user guide's "Themes" section becomes "Settings" (the gear, the four settings, themes below them).
   - Retake the pictures with `scripts/guide-images.js`, including the header without the Theme list. The "Pinned rows" part of the guide says "about 45%"; change it to 70% and say it can be changed in Settings.
   - Update requirements.md and data-model.md (no change to the data, noted as such), the CLAUDE.md status line, this plan's status line and section 12.
   - Version bump and release notes when released.

### M9 stage 4 as built (2 January 2027)

- **User guide:** the "Themes" section is now "Settings and themes", with a new picture (`14-settings.png`) and its five numbered points. The overview picture has a tenth circle for the gear. The pinned rows part says 70% and points to Settings. "Editing an item" gives the length of a new item, and there is a new question about the gap.
- **Pictures:** all 14 were retaken with `scripts/guide-images.js` from the built page at the 0 px default. Three circles were moved so they no longer overlap: 2 and 4 in the overview, and 2 in the drag picture. I checked each picture by eye. They were taken on Linux, so the font is a Segoe UI stand-in; retake them on Windows for the usual font.
- **`dist/user-guide.html`:** rebuilt with `pandoc docs/user-guide.md -s --embed-resources --resource-path=docs -M title="SAFe Roadmap user guide" -M lang=en-GB -o dist/user-guide.html` (14 pictures embedded).
- **`data-model.md`:** lists the `safeRoadmap.pins` and `safeRoadmap.settings` keys and says the roadmap format did not change.
- **Version:** 0.3.0 in `package.json` and `package-lock.json`. The release notes (`dist/release-notes-v0.3.0.md`, not committed) cover the sticky header (issue #4) and M9, the two changes since v0.2.0.

### M9 change after stage 2 (2 January 2027): default gap 0 px

- The default gap is now **0 px** instead of 18 px, so every board is tighter unless the person chooses a gap. `DEFAULT_FEATURE_GAP = 0` in `layout.js` is the one default; `BOARD_ROWS.featureBarTop` is gone. `featureGeometry()` with no gap and `defaultSettings()` both use it.
- The pre-M9 lane cases in `lanes.test.js` now pass 18 px (`fit18`), so they still test the same edges. The marker check in `layout.test.js` follows `featureGeometry()`. `settings.test.js`, `forms.test.js` and `settings.spec.js` expect 0 px.
- 390 unit tests pass, and the e2e suite passes in Chromium (163) and Firefox (163, in the sandbox).
- **Full run on Windows (2 January 2027):** five tests failed when all four browsers ran at once: Firefox `large-data.spec.js` (both timing tests) and `storage.spec.js` Q1, WebKit `large-data.spec.js` (drag) and `sticky.spec.js` ("after a scroll the connector..."). All 16 passed when those two specs and the sticky test were rerun on their own, one worker at a time. So these are timing-sensitive tests under load, not M9 faults. If it keeps happening, the fix is to run them with fewer workers or give them a retry, not to change the app.

### M9 stage 2 as built (1 January 2027)

- **Page:**
  - The Theme list left the header.
  - A gear button (`#settings-btn`, `ICON_GEAR` in `render.js`) is at the right end of the header. It comes after Undo and Redo in the Tab order.
  - A `#settings-dialog` opens at the top right, under the gear.
  - The footer help note mentions the gear.
- **`forms.js`** builds the form with `settingsFormHtml(themes, themeId, settings)`, plus `NEW_FEATURE_LENGTH_LABELS` and `settingValueText`.
- **`dialogs.js`** draws the form once, then only updates its values (`syncSettings`). It opens it (`openSettings`, focus on Theme), and the focus goes back to the gear when it closes. It counts as open for Ctrl+Z.
- **`main.js`:**
  - Reads the settings at start and passes them to `buildBoard`, `fitFeatureLanes`, both `fitPins` calls and `newItem`.
  - `setSetting` saves and redraws. `chooseTheme` replaces the old Theme list handler. `restoreSettings` removes both keys and follows the system theme again.
  - A system light or dark change while no theme is chosen also updates the open dialog.
- **`styles.css`:**
  - Gear button and dialog rules, using variables only.
  - `.nb` is now `z-index: 7` with `pointer-events: none` and a `drop-shadow` outline in `--panel`. I checked it by eye in all four themes at a 2 px gap.
- **Tests:**
  - 390 unit tests pass, including three new `forms.test.js` cases.
  - There are two new `mutate.js` entries, and all 119 are caught.
  - New `tests/e2e/settings.spec.js` (13 tests, passed three times in a row): the dialog and its focus, defaults, gap, marker placement, double-click and drag through a marker at 0 px, connector at 0 px, pin limit, lengths (epics still a whole PI), bad saved settings, Restore defaults, keyboard only, no settings in Export or Save as HTML, and printing.
  - `themes.spec.js` and `sticky.spec.js` pick the theme through the dialog (`pickTheme`). `keyboard.spec.js` has the new header Tab order.
  - The whole e2e suite passes in Chromium (163 tests). Firefox, WebKit and Edge still need a run on a machine that has them.

### M9 stage 1 as built (1 January 2027)

- **New:** `settings.js` (pure, after `layout.js` in `modules.js`), `newFeatureEnd` in `pis.js`, `featureGeometry` and the `FEATURE_GAP_MIN` and `FEATURE_GAP_MAX` constants in `layout.js`, and `NEW_FEATURE_LENGTHS`, `DEFAULT_NEW_FEATURE_LENGTH` and `NEED_BY_MARKER_HEIGHT` in `constants.js`.
- **Changed:**
  - `newItem` takes `options.length`.
  - `buildBoard` and `fitFeatureLanes` take the gap. Each lane now gives its `marker` top, which `main.js` uses instead of `BOARD_ROWS.featureMarkerTop` (removed, with `featureStep`).
  - `fitPins` takes `maxFraction`.
  - `PINNED_MAX_FRACTION` is now **0.70**. This is the one visible change so far: pinned rows keep their place in shorter windows.
- **`main.js` doesn't read the settings yet** (stage 2), so every setting is at its default.
- **Tests:**
  - 387 unit tests pass. New cases are in `settings.test.js`, `pis.test.js`, `ops.test.js`, `lanes.test.js` and `pins.test.js`; the older fitPins cases pass `maxFraction: 0.45`, so they test the same edges.
  - The 11 new `mutate.js` entries are all caught, and all 117 are caught overall.
  - In `sticky.spec.js`, two tests needed new window sizes for 70%: 360 and 250 px instead of 560 and 400. The drag test also scrolls first, because a window that short starts with the Epics row off screen.
  - The whole e2e suite passes in Chromium (150 tests). Firefox and WebKit still need a run on a machine that has them.

### M1 as built

- **Module list:** `src/app/modules.js` is the single list of source files, in load order, each marked `pure: true` (no DOM, unit-tested in Node) or `pure: false` (browser only). The build and the tests both read it, so they cannot disagree.
- **Build:** `scripts/build.js` (no dependencies) inlines `styles.css` and every module into `index.template.html`, wrapping the code in one strict-mode function so nothing leaks to `window`. It refuses to build if source contains a literal `</script` or `<!--`, if a module is missing or listed twice, or if a template placeholder is missing or duplicated. Output is deterministic (CRLF is normalised to LF).
- **Tests:** Node's built-in runner, nothing to install (`npm test`; 24 tests at M1, 146 after M2). Pure modules are loaded into an empty sandbox, so a "pure" module that touches the DOM fails. `purity.test.js` also fails if a `.js` file in `src/app/` is not in `modules.js`.
- **`dist/` is not committed** (build output). The finished file is published as a GitHub release asset (decided; see M8).
- **`dates.js`** was the first pure module (day arithmetic in UTC, so time zones and daylight saving cannot shift dates). The rest arrived in M2 (below).
- **Not yet in M1:** Playwright end-to-end tests (set up at the start of M4; see section 9).

### M2 as built

All modules below are pure (no DOM) and listed in `src/app/modules.js` in load order.

| Module | Responsibility |
|---|---|
| `constants.js` | Schema version, status codes, type and kind lists, ID pattern, size limits, date window (2000-01-01 to 2099-12-31) |
| `dates.js` | UTC day arithmetic (from M1) |
| `pis.js` | Finding PIs, sprint layout (2-week default, IP sprint last), the IP-sprint overlap test, and all drag/resize snapping: features to sprints (Single PI view), features to weeks counted from each sprint start (other views), epics to whole PIs, fitting items after PI edits |
| `rules.js` | `validateRoadmap` (the single validation function), PI validation, item lookup, ID uniqueness, ID suggestion, funding-source usage |
| `selectors.js` | Late test, selection links, feature lane packing, how many PIs each view shows, the visible range |
| `ops.js` | Edits as functions that never change their input: title, new item, add, update (with ID rename that repoints links), delete (with an impact preview), drag, PI changes (with a preview), funding sources |
| `serialize.js` | Export, import parsing, summary, safe file names, and the escaped text used for the embedded "Save as HTML" data |
| `sample.js` | The sample roadmap (same data as the prototype) and an empty roadmap |

Design decisions made while building M2:
- **Every edit returns `{ ok, data }` or `{ ok:false, errors }`, and a successful result has always passed `validateRoadmap`.** A bad edit cannot reach the screen or storage. Because inputs are never changed, undo/redo (M4) is just keeping old copies, which is why a multi-step history costs little.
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

### M4 as built

- **Playwright** (`playwright.config.js`, `tests/e2e/`, `npm run test:e2e` builds first). Chromium, Firefox and WebKit; Edge with `E2E_EDGE=1`.
- **Storage check** done in all three engines; results and decisions in [storage-findings.md](storage-findings.md). Manual checks in real Chrome and Edge profiles passed on 23 December 2026.
- **Drag and resize.** `drag.js` (pure) turns pointer pixels into whole days for the visible range, decides when a press becomes a drag (more than 4 px sideways; less is a click), and wraps `ops.dragItem` as `dragPreview`, which also reports whether the item changed and the "Shortened to fit PI x" notice. Snapping stays in `pis.js`.
- **Pointer handling** (`main.js`): the board captures the pointer (`setPointerCapture`), not the bar, because the board is redrawn on every step and the bar element is replaced; the drag keeps working over the toolbar and outside the window. Each step is computed from the dates the drag began with and drawn as a preview; only the drop changes the data. A drop that ends where it began adds no undo step. `pointercancel` drops nothing.
- **Resize handles** are 7 px areas at each end of epic and feature bars. An edge cut off by the visible range has no handle, since the real edge is off screen. Milestones have none.
- **Undo/redo** (`history.js`, pure): 50 steps in memory; `Ctrl+Z`, `Ctrl+Y` and `Ctrl+Shift+Z`, plus Undo and Redo buttons in the header. A new edit clears redo.
- **Notice** after a feature is shortened to fit a shorter PI, shown under the legend for 8 seconds (`role="status"`).
- Simplification found while testing: sprint snapping of an off-grid feature only ever lengthens it to whole sprints, so a shorter result after a move always means the target PI was too short. (Changed 21 December 2026: sprints and weeks can differ in length, so the notice now also requires the feature to fill its whole PI.)

Verification: 234 unit and build tests pass; the mutation check now has 36 entries (drag threshold, day rounding, unchanged drop, notice, history limit and order, handles on clipped edges), all caught; `tests/e2e/drag.spec.js` covers sprint snapping, resizing, whole-PI epics, staying in one PI, milestones by day, live preview, click versus drag, pointer capture over the toolbar and multi-step undo/redo.

**Highlight, tooltip, connector and keyboard (added after the first drag work):**
- **Click** an item to highlight it and everything linked to it (`selectionKeys`); the rest dims. Click it again, or press `Escape`, to clear. The highlight survives drags, undo and view changes, and is dropped only if the item is deleted.
- **Hover tooltip** (`tooltipHtml` in `inspect.js`): ID, name, type, PI range, dates, funding source, status and the IP-sprint warning (Single PI only), need-by with its milestone, LATE days, Jira key and the description (cut at 300 characters). Every piece of user text goes through `escapeHtml`; the only markup is `b`, `br`, `div` and `span`. Feature bars no longer carry a native `title`, which would show a second tooltip on top of ours. It stays on screen near the right and bottom edges and is hidden while dragging.
- **Need-by connector:** hovering a feature draws a dashed curve from its need-by marker to its milestone; hovering a milestone draws one for every linked feature; epics draw none. Red when the feature finishes late. It is an SVG laid over the board and rebuilt after every redraw, written from measured numbers only.
- **Keyboard:** every board item has `tabindex="0"`, and focusing one shows its tooltip and connector. `ArrowLeft` and `ArrowRight` nudge the focused item as an ordinary move (so every snapping rule applies, and each press is one undo step): milestones one day (a week with Shift), epics one whole PI, features one sprint in the Single PI view or, elsewhere, one week (two with Shift) stepping through the week grid (changed 21 December 2026; it was one day). A feature that already reaches the last sprint or week of its PI moves right into the next PI's first cell instead of being pushed back (also 21 December 2026; it used to stay stuck). An item at either end does not move and adds no undo step. `Enter` and `Delete` arrive with the dialogs (M5).
- **Positions check:** the M3 one-off comparison is now `tests/e2e/positions.spec.js`. It opens the built page and the prototype with the same data, in nine view and starting-PI combinations, and compares which items are drawn, each bar's left and width (as a percentage of its track, within 0.1), each milestone's centre and each feature's line.

Verification: 248 unit and build tests pass; the mutation check has 42 entries, all caught (tooltip escaping for the name, description and Jira key, the connector rule, the IP and status rules per view, and sprint nudging). Playwright now has `drag`, `interact`, `positions` and `storage` specs.

All Playwright specs (`storage`, `drag`, `interact`, `positions`) pass in Chromium, Firefox and WebKit.

### M5 stages

M5 is built in four stages, each in a fresh session. The pure edits already exist (M2): `newItem`, `addItem`, `updateItem`, `deleteItem`, `deleteImpact`, `setFundingSources`, `nextFundingSourceId`, `fundingSourceUsage`, `previewPiChange`, `setPis`, `parseRoadmapText`, `summarize`, `exportJson`, `exportFileName`. So stages 2 to 4 are mostly page wiring on the pattern set by stage 1, and suit **Sonnet**; stage 1 set the pattern and suited **Opus**.

| Stage | Model | Scope | Status |
|---|---|---|---|
| 1 | Opus | Shared dialog pattern, item dialog, add buttons, double-click / `Enter` / `Delete`, delete confirmation | Built |
| 2 | Sonnet | Funding sources dialog | Built |
| 3 | Sonnet (Opus to review the preview wording if unsure) | PI dates dialog with the change preview | Done |
| 4 | Sonnet | Import (summary, warnings, first 10 errors) and export | Done |
| Close | Opus, short | Review all four, update "M5 as built", `CLAUDE.md` status, commit | Done |

**Pattern to follow (from stage 1).** HTML text in a pure function in `forms.js` (all user text through `escapeHtml`, tested with an allow-list of tags and attributes as in `tests/unit/forms.test.js`); a pure `read...Form(data, values)` that returns `{ value, errors }` with plain-English messages; page code in `dialogs.js` that writes the HTML into a `<dialog>` from `index.template.html`, reads fields into a plain object, calls the op, shows `errors` (at most `DIALOG_MAX_ERRORS`) in a `ul.errs`, and on success calls `app.commit(next)` (one undo step). Header buttons for the new dialogs go in `index.template.html`; `dialogs.isOpen()` already blocks undo shortcuts and `Escape` clearing the highlight. Add mutation entries and a `tests/e2e/*.spec.js` for each stage. Sonnet cannot run Playwright in its sandbox if browsers are not installed; ask the user to run `npm run test:e2e` on Windows.

**Stage 2, funding sources:** a row per source (name, colour input, a Remove button); Add appends one with `nextFundingSourceId`. Remove is disabled for a source in use, with the reason from `fundingSourceUsage` ("Used by EP1, F2"). Names unique ignoring case (rule 4). Save calls `setFundingSources`; nothing changes until Save.

**Stage 3, PI dates:** a row per PI (name, start, end, sprint weeks `MIN_SPRINT_WEEKS` to `MAX_SPRINT_WEEKS`, Remove); Add proposes the next PI after the last one with the same length. Rows are sorted by start on save. Before saving, `previewPiChange(data, newPis)` lists every item that would move; show that list (ID, name, old dates to new dates) in the dialog as a second step ("Save and move 3 items" / "Back"), skipped when nothing moves. `setPis` errors (overlaps, a removed PI that still holds a feature) are shown, never swallowed. Keep `state.startIndex` valid afterwards (`clampState` already does).

**Stage 4, import and export:** Export downloads `exportJson(data)` as `exportFileName(title, today)`. Import reads a file (refuse above `MAX_IMPORT_CHARS`), runs `parseRoadmapText`; on failure lists the first 10 errors; on success shows `summarize` (counts, title) and the warning that it replaces the current roadmap, then replaces it as one undo step on confirm. Advisory IP-sprint warnings never block an import.

### M5 stage 1 as built (item dialog)

- **`forms.js`** (pure): `itemFormHtml` builds the whole form for an epic, feature/enabler or milestone/deliverable, every piece of user text escaped; status and the IP-sprint notice appear in the Single PI view only. `readItemForm` turns the raw field values into the changes for `updateItem`/`addItem`, with plain-English messages first (duplicate ID, empty name, end before start, feature leaving its PI, end PI before start PI). `idAfterTypeChange` keeps the F1/T3 suggestion rule. `deleteConfirmText` builds the question and the warnings from `deleteImpact`.
- **`dialogs.js`** (page): one `<dialog>` for items and one for confirmations. Nothing changes until Save or Add; Cancel and `Escape` discard. Enter in a field saves. The ID is checked as you type. A new feature's funding source follows its first ticked epic until the user picks one (as in the prototype). The confirmation's default button is Cancel.
- **`main.js`**: `commit(next, info)` makes one undo step and keeps the highlight on a renamed item (or drops it for a deleted one). Double-click, `Enter` on a focused item, or the "+ Epic", "+ Feature", "+ Enabler" and "+ Milestone" buttons in the row labels open the dialog; `Delete` on a focused item asks to delete it. New items start in the first PI on screen; a new feature or enabler supports the highlighted epic. Undo shortcuts and `Escape` (clear highlight) are ignored while a dialog is open.
- The board captures the pointer on `pointerdown`, so the double-click handler finds the item under the pointer rather than trusting the event target.
- Difference from the prototype (unchanged from M2): deleting a milestone keeps the linked features' need-by dates.

Verification: 259 unit and build tests pass; the mutation check has 49 entries, all caught (dialog escaping, new-ID clash, feature leaving its PI, type-change ID rule, IP notice). `tests/helpers/mutate.js` now pins the `spec` reporter so it also works on Node 22. `tests/e2e/dialogs.spec.js` passes in all three engines. Two fixes came from running it: a dialog's late `close` event could wipe the state of the same dialog opened again straight after (now ignored while the dialog is open), and the spec double-clicks a milestone's diamond, since the milestone element itself is 0 px wide.

### M5 stage 2 as built (funding sources dialog)

- **`forms.js`** (pure): `fundingFormHtml(data, rows)` (a row per source: name, colour input, Remove; a source used by epics or features has Remove disabled and shows "Used by EP1, F2" from `fundingSourceUsage`), `readFundingForm(rows, values)` (name required, at most `MAX_NAME_LENGTH`, unique ignoring case and reported once per name, valid `#rrggbb`, at least one source), `fundingUsageText`.
- **`dialogs.js`**: `openFunding()` edits a copy of the list; Add appends a row with a free ID (checked against the rows and the saved list) and a colour from a short palette; typed values are kept when rows are added or removed. Save calls `setFundingSources`, shows any errors, and commits one undo step; Save with no change adds none. Cancel and `Escape` discard.
- **Page**: "Funding sources" button in the header (`#funding-btn`), `#funding-dialog` in `index.template.html`; `isOpen()` now covers it, so undo shortcuts are blocked while it is open.
- Verification: 266 unit and build tests pass; the mutation check has 54 entries, all caught (usage reason escaping, removal of a used source, case-insensitive duplicates, colour checks). `tests/e2e/funding.spec.js` passes in all three engines.

### M5 stage 3 as built (PI dates dialog)

- **`forms.js`** (pure): `piFormHtml(rows)`, `readPiForm(values)` (name, dates, end not before start, whole sprint weeks `MIN_SPRINT_WEEKS` to `MAX_SPRINT_WEEKS`, then `normalizePis` for overlaps; result sorted by start), `proposeNextPi(rows)` (day after the latest PI, same number of days, name number plus one with zero padding kept, empty name if there is no number, empty dates past 2099), `piChangeLines(data, preview)` and `piPreviewHtml(change)`.
- **`dialogs.js`**: a row per PI with Add and Remove (the last PI cannot be removed). Save with no change closes with no undo step. Otherwise `previewPiChange` is run; if nothing moves the change is saved at once, if items move the dialog shows them (ID, name, old dates, new dates) with "Back" (typed values kept) and "Save and move N items". `setPis` errors are shown in the dialog. One undo step. "PI dates" button in the header.
- Verification: the mutation check has 8 more entries for this stage; `tests/e2e/pis.spec.js` passes in all three engines (the Add test checks the next PI in the dialog, because the 3-PI starting-PI picker lists only PIs a window can start at).

### M5 stage 4 as built (import and export)

- **Export**: the "Export" button downloads `exportJson(data)` as `exportFileName(title, today)` using the local date. A failure shows a notice.
- **Import**: "Import" opens a hidden file picker (`.json`); the file is read as text (refused before reading above `MAX_IMPORT_CHARS`), run through `parseRoadmapText`, and `importDialogHtml` shows either the first 10 problems (and how many more, with "Nothing has been changed" and Close only) or the title, the `summarize` counts and the replace warning, with Cancel as the default button. Confirming replaces the roadmap as one undo step, clears the highlight and returns the view to the first PI. Choosing the same file twice works. IP-sprint warnings never block an import.
- Verification: 281 unit and build tests pass; the mutation check has 65 entries, all caught. `tests/e2e/import-export.spec.js` passes in all three engines. The file input is cleared as soon as a file is chosen, so choosing the same file twice always fires "change".
- Dropped mutations: "PI name not escaped" (the escaping is in the shared `inputHtml`, which already has an entry) and "end before start accepted" (`normalizePis` refuses it with the same wording, so the change cannot be seen).

### M5 as built (summary)

Four header buttons open the dialogs (Funding sources, PI dates, Import, Export) and every board item opens its own by double-click or `Enter`. All dialogs follow one pattern: HTML text and value reading in pure `forms.js` (unit-tested, user text escaped), page code in `dialogs.js`, one `app.commit` per accepted edit (one undo step; none when nothing changed), nothing changes until Save, Cancel and `Escape` discard, and undo shortcuts are blocked while a dialog is open.

Lessons worth keeping:
- A `<dialog>`'s `close` event can arrive after the dialog has been opened again; each `close` handler returns early if the dialog is open.
- A milestone's own element is 0 px wide, so Playwright must click its diamond (`b.d`).
- The Firefox `storage.spec.js` Q1 test (two persistent-profile launches in 30 seconds) can time out on a busy machine; it passes when re-run alone.
- An item's status survives a save in the 3-PI and Product views (where the field is hidden): checked by the e2e test "saving in the 3-PI and Product views keeps an item's status" in `dialogs.spec.js` (passes in all three engines). No unit test can catch a wiped status, because the wipe would happen in `dialogs.js`.

Still open for M6: nothing is saved between sessions yet (Export and Import are the only way to keep a roadmap).

### M6 design (decided)

Built on [storage-findings.md](storage-findings.md): `file://` pages in one browser profile share one storage area, and data survives moving or renaming a file.

- **Storage key per file.** Each page has a **file ID**, written by Save as HTML as `data-file-id` on the built-in data block (`<script type="application/json" id="embedded-data" data-file-id="...">`, 8 to 32 lowercase letters and digits, random). The keys are `safeRoadmap.v1[:<fileId>]` for the roadmap, the same key plus `.broken` for set-aside data, and plus `.view` for view settings (`storageKeys`). The released file has no file ID, so it uses `safeRoadmap.v1`. Two copies of the released file in one browser share that key, because they are the same file. Every Save as HTML copy gets a **new** file ID, so a re-shared copy is never hidden behind old saved data. The page reads only its own key, so the "several roadmaps in one profile" point in the storage findings needs no chooser. The embedded JSON stays exactly the export format, because the file ID is an attribute and not a data field.
- **Start-up order** (`chooseStart`):
  1. Readable saved data for this file wins.
  2. If there is none, built-in data is used.
  3. Otherwise the sample is shown, with the "This is sample data" note.

  Banner notes, in this order:
  - storage off
  - saved data unreadable (with the reason, and "Download the unreadable copy")
  - built-in data unreadable (still shown when saved data wins, because the file is faulty)
- **Broken saved data.** It is copied to the `.broken` key **before anything is saved**. If that copy fails, auto-save stays off for the session (the original is left in place under the main key) and the "storage off" note is shown. A newer schema version counts as unreadable, so an older page never overwrites it. A later broken load replaces the previous `.broken` copy.
- **Auto-save.** After every change, `storageText(data)` (compact, validated) is written 300 ms after the last change. Pending writes are flushed on `pagehide` and when the page becomes hidden. Undo and redo save too. Nothing is written at start-up until something changes, so opening a file never changes storage. A failed write shows the "storage off" note once, and the page keeps working.
- **Two tabs.** A `storage` event for this page's data key means another tab saved. Auto-save then stops in this tab and a non-dismissable "other-tab" note offers Reload, so neither tab overwrites the other without anyone noticing.
- **View settings** (`readViewSettings` and `viewSettingsText`: view, starting PI index, product count 3 to 12) are saved on change under `.view`. They are never part of export, import or Save as HTML. The starting PI is clamped on load.
- **Undo** history stays in memory only (section 1). Import, New empty roadmap and Reset to built-in data are each one undo step within the session (`commit(next, { replaced: true })`).
- **Save as HTML** (`pageWithData`). The page keeps a copy of its own text, taken at start-up **before the first draw** as `'<!DOCTYPE html>\n' + document.documentElement.outerHTML`. It replaces the single data block (refusing if there is not exactly one, or if it has unexpected attributes) and sets `<title>`, then downloads `htmlFileName(title, today)`. The file ID comes from `makeFileId(crypto.getRandomValues(...))`. The block sits **before** the code script. The code builds the block's opening text from pieces, so a search of the page finds only the real block (a build test checks this). Edits are never written back to the open file.
- **Reset to built-in data.** The button is shown only when the file has readable built-in data. After a confirmation it removes the saved key and replaces the roadmap with the built-in data (one undo step, which is saved again as usual).
- **New empty roadmap.** After a confirmation it replaces the roadmap with `emptyRoadmap(today)`. It is offered from the sample note and from the header.
- **Title.** Clicking the header title edits it in place. `Enter` confirms, `Escape` reverts, and a blank title is ignored (`setTitle`, one undo step). The title also sets the tab title and the export, Save as HTML and copy `<title>` names.

### M6 stages

| Stage | Model | Scope | Status |
|---|---|---|---|
| 1 | Opus | Design (above); pure `persist.js` (keys, `readBuiltIn`, `chooseStart`, `storageText`, view settings, `findBuiltIn`, `pageWithData`, `makeFileId`, `htmlFileName`, `bannerHtml`) with `tests/unit/persist.test.js`; empty `embedded-data` block in the template; build test; 11 mutation entries | Built |
| 2 | Sonnet (Opus if unsure about any data-loss case) | Page module `storage.js` (`pure: false`: safe `localStorage` read, write and remove that never throw, and an availability probe). Start-up in `main.js` using `chooseStart`, writing `brokenText` to `.broken` first, and the banner (`#banner`, buttons by `data-act`, Dismiss per note). Auto-save hooked into `commit`, undo, redo and keyboard nudges and drops (one `changed()` helper), with the 300 ms debounce and the flush on `pagehide` and `visibilitychange`. The `storage`-event pause, view settings, and `tests/e2e/persist.spec.js` (reload keeps edits, broken data set aside and downloadable, storage blocked shows the note, two tabs, view settings kept, undo saved) | Built; e2e passes in all three browsers |
| 3 | Sonnet | Header title editing, New empty roadmap (confirm), Save as HTML (download, and an e2e test that opens the downloaded copy and finds its data and its own key), Reset to built-in data (confirm, shown only with built-in data), help note text, `tests/e2e/persist.spec.js` additions | Done |
| Close | Opus, short | Review, update `requirements.md` (key decision), `data-model.md` (`data-file-id`), storage findings decisions, `README.md`, `CLAUDE.md`, commit | Done |

### M6 as built (summary)

Every decision about what to load, save, set aside or copy is in pure `persist.js` (unit-tested, with 11 mutation entries). `storage.js` only moves strings and cannot throw, and `main.js` wires them together. Opening a page never writes to storage; the first change does. Unreadable data is set aside before anything else is written, and if that fails nothing is written at all.

Review notes from the close-out:
- Known limit: edits made in a tab after the "other tab" note are not saved. The note says so and cannot be dismissed, and reloading picks up the other tab's work.
- Known limit: clearing all storage from another tab (`localStorage.clear()`, which reports no key) does not pause this tab; it simply saves again on its next change.
- A Save as HTML copy is made from the page as it was at start-up, so anything a browser extension had added to the page by then would be copied too.
- Commits from the sandbox sometimes leave `.git/HEAD.lock` behind; delete it by hand if git complains.

### M6 stage 3 as built

- **Title:** the header title is a button; clicking it shows a text box (`#title-input`, 120 characters). `Enter` or leaving the box keeps the title, `Escape` puts the old one back, a blank or unchanged title does nothing, a too-long one shows a notice. One undo step through `setTitle`.
- **New empty** (header button, and the sample note's button): `askConfirm`, then `emptyRoadmap(today)` as one undo step. The confirm dialog was made general: `dialogs.askConfirm(text, okLabel, danger, run)` (Delete uses it too and its button label is reset every time).
- **Save as HTML:** header button. `pageText` is taken at start-up before the first draw; `pageWithData` replaces the data block and `<title>`, with a new file ID from `crypto.getRandomValues`. The download is `title-date.html`. A failure shows a notice.
- **Reset:** the header button is shown only when the page has readable built-in data. After confirmation it removes the saved key and commits the built-in data (one undo step, saved again as usual).
- **Verification:** 302 unit and build tests pass. `tests/e2e/share.spec.js` has to be run on Windows.

### M6 stage 2 as built

- **`storage.js`** (page): `createStorage()` probes `localStorage` once and returns `{ ok, get, set, remove }`, none of which can throw.
- **`main.js`**:
  - Start-up reads the built-in block, the file ID and the saved text, then calls `chooseStart` and `readViewSettings`. Unreadable saved text is copied to `.broken` first; if that fails, saving is off for the session.
  - `changed()` is called after every accepted change (`commit`, drag, nudge, undo, redo) and writes after 300 ms. `pagehide` and a hidden page flush at once. Opening the page writes nothing.
  - Dropping the sample note on the first edit is part of `changed()`.
  - The `storage` event for this page's key turns saving off and shows the "other tab" note.
  - Banner buttons: Dismiss, Reload, Download the unreadable copy (a `.txt` file) and New empty roadmap (no confirmation yet, one undo step; stage 3 adds the confirmation and the header button).
  - View settings are saved on each view, starting-PI or product-count change.
- **Verification:** 302 unit and build tests pass; the build is valid. `tests/e2e/persist.spec.js` passes in Chromium, Firefox and WebKit (run on Windows). The page code cannot be unit-tested, so no mutation entries were added.

### M6 stage 1 as built

- `src/app/persist.js` (pure, after `forms.js` in `modules.js`) holds every persistence decision. Page code only moves strings between it and the browser.
- `index.template.html` has `<script type="application/json" id="embedded-data"></script>` just before the code script. The build test checks there is exactly one block, that it is empty, that it comes before the code, and that `findBuiltIn` finds it.
- Verification: 302 unit and build tests pass. The mutation check has 76 entries, all caught (11 new: shared key, file ID check, built-in winning over saved data, broken data not set aside, storage failure not reported, reason and copy title escaping, extra or second data block, other-tab dismissable, product count range).

## 11. Risks

| Risk | Mitigation |
|---|---|
| Rule regressions while restructuring | Rules extracted as pure functions with tests **before** touching the UI (M2) |
| Date arithmetic across time zones/DST | Use UTC day numbers only (as the prototype does); never local `Date` maths |
| Dense roadmaps get unreadable | Lane packing, range-based rendering, configurable product range; revisit zoom if needed |
| Data loss (cleared browser storage) | Persistent reminder to export; export includes everything |
| Browser storage unreliable for files opened from disk (shared between files, lost when a file moves, blocked for downloads) | Checked per browser at the start of M4 (section 4.1), before the persistence design is fixed; export/import remains the fallback |
| Funding colours failing contrast (e.g. yellow) | Text colour is chosen by APCA (black or white, whichever scores as more readable); text on any colour scores at least Lc 54; done in M7 |
| Scope creep (dependencies, teams, WSJF) | Explicitly out of scope for v1; listed in section 12.5 |

## 12. Decisions and rules

### 12.1 Decisions

1. A new feature or enabler defaults to the **currently highlighted epic** (if one is selected), otherwise the first epic. Its funding source follows that epic.
2. Users can **set their own item ID**; uniqueness is enforced. A **separate Jira key field** holds external references.
3. In the **Single PI view, drag and resize snap to sprints**.
4. PIs with no data are **always shown**.
5. Epics **always end at the end of a PI** (and start at the start of one). No mid-PI epics.
6. `Escape` clears the selection. There is no cancel-drag gesture; undo covers mistakes.
7. Team swimlanes: future version, **Single PI view only**.
8. Sprints are **2 weeks** by default, with an **Innovation and Planning (IP) sprint** as the last sprint of every PI. Work planned in the IP sprint **gives a warning but is allowed** (see 12.3).
9. A feature or enabler that is **off a sprint boundary** (from an import or a move in the 3-PI view) is **shown exactly as it is** in the Single PI view and only snaps to sprints the next time it is moved. A resize snaps only the dragged edge (decided 21 December 2026).
10. The roadmap has an **editable title**, included in export/import.
11. **Save as HTML** produces a copy of the page with the current (or just-imported) roadmap built in as default data.
12. **Conflict between built-in and saved data:** saved data wins, with a **Reset to built-in data** button.
13. **Undo/redo is multi-step** (last 50 steps, in memory only), not single-step.
14. **Browser storage for files opened from disk is checked first** (section 4.1), at the start of M4, and its findings decide the M6 storage design.
15. **End-to-end tests use Playwright** as a dev dependency, run with `npm run test:e2e`; `npm test` stays dependency-free (section 9).
16. **Releases are GitHub releases** with the compiled `safe-roadmap.html` attached, containing no built-in data. Save as HTML copies are for sharing one user's roadmap with other users and are never part of a release.
17. **Safari is not a supported browser for now** (decided 21 December 2026; see 12.4). The M7 cross-browser pass and the manual storage checks cover Chrome and Edge.
18. **Themes** (24 December 2026): Light, Dark, Terminal and Atomic. The choice is a per-browser preference (`safeRoadmap.theme`), never part of the roadmap. A theme is one entry in `themes.js` plus one CSS block; funding colours are tinted per theme in `layout.js`. Printing uses Light. Details: requirements.md "Themes".
19. **Pinned rows** (28 December 2026, issue #4): header and PI rows always pinned; Milestones and Epics pinnable, off by default, a per-browser choice (`safeRoadmap.pins`), never part of the roadmap; at most 45% of the window, Epics let go first (70% by default and settable from M9, see 20). The need-by connector behaves the same pinned or not: drawn in full over the pinned rows and kept on both ends while scrolling (29 December 2026). No row pins or unpins during a drag. Safari before 16 is not a target (`overflow: clip`). Details: requirements.md "Pinned rows".
20. **User settings** (31 December 2026, M9): a Settings dialog from a gear in the header holds Theme (moved from the header), gap between features and enablers (0 to 18 px, default 0 px since 2 January 2027), pinned rows limit (default 70%, 30% to 70%, settled by testing 1 January 2027) and length of a new feature or enabler (1 sprint, 2 sprints, half PI, 1 PI; default 2 sprints). All per browser, never in the roadmap. In gaps under 10 px the need-by marker overlaps the bar's top edge (option C). Printing uses the gap but always Light. New epics still cover one full PI. Confirmed 1 January 2027 with a prototype: the dialog opens at the top right under the gear; "whole PI" stops before the IP sprint; "half a PI" rounds down; "2 sprints" follows each PI's sprint grid. Details: requirements.md "User settings".

### 12.2 Sprint definition

- Each PI is split into sprints of a configurable length (default **2 weeks**, set per PI in the PI dates dialog), counted from the PI start.
- The **last sprint of the PI is the IP sprint** and is the final `sprintWeeks` before the PI end date. Delivery sprints run from the PI start; any leftover days (when the PI is not a whole number of sprints) are absorbed by the last delivery sprint, so sprints always fill the PI exactly. A PI too short to hold at least one delivery sprint plus the IP sprint has no IP sprint.
- Features snap to whole sprints in the Single PI view. A feature can span several sprints but not leave its PI.
- In the 3-PI and Product views dragging and resizing snaps to **weeks** (decided 21 December 2026). Weeks are counted from each **sprint** start, not the PI start, so every sprint edge (including the IP sprint) is also a week edge; a sprint's last week takes any leftover days. No week lines are drawn while dragging.
- Resizing snaps only the dragged edge; the other edge stays where it was, even off the grid (decided 21 December 2026).

### 12.3 IP sprint warning behaviour

- The Single PI view shows the IP sprint as a labelled, lightly shaded band ("IP") in the week/sprint header and across the board.
- A feature or enabler that **overlaps the IP sprint** gets a warning marker (⚠) and a tooltip line "Planned in the IP sprint". Saving or dropping it is **never blocked**.
- The warning is advisory only: it is not a validation error, so it never blocks import, save or auto-load. The item dialog shows the same message as a non-blocking notice.
- The warning is shown in the Single PI view only (sprints are not shown in the other views). Epics and milestones never trigger it.

### 12.4 Open questions

None blocking M4. Still to decide before the milestone that needs it:
- Which browsers are supported: **decided 21 December 2026 — Safari is not supported for now.** The M7 cross-browser pass and the manual storage checks cover Chrome and Edge; Playwright's Chromium, Firefox and WebKit engines still run for the automated end-to-end tests.
- Storage key and conflict rule: **decided** in section 10, "M6 design" (a random file ID per Save as HTML copy; saved data wins). Manual storage checks in real Chrome and Edge (including a downloaded copy) are still open; see [storage-findings.md](storage-findings.md).
- User settings (M9): **all settled on 1 January 2027**, including the pinned rows limit (default 70%, range 30% to 70%).

### 12.5 Later ideas (not v1)

Dependencies as arrows, team swimlanes (Single PI only), WSJF/size fields, CSV import from Jira, print/PDF export, shareable read-only snapshot.
