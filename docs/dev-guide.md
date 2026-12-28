# Developer guide

Detailed rules for changing the code. `CLAUDE.md` links here; read the section for the area you are working on.

## Build and test

- `npm test` runs the Node built-in unit and build tests. No dependencies; keep it that way.
- `npm run build` writes `dist/safe-roadmap.html` (git-ignored).
- End-to-end tests use Playwright (dev dependency only, never shipped) in `tests/e2e/`, run with `npm run test:e2e` against the built file opened as `file://`.
- `node tests/helpers/mutate.js` introduces deliberate bugs one by one to check the tests catch them. Add an entry when you add a rule worth protecting.
- Never put a literal `</script` or `<!--` in source; the build refuses it.

More: `tests/README.md`.

## Documentation files made by scripts

Some files in `docs/` are generated from the app's own code, so they cannot drift from what the app does. Each has a test that fails when the file is out of date.

| File | Make it with | Notes |
|---|---|---|
| `docs/sample-roadmap.json` | `node scripts/sample-json.js` | The sample roadmap in export format, for trying Import. Checked by `tests/unit/docs.test.js`. |
| `docs/text-colour-apca.svg` | `node scripts/text-colour-image.js` | Default funding colours with the text colour APCA picks. Checked by `tests/unit/format.test.js`. |
| `docs/images/*.png` | `npm run build`, then `node scripts/guide-images.js` | The pictures in the user guide, taken from the real built page (needs `npx playwright install chromium`). **Not** part of `npm test`: pictures differ a little between computers (fonts). Pass picture numbers to retake only some, for example `node scripts/guide-images.js 05 08`. |

When the screen changes, run `npm run build`, retake the pictures, look at each one, and commit them. `tests/unit/docs.test.js` checks that every picture the guide shows exists, that the numbered list under each picture has as many points as the picture has circles, and that its links work. If you add or remove a circle in `scripts/guide-images.js`, change the list in `docs/user-guide.md` to match.

## Modules

- Every `.js` file in `src/app/` must be listed in `src/app/modules.js`, in load order, with `pure: true|false`. A test enforces this.
- `pure: true` modules must not touch the DOM or browser globals (a test enforces this). Put logic there so it can be unit-tested; keep page code in `pure: false` modules.
- Module responsibilities: section 3 and the "as built" notes in section 10 of `implementation-plan.md`.

## Editing data

- All edits go through `src/app/ops.js`; never change data in place.
- Each op returns `{ok, data}` or `{ok:false, errors}`, and a successful result has passed `validateRoadmap`.
- New rules go in `rules.js` so import, loading and editing share them.

## Drawing

- Three layers: `layout.js` (pure: data to positioned model), `render.js` (pure: model to HTML text), `main.js` (browser-only).
- Positioning rules belong in `layout.js` so they are testable.

## HTML safety

- Every piece of user text goes through `escapeHtml()` in `render.js`, colours through `safeColour()`, numbers through `cssNumber()`.
- Never build HTML from user text any other way; never use `innerHTML` with unescaped data.
- A test fails if the HTML contains any element or attribute the app did not write.

## Prototype parity

- `src/ui-prototype/index.html` is the behavioural reference. `tests/unit/parity.test.js` compares its rules with `src/app/`.
- Do not change a rule in one without the other, or record the difference in that test.

## Release

- Releases are GitHub releases with the compiled `dist/safe-roadmap.html` attached (no built-in data). Steps: M8 in `implementation-plan.md`.
- Never commit or release "Save as HTML" copies; they hold user data.

Example for `v0.2.0` (change the version, and write the release notes file first; `dist/` is not committed):

```
npm test
npm run build
git push origin main v0.2.0
gh release create v0.2.0 dist/safe-roadmap.html dist/user-guide.html docs/sample-roadmap.json --title "SAFe Roadmap v0.2.0" --notes-file dist/release-notes-v0.2.0.md
```

- Before this, bump `version` in `package.json` and `package-lock.json`, commit, and tag (`git tag -a v0.2.0 -m "..."`).
- Rebuild `dist/user-guide.html` from `docs/user-guide.md` with pandoc if the guide changed since the last release.
