# Data model

Shape of the data stored in localStorage and in exported JSON (stored compact, exported indented). Dates are ISO `YYYY-MM-DD` strings. Derived from the prototype; subject to change.

```json
{
  "version": 1,
  "title": "SAFe Roadmap",
  "pis": [
    { "name": "PI 07", "start": "2026-10-01", "end": "2027-01-31", "sprintWeeks": 2 }
  ],
  "fundingSources": [
    { "id": "FS1", "name": "B1", "colour": "#8e44ad" }
  ],
  "epics": [
    { "id": "EP1", "jiraKey": "PORTAL-100", "name": "Customer Portal v2", "description": "Optional free text.", "fundingSourceId": "FS1",
      "start": "2026-10-01", "end": "2027-05-31", "status": "ip" }
  ],
  "features": [
    { "id": "F2", "jiraKey": "", "name": "Dashboard widgets", "description": "", "type": "F", "fundingSourceId": "FS1",
      "start": "2027-02-01", "end": "2027-04-30", "status": "ip",
      "epicIds": ["EP1"], "needBy": "2027-05-14", "milestoneId": "M2" }
  ],
  "milestones": [
    { "id": "M2", "jiraKey": "", "name": "Compliance audit", "description": "", "kind": "deliverable", "date": "2027-05-14" }
  ]
}
```

## Field notes

| Field | Notes |
|---|---|
| `title` | The roadmap's name, editable in the page header. Optional on import (text, up to 120 characters); a missing or blank title keeps the current one. Also used for the browser tab title and the export/saved file names. |
| `id` | User-editable. Unique across epics, features/enablers and milestones/deliverables (case-insensitive). 1 to 30 characters: letters, digits, dots, dashes, underscores (no spaces). Renaming an ID updates all links to it. Suggested prefixes: `EP`, `F`, `T`, `M`. |
| `jiraKey` | Optional external reference (for example `PROJ-123`) on epics, features/enablers, milestones and deliverables. Text, up to 40 characters. Separate from `id`; uniqueness is not enforced. Missing is treated as empty. |
| `pis.sprintWeeks` | Sprint length in weeks (default 2). Sprints count from the PI start. The last sprint of every PI is the Innovation and Planning (IP) sprint (the final `sprintWeeks` before the PI end); leftover days go to the last delivery sprint. Used for snapping: to sprints in the Single PI view, and to weeks counted from each sprint start in the other views. |
| `description` | Optional text on epics, features/enablers, milestones and deliverables. Shown in the hover tooltip. |
| `pis` | Non-overlapping; custom dates. |
| `fundingSources` | Name unique (case-insensitive). Cannot be removed while in use. |
| `epics.start/end` | Must equal the start of a PI and the end of a PI. |
| `features.type` | `F` feature or `T` technical enabler. |
| `features.start/end` | Both inside the same PI. |
| `features.epicIds` | Many-to-many with epics. |
| `features.needBy`, `milestoneId` | Both optional. Late if `end > needBy`. |
| `status` | `ns` not started, `ip` in progress, `dn` done, `ar` at risk. Displayed in Single PI view only; always stored. |
| `milestones.kind` | `milestone` or `deliverable`. No funding source. |

## Built-in default data (Save as HTML)

"Save as HTML" downloads a copy of the page with the current roadmap embedded as `<script type="application/json" id="embedded-data">` holding exactly the export JSON above (every `<` character is written as the six-character JSON escape backslash-u-0-0-3-c, so the data can never close the script tag early). The block also carries a `data-file-id` attribute (8 to 32 lowercase letters and digits, new and random for every copy) that names the copy's browser storage key; it is not part of the JSON. The released file has an empty block with no file ID. On open, if that block exists it is validated and loaded instead of the sample data. If it is corrupt or invalid, sample data is shown with a banner explaining why. Making a copy from a copy replaces the embedded block rather than adding another.

## Derived (not stored)

- Sprint boundaries within each PI (from `sprintWeeks`), including the IP sprint.
- IP-sprint warning (feature/enabler overlaps the IP sprint). Advisory only.
- Feature lane (packed automatically to avoid overlap).
- PI an item sits in.
- Late flag.

## Browser storage keys

| Key | Holds |
|---|---|
| `safeRoadmap.v1` (released file) or `safeRoadmap.v1:<fileId>` (a Save as HTML copy) | The roadmap, in the format above |
| the same key plus `.broken` | Saved text that could not be read, set aside before anything else is saved |
| the same key plus `.view` | `{ view, startIndex, productCount }` (not exported) |
| `safeRoadmap.theme` | The chosen theme id (for example `terminal`). One per browser, shared by every roadmap file; never exported and never part of the roadmap |
| `safeRoadmap.pins` | `{ milestones, epics }`: which rows the person wants pinned (booleans). One per browser, like the theme |
| `safeRoadmap.settings` | `{ featureGap, pinnedMaxPercent, newFeatureLength }` (M9 Settings; rules in requirements.md "User settings"). One per browser, like the theme; each value is checked on its own when read |

M9 (user settings) did **not** change the roadmap format: the schema version is still 1, and files exported before and after M9 are the same shape.
