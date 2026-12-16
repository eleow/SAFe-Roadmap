# SAFe Roadmap

A standalone, single-file HTML tool for planning SAFe epics, features and technical enablers on a roadmap. No server or build step: open the page in a browser.

> **Status:** UI prototype only. The implementation plan is drafted and awaiting approval. See [docs/implementation-plan.md](docs/implementation-plan.md).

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

Everything is draggable. Double-click any item to edit its details.

## Repository layout

| Path | Purpose |
|---|---|
| `src/ui-prototype/` | Clickable HTML prototypes (`index.html` is the roadmap prototype) |
| `src/app/` | The real tool's source modules, template and styles (built into one HTML file) |
| `scripts/` | `build.js`, the build script (no dependencies) |
| `docs/` | Requirements, decisions, data model, implementation plan |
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

`npm run build` assembles `src/app/` into one self-contained file, `dist/safe-roadmap.html` (not committed). The app is still a scaffold (milestone M1 of the [plan](docs/implementation-plan.md)); the working UI is the prototype above.

## Licence

MIT. See [LICENSE](LICENSE).
