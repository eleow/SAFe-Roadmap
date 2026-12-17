# CLAUDE.md

Context for AI assistants working in this repository.

## What this is

A standalone single-file HTML SAFe roadmap tool (no backend, no build step). Currently at UI-prototype stage in `src/ui-prototype/index.html`. The implementation plan in `docs/implementation-plan.md` (milestones M1-M8) is approved and in progress. Keep its status line and section 12 (decisions) current as milestones complete.

Agreed requirements and decisions live in `docs/requirements.md`. Keep that file current when decisions change. The data shape is in `docs/data-model.md`.

## Build and test

- `npm test` runs the Node built-in tests (no dependencies; keep it that way). `npm run build` writes `dist/safe-roadmap.html` (git-ignored).
- End-to-end tests use Playwright (dev dependency only, never shipped), in `tests/e2e/`, run with `npm run test:e2e` against the built file opened as `file://`. Set up at the start of M4.
- Releases are GitHub releases with the compiled `dist/safe-roadmap.html` attached (no built-in data). Never commit or release "Save as HTML" copies; they hold user data for sharing.
- Source for the real tool is in `src/app/`. **Every `.js` file there must be listed in `src/app/modules.js`** (in load order, with `pure: true|false`); a test enforces this.
- Modules marked `pure: true` must not touch the DOM or browser globals (a test enforces this). Put logic there so it can be unit-tested; keep page code in `pure: false` modules.
- Never put a literal `</script` or `<!--` in source; the build refuses it.
- The prototype in `src/ui-prototype/` is the behavioural reference. M2 ported its rules into the pure modules; `tests/unit/parity.test.js` compares the two, so do not change a rule in one without the other (or record the difference in that test).
- All edits go through `src/app/ops.js` (never change data in place). Each returns `{ok, data}` or `{ok:false, errors}` and has passed `validateRoadmap`. Add new rules to `rules.js` so import, loading and editing share them.
- Drawing is three layers: `layout.js` (pure: data to a positioned model), `render.js` (pure: model to HTML text), `main.js` (the only browser-only file). Put positioning rules in `layout.js` so they are testable.
- **Every piece of user text must go through `escapeHtml()` in `render.js`**, colours through `safeColour()`, numbers through `cssNumber()`. A test fails if the HTML contains any element or attribute the app did not write. Never build HTML from user text any other way, and never use `innerHTML` with unescaped data.
- `node tests/helpers/mutate.js` introduces deliberate bugs one by one to check the tests catch them. Add an entry when you add a rule worth protecting.
- Milestone status: M1 (scaffold), M2 (core domain) and M3 (static board) are done. Next is M4: first Playwright setup and the browser storage check for `file://` pages (plan section 4.1, results in `docs/storage-findings.md`), then interaction (drag, resize, hover, highlight, undo). See `docs/implementation-plan.md`.

## Layout

- `src/ui-prototype/`: HTML prototypes. `index.html` is the roadmap; `hatch-options.html` was a one-off design aid.
- `src/app/`: source of the real tool (modules, template, styles). `scripts/build.js` assembles it.
- `docs/`: requirements, data model, implementation plan
- `tests/`: test plan and cases
- `skills/`: reusable Claude skills for this project

## Key rules (do not regress)

- One dataset, three views: Single PI (weeks), 3-PI (months), Product (quarters).
- Rows top to bottom: month/year, PI, milestones & deliverables, epics, features & enablers.
- Fill colour means **funding source** only. Each epic and feature has exactly one funding source; milestones and deliverables have none. Sources are configurable (name + colour). Defaults: B1 violet, B2 blue, B3 green, B4 yellow, B5 orange.
- Type: **F** = Feature, **T** = Technical enabler (never "E", which was confused with Epic). Technical enablers are drawn with a faint white cross-hatch.
- Status (not started / in progress / done / at risk) shows **only in the Single PI view**.
- Epics always start at a PI start and end at a PI end (never mid-PI). Features and enablers must sit inside one PI.
- Single PI view: drag/resize of features and enablers snaps to sprints (default 2 weeks, per PI). Other views snap by day.
- The last sprint of every PI is the IP (Innovation and Planning) sprint. Work planned in it shows a warning (advisory, never blocks). Items off a sprint boundary are shown as is until next moved.
- PIs with no data are always shown.
- Item IDs are user-editable (1 to 30 letters/digits/dot/dash/underscore) and must be unique across all item types, case-insensitively; renaming an ID updates every link to it. Jira key is a separate optional field and is not checked for uniqueness.
- Built-in vs saved data: saved browser data wins, with a "Reset to built-in data" button.
- New feature defaults to the highlighted epic (else the first epic). `Escape` clears the selection; there is no cancel-drag, undo covers mistakes. Undo/redo is multi-step (last 50 steps, in memory only; a whole drag is one step).
- Team swimlanes are a future feature for the Single PI view only, never 3-PI or Product.
- Epics-to-features is many-to-many, shown only by highlighting on selection. No coloured stripes or chips for epics on features.
- Need-by date on features, optionally linked to a milestone/deliverable. The connector appears on hover only. Finishing after need-by shows a red LATE tag.
- Everything is draggable; double-click opens an editable details dialog.
- PI dates are fully custom (editable start and end per PI).
- The roadmap title is editable and is part of the export/import data.
- "Save as HTML" downloads a copy of the page with the current roadmap embedded (`<script type="application/json" id="embedded-data">`) as default data; a page cannot overwrite its own file, so it is always a copy. Bad embedded data falls back to sample data with a banner.
- Persistence (planned): localStorage plus JSON import/export.

## Conventions

- Keep the tool a single self-contained HTML file with no external dependencies.
- Use British English in UI text and docs.
- Never commit `.claude/settings.local.json`.
