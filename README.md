# SAFe Roadmap

A standalone, single-file HTML tool for planning SAFe epics, features and technical enablers on a roadmap. No server or build step: open the page in a browser.

> **Status:** feature-complete and being prepared for its first release (milestone M8). It shows all three views with drag, resize, undo/redo, editing dialogs (items, funding sources, PI dates) and import/export of JSON files. It saves automatically in your browser and can download a copy of itself with your roadmap built in (Save as HTML) to share. Browser storage is lost if browser data is cleared, so export important work. See [docs/implementation-plan.md](docs/implementation-plan.md).

![The roadmap in the Single PI view](docs/images/01-overview.png)

## Using it

**New here? Read the [user guide](docs/user-guide.md).** It explains every feature in plain language, with pictures. To try Import, use [`docs/sample-roadmap.json`](docs/sample-roadmap.json).

In short: open `safe-roadmap.html` in Chrome or Edge, drag things to plan, double-click to edit, and use **Export** to keep a copy of your work.

## Views

One dataset, shown at three zoom levels:

| View | Range | Time axis |
|---|---|---|
| Single PI | 1 PI (about 3-4 months) | Weeks, with status icons |
| PI roadmap | 3 PIs | Months |
| Product roadmap | 6+ PIs (18-36 months) | Quarters |

## Roadmap rows (top to bottom)

1. Month / year
2. PI (custom start and end dates)
3. Milestones and deliverables
4. Epics (snap to whole PIs)
5. Features and technical enablers (each within a single PI)

Everything is draggable. Double-click any item (or focus it and press Enter) to edit its details. Use the header buttons for funding sources, PI dates, import and export.

## Repository layout

| Path | Purpose |
|---|---|
| `src/ui-prototype/` | Clickable HTML prototypes (`index.html` is the roadmap prototype) |
| `src/app/` | The real tool's source modules, template and styles (built into one HTML file) |
| `scripts/` | `build.js`, the build script (no dependencies), `e2e.js`, and the tools that make the documentation files (see [docs/dev-guide.md](docs/dev-guide.md)) |
| `docs/` | [User guide](docs/user-guide.md) (with its pictures in `docs/images/`), sample roadmap file, requirements, decisions, data model, implementation plan |
| `tests/` | Test plan and test cases |
| `skills/` | Reusable Claude skills for this project |
| `CLAUDE.md` | Context and conventions for AI assistants |

## Try the prototype

Open `src/ui-prototype/index.html` in a modern browser. Prototype data is held in memory and resets on reload.

## Develop

Requires Node 20 or newer. There are no dependencies to install.

```powershell
npm test
npm run build
```

`npm run build` assembles `src/app/` into one self-contained file, `dist/safe-roadmap.html` (not committed). Milestones M1 to M7 of the [plan](docs/implementation-plan.md) are done; the built page is the real tool, and the prototype above is its behavioural reference.

## Licence

MIT. See [LICENSE](LICENSE).
