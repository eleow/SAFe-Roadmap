# Tests

Automated tests use Node's built-in test runner (`node:test`), so there is **nothing to install**. Node 20 or newer is required (developed on Node 24).

```powershell
npm test
```

## Layout

| Folder | What it tests |
|---|---|
| `unit/` | The pure modules in `src/app/` (no DOM): `dates`, `pis` (sprints and snapping), `rules` (validation, IDs), `selectors`, `ops` (edits), `serialize` (import/export), `format` (escaping, colours), `layout` (positions, and the pinned-row rules in `pins.test.js`), `render` (HTML text, including the rule that user text can never become markup), `drag` (pointer to days, drag previews, the shortened notice, keyboard nudging), `history` (undo/redo), `inspect` (selection links, connector pairs, tooltip text) `forms` (dialog HTML escaping, reading values back, delete warnings) and `funding-form` (funding sources dialog), `pi-form` (PI dates dialog), `import-form` (import dialog) and `persist` (storage keys, start-up choice, broken saved data, view settings, Save as HTML page text, banner). Also `purity.test.js` (fails if a pure module touches the browser or a source file is not in `modules.js`) and `parity.test.js` (compares the new rules with the approved prototype over thousands of inputs). |
| `build/` | `scripts/build.js`: output is one self-contained HTML file, no external requests, modules in order, deterministic, and the build refuses unsafe input (a literal `</script`, missing files, bad template). |
| `helpers/` | `load.js` loads the pure modules into an empty sandbox (no `document`, `window` or `localStorage`), using the same module list as the build; it copies data across the sandbox boundary so `deepStrictEqual` works. `fixtures.js` gives each test a fresh copy of the sample roadmap. |

## Adding a test for a new pure function

1. Add the module to `src/app/modules.js` with `pure: true`.
2. Create `tests/unit/<module>.test.js` and call `loadPure()` to get its functions.
3. Run `npm test`.

## End-to-end tests (Playwright)

```powershell
npm install                                  # once, installs the Playwright dev dependency
npx playwright install chromium firefox webkit   # once
npm run test:e2e                             # builds, then runs tests/e2e/ in all three browsers
```

Set `E2E_EDGE=1` to add the installed Edge. Playwright is a dev dependency only; `npm test` stays dependency-free.

| File | What it tests |
|---|---|
| `e2e/storage.spec.js` | The `file://` storage check (plan section 4.1); prints `FINDING` lines for `docs/storage-findings.md` |
| `e2e/positions.spec.js` | Positions of every item in eight view/starting-PI cases, compared with the approved prototype (replaces the one-off M3 check) |
| `e2e/interact.spec.js` | Click-to-highlight and `Escape`, hover tooltip, need-by connector, keyboard focus and arrow-key nudging |
| `e2e/dialogs.spec.js` | The item dialog: open by double-click and `Enter`, save as one undo step, Cancel/`Escape`, live ID check, rename keeps links and highlight, PI and type rules, Single-PI-only status and IP notice, status kept when saving from views that hide it, add buttons, delete confirmation and undo |
| `e2e/funding.spec.js` | The funding sources dialog: add, blocked removal with its reason, empty and duplicate names, Cancel/`Escape`, no undo step when nothing changed |
| `e2e/pis.spec.js` | The PI dates dialog: one row per PI, rename saves at once, the list of items that would move with Back and confirm, errors, Add proposing the next PI, last PI cannot be removed |
| `e2e/import-export.spec.js` | Export download, import summary, Cancel, confirm as one undo step, export-import round trip, bad files, the 10-problem limit, same file twice |
| `e2e/persist.spec.js` | Auto-save and reload, undo and nudge saved, view settings kept and not exported, import saved, broken or newer-version saved data set aside and downloadable, blocked or full storage, two tabs |
| `e2e/share.spec.js` | Title editing, New empty (with confirmation), Save as HTML (copy opens with its data under its own key, copy of a copy, hostile text), Reset to built-in data |
| `unit/docs.test.js` | The documentation: `docs/sample-roadmap.json` is current and imports, every picture in `docs/user-guide.md` exists and is used, each numbered list matches the circles in its picture, and the guide's links work |
| `e2e/keyboard.spec.js` | Keyboard-only operation: Tab order through the header, view tabs, renaming the title, editing, adding, highlighting (`Space`), deleting (the safe choice is the default; the focus lands on the `+ Add` button) and undoing, header dialogs returning the focus, the keyboard never leaving an open dialog, editing dates as the keyboard route to resizing, and the focus ring colour on every kind of control |
| `e2e/large-data.spec.js` | A 600-feature roadmap (about 690 items, built by `helpers/bigdata.js`) imported on the built page: every view draws within 3 s, a drag redraws within 400 ms per step and ends as one undo step, and the big roadmap is saved and reloads. Prints `LARGE` timing lines. The pure part is `unit/large-data.test.js` (validate, export/import, layout, render and drag previews inside a 250 ms budget each) |
| `e2e/sticky.spec.js` | The sticky header: header and PI rows stay at the top in every view, Milestones and Epics pin on request and stack under each other, a short window lets Epics go first and then Milestones, the choice is kept per browser and kept out of the roadmap and exports, pinned rows hide what scrolls under them in every theme, a need-by connector is drawn in full over them and still meets both ends after a scroll, the bottom edge appears only once the lowest pinned row has reached its place, keyboard focus is not left hidden, drag, resize, highlight and edit still work in pinned rows, and a row that grows during a drag stays pinned until the drop. The pure part is `unit/pins.test.js` |
| `e2e/drag.spec.js` | Drag and resize on the built page: sprint snapping, week snapping (only the dragged edge moves), whole-PI epics, staying in one PI, milestones by day, live preview, click versus drag, pointer capture over the toolbar, multi-step undo/redo |

## Planned (later milestones)

- A manual visual checklist built from `docs/requirements.md` (M7)

## Checking the tests can fail

A passing suite only means something if it would fail when the code is wrong. `tests/helpers/mutate.js` checks that:

```powershell
node tests/helpers/mutate.js
```

It introduces one deliberate bug at a time (wrong positions, missing warnings, a place where text is not escaped, an unvalidated colour...), runs the tests, restores the file, and reports any bug the tests did **not** catch. Each entry copies the exact source text to change, so nothing is retyped; if the text can no longer be found the run fails, and it refuses to start if the tests already fail. When you add a rule worth protecting, add an entry. All 106 current entries are caught. Behaviour that only shows on a real page (the connector being drawn again after a scroll, the bottom edge of the pinned rows) is covered by `e2e/sticky.spec.js` instead.
