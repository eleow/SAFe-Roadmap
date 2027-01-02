# CLAUDE.md

A single self-contained HTML SAFe roadmap tool (no backend, no external dependencies). Source in `src/app/`, assembled by `scripts/build.js` into `dist/safe-roadmap.html`. The prototype `src/ui-prototype/index.html` is the behavioural reference.

**Status:** M1 to M6 done (Playwright, `file://` storage check in `docs/storage-findings.md`, drag, resize, undo/redo, highlight, tooltip, need-by connector, keyboard nudging; M5 dialogs: item, funding sources, PI dates, import and export, all Playwright specs pass in three browsers; M6 persistence: auto-save, loading, broken-data banner, title editing, New empty with confirmation, Save as HTML, Reset). Week snapping in the 3-PI and Product views is done (weeks counted from sprint edges; a resize snaps only the dragged edge). The sticky header (issue #4) is done: header and PI rows always pinned, Milestones and Epics pinnable per browser (`PINNED_MAX_FRACTION` in `layout.js`, rules in `docs/requirements.md` "Pinned rows"). **M7 (hardening) is done:** text colour on funding colours is chosen by APCA (at least Lc 54 on any colour), and a 600-feature large-data check exists (`tests/unit/large-data.test.js`, `tests/e2e/large-data.spec.js`); keyboard-only operation is covered by `tests/e2e/keyboard.spec.js` (`Space` highlights; focus ring `--focus`); the manual Chrome and Edge storage, import and export checks passed. M8 (release) is done: `v0.1.0` is published on GitHub. **M9 (user settings) is done** on branch `user-settings`, as v0.3.0 (not yet merged or released): a Settings dialog behind the gear in the header holds Theme, gap between feature lanes (default 0 px), pinned rows limit (default 70%, `PINNED_MAX_FRACTION`) and the length of a new feature or enabler (`settings.js`, rules in `docs/requirements.md` "User settings"); see `implementation-plan.md` "M9 design" and "M9 stages". The user guide (`docs/user-guide.md`, pictures in `docs/images/` made by `scripts/guide-images.js`) and `docs/sample-roadmap.json` were released with it. Details in `implementation-plan.md` section 10, "M6 design" and "M6 stages". Keep the plan's status line and section 12 current.

## Read when needed

| Working on | Read |
|---|---|
| Any code change, tests, build, release | `docs/dev-guide.md` |
| Product rules and agreed decisions | `docs/requirements.md` (update it when a decision changes) |
| Data shape, import/export format | `docs/data-model.md` |
| Milestones, scope, open questions | `docs/implementation-plan.md` |
| Tests layout | `tests/README.md` |

## Always

- `npm test` must pass before committing.
- A new theme: one entry in `themes.js` and one `:root[data-theme="id"]` block at the end of `styles.css`; no colour, radius or font is written directly in a rule.
- All edits through `ops.js`; all user text through `escapeHtml()`; every `src/app/*.js` listed in `modules.js`.
- Type letters are **F** (Feature) and **T** (Technical enabler), never "E". Fill colour means funding source only.
- British English in UI text and docs. Never commit `.claude/settings.local.json` or "Save as HTML" copies.
