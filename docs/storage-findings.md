# Browser storage findings (`file://` pages)

Plan section 4.1. Automated with Playwright (`tests/e2e/storage.spec.js`, fresh profiles, run 2026-12-17). Checked by hand in installed Chrome and Edge on Windows on 23 December 2026 (last column).

## Results

| Question | Chromium | Firefox | WebKit | By hand (Chrome, Edge) |
|---|---|---|---|---|
| 1. Survives reload | Kept | Kept | Kept | Pass in Chrome and Edge |
| 1. Survives full browser restart | Kept | Kept | Kept | Pass in Chrome and Edge |
| 2. Two files in different folders | **Shared** | **Shared** | **Shared** | Pass in Chrome and Edge |
| 3. File moved or renamed | Kept | Kept | Kept | Pass in Chrome and Edge |
| 4. Copy in a Downloads-style folder | Available | Available | Available | Pass in Chrome and Edge with a genuinely downloaded copy (Mark of the Web) |
| 5. New private context | Starts empty | Starts empty | Starts empty | Pass in Chrome and Edge |

## What this means

- **Storage works** for `file://` pages in all three engines, across reload and restart.
- **All files share one storage area** per browser profile. Two roadmap files, or a released file and a Save as HTML copy, would read and overwrite each other's `localStorage` entry if they used the same key.
- Because the area is shared and survives moving or renaming, the file location cannot identify a roadmap. Data would follow the browser, not the file.
- Private windows start empty and lose data on close, as expected.

## Decisions

1. **Storage key (settled in M6):** `safeRoadmap.v1` for the released file and `safeRoadmap.v1:<fileId>` for each Save as HTML copy, with a random file ID written as an attribute of the built-in data block (not in the roadmap data). See [data-model.md](data-model.md) and implementation plan section 10, "M6 design".
2. **Several roadmaps in one profile (settled in M6):** each page reads only its own key, so no chooser is needed. Two copies of the released file in one profile share a key, because they are the same file.
3. **Warning (built in M6):** show a short notice when a storage write fails or storage is unavailable (private windows, blocked storage), saying that work is not being kept and to use Export. Export and import stay the dependable way to keep work.

## Done by hand

Q1 to Q5 passed in the installed Chrome and Edge on Windows (23 December 2026), including a genuinely downloaded Save as HTML copy. Import and Export also passed there with the real download location and the real file picker. Safari is not supported for now (decided 21 December 2026). `E2E_EDGE=1 npm run test:e2e` runs the automated suite in the installed Edge with a fresh profile.
