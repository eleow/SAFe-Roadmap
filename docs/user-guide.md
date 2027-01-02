# SAFe Roadmap: user guide

A roadmap you can open in your browser, drag around and share. There is nothing to install and no account. It is one HTML file.

This guide shows the real tool. In every picture the black numbered circles match the numbered list under it.

**Contents:** [What it can do](#what-it-can-do) · [Getting started](#getting-started) · [The three views](#the-three-views) · [Moving things around](#moving-things-around) · [Seeing how things connect](#seeing-how-things-connect) · [Editing an item](#editing-an-item) · [Funding sources and colours](#funding-sources-and-colours) · [Settings and themes](#settings-and-themes) · [PI dates](#pi-dates) · [Saving, exporting and importing](#saving-exporting-and-importing) · [Sharing your roadmap](#sharing-your-roadmap) · [Keyboard](#keyboard) · [Questions and answers](#questions-and-answers)

## What it can do

- **Plan at three zoom levels.** One PI by the week, three PIs by the month, or a long product roadmap by the quarter, all from the same data.
- **Drag to plan.** Move and stretch epics, features and enablers. They snap to sensible places (whole PIs for epics, whole sprints or weeks for features) so dates stay tidy.
- **Colour by funding source.** See at a glance which budget pays for what.
- **See what depends on what.** Click an epic and everything linked to it lights up. Hover a feature to see its need-by date and a line to the milestone it feeds.
- **Spot trouble early.** A red LATE tag appears when work finishes after the date someone needs it. A warning shows when work lands in the Innovation and Planning (IP) sprint.
- **Undo almost anything.** Ctrl+Z goes back up to 50 steps.
- **Saves itself.** Your changes are kept in your browser as you work.
- **Share it.** Export a file, or save a copy of the whole tool with your roadmap already inside, and send it to a colleague.
- **Works with the keyboard.** Everything can be done without a mouse.

## Getting started

Download `safe-roadmap.html` from the **Releases** page of the project on GitHub, then open it in Chrome or Edge (double-click it). It starts with sample data so you can try things straight away.

![The whole page, with the main parts numbered](images/01-overview.png)

1. **Title.** Click it to rename the roadmap. Press Enter to keep the new name, or Escape to cancel. The title is also used to name the files you export.
2. **View tabs.** Switch between the three views.
3. **Starting PI.** Choose which PI the view begins at.
4. **Header buttons.** Import, Export, Save as HTML, New empty, PI dates and Funding sources. They are explained below.
5. **Undo and Redo.** Greyed out until there is something to undo.
6. **Key.** What the colours, icons and symbols mean.
7. **Sample-data note.** Shown until you change something. **New empty roadmap** clears the sample so you can start from nothing.
8. **The board.** Five rows, top to bottom: the calendar and the PIs, then milestones and deliverables, epics, and features and enablers.
9. **The "+" buttons.** Add an epic, feature (**+F**), enabler (**+T**) or milestone. Hover over any of these small buttons to see what it does.
10. **Settings (the gear).** The theme, the space between features, how much room pinned rows may take, and how long a new feature starts. See [Settings and themes](#settings-and-themes).

**To start your own roadmap:** press **New empty** (it asks first), then set up your PIs and funding sources, then add epics and features with the "+" buttons.

## The three views

The same data, three ways to look at it. Your choice of view is remembered.

### Single PI: one PI, week by week

The best view for planning a PI. You see weeks, sprints and the Innovation and Planning (IP) sprint, plus a status icon on every item.

![The Single PI view, with the details numbered](images/02-board-details.png)

1. **Sprint row.** Sprints S1, S2 and so on. The last sprint of every PI is the **IP sprint**, shaded yellow.
2. **The IP band.** The yellow stripes run down the whole board, so you can see what is planned inside the IP sprint.
3. **Need-by marker.** A small triangle shows the date someone needs this feature by. It turns red when the feature finishes after that date.
4. **Milestone.** A diamond is a milestone. A hollow diamond is a deliverable.
5. **Status icon.** Not started, in progress, done, or at risk. Status shows in this view only.
6. **Type badge.** **F** is a feature, **T** is a technical enabler (drawn with a hatched pattern), **EP** is an epic.
7. **IP warning.** This work overlaps the IP sprint. It is allowed, it is just a reminder to check it is intended.

In this view a feature snaps to whole **sprints**.

### 3-PI roadmap: three PIs by the month

![The 3-PI view](images/03-view-3pi.png)

A good view for planning a few PIs ahead and for talking to stakeholders. Features snap to whole **weeks**. Weeks are counted from the start of each sprint, so a feature's edges always line up with sprint edges.

### Product roadmap: the long view by the quarter

![The Product roadmap view](images/04-view-product.png)

Six PIs by default, so about two years. Use the **Show** box in the header to show up to 12 PIs. Bars here can be narrow, so a small feature may show only its ID, and the full name appears when you hover over it.

## Keeping the header in view

On a long roadmap you can scroll down and still see which month and PI you are looking at. The month (or quarter) and year header, with weeks and sprints in the Single PI view, and the **PI** row always stay at the top of the window while the rest scrolls underneath.

You can keep two more rows in view with the pin button (the pin icon) on the right of the row's name, next to the plus button that adds an item:

- The pin on **Milestones & deliverables** keeps the milestones in view under the PI row.
- The pin on **Epics** keeps the epics in view. You can pin either row or both. A pinned button is shaded; press it again to unpin.
- Pinned rows take space from the board, so the tool never lets them use more than 70% of the window. You can lower that in [Settings](#settings-and-themes). In a short window it lets go of **Epics** first, then **Milestones**, and shows the button with a dashed edge and "too short" in its hover text. Make the window taller and they come back.
- The choice is remembered by this browser, like the theme and the other settings. It is not saved in the roadmap, in exports or in a Save as HTML copy.

## Moving things around

Everything on the board can be dragged. You do not need to be exact: items snap to the nearest sensible place.

| What | Drag it | It snaps to |
|---|---|---|
| Epic | Left or right | Whole PIs. An epic always starts at the beginning of a PI and ends at the end of one. |
| Feature or enabler | Left or right | Whole sprints (Single PI view) or whole weeks (the other views). It always stays inside one PI. |
| Milestone or deliverable | Left or right | A single day. |

To **resize** an epic, feature or enabler, drag the edge of its bar. Only the edge you drag moves; the other edge stays exactly where it was.

![A feature being dragged](images/05-drag.png)

1. **The bar being dragged.** It follows your mouse and has a blue outline. Nothing is saved until you let go.
2. **The PI boundary.** A feature cannot leave its PI. If you drag past the edge, it stops at the end of the PI, or moves into the next PI if the mouse goes that far.
3. **LATE tag.** Appears as soon as the feature finishes after its need-by date, so you can see the effect of your move straight away.

If you drop a feature into a PI that is shorter than the feature, it is shortened to fit and a note tells you so. **Ctrl+Z puts it back.** A whole drag is one undo step.

## Seeing how things connect

### Click to highlight

Click an epic and everything linked to it lights up, while the rest fades. Click a feature to see its epics and its milestone. Click again, or press **Escape**, to clear.

![Highlighting an epic](images/06-highlight.png)

1. **The item you clicked.** It gets a heavy black outline.
2. **Linked items.** Everything linked to it keeps full colour. Here the epic supports F1, F2 and F3.
3. **Everything else fades,** so unrelated work does not distract you.

### Hover for details and the need-by line

Rest your pointer on any item to see its details. If it has a need-by date linked to a milestone, a dotted line joins them.

![The hover tooltip and the need-by line](images/07-hover.png)

1. **The details box.** The item's ID and name, its PI and dates, its funding source, its need-by date, any Jira key, and its description.
2. **The need-by line.** It runs from the need-by marker up to the milestone or deliverable the feature is for. It is **red** when the feature is late.
3. **LATE tag.** The feature finishes after the date it is needed. The details box says by how many days.
4. **Red marker.** The need-by triangle turns red too.

## Editing an item

**Double-click** any item, or select it and press **Enter**, to open its details. To add something new, use a **"+" button** in its row. Nothing is added until you press **Add**.

A new feature or enabler starts at the beginning of the first PI on screen and is two sprints long. You can change that length in [Settings](#settings-and-themes). A new epic always covers one whole PI.

![The item details window](images/08-item-dialog.png)

1. **ID.** Must be unique. It turns red as you type if it is already used. Renaming an ID updates every link to it.
2. **Name.** Selected when the window opens, so you can type straight away.
3. **Dates.** A feature or enabler must start and end inside one PI.
4. **IP warning.** Shown if the dates overlap the IP sprint. It is a reminder, not an error, so you can still save.
5. **Funding source.** Decides the colour of the bar.
6. **Status.** Shown in the Single PI view.
7. **Need-by date.** The date someone needs this by. Leave it empty if nobody does.
8. **Linked milestone.** Pick the milestone or deliverable this feeds. This is what draws the need-by line.
9. **Supports epics.** Tick every epic this feature belongs to. A feature can support several epics, and an epic can have many features.
10. **Delete.** It asks first, tells you what would lose its links, and can be undone.

**Jira keys:** the optional Jira key field lets you note an external reference such as `PROJ-123`. It shows when you hover and is saved in exports.

## Funding sources and colours

Press **Funding sources** in the header. A funding source is a name and a colour, and it gives its colour to every epic, feature and enabler that uses it.

![The funding sources window](images/09-funding.png)

1. **Name.** Rename a source here, for example "Product budget".
2. **Colour.** Click the swatch to pick any colour. The text on bars switches between black and white automatically, whichever is easier to read.
3. **Remove.** Greyed out while anything still uses the source.
4. **Add funding source.** Adds another.
5. **Used by.** Which items use this source, so you know before you change it.

Nothing changes until you press **Save**.

## Settings and themes

Press the **gear** at the right end of the header. The Settings window opens at the top right, so you can see the board change as you go. Every change applies straight away; there is nothing to save. Press **Close** or **Escape** when you are done.

![The Settings window](images/14-settings.png)

1. **Theme.** How the page looks: **Light**, **Dark**, **Terminal** (green phosphor) or **Atomic** (cream, blue and yellow). Nothing in your roadmap changes; only the look does.
2. **Gap between features and enablers.** The space between the lines of features, from 0 to 18 px. It starts at 0 px, the tightest board. Below 10 px the need-by triangle overlaps the top edge of its bar; you can still click and drag the bar underneath it.
3. **Pinned rows may use up to.** How much of the window the [pinned rows](#keeping-the-header-in-view) may take, from 30% to 70% (70% to start with). Above that, Epics are let go first, then Milestones.
4. **Length of a new feature or enabler.** 1 sprint, 2 sprints (to start with), half a PI, or the whole PI up to the IP sprint. It counts whole sprints of the PI, so a new item lines up with the sprint edges. Changing it does not change items you already have.
5. **Restore defaults.** Puts everything back as it was at the start, and the theme goes back to following your computer's light or dark setting.

A few things to know:

- The first time, the page follows your computer's light or dark setting. Once you choose a theme, this browser remembers it.
- Settings belong to **this browser**, like the pinned rows. They are not saved in the roadmap, in exports or in a Save as HTML copy, so a copy you share opens with the other person's own settings.
- Funding colours are adjusted a little to suit each theme (for example darker on Terminal), and the text on them stays easy to read. The colours you set in **Funding sources** are not changed.
- Printing always uses the Light theme, with your gap between features.

## PI dates

A PI can start and end on any dates you like. Press **PI dates** in the header.

![The PI dates window](images/10-pi-dates.png)

1. **Name.** For example "PI 07".
2. **Start and end dates.** PIs cannot overlap, and an end cannot come before its start.
3. **Sprint weeks.** The sprint length for this PI, from 1 to 6 weeks. The usual length is 2.
4. **Remove.** The last PI cannot be removed. If a PI still holds a feature, saving is refused and the window tells you which one.
5. **Add PI.** Suggests the next PI after the last one, with the same length.

If a change would move anything, you see the list **before** it is saved:

![The list of items a PI change would move](images/11-pi-preview.png)

1. **What would move.** Every epic and feature affected, with its old and new dates. Epics snap to whole PIs again and features are pulled inside their PI.
2. **Back.** Return and change your mind. Nothing has been saved.
3. **Save and move.** Apply the change. It is one undo step.

## Saving, exporting and importing

**Your work saves itself** in your browser a moment after every change. There is no Save button.

A browser keeps this in its own storage, which is lost if you clear your browser data and is not kept in private windows. **Export a file now and then** to keep a safe copy.

| Button | What it does |
|---|---|
| **Export** | Downloads your roadmap as a file such as `q3-plan-2026-12-23.json`. Keep it, back it up, or send it to someone. |
| **Import** | Replaces the roadmap with one from a file. It checks the file first and tells you if anything is wrong. Nothing changes if the file is bad. You are asked to confirm. |
| **Save as HTML** | Downloads a copy of the whole tool with your roadmap built in. See [Sharing your roadmap](#sharing-your-roadmap). |
| **New empty** | Starts a blank roadmap (it asks first). |

![Importing a file](images/12-import.png)

1. **What is in the file.** The title and how many PIs, epics, features and so on, so you can check it is the right one.
2. **The warning.** Importing replaces what is on screen. You can undo it with Ctrl+Z, but export the current roadmap first if you want to keep it.
3. **Cancel.** Changes nothing.
4. **Replace roadmap.** Goes ahead.

**Try it:** download [`sample-roadmap.json`](sample-roadmap.json) from this folder and use **Import** to load it. It is the same sample the tool starts with, so it is a safe way to see how import works.

If a file has problems, the window lists up to ten of them (for example "feature F4 is outside its PI") and changes nothing.

## Sharing your roadmap

There are two ways, and they suit different people.

**1. Send an exported file** (JSON). The other person opens the tool and presses **Import**. This keeps the tool and the data apart, so it is best when everyone already has the tool.

**2. Send a Save as HTML copy.** Press **Save as HTML**. You get one HTML file with your roadmap already inside it. The other person double-clicks it and sees your roadmap. They do not need to install or import anything.

A few things to know about copies:

- The copy is a **snapshot**. Changes you make later are not written into it, so make a fresh copy when you want to update it.
- Each copy keeps its own saved changes in the browser, so a new copy from you is never hidden behind someone's old edits of an earlier one.
- If the browser already holds saved changes for a copy, **those are shown**, not the roadmap inside the file. A copy with a roadmap built in has a **Reset** button (it asks first) to go back to the roadmap built into the file.
- A copy is an ordinary web page. Only open copies from people you trust.

## Keyboard

Everything can be done without a mouse. Press **Tab** to move through the page, and an outline shows where you are (blue in the Light theme).

![Keyboard focus on a feature](images/13-keyboard.png)

1. **The blue outline** shows the item you are on.
2. **The details box** appears for the focused item, so you can read it without hovering.

| Key | What it does |
|---|---|
| **Tab** / **Shift+Tab** | Move to the next or previous item or button |
| **Enter** | Open the focused item to edit it, or press the focused button |
| **Space** | Highlight the item and what it links to (again to clear) |
| **Left / Right arrow** | Move the focused item |
| **Shift + Left / Right** | Move a milestone a week, or a feature two weeks (3-PI and Product views) |
| **Delete** | Delete the focused item (it asks first) |
| **Escape** | Clear the highlight, or close a window |
| **Ctrl+Z** / **Ctrl+Y** | Undo and redo |

The arrow keys move things by the same steps as dragging: an epic moves one whole PI, a feature one sprint in the Single PI view or one week in the others, and a milestone one day.

Dragging an edge to resize is a mouse action. From the keyboard, change the start or end date in the item's details window instead.

## Questions and answers

**Where is my roadmap stored?**
In your browser, on your computer. It is not sent anywhere. Nobody else can see it unless you send them a file.

**I cleared my browser data and my roadmap is gone.**
That is what clearing browser data does. Keep an exported file as a backup.

**I opened the tool in a private window and my work disappeared.**
Private windows do not keep anything. The tool shows a note when it cannot save. Export your work before you close the window.

**A note says my roadmap was changed in another tab.**
The same roadmap is open in two tabs, and only one can save. Close one tab, or press **Reload** in the note.

**A note says the saved roadmap could not be read.**
The tool never overwrites it. The note offers a button to download the unreadable copy, and shows the sample or built-in roadmap instead.

**Can two people edit at the same time?**
No. It is a single-person tool. Share by exporting a file or by sending a Save as HTML copy.

**Which browsers work?**
Chrome and Edge are the supported browsers and have been tested by hand. The automated tests also pass in Firefox. Safari is not supported for now.

**Why can't I put a feature across two PIs?**
By design, features and enablers live inside one PI. For something that spans PIs, use an epic.

**Why did my feature change length when I moved it?**
Features snap to whole sprints (Single PI view) or whole weeks. Sprints and weeks are not all the same length, because the last sprint of a PI takes any leftover days. If a feature is moved into a PI that is too short for it, it is shortened and you are told.

**Can I change the colours?**
Yes: **Funding sources**, then click a colour swatch. For the look of the whole page, choose a theme in **Settings** (the gear).

**The features are packed too tightly (or not tightly enough).**
Change **Gap between features and enablers** in **Settings**. It starts at 0 px; 18 px is how the board looked before this setting existed.

**Can I reuse the pictures in this guide?**
They are in the `docs/images` folder. They are taken from the real tool by `node scripts/guide-images.js`, so they stay accurate.
