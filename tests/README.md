# Tests

Automated tests use Node's built-in test runner (`node:test`), so there is **nothing to install**. Node 20 or newer is required (developed on Node 24).

```powershell
npm test
```

## Layout

| Folder | What it tests |
|---|---|
| `unit/` | The pure modules in `src/app/` (no DOM): `dates`, `pis` (sprints and snapping), `rules` (validation, IDs), `selectors`, `ops` (edits), `serialize` (import/export), `format` (escaping, colours), `layout` (positions) and `render` (HTML text, including the rule that user text can never become markup). Also `purity.test.js` (fails if a pure module touches the browser or a source file is not in `modules.js`) and `parity.test.js` (compares the new rules with the approved prototype over thousands of inputs). |
| `build/` | `scripts/build.js`: output is one self-contained HTML file, no external requests, modules in order, deterministic, and the build refuses unsafe input (a literal `</script`, missing files, bad template). |
| `helpers/` | `load.js` loads the pure modules into an empty sandbox (no `document`, `window` or `localStorage`), using the same module list as the build; it copies data across the sandbox boundary so `deepStrictEqual` works. `fixtures.js` gives each test a fresh copy of the sample roadmap. |

## Adding a test for a new pure function

1. Add the module to `src/app/modules.js` with `pure: true`.
2. Create `tests/unit/<module>.test.js` and call `loadPure()` to get its functions.
3. Run `npm test`.

## Planned (later milestones)

- Playwright end-to-end tests in `tests/e2e/` (set up at the start of M4): dragging, resizing, dialogs, persistence and the browser storage check for `file://` pages. Playwright is a dev dependency only; it runs with `npm run test:e2e` (builds first, then opens `dist/safe-roadmap.html` from disk). `npm test` stays dependency-free.
- A manual visual checklist built from `docs/requirements.md` (M7)

## Checking the tests can fail

A passing suite only means something if it would fail when the code is wrong. `tests/helpers/mutate.js` checks that:

```powershell
node tests/helpers/mutate.js
```

It introduces one deliberate bug at a time (wrong positions, missing warnings, a place where text is not escaped, an unvalidated colour...), runs the tests, restores the file, and reports any bug the tests did **not** catch. Each entry copies the exact source text to change, so nothing is retyped; if the text can no longer be found the run fails, and it refuses to start if the tests already fail. When you add a rule worth protecting, add an entry. All 21 current entries are caught.
