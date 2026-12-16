# Tests

Automated tests use Node's built-in test runner (`node:test`), so there is **nothing to install**. Node 20 or newer is required (developed on Node 24).

```powershell
npm test
```

## Layout

| Folder | What it tests |
|---|---|
| `unit/` | The pure modules in `src/app/` (no DOM): `dates`, `pis` (sprints and snapping), `rules` (validation, IDs), `selectors`, `ops` (edits), `serialize` (import/export). Also `purity.test.js` (fails if a pure module touches the browser or a source file is not in `modules.js`) and `parity.test.js` (compares the new rules with the approved prototype over thousands of inputs). |
| `build/` | `scripts/build.js`: output is one self-contained HTML file, no external requests, modules in order, deterministic, and the build refuses unsafe input (a literal `</script`, missing files, bad template). |
| `helpers/` | `load.js` loads the pure modules into an empty sandbox (no `document`, `window` or `localStorage`), using the same module list as the build; it copies data across the sandbox boundary so `deepStrictEqual` works. `fixtures.js` gives each test a fresh copy of the sample roadmap. |

## Adding a test for a new pure function

1. Add the module to `src/app/modules.js` with `pure: true`.
2. Create `tests/unit/<module>.test.js` and call `loadPure()` to get its functions.
3. Run `npm test`.

## Planned (later milestones)

- Playwright end-to-end tests for dragging, resizing and dialogs (M4 onwards)
- A manual visual checklist built from `docs/requirements.md` (M7)

## Checking the tests can fail

The suite was verified by breaking the code on purpose (a DOM call in a pure module, an off-by-one in `addDays`, an unlisted source file); each was caught. When adding tests, do the same quick check so a green run means something.
