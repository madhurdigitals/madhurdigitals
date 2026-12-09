# Release S1: student list only for data logins + Template Builder preview with real sample students, shrink long text, 1–3 lines

**4 files.** Everything up to P2e.1f is assumed merged. **Code.gs changes: needs a new Apps Script deployment version (same URL).**

## What changed

| Area | Before | Now |
|---|---|---|
| **Who may read the student list** (`getStudents`) | Any logged-in user, including Templates-only logins. | Only logins with **Add, Manage, Print, Export or Photos** (and admins). Others get *"You don't have permission to see the student list"*. The refusal goes in the audit log. School access rules are unchanged. Photos-only logins still get masked phones and no address. |
| **Template Builder preview** | Loaded the **whole** student list of the school just to show a preview. | Loads **about 20 real students** picked on the server: **2 of each kind**: typical, shortest name, longest name, longest father's name, longest address, with photo, no photo, lowest class, highest class, a detail missing. No student twice. Each shows **why it was picked**. Only these rows leave the server. |
| **No data / no permission** | "Sample Student" only. | **Made-up students** built from the school's own fields (Mother's Name, Mobile No… included), same kinds, 2 each. Used for Templates-only logins and for schools with no students yet (designs made before data entry). The note says which one you're seeing. |
| **Show all** | — | All samples side by side, drawn by the **same code that prints the cards**. A yellow border = text doesn't fit on that card. Click one to edit with it. |
| **Edit sample / + Add my own / Reset samples** | — | Type any name or address to try it. Only in this page, **never saved**, the student's record is not touched. Reset brings back the original samples. |
| **Shrink long text** (per text box) | A long name was cut, or the designer made the font small for everyone. | Tick **Shrink long text**: only cards with long text get a smaller font, just enough to fit, never below **Smallest %** (75% to start). Everyone else keeps the designed size. |
| **Lines 1 / 2 / 3** (per text box) | One line, cut off. | Long text goes onto the next line (make the box tall enough). |
| **Fit chips** | — | Next to the sample name: *"Student Name shrunk to 82%"* or *"⚠ Student Name doesn't fit"*. |
| **Print page "May not fit"** | — | Uses the same shrink/lines, so it flags only text that **still** doesn't fit. |
| **Existing designs** | — | **Print exactly as before** (checked: old and new renderer give identical HTML for 108 field combinations). New text boxes have Shrink ticked. |

Found while doing this, for later (T1): the Template Builder's list of student fields is fixed at 7 (Name, Class-Section, Father's Name, DOB, Phone, Address, Student ID). Mother's name, blood group, roll no. etc. can't be placed on a card yet.

## Files

| File | Lines | Based on |
|---|---|---|
| `Code.gs` | 7438 | P2e.1 (deployed). +67 lines: rule for `getStudents`, new `getPreviewSamples`, refusal wording |
| `template_builder.html` | 1543 | GitHub `main` (86f2c383; unchanged since) |
| `js/custom_template_renderer.js` | 181 | GitHub `main` (84039556) |
| `help.html` | 251 | P2e.1f (Card templates section; "May not fit" wording) |

## Apply
1. Copy the 3 site files over the same paths, commit, push, merge to `main`.
2. Apps Script: paste `Code.gs`, **Deploy → Manage deployments → Edit → New version → Deploy** (keep the same URL).
3. Do step 2 right after step 1: the new Template Builder asks for `getPreviewSamples`. With the old Code.gs it falls back to made-up students (nothing breaks).

## Test on TV_Test
1. **Admin** → Template Builder → pick your big school: the note says *"N real students picked from 2,000…"*; ‹ › go through them; each shows its reason.
2. Add a Text box (Student Name), make it narrow → go to a "Longest name" student: the font gets smaller; chip "shrunk to …%". Untick **Shrink long text**: chip "⚠ doesn't fit".
3. Set **Lines 2** on an Address box, make it taller → the address wraps.
4. **Show all** → yellow borders on cards where text doesn't fit. Click one.
5. **Edit sample** → type a very long name → **Show on card**. **+ Add my own**, **Reset samples**.
6. Log in as a **Templates-only** user: made-up students, note says so. On Records/Print that user is (as before) blocked by the page permission.
7. Open an **existing** school design in Print → Preview cards: cards look exactly as before.
8. Save a design with Shrink/Lines → Print page → those cards shrink/wrap; "May not fit" only for the ones still too long.

## Checked here
- Test kit **1084 passed, 0 failed** (new `test_s1.js`: 15 tests: who may read the list, samples 2 per kind / no duplicates / deleted not picked / Photos-only masked / school scope, renderer identical when off, shrink just enough and never below the floor, wrapping, no-canvas fallback, Template Builder real vs made-up, Edit/Add/Cancel/Reset, Show all, options saved only when used).
- Mutation check: **17 of 18 caught**; the 18th (always taking the new path) gives the very same HTML when the options are off, which is the "prints exactly as before" guarantee.
- Real Chrome, 2,000-student school: 14 real samples from 2,000; designer login gets made-up; Show all, Edit, Add, Reset; phone 390 px (no sideways scroll); Print page with a design using Shrink + 3 lines: screen and PDF match, 286 of 2,000 flagged (names still too long at 75%).
