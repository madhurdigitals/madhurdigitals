# Release P2d.13: Bulk upload, Issues in 4 parts with clear statuses

**Apply after P2d.12.** These files are based on P2d.12. GitHub `main` still shows P2b.7, so push P2d.1 to P2d.12 first, in order.

Pages only: **no Code.gs change, no redeploy.**

## What changed

| Your request | Done |
|---|---|
| "What you can do" was mixed | **Issues to look at** now has 4 parts: **Fix by hand** (you type the value; these rows can't be saved until fixed), **Suggested fixes** (check, then apply), **Possible duplicates** (decide), and **Check only** (saving allowed). A problem that had both kinds is split: Phone becomes "Wrong phone" (by hand) and "Phone can be tidied" (suggested); Date of birth becomes "Wrong date of birth" and "Date of birth in words". |
| Status per line: green when all fixed, "12 fixed · 10 remaining" when partial | A new **Status** column: red **10 remaining**, orange **12 fixed · 10 remaining**, green **✓ All fixed**. Each part's heading shows its total and turns green when everything in it is done. |
| Button colours | The main button follows the status: red **Fix here** when nothing is fixed yet, orange **Fix here** (plus Review again) when partly fixed, green **Review again** when all are fixed. The same goes for Review and fix (suggested fixes) and duplicates. |
| 31/02/2015: no "right value" for an impossible date | Wrong dates and wrong phones start with an **empty box**. "Now" shows the old value with a short reason: **Not a real date / Can't be read / Age not allowed / Date in the future / Too short / Has letters / Must start with 6–9 / More than one number / Excel number format**. Type the right value, or tick **Leave empty**. An empty box changes nothing. Bug fixed: emptying a box used to erase the date. |
| Review again: what is checked by the operator and what still needs checking | The Check column says what was done to each cell: *You typed it*, *Suggested by the page*, *Changed by the page*, *Left empty by you* or *Kept as written by you*, with the old value. Next to it is **✓ Checked by you** or **To check** with a tick box. Typed values count as checked. Suggestions used unchanged and automatic fixes (phone, class spelling, merged cells, blood group) count as "to check". The line then says "✓ All fixed · 10 to check". Typing in the table cell also makes the cell checked. |
| Missing name = Invalid student | The row status reads "Invalid student: no name". It has its own line, separate from "Class empty". |
| Filter for sheet | **Sheet ▾** next to the status buttons, shown when 2 or more sheets are loaded: "Class 5 · 3 rows · 1 to fix". |
| Filter for class-section | **Class ▾**: "5-A · 25 rows · 3 to fix". It works together with the status buttons and the search. |
| Classes not in your lists (your choice #8) | `13`, `Five`, `Prep`, section `Z`, and `4-B` when Section says C are now under **Fix by hand**. These rows can't be saved until you choose from the list or tick **Keep as written** (then the value is saved exactly as written). Spellings the page can match (`5th`, `nur`) stay as suggestions. |
| Gap found by the 1,000-row file: "Age doesn't fit the class" also appeared on impossible dates | It is skipped when the date itself is wrong (it showed 11 rows; 4 were real). |
| Gap found by the 1,000-row file: a "Total students: 1000" row was read as a student | Rows starting with Total / Grand total / Sub total (at most 3 cells) are left out and listed under Check only, with **Include it anyway**. |

## Files

| File | Lines | Based on |
|---|---|---|
| `bulk_upload.html` | 234 | P2d.12 (the two fixed Phone / Class rows of the Issues table are now drawn by the page; new Status column; Sheet ▾ / Class ▾) |
| `js/bulk_upload.js` | 2610 | P2d.12 |
| `css/app.css` | 2114 | P2d.12 (new P2d.13 section at the end) |
| `help.html` | 229 | P2d.12 (Bulk upload steps updated) |

## Apply
Copy the 4 files over the same paths and push (after P2d.1 to P2d.12).

## Test on TV_Test (`TV_Test_students_1000_bugs.xlsx`; the Read me sheet lists every planted problem)
The TV_Test class list should have NURSERY, LKG, UKG and 1–12, and sections A–D.
1. Load the file. Check that it shows 998 rows (2 hidden rows and the Total row are left out), and the 4 parts in this order: Fix by hand · Suggested fixes · Possible duplicates · Check only.
2. Invalid student → **Fix here** → type 1 name → Apply. The line shows "1 fixed · 3 remaining" (orange) and the button turns orange.
3. Wrong date of birth → Fix here. The boxes are empty, with reasons. Tick **Leave empty** on one row and leave the others empty → Apply. Only that row changes.
4. Phone can be tidied → Review and fix → Fix ticked. The line shows green **✓ All fixed · 10 to check**. Click **Review again**, tick a few rows as Checked, and see the "to check" number go down.
5. Date of birth in words → Review and fix → change one suggestion → Apply → Review again. The changed one says "You typed it, ✓ Checked by you"; the others say "Suggested by the page, To check".
6. Class / Section not in your lists → Fix here → choose a class for one row, tick **Keep as written** for another → Apply.
7. **Class ▾** → pick a class → then **Need fixing** → then search for a name.
8. On a phone: each Issues line stacks (title and rows, then status, meaning and buttons), and the filters are 2 per line.

## Checked here
- Test kit: **1015 passed, 0 failed** (new `test_p2d13.js`: 9 tests). Tests for P2d.7–P2d.12 were updated to the new layout and wording; what they check is unchanged.
- Mutation check: **17 of 17 caught**.
- Pixel compare with the old and new app.css: dashboard, help, login, Add records, Records and Photos are **identical** at 1366 and 390.
- Real Chrome (1366 / 390) with the 1,000-row file: it loads and draws in about 1.2 s, with no console errors.
