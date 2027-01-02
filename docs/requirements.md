# Requirements and decisions log

Agreed during the planning interview. Update this file when a decision changes.

## Purpose

A standalone HTML page to create and plan features and enablers across:
1. A single PI
2. A roadmap across 3 PIs
3. A longer-term product roadmap

## Views and time axis

One dataset shown at three zoom levels. Each view starts at a chosen PI.

| View | PIs shown | Time axis |
|---|---|---|
| Single PI | 1 | Weeks |
| PI roadmap | 3 | Months |
| Product roadmap | up to 6 in the prototype (18-36 months target) | Quarters |

## Rows (top to bottom)

1. Month / year
2. PI (name plus start and end dates)
3. Milestones and deliverables
4. Epics
5. Features and technical enablers

## Pinned rows (sticky header)

Decided with the person who raised issue #4 (keep the header visible while the rest scrolls), after prototypes.

- The Month / Year (or Quarter / Year) header, including weeks and sprints in the Single PI view, and the PI row are **always** pinned: they stay at the top of the window while the page scrolls. The toolbar and the legend scroll away as before.
- The **Milestones and deliverables** row and the **Epics** row can each be pinned too, with a pin icon button next to the add (plus) button in the row's label. Both are off by default and can be pinned in any combination. A pinned row sticks directly under the pinned rows above it; an unpinned row scrolls away in its normal place.
- Rows keep their full height when pinned (no compact version).
- The pinned rows may use at most a set share of the window height: **70% by default** (chosen after testing, 1 January 2027; it was a fixed 45% before M9), changed in **Settings** ("Pinned rows limit", see "User settings"). `PINNED_MAX_FRACTION` in `layout.js` holds the default. If the wanted pins would be taller, **Epics are let go first, then Milestones**; the header and PI rows always stay. A row that is wanted but let go stays pressed and is marked as too short ("Pinned, but the window is too short"); it comes back when the window is taller. While an item is being dragged no row is pinned or let go (an epic drag can change the Epics row's height); the rule is applied again at the drop.
- The choice is kept **per browser** under its own key (`safeRoadmap.pins`), like the theme. It is not part of the roadmap, is not exported and is not saved in a Save as HTML copy.
- Moving, resizing, highlighting and editing work in pinned rows as before. Tab and Shift+Tab never leave an item hidden under the pinned rows.
- The **need-by connector behaves the same whether rows are pinned or not** (decided 29 December 2026): it is always drawn in full from the need-by marker to the milestone diamond, over the pinned rows, and it is drawn again while the page scrolls so it keeps meeting both ends (a pinned milestone stays put while the feature moves).
- The stronger bottom edge under the pinned rows appears only once the lowest pinned row has reached its place at the top of the window.
- Browsers: `overflow: clip` (needed for sticking) is in all supported browsers; Safari before 16 is not a target.
- **Row labels with buttons** (Milestones, Epics, Features and enablers) show the row name on the left and small square icon buttons on the right, all on one line: a plus icon to add (Features and enablers use "+F" and "+T"), and a pin icon on Milestones and Epics. Every button has hover text and a screen-reader name; the pin keeps the same name whatever its state, and `aria-pressed` carries the state. The notes "whole PIs" (Epics) and "one PI each" (Features and enablers) are no longer written under the name: they are the hover text of the label. This keeps even a one-line Epics row (46 px) tall enough for its label, so the buttons never run into the row below. The header and PI rows keep their small notes.

## PI calendar

- Fully custom start and end date per PI; editable by clicking a PI header or via the PI dates dialog.
- Saving re-snaps epics to PI boundaries and fits features inside their PI.
- Overlapping PIs and end-before-start are rejected.
- Prototype test data: PI 07 (1 Oct 2026 - 31 Jan 2027), PI 08 (1 Feb - 31 May 2027), PI 09 (1 Jun - 30 Sep 2027), PI 10 (1 Oct 2027 - 31 Jan 2028), PI 11 (1 Feb - 31 May 2028), PI 12 (1 Jun - 30 Sep 2028).

## Items

| Item | Rules |
|---|---|
| Epic | Snaps to whole PIs (starts at the beginning of a PI, ends at the end of a PI). One funding source. |
| Feature (F) | Within a single PI. One funding source (defaults to the first linked epic's). |
| Technical enabler (T) | Same as feature; drawn with a faint white cross-hatch. |
| Milestone / deliverable | Single date. No funding source. Draggable. |

- Epics are stacked into lines the same way features are, so epics in different PIs share a line and the row only grows as tall as it needs. Epics are placed by start date; epics that start in the same PI keep their list order (first listed is on top).
- Epics to features and enablers is **many-to-many**.
- Linkage is shown only by highlighting when an epic or feature is selected (no stripes or chips).
- Features and enablers can carry an optional **need-by date**, optionally linked to a milestone or deliverable.
- The need-by connector appears on hover only. If the finish date is after the need-by date the item is flagged (red LATE tag, red marker and connector).

## Colour and status

- **Fill colour = funding source.** Configurable list with a name and a customisable colour. Defaults: B1 violet, B2 blue, B3 green, B4 yellow, B5 orange. Text on a bar is near-black or white, whichever the **APCA** method scores as more readable on that fill (decided 22 December 2026, replacing the WCAG 2 ratio, which favoured black on green, orange and blue and looked less clear). The defaults get white text on violet, blue, green and orange and black on yellow. Text on any colour scores at least Lc 54; the weakest spots are saturated mid-tones. There is no separate WCAG 2 minimum.

  ![The default funding colours with the text colour APCA picks and the alternative, each with its fill colour code and Lc score](text-colour-apca.svg)

  The picture is made by `node scripts/text-colour-image.js` from the app's own code, and a test fails if it is out of date. Run it again after changing the default colours or the method.
- Funding source is edited in the edit dialog, not by dragging. A source in use cannot be removed.
- **Status** (not started, in progress, done, at risk) is shown as an icon, **only in the Single PI view**.

## Themes

Decided 24 December 2026.

- Four themes: **Light** (the original look), **Dark**, **Terminal** (Pip-Boy green phosphor: monospaced capitals, square corners, glow, optional CRT scanlines that give way to the high-contrast setting) and **Atomic** (Vault-Tec-style cream, blue and yellow, thick outlines). The Theme picker is in the **Settings** dialog (moved from the header, decided 31 December 2026; see "User settings").
- **Expandable:** a theme is one entry in `src/app/themes.js` plus one `:root[data-theme="id"]` block at the end of `styles.css`. Every colour, radius and font in `styles.css` is a CSS variable, so no other code changes. Tests fail if a listed theme has no CSS block.
- **Remembered per browser** (key `safeRoadmap.theme`), never in the roadmap, its export or a Save as HTML copy. Until a theme is chosen the page follows the system light or dark setting, live. A saved theme that no longer exists is ignored.
- **Funding colours are tinted per theme** (hue kept, lightness and saturation moved into the theme's range) so they suit the surface; the stored colour is untouched and the text colour is chosen by APCA on the tinted colour, so the Lc 54 minimum holds in every theme. Fill colour still means funding source only.
- **Printing always uses Light.**
- The theme is applied by a tiny script in the page head before the first paint, so there is no flash of the wrong theme.

## User settings

Decided 31 December 2026; details confirmed 1 January 2027 with a working prototype.

- A **Settings** dialog opens from a gear icon button at the right end of the header (hover text and screen-reader name "Settings"). It opens at the **top right, under the gear**, not in the centre like the other dialogs, so the board stays in view while a change applies. It holds:

  | Setting | Choices | Default |
  |---|---|---|
  | Theme | the themes in `themes.js` (moved here from the header) | follow the system until chosen, as before |
  | Gap between features and enablers | 0 to 18 px | **0 px** (decided 2 January 2027; it was a fixed 18 px before M9) |
  | Pinned rows limit | 30% to 70% of the window height, in steps of 5% | 70% (tested 1 January 2027) |
  | Length of a new feature or enabler | 1 sprint, 2 sprints, half a PI, whole PI (up to the IP sprint) | 2 sprints |

- **Kept per browser**, like the theme and pinned rows: never part of the roadmap, its export, import or a Save as HTML copy. The theme keeps its own key (`safeRoadmap.theme`) so existing choices and the before-first-paint script are unchanged; the other settings share one key (`safeRoadmap.settings`). Anything unreadable or out of range falls back to the default for that setting only.
- A change applies **at once** and is saved at once. Settings are not roadmap edits: they are not undo steps. The dialog has a **Restore defaults** button.
- **Printing** uses the gap setting too. The theme is the exception: printing always uses Light.
- **Gap and need-by markers (option C):** the gap is the strip above each bar (a fixed 18 px before M9, 0 px by default now). When the gap is at least 10 px the need-by triangle sits in the strip with its tip on the bar's top edge, as it did before M9. When the gap is smaller the triangle keeps its size and overlaps the bar's top edge: it reaches at most half its height (5 px) into the bar, and above its own lane only when the gap is under 5 px. It is drawn above the bars with a thin outline in the surface colour so it stays clear on every funding colour and theme; a LATE marker stays red. The marker never catches the pointer, so a bar under it can still be dragged, resized and double-clicked. When the gap is under 5 px the features row starts that much lower, so the first lane's markers are never cut off. The need-by connector still starts at the top (wide side) of the triangle, wherever it is drawn. Bars never overlap each other, whatever the gap. The marker is placed at its need-by date, so it is often not over its own bar; in a small gap it can overlap the bottom edge of a bar in the lane above.
- **Length of a new feature or enabler** counts whole sprints of the PI it starts in (from that PI's start, as now): "1 sprint" ends at the end of the first sprint, "2 sprints" at the end of the second (the same as today's 28 days when sprints are 2 weeks; with 3-week sprints it is 6 weeks), "half a PI" at the end of half the delivery sprints, rounded down and at least one (7 delivery sprints give 3), and "whole PI" at the end of the last delivery sprint, so a new item never starts with the IP sprint warning. A PI with no IP sprint counts all its sprints. It never runs past the PI end. Dragging, resizing and the item dialog are unchanged. **New epics still cover one full PI.**

## Interaction

- All items are draggable: epics move by whole PIs, features snap to sprints in the Single PI view and to weeks in the 3-PI and Product views, milestones by day.
- Epics, features and enablers can be resized by their edges (epics in whole PIs).
- Double-click any item to open an editable details dialog (dates, funding source, status, links).
- Items can be added via the plus buttons in the row labels: Epics, Features (+F), Enablers (+T), Milestones.

## Descriptions

Epics, features, enablers, milestones and deliverables each have an optional description, edited in the details dialog and shown in the hover tooltip.

## Title

The roadmap has an editable title in the page header (click to rename; Enter confirms, Escape reverts, blank is ignored). It is part of the export and import data, appears as the browser tab title, and names the exported and saved files.

## Built-in default data (Save as HTML)

- **Save as HTML** downloads a copy of the page with the **current** roadmap built in. Anyone opening that file starts from that data instead of the sample data.
- To make **imported** data the default, import it first, then use Save as HTML.
- A web page cannot overwrite its own file, so this always downloads a **copy**; the file you are using is not changed, and later edits are not written back into it. Make a new copy to update it.
- Corrupt or invalid built-in data falls back to the sample data with a visible banner.
- Every copy gets its own random **file ID**, so each copy keeps its own saved data in the browser and a newly shared copy is never hidden behind old edits of an earlier one.
- A copy is an ordinary web page: open copies only from people you trust.
- **Conflict rule (decided):** when the browser already holds auto-saved data for the file, the **saved data wins**. A **Reset to built-in data** button (with confirmation) discards the saved data and reloads the embedded roadmap. The button appears only for files that have built-in data.

## Distribution

- The tool is published as a **GitHub release** with the compiled `safe-roadmap.html` attached. The released file has **no built-in data** and opens with the sample roadmap.
- **Save as HTML** copies are for sharing one user's roadmap with other users. They are never published in a release or committed to the repository.

## Persistence

Changes are **saved automatically** in the browser (localStorage), shortly after each change, plus JSON import and export. Browser storage belongs to the browser profile, not to the file: it is lost if browser data is cleared and is not kept in private windows, so **Export** remains the dependable way to keep work.

- **Opening the page:** this file's saved data, if any; otherwise its built-in data; otherwise the sample roadmap with a "This is sample data" note offering **New empty roadmap**. Opening a page never changes what is saved.
- **Saved data that cannot be read** (damaged, or from a newer version of the tool) is set aside, never overwritten; a banner says so and offers to download it.
- **Storage blocked or full:** a banner says work is not being saved and to use Export. The page keeps working.
- **Two tabs with the same roadmap:** when one tab saves, the other stops saving and asks to be reloaded, so neither silently overwrites the other.
- The current view, starting PI and number of PIs in the Product view are remembered separately; they are not part of export, import or Save as HTML.
- **New empty roadmap** and **Reset to built-in data** ask first. Like Import they are one undo step, and undo history is not kept across a reload.

- **Export** downloads the whole roadmap as `safe-roadmap-YYYY-MM-DD.json` (format in [data-model.md](data-model.md)).
- **Import** validates the file first and changes nothing if it is invalid (the dialog lists the problems). A valid file replaces the whole roadmap after confirmation.
- Import checks: version, PIs (valid, non-overlapping), funding sources (unique), epics on PI boundaries, features inside one PI, valid links, unique IDs, valid statuses.

## IDs and Jira keys

- Every item has an **ID** the user can edit in the details dialog. IDs must be unique across all epics, features, enablers, milestones and deliverables (case-insensitive); the dialog checks this as the user types, and import enforces it too.
- An ID is 1 to 30 characters: letters, digits, dots, dashes and underscores (no spaces).
- **Renaming an ID updates every link** that points to it (epic links and milestone links on features, and the current selection).
- Changing a feature's type suggests a matching ID (F1 to T3) only while the ID still looks auto-generated; a custom ID is never changed automatically.
- A separate optional **Jira key** field (up to 40 characters) holds external references. It does not affect the ID and is **not checked for uniqueness**. It shows in the hover tooltip and is part of export/import.

## Sprints and snapping

- Each PI is divided into sprints (default 2 weeks, set per PI). In the **Single PI view**, dragging and resizing features and enablers **snaps to sprints**.
- The **last sprint of every PI is the Innovation and Planning (IP) sprint**, shown as a labelled band in the Single PI view.
- Planning a feature or enabler in the IP sprint **shows a warning but is allowed** (advisory, never blocks save or import).
- A feature that is **off a sprint boundary** (from import or the 3-PI view) is shown as it is in the Single PI view and snaps to sprints only when next moved. **Resizing snaps only the edge being dragged**; the other edge stays exactly where it was (decided 21 December 2026).
- In the 3-PI and Product views, dragging and resizing features and enablers snaps to weeks (decided 21 December 2026). **Weeks are counted from each sprint start**, so week edges always line up with sprint edges, including the IP sprint. When a sprint is not a whole number of weeks (the last delivery sprint holds any leftover days), its last week takes the spare days, so a week is never shorter than 7 days. No week lines are drawn while dragging.
- PIs with no data are always shown on the roadmap.
- Epics always start at the start of a PI and end at the end of a PI.

## Selection and keys

- Click highlights linked items. `Escape` clears the highlight. Items can be focused with `Tab`; the left and right arrow keys move the focused item (milestones one day, or one week with Shift; epics one whole PI; features one sprint in the Single PI view, otherwise one week, or two with Shift; a feature that already reaches the end of its PI moves on into the next PI). `Space` highlights the focused item and what it links to, like a click (again to clear). `Enter` opens the item and `Delete` asks before removing it; after a delete the focus goes to that row's `+ Add` button, and after `Ctrl+Z` or `Ctrl+Y` it stays on the item or button it was on, never back at the top of the page. Dialogs start on their first field, `Escape` closes them, and the focus returns to what opened them. Everything can be done from the keyboard: resizing an edge is a mouse gesture, but the same result is reached by editing the dates in the item dialog. The focus ring is a 3 px blue outline (APCA Lc 88 on white; the earlier amber was Lc 35 and invisible on yellow bars). Screen-reader support is out of scope. A mistaken move is reversed with undo, so there is no cancel-drag gesture.
- Undo/redo (`Ctrl+Z`, `Ctrl+Y`) is multi-step: the last 50 moves, edits and deletes. A whole drag counts as one step. History is kept in memory only and is lost on reload.
- A feature moved into a PI shorter than itself is shortened to fit, with a notice saying so; undo restores it. Losing the few leftover days of a longer sprint or week when moving is ordinary snapping and is not reported.

## Defaults

- A new feature or enabler defaults to the currently highlighted epic if one is selected, otherwise the first epic. Its funding source follows that epic until changed.
- A new feature or enabler is as long as the "Length of a new feature or enabler" setting (default 2 sprints); a new epic covers one full PI (see "User settings").

## Future versions

- Team swimlanes: **Single PI view only**. Not for the 3-PI or Product views.

## Open questions

None outstanding. (The pinned rows limit was settled on 1 January 2027: 70% by default, 30% to 70% in Settings.)

