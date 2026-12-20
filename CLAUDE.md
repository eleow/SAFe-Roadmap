# CLAUDE.md

A single self-contained HTML SAFe roadmap tool (no backend, no external dependencies). Source in `src/app/`, assembled by `scripts/build.js` into `dist/safe-roadmap.html`. The prototype `src/ui-prototype/index.html` is the behavioural reference.

**Status:** M1 to M4 done (Playwright, `file://` storage check in `docs/storage-findings.md`, drag, resize, undo/redo, highlight, tooltip, need-by connector, keyboard nudging). M5 (dialogs: item, funding sources, PI dates, import and export) done, all Playwright specs pass in three browsers. M6 (persistence) in progress: stages 1 (design, pure `persist.js`) and 2 (auto-save, loading, banner) built, e2e green; stage 3 (title editing, New empty with confirmation, Save as HTML, Reset) and close-out done; M6 (persistence) done. Next: M7 (hardening). Details in `implementation-plan.md` section 10, "M6 design" and "M6 stages". Keep the plan's status line and section 12 current.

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
- All edits through `ops.js`; all user text through `escapeHtml()`; every `src/app/*.js` listed in `modules.js`.
- Type letters are **F** (Feature) and **T** (Technical enabler), never "E". Fill colour means funding source only.
- British English in UI text and docs. Never commit `.claude/settings.local.json` or "Save as HTML" copies.
