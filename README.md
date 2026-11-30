# Release P2b.7: Records on phones, selected list, one Photo ▾ button, camera (apply after P2b.6 + P2c.1)

## What changed

| Area | Change |
|---|---|
| Records, phone | Line 1: search. Line 2: More filters · Table / Cards · Select. Show, Class-Section and Columns are inside More filters (same boxes, same ids). The More filters count includes them on a phone. |
| Records, laptop | Bar unchanged. More filters has a **Done** button. |
| More filters | Filters apply as soon as they're picked. **Done** (and ✖ on a phone) only closes the panel. On a phone, Done stays visible above the bottom bar. |
| Selected list | "Select all N matching" now reads "Select all N (all pages)". "3 selected ▾" lists every selected student (ID, name, class), each with a ✖ to drop it. "2 not in the current list" shows when a search hides some. Esc folds the list. |
| Photo ▾ | One button in all 4 edit popups (Records student and staff, Add records, Staff entry): **Take photo / Upload / Remove**. Remove only happens on **Save**, and **Keep photo** undoes it. The old file box stays, hidden, with the same id. |
| Add records + Staff entry forms | **Tap the photo box** to open the camera. Photo ▾ has Take photo / Choose file / Remove. The old "📷 Take Photo" button is hidden. |
| Camera | Opens inside the page on laptops (webcam or USB camera) and phones. Flow: Capture → Retake or Use photo. Phones start on the **back camera**. The last camera used is remembered. A laptop with 2+ cameras shows a Camera list; a phone shows Switch camera. Large photos are resized to 1600 px on the longest side. |
| Camera blocked / missing / busy | A clear message, with steps to allow the camera on this device (Android, iPhone or laptop). Buttons: **Try again**, **Use phone's camera app** (phones; needs no permission) and **Choose file**. |
| Records panel | Photo ▾ → Take photo uses the same camera. |
| Help | Adding records → Photo; Common problems → "The camera doesn't open". |

## Files

| File | Lines | Base |
|---|---|---|
| js/api.js | 1540 | P2b.6 |
| js/manage_student.js | 1959 | P2b.6 |
| js/staff_entry.js | 349 | P2b.6 |
| add_student.html | 1279 | P2b.6 |
| manage_student.html | 180 | P2b.6 |
| help.html | 219 | P2b.6 |
| css/app.css | 1265 | P2b.6 |

No Code.gs change. Production stays on R1 Code.gs.

## Apply
1. Copy the 7 files over the same paths.
2. Hard-refresh (Ctrl+Shift+R). On the phone app: close it fully and reopen it.

## Test on TV_Test
1. **Phone, Records:** search is on line 1; line 2 has More filters · Table/Cards · Select. Open More filters: In school, Class-Section and Columns are at the top. Pick a class: the list changes and the panel stays open. Press **Done**: it closes and the button shows "More filters (1)".
2. **Laptop, Records:** the bar looks as before. More filters has a Done button.
3. **Select:** select 2 students, search another and select it. The bar shows "3 selected ▾" and "2 not in the current list". Open the list, ✖ one, then check Delete names only the rest.
4. **Add records (phone):** tap the photo box. The back camera opens. Capture → Use photo: the photo shows in the box. Then Photo ▾ → Remove clears it.
5. **Add records (laptop):** the webcam opens the same way.
6. **Edit popup (Records or Add records):** Photo ▾ → Remove shows "Will be removed". Cancel keeps the photo; Save removes it. Photo ▾ → Take photo puts the new photo in the small picture, and Save uploads it.
7. **Blocked camera:** block the camera for the site, then tap the box. You see the steps plus Try again / Use phone's camera app / Choose file. Allow it again, then Try again works.
8. **Staff tab:** the same Photo ▾ in Staff entry and in the Records staff edit popup.

## Checks done
- Tests: new test_p2b7 (23 tests). Full kit **889 passed, 0 failed**. 7 mutations all caught.
- Pixel comparison of app.css: Dashboard, Help and Login are identical (the phone top bar differs only by known noise). Add records changes in the photo row, as expected.
- Real Chrome, with a fake camera and with the camera blocked: Add records (laptop and phone), Records (phone and laptop), both edit popups. No page errors.
