/* =============================================
   bulk_upload.js - Bulk Upload (🎓 Students | 👩‍🏫 Staff)
   - Column matching (auto-detect + aliases) as before
   - The server answers ROW BY ROW: each row's new ID, or why it was not saved
   - A batch receipt: pressing Submit again (double click, dropped connection) never saves a row twice
   P2d.7:
   - 3 steps: choose the file -> match the columns -> check and submit
   - a file with several sheets: you choose the sheet; the heading row is found (a title row above is fine)
   - every row of the file has its Excel row number; counts + filters; status in words
   - nothing changes without being shown: a "Changes" box lists every value the page changes,
     and class / section / phone fixes are only suggestions until you confirm them
   - saved 200 rows at a time with a progress bar; each part has its own receipt (never saved twice)
   - every row is shown (a progress bar while a big file is drawn)
   ============================================= */
let rawData = [];
let mappedData = [];
let headers = [];
let schoolFields = [];
let columnMap = {};
let buType = "students";
let buSchoolRow = null;
let buSchoolsRaw = null;
let pendingBatch = null;          // { ref, rows: "1,2,5" } - the part being sent now (kept for older code)
let buBusy = false;
let dupTimer = null, dupSeq = 0;   // possible-duplicate check (runs on the server, only matches come back)

// P2d.7
let rawRowNo = [];                 // Excel row number of each row of rawData
let buWorkbook = null, buSheetName = "", buJson = [], buHeadIdx = 0, buRowStart = 0;
let buDroppedFile = null;
let buFilter = "all";
let buRenderGen = 0;
let pendingParts = {};             // "rows" -> batch receipt of a part that got no answer (re-used: never saved twice)
let buClassLastFix = [];           // [{ i, key, from }] - for "Undo fix" of classes / sections
let buLeaving = false;
// P2d.8
let buSheetMeta = { merges: [], hidden: new Set(), errors: 0 };   // the sheet: merged cells, hidden rows, Excel error cells
let buNextMeta = null;             // handed from buPickSheet / buPickHeadRow to loadRows
let buHiddenSkipped = [];          // hidden rows put aside: { s, abs, row, data }
let buTotalSkipped = [], buTotalInclude = new Set();   // P2d.13: "Total students: 1000" rows put aside
let buSheetFilter = "", buClassFilter = "";            // P2d.13: show one sheet / one class-section
// P2d.9
let buSheets = [];                 // sheets being read: { name, si, json, rowStart, headIdx, meta, group }
let buGroups = [];                 // sheets with the same headings share one matching: { sheets, headers, map, guessed, checked }
let buSheetInfos = [];             // every sheet of the file (for the sheet list)
let rawSheet = [];                 // which sheet (index in buSheets) each row of rawData comes from
let buHiddenInclude = new Set();   // "sheet:row" of hidden rows you chose to include
let buSort = { key: "class", dir: 1 };
let buTypedKept = {};              // field -> rows whose typed value was kept when the field's column changed (P2d.10)   // table order: by class at first (Nursery, LKG, UKG, 1, 2 …)
const buMap = r => (r && buGroups[r._g] ? buGroups[r._g].map : columnMap);
// P2d.11: what was fixed in a row, per kind of issue (phone, class, dob, req…) - so a fixed issue stays listed for a second look
// P2d.13: each fixed cell also records how it was fixed and whether a person has checked it:
// r.how[key] = { what: "typed" | "sugg" | "auto" | "empty" | "keep", from, checked }
function buMarkDone(r, kind, key, on, how) {
  if (!r) return;
  r.done = r.done || {};
  const list = r.done[kind] || [];
  if (on === false) { r.done[kind] = list.filter(k => k !== key); if (r.how) delete r.how[key]; }
  else {
    if (!list.includes(key)) r.done[kind] = list.concat(key);
    r.how = r.how || {};
    r.how[key] = how || { what: "auto", from: buStr(r[key]), checked: false };   // changed by the page: to check
  }
}
const buDone = (r, kind) => !!(r && r.done && r.done[kind] && r.done[kind].length && r.status !== "uploaded" && r.status !== "updated");
const buRowLabel = r => (buSheets.length > 1 && r && r.sheet ? `row ${r.rowNo} of sheet "${r.sheet}"` : `row ${r ? r.rowNo : ""}`);
let buFixLast = {};                // kind -> [{ i, key, from }] (merge fill, blood group) - for "Undo fix"
let buTags = [];                   // per row: Set of issue / warning tags (see buComputeTags)
let buCtx = {};                    // per file: counts used by the warnings (repeated mobile numbers)
const BU_PART = 200;               // rows saved per request
const BU_SYNC = 300;               // up to this many rows are drawn at once; more: in steps with a progress bar
const BU_CHUNK = 250;
const BU_XLERR = /^#(N\/A|REF!|VALUE!|DIV\/0!|NAME\?|NUM!|NULL!|ERROR|SPILL!|CALC!|GETTING_DATA|FORMULA)$/i;   // Excel error cells

const school = sessionStorage.getItem("school");
const buEsc = v => String(v === undefined || v === null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

function showToast(msg, type) {
  const t = document.getElementById("toast");
  if (!t) { return; }
  t.innerText = msg;
  t.className = "toast" + (type ? " toast-" + type : "");
  t.style.display = "block";
  clearTimeout(t._h);
  t._h = setTimeout(() => t.style.display = "none", 3500);
}

const FIELD_ALIASES = {
  name: ["name", "student_name", "student", "full_name", "staff_name", "employee_name"],
  father_s_name: ["father_name", "father", "father_s_name", "guardian_name", "Father's Name"],
  father_s_husband_s_name: ["father_name", "father", "father_s_name", "husband_name", "husband", "father_s_husband_s_name", "guardian_name",
                            "father_husband_name", "father_husband", "father_or_husband_name", "father_s_husband_name"],   // P2d.7: "Father/Husband Name"
  class: ["class", "std", "standard", "grade"],
  section: ["section", "sec", "division"],
  dob: ["dob", "date_of_birth", "birth_date"],
  phone: ["phone", "mobile", "contact", "phone_number", "mobile_no", "mobile_number", "phone_no", "contact_no", "contact_number", "mob_no"],
  address: ["address", "addr", "location", "residence"],
  category: ["category", "type", "staff_type", "cat"],
  designation: ["designation", "post", "role", "position", "job_title"],
  employee_id: ["employee_id", "emp_id", "emp_no", "employee_no", "staff_no"],
  blood_group: ["blood_group", "blood", "bloodgroup"]
};

function normalizeKey(str) {
  return String(str).toLowerCase().replace(/[^a-z0-9]/g, "_").replace(/_+/g, "_");
}

/* ── SETUP: which school, which tab, which fields ── */
async function setupPage() {
  if (!school) { alert("No school selected"); return; }
  if (!buSchoolsRaw) buSchoolsRaw = await getSchools();
  buSchoolRow = rtSchoolRow(buSchoolsRaw, school);
  if (!buSchoolRow) { alert("School config not found"); return; }
  buType = rtCurrentType(buSchoolRow);
  rtRenderTabs(document.querySelector(".heading-wrapper"), buSchoolRow, () => { resetPage(); setupPage(); });
  schoolFields = buType === "staff"
    ? ["Name", "Category", "Designation"].concat(rtStaffFields(buSchoolRow))
    : String(buSchoolRow.fields || "").split(",").map(f => f.trim()).filter(Boolean);
  const staff = buType === "staff";
  document.getElementById("buHeading").textContent = staff ? "📤 Bulk Upload Staff" : "📤 Bulk Upload Students";
  document.getElementById("buHint").innerHTML = staff
    ? "Columns: <b>" + schoolFields.map(buEsc).join(", ") + "</b>. Required: <b>Name</b> and <b>Designation</b>. <b>Category</b>: Staff or Management — left empty, it is saved as <b>Staff</b>."
    : "Columns: <b>" + schoolFields.map(buEsc).join(", ") + "</b>. Required: <b>Name</b> and <b>Class</b>.";
  document.querySelectorAll(".container > .card").forEach(c => { c.style.borderTop = staff ? "4px solid #059669" : ""; });
  const bar = document.getElementById("bulkSetBar");
  if (bar) bar.style.display = staff ? "flex" : "none";
}

function resetPage() {
  rawData = []; mappedData = []; headers = []; columnMap = {}; pendingBatch = null;
  rawRowNo = []; rawSheet = []; buWorkbook = null; buSheetName = ""; buJson = []; buHeadIdx = 0; buRowStart = 0; buDroppedFile = null;
  pendingParts = {}; bulkLastFix = []; buClassLastFix = []; buFilter = "all"; buRenderGen++;
  buSheetMeta = { merges: [], hidden: new Set(), errors: 0, formulas: 0 }; buNextMeta = null; buHiddenSkipped = []; buFixLast = {}; buTags = [];
  buSheets = []; buGroups = []; buSheetInfos = []; buHiddenInclude = new Set(); buTotalInclude = new Set(); buTotalSkipped = []; buSort = { key: "class", dir: 1 }; buWbFile = null;
  document.getElementById("mappingBox").innerHTML = "";
  document.getElementById("tableHead").innerHTML = "";
  document.getElementById("tableBody").innerHTML = "";
  document.getElementById("buResult").style.display = "none";
  const f = document.getElementById("fileInput"); if (f) f.value = "";
  document.getElementById("loadBtn").style.display = "none";
  buSetFileLabel("");
  ["buStep2", "buStep3", "buSheetRow", "buHeadRow", "buNext", "buUnused", "buChanges", "buProgress", "buIssues"].forEach(id => { const el = document.getElementById(id); if (el) el.hidden = true; });
}

document.addEventListener("DOMContentLoaded", setupPage);

function showLoadBtn() {
  const f = document.getElementById("fileInput").files;
  if (f.length > 0) {
    buDroppedFile = null;
    document.getElementById("loadBtn").style.display = "inline-flex";
    buSetFileLabel(f[0].name);
    if (typeof XLSX !== "undefined") buReadWorkbook(f[0]);                   // its sheets, to tick before Load data
  }
}
function buSetFileLabel(name) {
  const el = document.getElementById("buFileName");
  if (!el) return;
  el.innerHTML = name ? `📄 <b>${buEsc(name)}</b> · <u>choose another</u>` : `Drop the Excel file here, or <u>choose a file</u>`;
  const drop = document.getElementById("buDrop");
  if (drop) drop.classList.toggle("is-chosen", !!name);
}

/* ── READ FILE ── */
// P2d.10: the file is read as soon as it is chosen, so its sheets can be ticked BEFORE "Load data"
let buWbFile = null;
function buReadWorkbook(file) {
  return new Promise(resolve => {
    buProgress(true, 0, "Reading the file…");
    const reader = new FileReader();
    reader.onload = function (evt) {
      let workbook = null;
      // raw: text in a .csv stays as written (05/08/2014 is never read as 8 May; 098… keeps its 0)
      // cellStyles: tells which rows are hidden in Excel (P2d.8)
      try { workbook = XLSX.read(new Uint8Array(evt.target.result), { type: "array", raw: true, cellStyles: true }); } catch (err) { workbook = null; }
      buProgress(false);
      if (!workbook || !workbook.SheetNames || !workbook.SheetNames.length) { alert("This file could not be read. Open it in Excel, save it as .xlsx and try again."); resolve(false); return; }
      buWorkbook = workbook; buWbFile = file;
      buSheetInfos = workbook.SheetNames.map((n, i) => buSheetInfo(n, i));
      buDrawSheetList([buDefaultSheet()]);
      resolve(true);
    };
    reader.onerror = function () { buProgress(false); alert("This file could not be read. Choose it again."); resolve(false); };
    reader.readAsArrayBuffer(file);
  });
}
// the first sheet with rows that fits this tab (else the first sheet with rows)
function buDefaultSheet() {
  const want = buType === "staff" ? "staff" : "students";
  let first = buSheetInfos.findIndex(x => x.rows && x.look === want && !x.hidden);
  if (first < 0) first = buSheetInfos.findIndex(x => x.rows);
  return first < 0 ? 0 : first;
}
async function loadData() {
  if (!schoolFields.length) await setupPage();
  const input = document.getElementById("fileInput");
  const file = (input.files && input.files[0]) || buDroppedFile;
  if (!file) { alert("Please select file first"); return; }
  const left = buUnsavedCount();
  if (left && !confirm(`${left} row${left === 1 ? " is" : "s are"} not saved yet. Load the file anyway? They disappear from this screen.`)) return;
  if (!buWorkbook || buWbFile !== file) { if (!(await buReadWorkbook(file))) return; }
  let t = buTickedSheets();
  if (!t.length) t = [buDefaultSheet()];
  buLoadSheets(t, true);
}

/* ── P2d.9: SHEETS - several can be read together ── */
const BU_SIG_STUDENT = ["class", "std", "standard", "grade", "section", "sec", "division", "admission_no", "adm_no", "admission_number", "roll_no", "roll", "roll_number", "father_name", "father_s_name", "mother_name", "mother_s_name", "student_name", "student", "sr_no_admission"];
const BU_SIG_STAFF = ["designation", "post", "category", "staff_name", "employee_id", "emp_id", "emp_no", "employee_name", "staff_type", "husband_name", "father_husband_name", "father_s_husband_s_name", "job_title", "qualification", "date_of_joining", "doj"];
const buKeyOf = h => normalizeKey(String(h === undefined || h === null ? "" : h).trim()).replace(/^_+|_+$/g, "");
function buSheetRowCount(ws) {
  if (!ws || !ws["!ref"] || typeof XLSX === "undefined") return 0;
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: true });
  return rows.slice(buFindHeadRow(rows) + 1).filter(r => Array.isArray(r) && r.some(buFilled)).length;   // rows under the headings
}
// what a sheet looks like: rows under its headings, students / staff / unclear / empty, hidden in Excel
function buSheetInfo(name, idx) {
  const ws = buWorkbook.Sheets[name];
  const json = ws && ws["!ref"] ? XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: true }) : [];
  const head = buFindHeadRow(json), heads = (json[head] || []).map(buKeyOf);
  const rows = json.slice(head + 1).filter(r => Array.isArray(r) && r.some(buFilled)).length;
  const score = new Set((json[head] || []).map(buStrictField).filter(Boolean)).size;
  const stu = heads.filter(h => BU_SIG_STUDENT.includes(h)).length, stf = heads.filter(h => BU_SIG_STAFF.includes(h)).length;
  const meta = buWorkbook.Workbook && buWorkbook.Workbook.Sheets && buWorkbook.Workbook.Sheets[idx];
  const hidden = !!(meta && meta.Hidden);
  const look = !rows ? "empty" : stf > stu ? "staff" : stu > 0 ? "students" : score >= 2 ? (buType === "staff" ? "staff" : "students") : "unclear";
  return { name, idx, rows, look, hidden };
}
function buSheetLookText(x) {
  const t = { students: "Students", staff: "Staff (has Designation / Category)", empty: "No rows", unclear: "Headings not clear" }[x.look];
  return t + (x.hidden ? " · hidden in Excel" : "");
}
function buDrawSheetList(ticked) {
  const box = document.getElementById("buSheetRow");
  if (!buSheetInfos.length || buSheetInfos.length < 2) { box.hidden = true; box.innerHTML = ""; return; }
  const want = buType === "staff" ? "staff" : "students", other = want === "staff" ? "students" : "staff";
  box.hidden = false;
  box.innerHTML = `<div class="md-bu__sheetdd">
      <button type="button" class="md-bu__sheetddbtn" id="buSheetBtn" aria-haspopup="true" aria-expanded="false" aria-controls="buSheetPanel" onclick="buToggleSheetList()"></button>
      <div class="md-bu__sheetpanel" id="buSheetPanel" hidden>
        <div class="md-bu__sheetshead">This file has ${buSheetInfos.length} sheets. Tick the ones to read; their rows go into one table.</div>
        <label class="md-bu__sheetall"><input type="checkbox" id="buSheetsMatching" onclick="buTickMatchingSheets(this.checked)"> All ${want === "staff" ? "staff" : "student"} sheets <span>(found by their headings)</span></label>
        <div class="md-bu__sheetlist" id="buSheetList">${buSheetInfos.map(x => `
          <label class="md-bu__sheet md-bu__sheet--${x.look}${x.look === other ? " is-other" : ""}">
            <input type="checkbox" class="bu-sheet" value="${x.idx}" ${ticked.includes(x.idx) ? "checked" : ""} ${x.rows ? "" : "disabled"} onchange="buSheetTicksChanged()">
            <span class="md-bu__sheetname">${buEsc(x.name)}</span>
            <span class="md-bu__sheetrows">${x.rows} row${x.rows === 1 ? "" : "s"}</span>
            <span class="md-bu__sheetlook">${buEsc(buSheetLookText(x))}${x.look === other ? ` — use the ${other === "staff" ? "Staff" : "Students"} tab for it` : ""}</span>
          </label>`).join("")}</div>
        <div class="md-bu__sheetfoot"><button type="button" class="md-btn md-btn--secondary md-btn--sm" onclick="buToggleSheetList(false)">Done</button></div>
      </div>
    </div>
    <span class="md-bu__sheetnote" id="buSheetNote"></span>`;
  buSheetTicksChanged();
}
function buToggleSheetList(open) {
  const p = document.getElementById("buSheetPanel"), b = document.getElementById("buSheetBtn"); if (!p) return;
  const on = open === undefined ? p.hidden : open;
  p.hidden = !on; b.setAttribute("aria-expanded", String(on));
}
function buTickedSheets() { return [...document.querySelectorAll(".bu-sheet:checked")].map(c => Number(c.value)); }
function buSheetTicksChanged() {
  const t = buTickedSheets(), now = buSheets.map(s => s.si).join(","), want = buType === "staff" ? "staff" : "students";
  const btn = document.getElementById("buSheetBtn"); if (!btn) return;
  const names = t.map(i => buSheetInfos[i].name);
  btn.innerHTML = `Sheets: <b>${names.length ? buEsc(names.slice(0, 2).join(", ")) + (names.length > 2 ? ` +${names.length - 2}` : "") : "none"}</b> ▾`;
  const all = document.getElementById("buSheetsMatching");
  const match = buSheetInfos.filter(x => x.rows && x.look === want).map(x => x.idx);
  if (all) all.checked = match.length > 0 && match.every(i => t.includes(i)) && t.length === match.length;
  const odd = t.map(i => buSheetInfos[i]).filter(x => x.look !== want && x.look !== "empty");
  const loaded = buSheets.length && rawData.length !== undefined && now !== "" ;
  document.getElementById("buSheetNote").innerHTML = (!t.length ? "Tick at least one sheet." : loaded && t.join(",") !== now ? `Press <b>Load data</b> to read the ticked sheet${t.length === 1 ? "" : "s"}.` : "")
    + (odd.length ? ` ⚠ ${odd.map(x => `<b>${buEsc(x.name)}</b>`).join(", ")} ${odd.length === 1 ? "does" : "do"} not look like ${want === "staff" ? "staff" : "student"} data.` : "");
}
function buTickMatchingSheets(on) {
  const want = buType === "staff" ? "staff" : "students", def = buDefaultSheet();
  if (on === undefined) on = true;
  document.querySelectorAll(".bu-sheet").forEach(c => { const x = buSheetInfos[Number(c.value)]; c.checked = on ? !!x && x.rows > 0 && x.look === want : Number(c.value) === def; });
  buSheetTicksChanged();
}
function buApplySheetTicks() { const t = buTickedSheets(); if (t.length) buLoadSheets(t); }   // kept for older code (Load data does this now)
// G1 (kept for older code): read one sheet
function buPickSheet(name, fresh) {
  if (!buWorkbook) return;
  const i = buWorkbook.SheetNames.indexOf(name); if (i < 0) return;
  document.querySelectorAll(".bu-sheet").forEach(c => { c.checked = Number(c.value) === i; });
  buLoadSheets([i], fresh);
}
// one sheet: its rows, where the headings are, merged cells, hidden rows, Excel error cells and formulas without a value
function buReadSheet(name, si) {
  const ws = buWorkbook.Sheets[name];
  const rowStart = ws && ws["!ref"] ? XLSX.utils.decode_range(ws["!ref"]).s.r : 0;
  const json = ws && ws["!ref"] ? XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: true }) : [];
  let errors = 0, formulas = 0;
  // P2d.8: Excel error cells (#N/A, #REF!...) would arrive empty: keep their text so the row is marked.
  // P2d.9: a formula Excel saved without its value would arrive empty too.
  if (ws && ws["!ref"]) Object.keys(ws).forEach(a => {
    const cell = ws[a];
    if (a[0] === "!" || !cell) return;
    const err = cell.t === "e", noval = !!cell.f && (cell.t === "z" || cell.v === undefined || cell.v === null);
    if (!err && !noval) return;
    const c = XLSX.utils.decode_cell(a), k = c.r - rowStart;
    if (k < 0) return;
    while (json.length <= k) json.push([]);
    if (!Array.isArray(json[k])) json[k] = [];
    if (err) { json[k][c.c] = cell.w || "#ERROR"; errors++; } else { json[k][c.c] = "#FORMULA"; formulas++; }
  });
  const hidden = new Set();
  (ws && ws["!rows"] || []).forEach((r, a) => { if (r && r.hidden) hidden.add(a); });
  return { name, si, json, rowStart, headIdx: buFindHeadRow(json), meta: { merges: (ws && ws["!merges"]) || [], hidden, errors, formulas } };
}
function buLoadSheets(list, fresh) {
  const left = fresh ? 0 : buUnsavedCount();
  if (left && !confirm(`${left} row${left === 1 ? " is" : "s are"} not saved yet. Read the ticked sheets anyway? They disappear from this screen.`)) {
    document.querySelectorAll(".bu-sheet").forEach(c => { c.checked = buSheets.some(s => s.si === Number(c.value)); }); buSheetTicksChanged(); return;
  }
  buSheets = list.map(i => buReadSheet(buWorkbook.SheetNames[i], i));
  buSheetName = buSheets.length ? buSheets[0].name : "";
  buHiddenInclude = new Set(); buTotalInclude = new Set();
  buGroupSheets();
  buBuildRows();
  buSheetTicksChanged();
}
// sheets with the same headings share one column matching (a "group")
function buGroupSheets() {
  const bySig = {};
  buGroups = [];
  buSheets.forEach((sh, s) => {
    const hd = (sh.json[sh.headIdx] || []).map(h => String(h === undefined || h === null ? "" : h).trim());
    while (hd.length && !hd[hd.length - 1]) hd.pop();
    const sig = hd.map(h => h.toLowerCase()).join("|");
    if (bySig[sig] === undefined) { bySig[sig] = buGroups.length; buGroups.push({ sheets: [], headers: hd, map: {}, guessed: new Set(), checked: false }); }
    sh.group = bySig[sig];
    buGroups[sh.group].sheets.push(s);
  });
  if (!buGroups.length) buGroups.push({ sheets: [], headers: [], map: {}, guessed: new Set(), checked: false });
  headers = buGroups[0].headers;
}
// G2: the heading row chosen by hand (s: which sheet; one sheet: the first)
function buPickHeadRow(v, s) {
  s = s === undefined ? 0 : Number(s);
  const left = buUnsavedCount();
  if (left && !confirm(`${left} row${left === 1 ? " is" : "s are"} not saved yet. Read the sheet again from this heading row? They disappear from this screen.`)) {
    buDrawHeadRow(); return;
  }
  if (!buSheets[s]) return;
  buSheets[s].headIdx = Number(v);
  buGroupSheets();
  buBuildRows();
}

const buFilled = c => c !== undefined && c !== null && String(c).trim() !== "";

// rows[headIdx] = the file's header row (found automatically when not given). One sheet, given directly.
function loadRows(json, headIdx) {
  const j = Array.isArray(json) ? json : [];
  const meta = buNextMeta || { merges: [], hidden: new Set(), errors: 0, formulas: 0 };   // called directly (no sheet): nothing hidden or merged
  buNextMeta = null;
  buSheets = [{ name: buSheetName || "", si: 0, json: j, rowStart: buRowStart, headIdx: headIdx === undefined || headIdx === null || isNaN(headIdx) ? buFindHeadRow(j) : Number(headIdx), meta }];
  buHiddenInclude = new Set(); buTotalInclude = new Set();
  buGroupSheets();
  buBuildRows();
}
// P2d.13: a "Total students: 1000" / "Grand total" line under the list - not a student
function buIsTotalRow(r) {
  const filled = r.filter(buFilled);
  return filled.length >= 1 && filled.length <= 3 && /^\s*(grand\s+|sub\s*-?\s*)?total\b/i.test(String(filled[0]));
}
function buIncludeTotals() {
  buTotalSkipped.forEach(x => { rawData.push(x.data); rawRowNo.push(x.row); rawSheet.push(x.s); buTotalInclude.add(x.s + ":" + x.abs); });
  const n = buTotalSkipped.length; buTotalSkipped = [];
  buildTable();
  showToast(`${n} row${n === 1 ? "" : "s"} added to the table.`, "success");
}
// every row of the sheets being read, in one list (hidden rows put aside)
function buBuildRows() {
  rawData = []; rawRowNo = []; rawSheet = []; buHiddenSkipped = []; buTotalSkipped = []; buSheetFilter = ""; buClassFilter = "";
  buSheets.forEach((sh, s) => {
    sh.json.slice(sh.headIdx + 1).forEach((r, k) => {
      if (!Array.isArray(r) || !r.some(buFilled)) return;
      const abs = sh.rowStart + sh.headIdx + 1 + k;                           // 0-based row of the sheet
      if (sh.meta.hidden.has(abs) && !buHiddenInclude.has(s + ":" + abs)) { buHiddenSkipped.push({ s, abs, row: abs + 1, data: r }); return; }
      if (buIsTotalRow(r) && !buTotalInclude.has(s + ":" + abs)) { buTotalSkipped.push({ s, abs, row: abs + 1, data: r }); return; }   // P2d.13
      rawData.push(r); rawRowNo.push(abs + 1); rawSheet.push(s);
    });
  });
  const first = buSheets[0] || { json: [], headIdx: 0, rowStart: 0, meta: { merges: [], hidden: new Set() } };
  buJson = first.json; buHeadIdx = first.headIdx; buRowStart = first.rowStart; buSheetMeta = first.meta;   // kept for older code
  mappedData = []; pendingBatch = null; pendingParts = {}; bulkLastFix = []; buClassLastFix = []; buFixLast = {}; buFilter = "all"; buSort = { key: "class", dir: 1 };
  buSearchText = ""; { const se = document.getElementById("buSearch"); if (se) se.value = ""; }
  document.getElementById("buResult").style.display = "none";
  document.getElementById("buNext").hidden = true;
  buDrawHeadRow();
  document.getElementById("buStep2").hidden = false;
  document.getElementById("buStep3").hidden = false;
  renderMapping();
  showToast(`${rawData.length} row(s) read from the file`, "success");
}

// The heading row: the first row (of the first 20) that names at least 2 of this school's fields; else row 1
function buFindHeadRow(json) {
  let best = -1, bestScore = 1;
  for (let i = 0; i < Math.min(20, json.length); i++) {
    const row = Array.isArray(json[i]) ? json[i] : [];
    const found = new Set(row.map(c => buStrictField(c)).filter(Boolean));
    if (found.size > bestScore) { best = i; bestScore = found.size; }
  }
  return best < 0 ? 0 : best;
}
function buHeadOptions(sh) {
  const n = Math.min(20, sh.json.length);
  let html = "";
  for (let i = 0; i < n; i++) {
    const cells = (Array.isArray(sh.json[i]) ? sh.json[i] : []).filter(buFilled).slice(0, 4).map(c => String(c).trim().slice(0, 18));
    html += `<option value="${i}" ${i === sh.headIdx ? "selected" : ""}>Row ${sh.rowStart + i + 1}${cells.length ? ": " + buEsc(cells.join(", ")) : " (empty)"}</option>`;
  }
  return html;
}
function buDrawHeadRow() {
  const sel = document.getElementById("buHeadSel");
  const sh = buSheets[0];
  // several sheets: each sheet's heading row is chosen in step 2 (under its name)
  if (!sh || buSheets.length > 1) { document.getElementById("buHeadRow").hidden = true; return; }
  sel.innerHTML = buHeadOptions(sh);
  sel.value = String(sh.headIdx);
  document.getElementById("buHeadRow").hidden = !Math.min(20, sh.json.length);
}

/* ── COLUMN MATCHING ── */
// the exact field name, or one of its other names (no guessing)
function buStrictField(header) {
  const h = normalizeKey(String(header === undefined || header === null ? "" : header).trim());
  if (!h || h === "_") return "";
  for (const f of schoolFields) if (h === normalizeKey(f)) return normalizeKey(f);
  for (const fieldKey in FIELD_ALIASES) {
    if (FIELD_ALIASES[fieldKey].map(normalizeKey).includes(h) && schoolFields.some(f => normalizeKey(f) === fieldKey)) return fieldKey;
  }
  return "";
}
// one group's automatic matching
function buAutoMap(g) {
  const fields = schoolFields.map(f => ({ original: f, key: normalizeKey(f) }));
  g.map = {}; g.guessed = new Set();
  const used = new Set();
  // 1st: a heading with the field's own name or a known other name ("Mobile" for Phone).
  // 2nd: as before, a heading that starts with the field's name - only for fields still without a column,
  // and never a column already taken (so "Class Teacher" no longer takes Class when a "Class" column exists). Marked "check".
  fields.forEach(f => g.headers.forEach((h, i) => {
    if (g.map[f.key] === undefined && !used.has(i) && buStrictField(h) === f.key) { g.map[f.key] = i; used.add(i); }
  }));
  fields.forEach(f => g.headers.forEach((h, i) => {
    if (g.map[f.key] === undefined && !used.has(i) && autoMapField(h) === f.key) { g.map[f.key] = i; used.add(i); g.guessed.add(f.key); }
  }));
}
function renderMapping() {
  if (!buGroups.length) buGroupSheets();
  buGroups.forEach(g => { buAutoMap(g); g.checked = false; });
  columnMap = buGroups[0].map;
  headers = buGroups[0].headers;
  buDrawMapping();
  buildTable();
}

function buColName(i) {
  let s = "", n = i + 1;
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
function buRequiredKeys() {
  return buType === "staff" ? ["name", "designation"] : ["name", "class"].filter(k => schoolFields.some(f => normalizeKey(f) === k));
}
// a value of column i in the group's rows (an example for step 2)
function buExample(gi, i, key) {
  for (let k = 0; k < rawData.length; k++) {
    if (buSheets[rawSheet[k]].group !== gi) continue;
    const v = rawData[k][i];
    if (!buFilled(v)) continue;
    const t = typeof v === "number" && key === "dob" ? formatDOB(v) : String(v).trim();
    return t.length > 28 ? t.slice(0, 27) + "…" : t;
  }
  return "";
}
function buGroupName(g) { return g.sheets.map(s => buSheets[s].name).filter(Boolean).join(", ") || "Your file"; }
function buGroupRows(gi) { return rawSheet.filter(s => buSheets[s].group === gi).length; }
// the class a sheet's name gives ("Class 5", "5th", "V-A" -> 5 / 5 + A); null if the name is not a class
function buSheetClass(s) {
  const sh = buSheets[s]; if (!sh || !sh.name) return null;
  const n = sh.name.trim(), c = buClassGuess(n);
  if (c) return { cls: c, sec: "" };
  const m = /^(.*?)[\s\-\/]*([a-z])$/i.exec(n.replace(/^(class|std|standard|grade)\s*[-:]?\s*/i, ""));
  const gc = m && m[1] ? buClassGuess(m[1]) : "", gs = m ? buInList(buList("sections"), m[2]) : "";
  return gc && gs ? { cls: gc, sec: gs } : null;
}
function buMappingProblems() {
  // groups other than the first: their matching must be looked at once ("✓ Looks right")
  return buGroups.map((g, gi) => ({ g, gi })).filter(x => x.gi > 0 && !x.g.checked && buGroupRows(x.gi));
}
function buDrawMapping() {
  const fields = schoolFields.map(f => ({ original: f, key: normalizeKey(f) }));
  const need = buRequiredKeys();
  const box = document.getElementById("mappingBox");
  const unusedOf = gi => { const g = buGroups[gi], usedCols = new Set(Object.values(g.map));
    return g.headers.map((h, i) => ({ h, i })).filter(x => x.h && !usedCols.has(x.i) && rawData.some((r, k) => buSheets[rawSheet[k]].group === gi && buFilled(r[x.i]))); };
  // each column of the file with its first values, so the right one is easy to see (P2d.10)
  const samples = {};
  const sampleOf = (gi, i) => { const k = gi + ":" + i; if (samples[k] !== undefined) return samples[k];
    const seen = []; for (let r = 0; r < rawData.length && seen.length < 3; r++) { if (buSheets[rawSheet[r]].group !== gi) continue; const v = rawData[r][i]; if (!buFilled(v)) continue;
      const t = typeof v === "number" && buGroups[gi] && buGroups[gi].map.dob === i ? formatDOB(v) : String(v).trim();   // an Excel date shown as a date
      if (!seen.includes(t)) seen.push(t.slice(0, 16)); }
    return (samples[k] = seen.join(", ")); };
  const opts = (g, col) => { const gi = buGroups.indexOf(g); return `<option value="">Ignore (leave empty)</option>` + g.headers.map((h, i) => { const sm = sampleOf(gi, i);
    return `<option value="${i}" ${col === i ? "selected" : ""}>${buEsc(h || `(column ${buColName(i)}, no heading)`)}${sm ? "" : " (empty)"}</option>`; }).join(""); };   // names only; the example is shown under the list
  const sheetCls = gi => { const c = buGroups[gi].sheets.map(buSheetClass).filter(Boolean); return c.length === buGroups[gi].sheets.length ? c.map(x => x.cls + (x.sec ? "-" + x.sec : "")).join(", ") : ""; };
  const note = (gi, f, req) => {
    const g = buGroups[gi], col = g.map[f.key], staffCat = buType === "staff" && f.key === "category";
    const fl = k => buEsc(schoolFields.find(x => normalizeKey(x) === k) || k);
    const kept = (buTypedKept[f.key] || []).filter(i => mappedData[i] && mappedData[i]._g === gi);
    const extra = (g.moved && g.moved[f.key] && col === undefined ? `<span class="md-bu__moved">⚠ Its column is now used by ${fl(g.moved[f.key])}. Choose another column or leave it empty.</span> ` : "")
      + (kept.length ? `<span class="md-bu__moved">⚠ ${kept.length} cell${kept.length === 1 ? "" : "s"} you typed ${kept.length === 1 ? "was" : "were"} kept (row${kept.length === 1 ? "" : "s"} ${kept.slice(0, 5).map(i => mappedData[i].rowNo).join(", ")}${kept.length > 5 ? "…" : ""}). <button type="button" class="md-link" onclick="buUseColumn('${f.key}')">Use the column instead</button></span> ` : "")
      + (g.manual && g.manual.has(f.key) && col !== undefined ? `<span class="md-bu__chosen">you chose</span> ` : "");
    if (col !== undefined) return extra + noteBase(gi, f, req, g, col, staffCat);
    return extra + noteBase(gi, f, req, g, col, staffCat);
  };
  const noteBase = (gi, f, req, g, col, staffCat) => {
    if (col !== undefined) {
      const ex = buExample(gi, col, f.key);
      return (g.guessed.has(f.key) ? `<span class="md-bu__guess" title="Matched by a similar heading: check it">check: guessed from "${buEsc(g.headers[col])}"</span> ` : "") + (ex ? `<span class="md-bu__ex">e.g. <b>${buEsc(ex)}</b></span>` : `<span class="md-bu__ex">column is empty</span>`);
    }
    if (f.key === "class" && sheetCls(gi)) return `<span class="md-bu__ex">Not in this sheet: the sheet name gives the class (<b>${buEsc(sheetCls(gi))}</b>) - see Issues</span>`;
    return req ? `<span class="md-bu__warn">⚠ Not matched: needed</span>` : staffCat ? `<span class="md-bu__ex">Not in file: everyone saved as Staff</span>` : `<span class="md-bu__ex">Not matched: left empty</span>`;
  };
  if (buGroups.length <= 1) {
    box.innerHTML =
      `<p class="md-bu__maphint">Each field of this school, and the column of your file it is read from. Change any that are wrong.</p>
       <div class="md-bu__maplist">` +
      fields.map(f => {
        const col = buGroups[0].map[f.key], req = need.includes(f.key);
        return `
        <div class="md-bu__map${col === undefined && req && !(f.key === "class" && sheetCls(0)) ? " md-bu__map--need" : buGroups[0].guessed.has(f.key) ? " md-bu__map--guess" : ""}">
          <label class="md-bu__mapfield" for="buMap_${f.key}">${buEsc(f.original)}${req ? ' <span class="md-bu__req" title="Required">*</span>' : ""}</label>
          <select id="buMap_${f.key}" onchange="mapColumn('${f.key}', this.value)" title="Column of your file for ${buEsc(f.original)}">${opts(buGroups[0], col)}</select>
          ${note(0, f, req)}
        </div>`;
      }).join("") + `</div>`;
    // G5: columns of the file that no field reads
    const unused = unusedOf(0), ub = document.getElementById("buUnused");
    ub.hidden = !unused.length;
    ub.innerHTML = unused.length ? `Columns in your file not used: <b>${unused.map(x => buEsc(x.h)).join(", ")}</b>. To use one, choose it in the list above.` : "";
    return;
  }
  // P2d.9: several groups of sheets - one column per group, so every sheet's matching is in view
  document.getElementById("buUnused").hidden = true;
  const head = buGroups.map((g, gi) => {
    const sheets = g.sheets.map(s => buSheets[s]);
    return `<th class="md-bu__mtg${gi ? (g.checked ? " is-checked" : " is-diff") : ""}" scope="col">
      <div class="md-bu__mtname">${sheets.map(sh => buEsc(sh.name)).join(", ")}</div>
      <div class="md-bu__mtrows">${buGroupRows(gi)} rows${sheets.length > 1 ? " · same headings" : ""}</div>
      ${sheets.map(sh => `<label class="md-bu__mthead">${sheets.length > 1 ? `<b>${buEsc(sh.name)}</b>: headings on` : "Headings on"} <select onchange="buPickHeadRow(this.value, ${buSheets.indexOf(sh)})" title="The heading row of sheet ${buEsc(sh.name)}">${buHeadOptions(sh)}</select></label>`).join("")}
      ${gi === 0 ? `<div class="md-bu__mtbadge">First sheet</div>`
        : g.checked ? `<button type="button" class="md-btn md-btn--ghost md-btn--sm" onclick="buCheckGroup(${gi}, false)">✓ Checked</button>`
        : `<div class="md-bu__mtbadge md-bu__mtbadge--diff">Different headings: check this column</div><button type="button" class="md-btn md-btn--secondary md-btn--sm" id="buCheck${gi}" onclick="buCheckGroup(${gi}, true)">✓ Looks right</button>`}
    </th>`;
  }).join("");
  const body = fields.map(f => {
    const req = need.includes(f.key);
    return `<tr><th scope="row">${buEsc(f.original)}${req ? ' <span class="md-bu__req" title="Required">*</span>' : ""}</th>${buGroups.map((g, gi) => {
      const col = g.map[f.key];
      const cls = col === undefined ? (req && !(f.key === "class" && sheetCls(gi)) ? "need" : "none") : g.guessed.has(f.key) ? "guess" : "ok";
      return `<td class="md-bu__mt--${cls}"><select onchange="buMapColumn(${gi}, '${f.key}', this.value)" aria-label="${buEsc(f.original)} in ${buEsc(buGroupName(g))}">${opts(g, col)}</select>${note(gi, f, req)}</td>`;
    }).join("")}</tr>`;
  }).join("");
  const foot = `<tr><th scope="row">Not used</th>${buGroups.map((g, gi) => { const u = unusedOf(gi); return `<td class="md-bu__mtunused">${u.length ? u.map(x => buEsc(x.h)).join(", ") : "—"}</td>`; }).join("")}</tr>`;
  const todo = buMappingProblems();
  box.innerHTML = `<p class="md-bu__maphint"><b>Your sheets have different headings</b>, so each group of sheets is matched on its own (one column each). Check every column: <span class="md-bu__guess">check</span> = guessed from a similar heading, red = needed but not found.${todo.length ? ` <b class="md-bu__nbad">${todo.length} column${todo.length === 1 ? "" : "s"} still to check.</b>` : ""}</p>
    <div class="md-bu__mtwrap"><table class="md-bu__mtable"><thead><tr><th scope="col">Field</th>${head}</tr></thead><tbody>${body}${foot}</tbody></table></div>`;
}
function buCheckGroup(gi, on) { if (buGroups[gi]) { buGroups[gi].checked = !!on; buDrawMapping(); } }

function buMapColumn(gi, fieldKey, columnIndex) {
  const g = buGroups[gi]; if (!g) return;
  g.moved = g.moved || {}; g.manual = g.manual || new Set();
  if (columnIndex === "") delete g.map[fieldKey];
  else {
    columnIndex = Number(columnIndex);
    // a column belongs to one field: the field that had it is now without a column - said, not silent
    for (const key in g.map) if (g.map[key] === columnIndex && key !== fieldKey) { delete g.map[key]; g.moved[key] = fieldKey; g.guessed.delete(key); }
    g.map[fieldKey] = columnIndex;
  }
  delete g.moved[fieldKey];
  g.guessed.delete(fieldKey);                                              // chosen by a person
  g.manual.add(fieldKey);
  buildTable();
  buDrawMapping();
}
// the cells you typed in a field whose column changed: take the column's value instead
function buUseColumn(key) {
  (buTypedKept[key] || []).forEach(i => {
    const r = mappedData[i]; if (!r || r.status === "uploaded") return;
    r[key] = r._src[key]; if (r.typed) delete r.typed[key];
    r.problem = rowProblem(r); r.valid = !r.problem;
  });
  delete buTypedKept[key];
  renderTable(); buDrawMapping(); scheduleDupCheck();
}
function mapColumn(fieldKey, columnIndex) { buMapColumn(0, fieldKey, columnIndex); }

function autoMapField(header) {
  const h = normalizeKey(header);
  for (const f of schoolFields) if (h === normalizeKey(f)) return normalizeKey(f);
  for (const fieldKey in FIELD_ALIASES) {
    if (FIELD_ALIASES[fieldKey].map(normalizeKey).includes(h) && schoolFields.some(f => normalizeKey(f) === fieldKey)) return fieldKey;
  }
  for (const f of schoolFields) {
    const key = normalizeKey(f);
    if (h && (h.startsWith(key) || key.startsWith(h))) return key;
  }
  return "";
}

/* ── ROWS ── */
function rowProblem(obj) {
  for (const f of schoolFields) {                                          // P2d.8: #N/A, #REF!… from Excel
    const k = normalizeKey(f), v = obj[k] === undefined || obj[k] === null ? "" : String(obj[k]).trim();
    if (v === "#FORMULA") return `${f.trim()}: a formula Excel saved without its value - type the value (or open the file in Excel, save it and load it again)`;
    if (BU_XLERR.test(v)) return `${f.trim()}: Excel error ${v} - type the right value`;
  }
  if (!String(obj.name || "").trim()) return "Invalid student: no name";
  if (buType === "staff") {
    const c = String(obj.category || "").trim().toLowerCase();
    if (c && c !== "staff" && c !== "management") return "Category must be Staff or Management";
    if (!String(obj.designation || "").trim()) return "Designation is empty";
  } else if (schoolFields.some(f => normalizeKey(f) === "class") && !String(obj.class || "").trim()) {
    return "Class is empty";
  } else if (buNotInList(obj).length) {
    const nl = buNotInList(obj)[0];                                       // P2d.13: not in your lists - fix it, or keep it as written
    return `${nl.key === "class" ? "Class" : "Section"} "${nl.value}" is not in your list${nl.note ? ` (${nl.note})` : ""}`;
  }
  return personProblemForRow(obj);
}

/* ── R1: DATE OF BIRTH AND PHONE RULES (api.js; the server checks the same) ── */
function personProblemForRow(obj) {
  const kind = buType === "staff" ? "staff" : "student";
  for (const f of schoolFields) {
    const key = normalizeKey(f);
    if (buMap(obj)[key] === undefined && obj[key] === undefined) continue;
    const v = obj[key];
    if (key === "dob" && typeof mdDobProblem === "function") { const why = mdDobProblem(String(v === undefined || v === null ? "" : v), kind); if (why) return why; }
    else if (typeof mdIsPhoneKey === "function" && mdIsPhoneKey(key)) { const why = mdPhoneProblem(String(v === undefined || v === null ? "" : v), f.trim()); if (why) return why; }
  }
  return "";
}
// A phone cell that only needs tidying ("+91 98765 43210", "098765-43210", "0091 98765 43210", "Mob: 98765 43210",
// "9876543210.0") -> its 10 digits; "" if it cannot be fixed safely. Only ever offered in "Review and fix".
function bulkPhoneFix(value) {
  let s = String(value === undefined || value === null ? "" : value).trim();
  if (!s) return "";
  if (/[\/,;|&]|\band\b|\bor\b/i.test(s)) return "";            // two numbers in one cell: see bulkPhoneChoices
  s = s.replace(/^(mob(ile)?|ph(one)?|mo|m|cell|contact|whats\s*app|wa|tel)\s*[.:\-#]*\s*(no|number|num)?\s*[.:\-#]*\s*/i, "");   // a label in front
  s = s.replace(/\.0+$/, "");                                      // a number Excel wrote as 9876543210.0
  if (/[^\d\s\-().+]/.test(s)) return "";                          // letters or other marks: not a phone format issue
  let d = s.replace(/[^\d+]/g, "");
  if (d.startsWith("+91")) d = d.slice(3);
  else if (d.startsWith("+")) return "";
  else if (d.length === 14 && d.startsWith("0091")) d = d.slice(4);
  else if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) && d !== String(value).trim() ? d : "";
}
// "9876543212 / 9123456789" -> ["9876543212", "9123456789"] (each tidied; "" where a part is not a mobile number);
// null when the cell does not hold two or more numbers
function bulkPhoneChoices(value) {
  const s = String(value === undefined || value === null ? "" : value).trim();
  if (!/[\/,;|&]|\band\b|\bor\b/i.test(s)) return null;
  const parts = s.split(/[\/,;|&]|\band\b|\bor\b/i).map(x => x.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  return parts.map(p => /^[6-9]\d{9}$/.test(p) ? p : bulkPhoneFix(p));
}
// every phone cell (rows not yet uploaded) that can be tidied, and every DOB / phone problem that needs a person.
// Two numbers in one cell: offered as a choice (the first good one picked; you can pick the other) - never changed unseen.
function bulkPhoneReview() {
  const fixes = [], byHand = [];
  mappedData.forEach((r, i) => {
    if (r.status === "uploaded") return;
    schoolFields.forEach(f => {
      const key = normalizeKey(f);
      if (buMap(r)[key] === undefined) return;
      const v = r[key];
      if (typeof mdIsPhoneKey === "function" && mdIsPhoneKey(key)) {
        const why = mdPhoneProblem(String(v === undefined || v === null ? "" : v), f.trim());
        if (!why) return;
        const opts = bulkPhoneChoices(v);
        const fixed = opts ? "" : bulkPhoneFix(v);
        if (opts && opts.some(Boolean)) fixes.push({ i, key, field: f.trim(), from: String(v), to: opts.find(Boolean), options: opts });
        else if (fixed) fixes.push({ i, key, field: f.trim(), from: String(v), to: fixed });
        else byHand.push({ i, field: f.trim(), value: String(v), why });
      } else if (key === "dob" && typeof mdDobProblem === "function") {
        const why = mdDobProblem(String(v === undefined || v === null ? "" : v), buType === "staff" ? "staff" : "student");
        if (why) byHand.push({ i, field: f.trim(), value: String(v), why });
      }
    });
  });
  return { fixes, byHand };
}
let bulkLastFix = [];            // [{ i, key, from }] - for "Undo fix"
function updatePhoneFixBar() { return; }    // P2d.13: drawn by buRenderIssues
const buRowNo = i => (mappedData[i] && mappedData[i].rowNo) || i + 2;
function openPhoneReview() {
  const { fixes, byHand } = bulkPhoneReview();
  const name = i => buEsc(mappedData[i].name || "");
  document.getElementById("phoneReviewBody").innerHTML =
    `<p class="md-bu__dnote">Nothing changes until you press <b>Fix ticked</b>, and even then only in this table: nothing is saved until you submit.</p>` +
    (fixes.length ? `<div class="md-bu__dscroll"><table class="pr-table"><thead><tr><th><input type="checkbox" checked onclick="document.querySelectorAll('.pr-fix').forEach(c => { c.checked = this.checked; }); countPhoneFixes();" title="Tick / untick all"></th><th>Row</th><th>Name</th><th>Field</th><th>Now</th><th>Becomes</th></tr></thead><tbody>` +
      fixes.map((x, k) => `<tr${x.options ? ' class="pr-two"' : ""}><td><input type="checkbox" class="pr-fix" data-k="${k}" checked onchange="countPhoneFixes()"></td><td>${buRowNo(x.i)}</td><td>${name(x.i)}</td><td>${buEsc(x.field)}</td><td><code>${buEsc(x.from)}</code></td><td>${x.options
        ? `<div class="pr-pick" role="radiogroup" aria-label="Which number to keep">${x.options.map((o, j) => o
            ? `<label><input type="radio" name="prpick${k}" value="${j}" ${o === x.to ? "checked" : ""}> <code>${buEsc(o)}</code></label>`
            : `<span class="pr-bad" title="Not a 10-digit mobile number">✕ number ${j + 1} is not a mobile number</span>`).join("")}<span class="pr-note">Two numbers: keep one</span></div>`
        : `<code>${buEsc(x.to)}</code>`}</td></tr>`).join("") +
      `</tbody></table></div>` : `<p>No phone numbers can be fixed automatically.</p>`) +
    (byHand.length ? `<h4 class="md-bu__dh4">Need fixing by hand (${byHand.length})</h4><p class="md-bu__dnote">Click the cell in the table and correct it.</p><div class="md-bu__dscroll"><table class="pr-table"><thead><tr><th>Row</th><th>Name</th><th>Field</th><th>Value</th><th>Why</th></tr></thead><tbody>` +
      byHand.map(x => `<tr><td>${buRowNo(x.i)}</td><td>${name(x.i)}</td><td>${buEsc(x.field)}</td><td><code>${buEsc(x.value)}</code></td><td>${buEsc(x.why)}</td></tr>`).join("") + `</tbody></table></div>` : "");
  document.getElementById("phoneReview").__fixes = fixes;
  countPhoneFixes();
  document.getElementById("phoneReview").style.display = "block";
  document.getElementById("phoneReviewOverlay").style.display = "block";
}
function countPhoneFixes() {
  const n = document.querySelectorAll(".pr-fix:checked").length;
  const b = document.getElementById("phoneFixApply");
  b.textContent = `Fix ticked (${n})`; b.disabled = !n;
}
function closePhoneReview() {
  document.getElementById("phoneReview").style.display = "none";
  document.getElementById("phoneReviewOverlay").style.display = "none";
}
function applyPhoneFixes() {
  const fixes = document.getElementById("phoneReview").__fixes || [];
  const picked = [...document.querySelectorAll(".pr-fix:checked")].map(c => fixes[Number(c.dataset.k)]).filter(Boolean);
  bulkLastFix = [];
  [...document.querySelectorAll(".pr-fix:checked")].forEach(c => {                // two numbers: the one you picked
    const x = fixes[Number(c.dataset.k)], pick = document.querySelector(`input[name="prpick${c.dataset.k}"]:checked`);
    if (x && x.options && pick && x.options[Number(pick.value)]) x.to = x.options[Number(pick.value)];
  });
  picked.forEach(x => {
    const r = mappedData[x.i];
    if (String(r[x.key]) !== x.from) return;                       // changed since the review: leave it
    bulkLastFix.push({ i: x.i, key: x.key, from: r[x.key] });
    buMarkDone(r, "phonefix", x.key);
    r[x.key] = x.to; r.edited = true;
    r.fixed = r.fixed || {}; r.fixed[x.key] = x.from;
    r.problem = rowProblem(r); r.valid = !r.problem;
    if (r.status === "failed") { r.status = "pending"; r.error = ""; }
    if (r.valid && !r.dup) r.selected = true;
  });
  closePhoneReview();
  renderTable();
  scheduleDupCheck();
  showToast(`${bulkLastFix.length} phone number${bulkLastFix.length === 1 ? "" : "s"} fixed in the table (not saved yet). Check them, then Submit Selected.`, "success");
}
function undoPhoneFixes() {
  bulkLastFix.forEach(x => {
    const r = mappedData[x.i];
    if (!r || r.status === "uploaded" || !r.fixed || r.fixed[x.key] === undefined) return;   // changed by hand since: kept
    r[x.key] = x.from;
    if (r.fixed) delete r.fixed[x.key];
    buMarkDone(r, "phonefix", x.key, false);
    r.problem = rowProblem(r); r.valid = !r.problem;
    if (!r.valid) r.selected = false;
  });
  const n = bulkLastFix.length; bulkLastFix = [];
  renderTable();
  scheduleDupCheck();
  showToast(`Undone: ${n} phone number${n === 1 ? "" : "s"} back as they were.`, "success");
}

/* ── P2d.7 (G3): CLASS AND SECTION MATCHED TO YOUR LISTS - suggestions only, nothing changes until confirmed ── */
const BU_ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12 };
const BU_PRE = { nur: "nursery", nurs: "nursery", nursery: "nursery", lkg: "lkg", ukg: "ukg", playway: "playway" };
function buList(name) { return (typeof CONFIG !== "undefined" && Array.isArray(CONFIG[name]) ? CONFIG[name] : []).map(String); }
function buInList(list, v) { const l = String(v).trim().toLowerCase(); return list.find(x => x.toLowerCase() === l) || ""; }
// "5th", "Class 5", "V", "std-5", "nur", "L.K.G." -> the class as your list writes it ("5", "NURSERY", "LKG"); "" if unsure
function buClassGuess(v) {
  const list = buList("classes");
  const s = String(v === undefined || v === null ? "" : v).trim();
  if (!s) return "";
  const hit = buInList(list, s); if (hit) return hit;
  const t = s.toLowerCase().replace(/\./g, "").replace(/^(class|std|standard|grade)\s*[-:]?\s*/, "").replace(/[\s\-]+/g, "").trim();
  if (BU_PRE[t]) return buInList(list, BU_PRE[t]);
  const m = /^(\d{1,2})(st|nd|rd|th)?$/.exec(t);
  if (m) return buInList(list, String(Number(m[1])));
  if (BU_ROMAN[t]) return buInList(list, String(BU_ROMAN[t]));
  return "";
}
// P2d.13: class / section values that are not in your lists and have no suggestion: fixed by hand, or kept as written
function buNotInList(r) {
  if (buType === "staff" || !r) return [];
  const classes = buList("classes"), sections = buList("sections"), out = [];
  const secField = schoolFields.some(f => normalizeKey(f) === "section");
  const cv = buStr(r.class), sv = buStr(r.section), keep = r.keep || {};
  if (cv && classes.length && !classes.includes(cv) && !keep.class && !buClassGuess(cv)) {
    const m = /^(.*?)[\s\-\/]*([a-z])$/i.exec(cv);
    const gc = m && m[1] ? buClassGuess(m[1]) : "", gs = m ? buInList(sections, m[2]) : "";
    const ok = gc && gs && ((secField && !sv) || (sv && sv.toLowerCase() === gs.toLowerCase()));
    if (!ok) out.push({ key: "class", value: cv, note: gc && gs && sv ? `Section says ${sv}` : "" });
  }
  if (sv && sections.length && !sections.includes(sv) && !keep.section && !buSectionGuess(sv)) out.push({ key: "section", value: sv, note: "" });
  return out;
}
function buSectionGuess(v) {
  const list = buList("sections");
  const s = String(v === undefined || v === null ? "" : v).trim();
  if (!s) return "";
  return buInList(list, s) || buInList(list, s.replace(/^(section|sec)\s*[-:.]?\s*/i, ""));
}
// every class / section cell (rows not yet saved) that can be written as in your lists, and those not in the lists
function buClassReview() {
  const fixes = [], notInList = [];
  const secField = schoolFields.some(f => normalizeKey(f) === "section");   // "3-A" can fill Section even when the file has no Section column
  const clsField = schoolFields.some(f => normalizeKey(f) === "class");
  const classes = buList("classes"), sections = buList("sections");
  mappedData.forEach((r, i) => {
    if (r.status === "uploaded") return;
    const m = buMap(r), hasClass = m.class !== undefined || !!(r.extra && r.extra.class), hasSec = m.section !== undefined || !!(r.extra && r.extra.section);
    // P2d.9: no Class in the row, but the sheet is named after a class ("Class 5") - offered, reviewed first
    const sc = clsField && buSheets.length && rawSheet[i] !== undefined ? buSheetClass(rawSheet[i]) : null;
    if (sc && !buStr(r.class)) {
      const ch = [{ key: "class", from: r.class, to: sc.cls }];
      if (sc.sec && secField && !buStr(r.section)) ch.push({ key: "section", from: r.section, to: sc.sec });
      fixes.push({ i, label: "Class (from the sheet name)", from: "(empty)", to: sc.cls + (ch.length > 1 ? `, section ${sc.sec}` : "") + ` — sheet "${buSheets[rawSheet[i]].name}"`, changes: ch, fromSheet: true });
      return;
    }
    if (!hasClass && !hasSec) return;
    const cv = String(r.class === undefined || r.class === null ? "" : r.class).trim();
    const sv = String(r.section === undefined || r.section === null ? "" : r.section).trim();
    if (hasClass && cv && !classes.includes(cv)) {
      const g = buClassGuess(cv);
      if (g) fixes.push({ i, label: "Class", from: cv, to: g, changes: [{ key: "class", from: r.class, to: g }] });
      else {
        // "5A", "5-A", "V-A", "5th A": class and section in one cell - only when the Section cell is empty
        // "3-A", "3A", "III-A", "3rd A": class and section in one cell. A Section that is empty stays empty
        // unless the class cell itself carries the letter; a different Section is never overwritten.
        const m = /^(.*?)[\s\-\/]*([a-z])$/i.exec(cv);
        const gc = m && m[1] ? buClassGuess(m[1]) : "", gs = m ? buInList(sections, m[2]) : "";
        if (gc && gs && secField && !sv) fixes.push({ i, label: "Class + Section", from: cv, to: `${gc}, section ${gs}`,
          changes: [{ key: "class", from: r.class, to: gc }, { key: "section", from: r.section, to: gs }] });
        else if (gc && gs && sv && sv.toLowerCase() === gs.toLowerCase()) fixes.push({ i, label: "Class", from: cv, to: gc, changes: [{ key: "class", from: r.class, to: gc }] });
        else if (gc && gs && sv) notInList.push({ i, field: "Class", value: `${cv} (but Section says ${sv})` });
        else notInList.push({ i, field: "Class", value: cv });
      }
    }
    if (hasSec && sv && !sections.includes(sv)) {
      const g = buSectionGuess(sv);
      if (g) fixes.push({ i, label: "Section", from: sv, to: g, changes: [{ key: "section", from: r.section, to: g }] });
      else notInList.push({ i, field: "Section", value: sv });
    }
  });
  return { fixes, notInList: notInList.filter(x => !((mappedData[x.i] || {}).keep || {})[x.field.toLowerCase()]) };
}
function buUpdateClassBar() { return; }      // P2d.13: drawn by buRenderIssues
function buOpenClassReview() {
  const { fixes, notInList } = buClassReview();
  const name = i => buEsc(mappedData[i].name || "");
  document.getElementById("classReviewBody").innerHTML =
    `<p class="md-bu__dnote">Written the way your class and section lists write them, so class filters, printing and next session's promotion find these ${buType === "staff" ? "people" : "students"}. Nothing changes until you press <b>Fix ticked</b>, and nothing is saved until you submit.</p>` +
    (fixes.length ? `<div class="md-bu__dscroll"><table class="pr-table"><thead><tr><th><input type="checkbox" checked onclick="document.querySelectorAll('.cr-fix').forEach(c => { c.checked = this.checked; }); buCountClassFixes();" title="Tick / untick all"></th><th>Row</th><th>Name</th><th>Field</th><th>Now</th><th>Becomes</th></tr></thead><tbody>` +
      fixes.map((x, k) => `<tr><td><input type="checkbox" class="cr-fix" data-k="${k}" checked onchange="buCountClassFixes()"></td><td>${buRowNo(x.i)}</td><td>${name(x.i)}</td><td>${buEsc(x.label)}</td><td><code>${buEsc(x.from)}</code></td><td><code>${buEsc(x.to)}</code></td></tr>`).join("") +
      `</tbody></table></div>` : `<p>Nothing to fix automatically.</p>`) +
    (notInList.length ? `<h4 class="md-bu__dh4">Not in your lists (${notInList.length}): saved as written</h4><p class="md-bu__dnote">If one is a mistake, click the cell in the table and correct it.</p><div class="md-bu__dscroll"><table class="pr-table"><thead><tr><th>Row</th><th>Name</th><th>Field</th><th>Value</th></tr></thead><tbody>` +
      notInList.map(x => `<tr><td>${buRowNo(x.i)}</td><td>${name(x.i)}</td><td>${buEsc(x.field)}</td><td><code>${buEsc(x.value)}</code></td></tr>`).join("") + `</tbody></table></div>` : "");
  document.getElementById("classReview").__fixes = fixes;
  buCountClassFixes();
  document.getElementById("classReview").style.display = "block";
  document.getElementById("classReviewOverlay").style.display = "block";
}
function buCountClassFixes() {
  const n = document.querySelectorAll(".cr-fix:checked").length;
  const b = document.getElementById("classFixApply");
  b.textContent = `Fix ticked (${n})`; b.disabled = !n;
  b.style.display = (document.getElementById("classReview").__fixes || []).length ? "" : "none";
}
function buCloseClassReview() {
  document.getElementById("classReview").style.display = "none";
  document.getElementById("classReviewOverlay").style.display = "none";
}
function buApplyClassFixes() {
  const fixes = document.getElementById("classReview").__fixes || [];
  const picked = [...document.querySelectorAll(".cr-fix:checked")].map(c => fixes[Number(c.dataset.k)]).filter(Boolean);
  buClassLastFix = [];
  picked.forEach(x => {
    const r = mappedData[x.i];
    if (!r || r.status === "uploaded") return;
    if (x.changes.some(c => String(r[c.key] === undefined || r[c.key] === null ? "" : r[c.key]) !== String(c.from === undefined || c.from === null ? "" : c.from))) return;   // changed since the review
    x.changes.forEach(c => {
      if (buMap(r)[c.key] === undefined) { r.extra = r.extra || {}; r.extra[c.key] = true; }   // "3-A" -> Section / the sheet name -> Class, no such column
      buClassLastFix.push({ i: x.i, key: c.key, from: r[c.key] });
      buMarkDone(r, "class", c.key);
      r.fixed = r.fixed || {}; r.fixed[c.key] = String(r[c.key] === undefined || r[c.key] === null ? "" : r[c.key]);
      r[c.key] = c.to;
    });
    const wasValid = r.valid;
    r.edited = true;
    r.problem = rowProblem(r); r.valid = !r.problem;
    if (r.status === "failed") { r.status = "pending"; r.error = ""; }
    if (!wasValid && r.valid && !r.dup && !r.sample) r.selected = true;   // it could not be ticked before the fix
  });
  buCloseClassReview();
  renderTable();
  scheduleDupCheck();
  const n = new Set(buClassLastFix.map(x => x.i)).size;
  showToast(`${n} row${n === 1 ? "" : "s"} fixed in the table (not saved yet). Check them, then submit.`, "success");
}
function buUndoClassFixes() {
  buClassLastFix.forEach(x => {
    const r = mappedData[x.i];
    if (!r || r.status === "uploaded" || !r.fixed || r.fixed[x.key] === undefined) return;   // changed by hand since: kept
    r[x.key] = x.from;
    if (r.fixed) delete r.fixed[x.key];
    buMarkDone(r, "class", x.key, false);
    r.problem = rowProblem(r); r.valid = !r.problem;
    if (!r.valid) r.selected = false;
  });
  const n = new Set(buClassLastFix.map(x => x.i)).size; buClassLastFix = [];
  renderTable();
  scheduleDupCheck();
  showToast(`Undone: ${n} row${n === 1 ? "" : "s"} back as they were.`, "success");
}


/* ── P2d.8: more reviewed fixes - merged cells (Q1) and blood groups (Q7). Nothing changes until "Fix ticked". ── */
const BU_BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
// "b positive", "B +ve", "o-", "0+", "AB pos" -> "B+", "B+", "O-", "O+", "AB+"; "" if unsure
function buBloodGuess(v) {
  const s = String(v === undefined || v === null ? "" : v).trim();
  if (!s || BU_BLOOD.includes(s)) return "";
  let t = s.toLowerCase().replace(/[\s._]/g, "");
  t = t.replace(/(positive|pos|\+ve|ve\+|\(\+\)|plus)$/, "+").replace(/(negative|neg|-ve|ve-|\(-\)|minus)$/, "-");
  t = t.replace(/^0(?=[+-]$)/, "o");                                // a zero typed for O
  const m = /^(a|b|ab|o)([+-])$/.exec(t);
  return m ? m[1].toUpperCase() + m[2] : "";
}
function buFixReview(kind) {
  const fixes = [], odd = [];
  if (kind === "blood") {
    const keys = schoolFields.map(normalizeKey).filter(k => k.includes("blood"));
    mappedData.forEach((r, i) => {
      if (r.status === "uploaded") return;
      keys.filter(k => buMap(r)[k] !== undefined).forEach(k => {
        const v = String(r[k] === undefined || r[k] === null ? "" : r[k]).trim();
        if (!v || BU_BLOOD.includes(v)) return;
        const g = buBloodGuess(v);
        if (g) fixes.push({ i, key: k, field: schoolFields.find(f => normalizeKey(f) === k), from: v, to: g });
        else odd.push({ i, field: schoolFields.find(f => normalizeKey(f) === k), value: v });
      });
    });
  }
  if (kind === "merge") {
    // a cell merged down over several rows in Excel: only its first row has the value; the rows under it can take it
    buSheets.forEach((sh, s) => {
      const byRow = {}; mappedData.forEach((r, i) => { if (rawSheet[i] === s) byRow[r.rowNo] = i; });
      const map = (buGroups[sh.group] || { map: columnMap }).map;
      const fieldOf = c => Object.keys(map).find(k => map[k] === c);
      (sh.meta.merges || []).forEach(m => {
        if (m.e.r <= m.s.r || m.s.r <= sh.rowStart + sh.headIdx) return;   // one row, or the heading row
        const key = fieldOf(m.s.c); if (!key) return;
        const top = (sh.json[m.s.r - sh.rowStart] || [])[m.s.c];
        if (!buFilled(top)) return;
        const to = key === "dob" ? formatDOB(top) : String(top).trim();
        const empty = [];
        for (let a = m.s.r + 1; a <= m.e.r; a++) {
          const i = byRow[a + 1]; if (i === undefined) continue;
          const r = mappedData[i];
          if (r.status === "uploaded" || buFilled(r[key])) continue;
          empty.push(i);
        }
        const block = { field: schoolFields.find(f => normalizeKey(f) === key), top: m.s.r + 1, end: m.e.r + 1, value: to, sheet: buSheets.length > 1 ? sh.name : "", rows: empty.map(i => mappedData[i].rowNo) };
        empty.forEach(i => fixes.push({ i, key, field: block.field, from: "", to, merged: `rows ${block.top}–${block.end}`, block }));
      });
    });
  }
  return { fixes, odd };
}
function buOpenFixReview(kind) {
  const { fixes, odd } = buFixReview(kind);
  const name = i => buEsc(mappedData[i].name || "");
  const title = { blood: "Review blood groups", merge: "Fill merged cells" }[kind];
  const note = { blood: "Written the standard way (A+, B-, AB+, O+…) because it is printed on the card.",
                 merge: "In your Excel file these cells are merged over several rows, so only the first row has the value. Fill the rows under it with the same value?" }[kind];
  document.getElementById("fixReviewTitle").textContent = title;
  document.getElementById("fixReviewBody").innerHTML =
    `<p class="md-bu__dnote">${note} Nothing changes until you press <b>Fix ticked</b>, and nothing is saved until you submit.</p>` +
    (fixes.length ? `<div class="md-bu__dscroll"><table class="pr-table"><thead><tr><th><input type="checkbox" checked onclick="document.querySelectorAll('.fr-fix').forEach(c => { c.checked = this.checked; }); buCountFixReview();" title="Tick / untick all"></th><th>Row</th><th>Name</th><th>Field</th><th>Now</th><th>Becomes</th></tr></thead><tbody>` +
      fixes.map((x, k) => `<tr><td><input type="checkbox" class="fr-fix" data-k="${k}" checked onchange="buCountFixReview()"></td><td>${buRowNo(x.i)}</td><td>${name(x.i)}</td><td>${buEsc(x.field)}</td><td>${x.from ? `<code>${buEsc(x.from)}</code>` : `<span class="pr-note">empty${x.merged ? " (merged " + buEsc(x.merged) + ")" : ""}</span>`}</td><td><code>${buEsc(x.to)}</code></td></tr>`).join("") +
      `</tbody></table></div>` : `<p>Nothing to fix automatically.</p>`) +
    (odd.length ? `<h4 class="md-bu__dh4">Not a blood group we know (${odd.length}): saved as written</h4><div class="md-bu__dscroll"><table class="pr-table"><thead><tr><th>Row</th><th>Name</th><th>Field</th><th>Value</th></tr></thead><tbody>` +
      odd.map(x => `<tr><td>${buRowNo(x.i)}</td><td>${name(x.i)}</td><td>${buEsc(x.field)}</td><td><code>${buEsc(x.value)}</code></td></tr>`).join("") + `</tbody></table></div>` : "");
  const box = document.getElementById("fixReview");
  box.__fixes = fixes; box.__kind = kind;
  buCountFixReview();
  box.style.display = "block";
  document.getElementById("fixReviewOverlay").style.display = "block";
}
function buCountFixReview() {
  const n = document.querySelectorAll(".fr-fix:checked").length, b = document.getElementById("fixReviewApply");
  b.textContent = `Fix ticked (${n})`; b.disabled = !n;
  b.style.display = (document.getElementById("fixReview").__fixes || []).length ? "" : "none";
}
function buCloseFixReview() {
  document.getElementById("fixReview").style.display = "none";
  document.getElementById("fixReviewOverlay").style.display = "none";
}
function buApplyFixReview() {
  const box = document.getElementById("fixReview"), fixes = box.__fixes || [], kind = box.__kind;
  const picked = [...document.querySelectorAll(".fr-fix:checked")].map(c => fixes[Number(c.dataset.k)]).filter(Boolean);
  const done = [];
  picked.forEach(x => {
    const r = mappedData[x.i];
    if (!r || r.status === "uploaded" || String(r[x.key] === undefined || r[x.key] === null ? "" : r[x.key]).trim() !== x.from) return;   // changed since the review
    done.push({ i: x.i, key: x.key, from: r[x.key] });
    buMarkDone(r, kind, x.key);
    r.fixed = r.fixed || {}; r.fixed[x.key] = x.from;
    r[x.key] = x.to; r.edited = true;
    r.problem = rowProblem(r); r.valid = !r.problem;
    if (r.status === "failed") { r.status = "pending"; r.error = ""; }
    if (r.valid && !r.dup && !r.selected && !r.sample) r.selected = true;
  });
  buFixLast[kind] = done;
  buCloseFixReview();
  renderTable(); scheduleDupCheck();
  showToast(`${done.length} cell${done.length === 1 ? "" : "s"} fixed in the table (not saved yet). Check them, then submit.`, "success");
}
function buUndoFix(kind) {
  const list = buFixLast[kind] || [];
  list.forEach(x => {
    const r = mappedData[x.i];
    if (!r || r.status === "uploaded" || !r.fixed || r.fixed[x.key] === undefined) return;   // changed by hand since: kept
    r[x.key] = x.from;
    if (r.fixed) delete r.fixed[x.key];
    buMarkDone(r, kind, x.key, false);
    r.problem = rowProblem(r); r.valid = !r.problem;
    if (!r.valid) r.selected = false;
  });
  buFixLast[kind] = [];
  renderTable(); scheduleDupCheck();
  showToast(`Undone: ${list.length} cell${list.length === 1 ? "" : "s"} back as they were.`, "success");
}

/* ── P2d.8: what each row needs (issues block saving; warnings only ask you to look) ── */
const BU_SAMPLE = { students: { name: "aarav sharma", phone: "9876543210", father: "rajesh sharma" }, staff: { name: "ramesh kumar", phone: "9876543210", father: "suresh kumar" } };
const buStr = v => String(v === undefined || v === null ? "" : v).trim();
// the row is the one from Download sample (left in the file by mistake)
function buIsSample(r) {
  const s = BU_SAMPLE[buType === "staff" ? "staff" : "students"];
  if (buStr(r.name).toLowerCase() !== s.name) return false;
  return schoolFields.some(f => { const k = normalizeKey(f), v = buStr(r[k]).toLowerCase();
    return (typeof mdIsPhoneKey === "function" && mdIsPhoneKey(k) && v === s.phone) || ((k.includes("father") || k.includes("husband")) && v === s.father); });
}
// the usual age for a class (Playway 2, Nursery 3, LKG 4, UKG 5, class n: n + 5); null if the class is not one we know
function buClassAge(c) {
  const g = buClassGuess(c) || buStr(c);
  const pre = { playway: 2, nursery: 3, lkg: 4, ukg: 5 }[g.toLowerCase()];
  if (pre !== undefined) return pre;
  return /^\d{1,2}$/.test(g) && +g >= 1 && +g <= 12 ? +g + 5 : null;
}
function buAge(dob) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(buStr(dob));
  if (!m || typeof mdIndiaToday !== "function") return null;
  const t = mdIndiaToday();
  return t[0] - +m[3] - ((t[1] < +m[2] || (t[1] === +m[2] && t[2] < +m[1])) ? 1 : 0);
}
function buComputeTags() {
  const anyMap = k => buGroups.length ? buGroups.some(g => g.map[k] !== undefined) : columnMap[k] !== undefined;
  const phoneKeys = schoolFields.map(normalizeKey).filter(k => anyMap(k) && typeof mdIsPhoneKey === "function" && mdIsPhoneKey(k));
  const count = {};
  mappedData.forEach(r => phoneKeys.forEach(k => { const v = buStr(r[k]); if (/^\d{10}$/.test(v)) count[v] = (count[v] || 0) + 1; }));
  const cls = buClassReview(), blood = buFixReview("blood"), merge = buFixReview("merge"), ph = bulkPhoneReview();
  buCtx = { phoneCount: count, phoneKeys, cls, blood, merge, ph, fresh: false };   // the reviews, re-used while drawing (fresh)
  const add = (i, t) => { (buTags[i] = buTags[i] || new Set()).add(t); };
  buTags = mappedData.map(() => new Set());
  cls.fixes.forEach(x => add(x.i, "class"));                                // P2d.13: spellings = suggestions; not in the lists = by hand
  blood.fixes.forEach(x => add(x.i, "blood")); merge.fixes.forEach(x => add(x.i, "merge"));
  ph.fixes.forEach(x => add(x.i, "phonefix"));
  const autoPh = new Set(ph.fixes.map(x => x.i + ":" + x.key));
  mappedData.forEach((r, i) => {
    if (r.status === "uploaded") return;
    const kind = buType === "staff" ? "staff" : "student";
    if (!buStr(r.name)) add(i, "noname");                                     // P2d.13: invalid student
    if (buType === "staff") {
      if (!buStr(r.designation)) add(i, "req");
      const c = buStr(r.category).toLowerCase(); if (c && c !== "staff" && c !== "management") add(i, "cat");
    } else if (schoolFields.some(f => normalizeKey(f) === "class") && !buStr(r.class)) add(i, "req");
    if (buNotInList(r).length) add(i, "notinlist");
    schoolFields.forEach(f => {
      const k = normalizeKey(f), mapped = buMap(r)[k] !== undefined, v = buStr(r[k]);
      if (!mapped) return;
      if (BU_XLERR.test(v)) add(i, "err");
      if (k === "dob" && !BU_XLERR.test(v) && typeof mdDobProblem === "function" && mdDobProblem(v, kind)) add(i, buDobSuggest(v) ? "dobsug" : "dob");
      if (phoneKeys.includes(k) && v && !BU_XLERR.test(v) && mdPhoneProblem(v, f) && !autoPh.has(i + ":" + k)) add(i, "phone");
      if (!v && k !== "section" && k !== "name" && k !== "class" && k !== "designation" && k !== "category") add(i, "empty:" + k);
      if (phoneKeys.includes(k) && /^\d{10}$/.test(v) && (count[v] >= 5 || /^(\d)\1{9}$/.test(v))) add(i, "samephone");
    });
    if (r.dup && !r.allowDup && !r.dupSeen) add(i, "dup");
    if (r.dup) add(i, "dupall");
    if (r.done) Object.keys(r.done).forEach(k => { if (r.done[k].length) add(i, "fixed:" + k); });
    if (r.sample) add(i, "sample");
    if (buStr(r.name) && /[^\p{L}\p{M}\s.'\-]/u.test(buStr(r.name))) add(i, "oddname");          // P2d.12: digits or symbols in a name
    if (buType !== "staff" && buSheets.length && rawSheet[i] !== undefined && buStr(r.class)) {   // P2d.9: class 5 written in sheet "Class 4"
      const sc = buSheetClass(rawSheet[i]), c = buClassGuess(r.class) || buStr(r.class);
      if (sc && c.toLowerCase() !== sc.cls.toLowerCase()) add(i, "sheetclass");
    }
    if (buType !== "staff") {
      const want = buClassAge(r.class), age = buAge(r.dob);
      if (want !== null && age !== null && Math.abs(age - want) > 3 && !mdDobProblem(buStr(r.dob), "student")) add(i, "age");   // P2d.13: not for a wrong date
    }
  });
  return buTags;
}
// warnings for one row (shown under its status; they never block saving)
function buRowWarnings(i) {
  const r = mappedData[i], t = buTags[i] || new Set(), w = [];
  if (!r || r.status === "uploaded") return w;
  if (t.has("sample")) w.push("Looks like the sample row");
  if (t.has("oddname")) w.push("Name has digits or symbols: check it");
  if (t.has("samephone")) { const k = buCtx.phoneKeys.find(k => /^\d{10}$/.test(buStr(r[k])) && (buCtx.phoneCount[buStr(r[k])] >= 5 || /^(\d)\1{9}$/.test(buStr(r[k])))); if (k) { const v = buStr(r[k]), c = buCtx.phoneCount[v]; w.push(c >= 5 ? `Mobile ${v} is in ${c} rows` : `Mobile ${v} looks like a placeholder`); } }
  if (t.has("age")) w.push(`Age ${buAge(r.dob)} for class ${buStr(r.class)}: check DOB / class`);
  if (t.has("sheetclass")) w.push(`Class ${buStr(r.class)} written in sheet "${r.sheet}"`);
  return w;
}
const BU_TAGS = { dob: "Wrong date of birth", dobsug: "Date of birth in words", phone: "Wrong phone", phonefix: "Phone can be tidied", noname: "Invalid student (no name)", notinlist: "Class / Section not in your lists", class: "Class / Section spelling", req: "Required field empty", cat: "Category", err: "Excel error cell",
  dup: "Possible duplicates", blood: "Blood group", merge: "Merged cells", sample: "Sample row", samephone: "Same mobile / placeholder", oddname: "Name with digits or symbols", age: "Age doesn't fit the class", sheetclass: "Class doesn't match the sheet" };
function buTagLabel(t) {
  if (t.startsWith("fixed:")) return "Fixed: " + buTagLabel(t.slice(6));
  if (t === "dupall") return "Possible duplicates (all)";
  if (t === "req") return buType === "staff" ? "Designation empty" : "Class empty";
  if (t.startsWith("empty:")) { const k = t.slice(6); return (schoolFields.find(f => normalizeKey(f) === k) || k) + " empty"; }
  return BU_TAGS[t] || t;
}
function buTagCount(t) { return buTags.filter(s => s && s.has(t)).length; }
function buShowTag(t) { buFilter = "tag:" + t; renderTable(); const w = document.querySelector(".md-bu__tablewrap"); if (w && w.scrollIntoView) w.scrollIntoView({ block: "start", behavior: "smooth" }); }

// P2d.13: the Issues table in 4 parts - Fix by hand · Suggested fixes · Possible duplicates · Check only.
// Every line: how many rows, one status (red "10 remaining" / orange "12 fixed · 10 remaining" / green "✓ All fixed")
// and one main button in the same colour (Fix here / Review and fix -> Review again).
function buToCheck(kind) {
  let n = 0;
  mappedData.forEach(r => { if (buDone(r, kind)) r.done[kind].forEach(k => { if (!(r.how && r.how[k] && r.how[k].checked)) n++; }); });
  return n;
}
function buStatusHtml(rem, fixed, toCheck, words) {
  const w = words || ["remaining", "fixed", "✓ All fixed"];
  if (!rem && fixed) return `<span class="md-bu__st md-bu__st--done">${w[2]}</span>` + (toCheck ? ` <span class="md-bu__tocheck">${toCheck} to check</span>` : "");
  if (rem && fixed) return `<span class="md-bu__st md-bu__st--part">${fixed} ${w[1]} · ${rem} ${w[0]}</span>`;
  return `<span class="md-bu__st md-bu__st--todo">${rem} ${w[0]}</span>`;
}
function buMainBtn(t, rem, fixed, label, open, again, ids) {
  ids = ids || {};
  const ag = ids.again || `buAgain_${t}`, mn = ids.main || `buHand_${t}`;
  if (!rem && fixed) return `<button type="button" class="md-btn md-btn--sm md-bu__btn--done" id="${ag}" onclick="${again}">Review again</button>`;
  return `<button type="button" class="md-btn md-btn--sm ${fixed ? "md-bu__btn--part" : "md-bu__btn--fix"}" id="${mn}" onclick="${open}">${label}</button>`
    + (fixed && again ? ` <button type="button" class="md-btn md-btn--secondary md-btn--sm" id="${ag}" onclick="${again}">Review again</button>` : "");
}
const BU_SEV = { hand: "Fix by hand", sug: "Suggested fixes", dup: "Possible duplicates", check: "Check only (saving allowed)" };
function buRenderIssues() {
  const box = document.getElementById("buIssues");
  if (!box) return;
  const S = { hand: [], sug: [], dup: [], check: [] }, sum = { hand: [0, 0], sug: [0, 0], dup: [0, 0] };
  const n = t => buTagCount(t), fx = t => n("fixed:" + t);
  const fname = k => buEsc(schoolFields.find(f => normalizeKey(f) === k) || k);
  const show = (t, label) => `<button type="button" class="md-link" onclick="buShowTag('${t}')">${label || "Show rows"}</button>`;
  const line = (sec, t, title, rem, fixed, meaning, actions, opt) => {
    opt = opt || {};
    if (!rem && !fixed && !opt.always) return;
    if (sum[sec]) { sum[sec][0] += rem; sum[sec][1] += fixed; }
    const st = sec === "check" ? "" : buStatusHtml(rem, fixed, opt.toCheck, opt.words);
    const cls = sec === "check" ? "info" : !rem && fixed ? "done" : rem && fixed ? "part" : "todo";
    S[sec].push(`<tr class="md-bu__ir md-bu__ir--${cls}"${opt.id ? ` id="${opt.id}"` : ""} data-issue="${t}"><td><b>${title}</b></td><td class="md-bu__icount"${opt.countId ? ` id="${opt.countId}"` : ""}>${opt.count !== undefined ? opt.count : rem + fixed}</td><td class="md-bu__istatus">${st}</td><td class="md-bu__imean"${opt.meanId ? ` id="${opt.meanId}"` : ""}>${meaning}</td><td class="md-bu__iact">${actions}</td></tr>`);
  };
  // the usual "Fix here" line: rows still wrong (tag) and rows fixed (fixed:tag)
  const handLine = (t, title, meaning) => {
    const rem = n(t), fixed = fx(t);
    line("hand", t, title, rem, fixed, meaning, buMainBtn(t, rem, fixed, "Fix here", `buOpenHandFix('${t}')`, `buOpenHandFix('${t}')`) + " " + (rem ? show(t) : show("fixed:" + t, "Show fixed rows")), { toCheck: buToCheck(t) });
  };
  // ── 1. Fix by hand
  handLine("noname", "Invalid student (no name)", "The row has no name. Type it, or leave the row out (untick it).");
  {
    const viaSheet = (buCtx.fresh ? buCtx.cls : buClassReview()).fixes.some(x => x.fromSheet);
    handLine("req", buTagLabel("req"), `Can't be saved without ${buType === "staff" ? "a designation" : "a class"}.${viaSheet ? " Rows in a sheet named after a class: <b>Review and fix</b> under Class / Section spelling takes it from the sheet name." : ""}`);
  }
  {
    let notReal = 0, unread = 0, ageOut = 0, future = 0;
    mappedData.forEach((r, i) => { if (!buTags[i] || !buTags[i].has("dob")) return; const w = buShortWhy("dob", r.dob);
      if (w === "Can't be read") unread++; else if (w === "Age not allowed") ageOut++; else if (w === "Date in the future") future++; else notReal++; });
    const p = []; if (notReal) p.push(`${notReal} not a real date`); if (unread) p.push(`${unread} can't be read`); if (ageOut) p.push(`${ageOut} age not allowed`); if (future) p.push(`${future} in the future`);
    handLine("dob", "Wrong date of birth", `${p.length ? p.join(" · ") + ". " : ""}No safe guess: type the right date, or leave it empty.`);
  }
  handLine("phone", "Wrong phone", "Not one 10-digit mobile number (too short, letters, starts with 0–5…). Type the right one, or leave it empty.");
  {
    const vals = []; mappedData.forEach((r, i) => { if (buTags[i] && buTags[i].has("notinlist")) buNotInList(r).forEach(x => { if (!vals.includes(x.value)) vals.push(x.value); }); });
    handLine("notinlist", "Class / Section not in your lists", `${vals.length ? vals.slice(0, 5).map(v => `<code>${buEsc(v)}</code>`).join(", ") + (vals.length > 5 ? ` and ${vals.length - 5} more` : "") + ". " : ""}Choose from your list, or tick <b>Keep as written</b>.`);
  }
  handLine("err", "Excel error cells", "Cells like #N/A or #REF!, or formulas Excel saved without a value. Type the right value, or leave it empty.");
  handLine("cat", "Category", "Must be Staff or Management.");
  // ── 2. Suggested fixes
  {
    const rev = buCtx.fresh ? buCtx.ph : bulkPhoneReview(), rem = n("phonefix"), fixed = fx("phonefix");
    const two = rev.fixes.filter(x => x.options).length, undo = bulkLastFix.filter(x => mappedData[x.i] && mappedData[x.i].status !== "uploaded").length;
    line("sug", "phonefix", "Phone can be tidied", rem, fixed,
      rem ? `<b>${rev.fixes.length}</b> phone number${rev.fixes.length === 1 ? "" : "s"} can be tidied: spaces, dashes, +91, 0091, a leading 0, a label like "Mob:"${two ? `; ${two} cell${two === 1 ? " has" : "s have"} two numbers (the first good one is picked)` : ""}.` : "Tidied in the table (green cells), not saved yet.",
      buMainBtn("phonefix", rem, fixed, "Review and fix", "openPhoneReview()", "buOpenHandFix('phonefix')", { main: "phoneFixBtn", again: "phoneAgainBtn" })
      + (undo ? ` <button type="button" class="md-btn md-btn--ghost md-btn--sm" id="phoneUndoBtn" onclick="undoPhoneFixes()">Undo</button>` : "") + " " + (rem ? show("phonefix") : show("fixed:phonefix", "Show fixed rows")),
      { id: "phoneFixBar", meanId: "phoneFixText", countId: "phoneRowsCell", toCheck: buToCheck("phonefix") });
  }
  {
    const rev = buCtx.fresh ? buCtx.cls : buClassReview(), rem = n("class"), fixed = fx("class");
    const fromSheet = rev.fixes.filter(x => x.fromSheet), other = rev.fixes.filter(x => !x.fromSheet);
    const undo = new Set(buClassLastFix.filter(x => mappedData[x.i] && mappedData[x.i].status !== "uploaded").map(x => x.i)).size;
    const parts = [];
    if (fromSheet.length) parts.push(`${fromSheet.length} row${fromSheet.length === 1 ? " has" : "s have"} no class: the sheet name gives it.`);
    if (other.length) parts.push(`${other.length} class / section value${other.length === 1 ? "" : "s"} can be written as in your lists (${other.slice(0, 2).map(x => `${buEsc(x.from)} → ${buEsc(x.to)}`).join(", ")}).`);
    line("sug", "class", "Class / Section spelling", rem, fixed, parts.join(" ") || "Written as in your lists (green cells), not saved yet.",
      buMainBtn("class", rem, fixed, "Review and fix", "buOpenClassReview()", "buOpenHandFix('class')", { main: "classFixBtn", again: "classAgainBtn" })
      + (undo ? ` <button type="button" class="md-btn md-btn--ghost md-btn--sm" id="classUndoBtn" onclick="buUndoClassFixes()">Undo</button>` : "") + " " + (rem ? show("class") : show("fixed:class", "Show fixed rows")),
      { id: "classFixBar", meanId: "classFixText", countId: "classRowsCell", toCheck: buToCheck("class") });
  }
  {
    const rem = n("dobsug"), fixed = fx("dobsug");
    const ex = mappedData.find((r, i) => buTags[i] && buTags[i].has("dobsug"));
    line("sug", "dobsug", "Date of birth in words", rem, fixed, `Written like <code>${buEsc(ex ? buStr(ex.dob) : "15th Aug 2014")}</code>: the page suggests ${ex ? buDobSuggest(ex.dob) : "the date"}. Check each one, then Apply.`,
      buMainBtn("dobsug", rem, fixed, "Review and fix", "buOpenHandFix('dobsug')", "buOpenHandFix('dobsug')") + " " + (rem ? show("dobsug") : show("fixed:dobsug", "Show fixed rows")), { toCheck: buToCheck("dobsug") });
  }
  {
    const r = buCtx.fresh ? buCtx.merge : buFixReview("merge"), undo = (buFixLast.merge || []).filter(x => mappedData[x.i] && mappedData[x.i].status !== "uploaded").length;
    const blocks = []; r.fixes.forEach(x => { if (!blocks.includes(x.block)) blocks.push(x.block); });
    const rem = new Set(r.fixes.map(x => x.i)).size, fixed = fx("merge");
    line("sug", "merge", "Merged cells", rem, fixed,
      rem ? blocks.slice(0, 3).map(b => `${b.sheet ? `Sheet "${buEsc(b.sheet)}", r` : "R"}ows ${b.top}–${b.end} share one <b>${buEsc(b.field)}</b> cell (<b>${buEsc(b.value)}</b>): row${b.rows.length === 1 ? "" : "s"} ${b.rows.join(", ")} ${b.rows.length === 1 ? "looks" : "look"} empty here.`).join("<br>") + (blocks.length > 3 ? `<br>…and ${blocks.length - 3} more` : "") + " Copy the value to those rows?" : "Value copied (green cells), not saved yet.",
      buMainBtn("merge", rem, fixed, "Review and copy", "buOpenFixReview('merge')", "buOpenHandFix('merge')", { main: "bumergeFixBtn" }) + (undo ? ` <button type="button" class="md-btn md-btn--ghost md-btn--sm" onclick="buUndoFix('merge')">Undo</button>` : "") + " " + (rem ? show("merge") : show("fixed:merge", "Show fixed rows")), { toCheck: buToCheck("merge") });
  }
  {
    const r = buCtx.fresh ? buCtx.blood : buFixReview("blood"), undo = (buFixLast.blood || []).filter(x => mappedData[x.i] && mappedData[x.i].status !== "uploaded").length;
    const rem = new Set(r.fixes.concat(r.odd).map(x => x.i)).size, fixed = fx("blood");
    line("sug", "blood", "Blood group", rem, fixed,
      rem ? (r.fixes.length ? `${r.fixes.length} can be written the standard way (${r.fixes.slice(0, 2).map(x => `${buEsc(x.from)} → ${x.to}`).join(", ")}).` : "") + (r.odd.length ? ` ${r.odd.length} not a blood group we know (saved as written).` : "") : "Written the standard way (green cells), not saved yet.",
      buMainBtn("blood", rem, fixed, r.fixes.length ? "Review and fix" : "View", "buOpenFixReview('blood')", "buOpenHandFix('blood')", { main: "bubloodFixBtn" }) + (undo ? ` <button type="button" class="md-btn md-btn--ghost md-btn--sm" onclick="buUndoFix('blood')">Undo</button>` : "") + " " + (rem ? show("blood") : show("fixed:blood", "Show fixed rows")), { toCheck: buToCheck("blood") });
  }
  // ── 3. Possible duplicates
  if (n("dupall")) {
    const open = n("dup"), all = n("dupall"), decided = all - open;
    const cls = open ? (decided ? "md-bu__btn--part" : "md-bu__btn--fix") : "md-bu__btn--done";
    line("dup", "dup", "Possible duplicates", open, decided, open ? "The same person may be in your file twice, or may already be saved. Unticked until you decide which one to keep." : "All decided. You can change a decision until you submit.",
      `<button type="button" class="md-btn ${cls} md-btn--sm" id="buDupReviewBtn" onclick="buReviewDups(0)">${open ? "Review one by one" : "Review again"}</button> <button type="button" class="md-btn md-btn--secondary md-btn--sm" id="buDupTableBtn" onclick="buOpenDupTable()">Decide all in a table</button> ${show(open ? "dup" : "dupall")}`,
      { words: ["to decide", "decided", "✓ All decided"] });
  }
  // ── 4. Check only
  const chk = (t, title, meaning, actions, count) => line("check", t, title, count !== undefined ? count : n(t), 0, meaning, actions, { count: count !== undefined ? count : n(t) });
  if (n("sheetclass")) chk("sheetclass", "Class doesn't match the sheet", "The class in the row is not the class in the sheet's name (e.g. class 5 in sheet \"Class 4\"). Check which is right.", show("sheetclass"));
  if (n("oddname")) chk("oddname", "Name with digits or symbols", "A name like \"Rahul 2\" or \"Sita@\" is usually a typing mistake.", `<button type="button" class="md-btn md-btn--secondary md-btn--sm" id="buHand_oddname" onclick="buOpenHandFix('oddname')">Check here</button> ${show("oddname")}`);
  if (n("sample")) chk("sample", "Sample row", "Looks like the example row from Download sample. Left unticked.", show("sample"));
  if (n("samephone")) chk("samephone", "Same mobile / placeholder", "One number in 5 or more rows, or a placeholder like 9999999999. Brothers and sisters sharing a number are fine.", show("samephone"));
  if (n("age")) chk("age", "Age doesn't fit the class", "Usually a wrong year in the date of birth.", show("age"));
  const empties = schoolFields.map(normalizeKey).map(k => ({ k, c: n("empty:" + k) })).filter(x => x.c);
  if (empties.length) chk("empty", "Empty cells", `Allowed, but missing on the card: ${empties.map(x => `<button type="button" class="md-link" onclick="buShowTag('empty:${x.k}')">${fname(x.k)} ${x.c}</button>`).join(" · ")}. Section may stay empty.`, "",
    new Set(empties.flatMap(x => mappedData.map((r, i) => i).filter(i => buTags[i] && buTags[i].has("empty:" + x.k)))).size);
  if (buHiddenSkipped.length) chk("hidden", "Hidden rows", `${buHiddenSkipped.length === 1 ? "This row is" : "These rows are"} hidden in your Excel file, so ${buHiddenSkipped.length === 1 ? "it was" : "they were"} left out: row${buHiddenSkipped.length === 1 ? "" : "s"} ${buHiddenSkipped.slice(0, 8).map(x => x.row + (buSheets.length > 1 ? ` of "${buEsc(buSheets[x.s].name)}"` : "")).join(", ")}${buHiddenSkipped.length > 8 ? "…" : ""}.`,
    `<button type="button" class="md-btn md-btn--secondary md-btn--sm" id="buHiddenBtn" onclick="buOpenHiddenReview()">Review hidden rows</button>`, buHiddenSkipped.length);
  if (buTotalSkipped.length) chk("total", "Total row left out", buTotalSkipped.slice(0, 3).map(x => `Row ${x.row}${buSheets.length > 1 ? ` of "${buEsc(buSheets[x.s].name)}"` : ""} (<code>${buEsc(x.data.filter(buFilled).join(" "))}</code>)`).join(", ") + ` looks like a total, not a student, so it was left out.`,
    `<button type="button" class="md-btn md-btn--secondary md-btn--sm" id="buTotalBtn" onclick="buIncludeTotals()">Include it anyway</button>`, buTotalSkipped.length);
  // section headings with their totals
  const head = (sec, note) => {
    const sm = sum[sec], st = sm ? buStatusHtml(sm[0], sm[1], 0, sec === "dup" ? ["to decide", "decided", "✓ All decided"] : null) : "";
    return `<tr class="md-bu__isec md-bu__isec--${sec}${sm && !sm[0] ? " is-done" : ""}"><td colspan="5"><b>${BU_SEV[sec]}</b> <span class="md-bu__isecnote">${note}</span> ${st}</td></tr>`;
  };
  const L = [];
  if (S.hand.length) L.push(head("hand", "You type the right value. These rows can't be saved until they are fixed."), ...S.hand);
  if (S.sug.length) L.push(head("sug", "The page has a suggestion: check it, then apply it."), ...S.sug);
  if (S.dup.length) L.push(head("dup", "Decide which entry to keep."), ...S.dup);
  if (S.check.length) L.push(head("check", "Have a look; nothing stops saving."), ...S.check);
  document.getElementById("buIssueLines").innerHTML = L.join("");
  box.hidden = !L.length;
}

/* ── P2d.9: Fix here - the rows of one kind of problem, each with a box to type the right value ── */
function buHandFields(tag, r) {
  const out = [];
  const add = (k, kind) => out.push({ key: k, kind, label: schoolFields.find(f => normalizeKey(f) === k) || k });
  if (tag === "dob" || tag === "dobsug") { const v = buStr(r.dob); if (v && !BU_XLERR.test(v) && mdDobProblem(v, buType === "staff" ? "staff" : "student") && !buDobSuggest(v) === (tag === "dob")) add("dob", "dob"); }
  if (tag === "phone") { const i = mappedData.indexOf(r), auto = new Set(((buCtx && buCtx.ph) || bulkPhoneReview()).fixes.filter(x => x.i === i).map(x => x.key));
    schoolFields.forEach(f => { const k = normalizeKey(f); if (buMap(r)[k] !== undefined && typeof mdIsPhoneKey === "function" && mdIsPhoneKey(k) && buStr(r[k]) && !BU_XLERR.test(buStr(r[k])) && mdPhoneProblem(buStr(r[k]), f) && !auto.has(k)) add(k, "phone"); }); }
  if (tag === "noname" && !buStr(r.name)) add("name", "text");
  if (tag === "notinlist") buNotInList(r).forEach(x => add(x.key, x.key));
  if (tag === "req") {
    if (buType === "staff" && !buStr(r.designation)) add("designation", "designation");
    if (buType !== "staff" && schoolFields.some(f => normalizeKey(f) === "class") && !buStr(r.class)) add("class", "class");
  }
  if (tag === "cat") add("category", "category");
  if (tag === "oddname") add("name", "text");
  if (tag === "err") schoolFields.forEach(f => { const k = normalizeKey(f); if (BU_XLERR.test(buStr(r[k]))) add(k, k === "dob" ? "dob" : (typeof mdIsPhoneKey === "function" && mdIsPhoneKey(k)) ? "phone" : "text"); });
  // P2d.11: the fields fixed before (by Fix here or Review and fix) come again, with their current value
  ((r.done && r.done[tag]) || []).forEach(k => { if (out.some(x => x.key === k) || r.status === "uploaded" || r.status === "updated") return;
    add(k, k === "dob" ? "dob" : (typeof mdIsPhoneKey === "function" && mdIsPhoneKey(k)) ? "phone" : k === "class" ? "class" : k === "section" ? "section" : k === "designation" ? "designation" : k === "category" ? "category" : "text"); });
  return out;
}
/* P2d.12: a date of birth written in words or with a 2-digit year -> a suggested dd/mm/yyyy (only a real date of the right age).
   "15th Aug 2014", "15-Aug-14", "Aug 15, 2014", "15 August 2014", "15/8/14" -> 15/08/2014. Only ever a suggestion. */
const BU_MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
function buMonthOf(w) { w = String(w || "").toLowerCase(); if (w.length < 3) return 0; const i = BU_MONTHS.findIndex(m => m.startsWith(w) || (w === "sept" && m === "september")); return i + 1; }
function buDobSuggest(v, kind) {
  const s0 = buStr(v); if (!s0) return "";
  const s = s0.toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, "$1").replace(/,/g, " ").replace(/\s+/g, " ").trim();
  let d, m, y, mm;
  if ((mm = /^(\d{1,2})[\s\-\/.]*([a-z]{3,9})\.?[\s\-\/.]*(\d{2}|\d{4})$/.exec(s))) { d = +mm[1]; m = buMonthOf(mm[2]); y = mm[3]; }
  else if ((mm = /^([a-z]{3,9})\.?[\s\-\/.]*(\d{1,2})[\s\-\/.]+(\d{2}|\d{4})$/.exec(s))) { m = buMonthOf(mm[1]); d = +mm[2]; y = mm[3]; }
  else if ((mm = /^(\d{1,2})[\/.\- ](\d{1,2})[\/.\- ](\d{2})$/.exec(s))) { d = +mm[1]; m = +mm[2]; y = mm[3]; }
  else return "";
  if (!m || !d) return "";
  if (y.length === 2) { const now = typeof mdIndiaToday === "function" ? mdIndiaToday()[0] % 100 : 26; y = +y <= now ? 2000 + +y : 1900 + +y; } else y = +y;
  const out = `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
  if (out === s0) return "";
  return typeof mdDobProblem === "function" && mdDobProblem(out, kind || (buType === "staff" ? "staff" : "student")) ? "" : out;
}
function buHandCheck(kind, v, label) {
  v = String(v || "").trim();
  if (kind === "dob") return v ? mdDobProblem(mdNormalizeDob(v), buType === "staff" ? "staff" : "student") : "";
  if (kind === "phone") return v ? mdPhoneProblem(v, label) : "";
  if (["text", "class", "designation"].includes(kind)) return v ? "" : "Still empty";
  if (kind === "section") return "";
  if (kind === "category") return /^(staff|management)$/i.test(v) ? "" : "Choose Staff or Management";
  return "";
}
// P2d.13: what is wrong with a value, in a few words (shown under "Now" in Fix here)
function buShortWhy(kind, v) {
  const s = buStr(v);
  if (!s) return "";
  if (BU_XLERR.test(s)) return s === "#FORMULA" ? "Formula without a value" : "Excel error " + s;
  if (kind === "dob") {
    const w = typeof mdDobProblem === "function" ? mdDobProblem(s, buType === "staff" ? "staff" : "student") : "";
    return !w ? "" : /must be day\/month\/year/.test(w) ? "Can't be read" : /future/.test(w) ? "Date in the future" : /gives age/.test(w) ? "Age not allowed" : "Not a real date";
  }
  if (kind === "phone") {
    const d = s.replace(/\D/g, "");
    if (/\d\.\d+e\+?\d+/i.test(s)) return "Excel number format";
    if (/[a-z]/i.test(s.replace(/^[^:]*:/, ""))) return "Has letters";
    if (/[\/,;|&]/.test(s)) return "More than one number";
    return d.length < 10 ? "Too short" : d.length > 10 ? "Too long" : !/^[6-9]/.test(d) ? "Must start with 6–9" : "Not a mobile number";
  }
  return "";
}
const BU_HOW = { typed: "You typed it", sugg: "Suggested by the page", auto: "Changed by the page", empty: "Left empty by you", keep: "Kept as written by you" };
function buHowHtml(i, key) {
  const r = mappedData[i], h = r && r.how && r.how[key];
  if (!h) return "";
  const from = h.what === "keep" ? "" : ` (was <code>${buEsc(h.from || "(empty)")}</code>)`;
  return `<div class="md-bu__how">${BU_HOW[h.what] || "Changed"}${from}</div><label class="md-bu__chk${h.checked ? " is-ok" : ""}"><input type="checkbox" class="bu-hfchk" ${h.checked ? "checked" : ""} onchange="buSetChecked(${i}, '${key}', this.checked, this)"> <span>${h.checked ? "✓ Checked by you" : "To check: tick when checked"}</span></label>`;
}
function buSetChecked(i, key, on, el) {
  const r = mappedData[i]; if (!r || !r.how || !r.how[key]) return;
  r.how[key].checked = !!on;
  if (el) { const l = el.closest("label"); if (l) { l.classList.toggle("is-ok", !!on); l.querySelector("span").textContent = on ? "✓ Checked by you" : "To check: tick when checked"; } }
  buRenderIssues();
}
function buOpenHandFix(tag) {
  const items = [];
  let open = 0;
  mappedData.forEach((r, i) => {
    if (r.status === "uploaded" || r.status === "updated") return;
    const has = buTags[i] && buTags[i].has(tag), was = buDone(r, tag);
    if (!has && !was) return;
    if (has) open++;
    buHandFields(tag, r).forEach(f => {
      const done = !!(r.done && r.done[tag] && r.done[tag].includes(f.key)) && !(has && buHandStillWrong(tag, r, f.key));
      const x = Object.assign({ i, again: done }, f);
      const v = buStr(r[f.key]);
      // a wrong value with no safe guess starts with an empty box ("Now" keeps the old one); empty box = no change
      x.blank = !done && (tag === "dob" || tag === "phone" || BU_XLERR.test(v));
      x.sug = !done && tag === "dobsug" ? buDobSuggest(v) : "";
      x.leave = !done && (f.kind === "dob" || f.kind === "phone" || (tag === "err" && f.key !== "name" && f.key !== "class" && f.key !== "designation"));
      x.keepable = tag === "notinlist";
      items.push(x);
    });
  });
  const box = document.getElementById("handFix");
  box.__items = items; box.__tag = tag;
  document.getElementById("handFixTitle").textContent = `${open ? "Fix here" : "Review again"}: ${buTagLabel(tag)} (${items.length})`;
  const input = (x, k) => {
    const r = mappedData[x.i], v = buStr(r[x.key]), id = `hf${k}`;
    const sel = (list, first) => `<select id="${id}" class="bu-hf" data-k="${k}" onchange="buHandInput(${k})">${first}${list.map(o => `<option value="${buEsc(o)}" ${o === v ? "selected" : ""}>${buEsc(o)}</option>`).join("")}${v && !list.includes(v) ? `<option value="${buEsc(v)}" selected>${buEsc(v)} (from file)</option>` : ""}</select>`;
    let h;
    if (x.kind === "class") h = sel(buList("classes"), `<option value="">Choose…</option>`);
    else if (x.kind === "section") h = sel(buList("sections"), `<option value="">—</option>`);
    else if (x.kind === "designation") h = sel((typeof CONFIG !== "undefined" && CONFIG.designations) || [], `<option value="">Choose…</option>`);
    else if (x.kind === "category") h = sel(["Staff", "Management"], `<option value="">Choose…</option>`);
    else {
      const val = x.blank ? "" : x.sug || v;
      h = (x.sug ? `<div class="md-bu__sug">Suggested from <code>${buEsc(v)}</code>: check it</div>` : "") + `<input id="${id}" class="bu-hf${x.sug ? " is-sug" : ""}" data-k="${k}" type="text" value="${buEsc(val)}" ${x.kind === "dob" ? 'inputmode="numeric" maxlength="10" placeholder="dd/mm/yyyy"' : x.kind === "phone" ? 'inputmode="numeric" maxlength="10" placeholder="10 digits"' : ""} oninput="buHandInput(${k}, true)" onblur="buHandInput(${k}, false, true)">`;
    }
    if (x.leave) h += `<label class="md-bu__hfopt"><input type="checkbox" id="hfe${k}" onchange="buHandInput(${k})"> Leave empty</label>`;
    if (x.keepable) h += `<label class="md-bu__hfopt"><input type="checkbox" id="hfk${k}" ${r.keep && r.keep[x.key] ? "checked" : ""} onchange="buHandInput(${k})"> Keep as written</label>`;
    return h;
  };
  const why = x => { const r = mappedData[x.i], w = x.again ? "" : buShortWhy(x.kind === "dob" || x.kind === "phone" ? x.kind : "text", r[x.key]) || (x.keepable && !x.again ? "Not in your list" : ""); return w ? `<div class="md-bu__why">${buEsc(w)}</div>` : ""; };
  document.getElementById("handFixBody").innerHTML = items.length
    ? `<p class="md-bu__dnote">${open ? "Type the right value for each row. An empty box changes nothing." : "These were fixed: check them, change any, or tick <b>Checked</b>."} Nothing is saved until you submit.</p>
       <div class="md-bu__dscroll"><table class="pr-table md-bu__hftable"><thead><tr><th>Row</th>${buSheets.length > 1 ? "<th>Sheet</th>" : ""}<th>Name</th><th>Field</th><th>Now</th><th>Right value</th><th>Check</th></tr></thead><tbody>` +
      items.map((x, k) => { const r = mappedData[x.i]; return `<tr${x.again ? ' class="is-again"' : ""}><td>${r.rowNo}</td>${buSheets.length > 1 ? `<td>${buEsc(r.sheet)}</td>` : ""}<td>${buEsc(r.name || "")}<div><button type="button" class="md-link md-bu__viewall" onclick="buOpenRowEdit(${x.i})" title="See and edit every detail of this row">View all details</button></div></td><td>${buEsc(x.label)}</td><td><code>${buEsc(buStr(r[x.key]) || "(empty)")}</code>${why(x)}</td><td>${input(x, k)}</td><td><span class="bu-hfmsg" id="hfm${k}"></span>${x.again ? buHowHtml(x.i, x.key) : ""}</td></tr>`; }).join("") + `</tbody></table></div>`
    : `<p>Nothing to fix here.</p>`;
  items.forEach((x, k) => buHandInput(k));
  box.style.display = "block";
  document.getElementById("handFixOverlay").style.display = "block";
  const first = box.querySelector("input.bu-hf, select.bu-hf"); if (first && first.focus) first.focus();
}
// a field listed as fixed that is wrong again (changed since): shown as open, not as fixed
function buHandStillWrong(tag, r, key) {
  if (tag === "noname") return !buStr(r.name);
  if (tag === "notinlist") return buNotInList(r).some(x => x.key === key);
  if (tag === "dob" || tag === "dobsug") return !!buShortWhy("dob", r.dob);
  if (tag === "phone" || tag === "phonefix") return !!buShortWhy("phone", r[key]);
  if (tag === "err") return BU_XLERR.test(buStr(r[key]));
  if (tag === "req") return !buStr(r[key]);
  return false;
}
// one box: the Add records rules while typing (DOB: digits and "/"; phone: digits only), checked as you type
function buHandInput(k, typing, leaving) {
  const box = document.getElementById("handFix"), x = (box.__items || [])[k], el = document.getElementById("hf" + k);
  if (!x || !el) return;
  const r = mappedData[x.i], lv = document.getElementById("hfe" + k), kp = document.getElementById("hfk" + k);
  if (lv) el.disabled = lv.checked;
  if (typing && (x.kind === "dob" || x.kind === "phone")) { const c = buCellClean(x.kind, el.value); if (c !== el.value) el.value = c; }
  if (leaving && x.kind === "dob" && el.value) el.value = mdNormalizeDob(el.value);
  const was = buStr(r[x.key]), now = el.value.trim();
  let msg = "", cls = "";
  if (lv && lv.checked) { if (was) { msg = "✓ Will be left empty"; cls = "is-ok"; } }
  else if (kp && now === was && kp.checked !== !!(r.keep && r.keep[x.key])) { msg = kp.checked ? "✓ Kept as written" : "⚠ Not in your list"; cls = kp.checked ? "is-ok" : "is-bad"; }
  else {
    const base = x.blank ? "" : BU_XLERR.test(was) ? "" : was;
    const changed = now !== base && !(x.blank && now === "") || (!!x.sug && now === x.sug);
    if (changed) { const why = buHandCheck(x.kind, now, x.label); msg = why ? "⚠ " + why : "✓ OK"; cls = why ? "is-bad" : "is-ok"; }
  }
  const m = document.getElementById("hfm" + k);
  m.textContent = msg; m.className = "bu-hfmsg " + cls;
  const n = [...document.querySelectorAll("#handFixBody .bu-hfmsg.is-ok, #handFixBody .bu-hfmsg.is-bad")].length;
  const b = document.getElementById("handFixApply"); b.textContent = n ? `Apply ${n} change${n === 1 ? "" : "s"}` : "Apply"; b.disabled = !n;
}
function buCloseHandFix() {
  document.getElementById("handFix").style.display = "none";
  document.getElementById("handFixOverlay").style.display = "none";
}
function buApplyHandFix() {
  const box = document.getElementById("handFix"), items = box.__items || [], tag = box.__tag;
  let n = 0;
  const after = r => {
    r.edited = true;
    r.problem = rowProblem(r); r.valid = !r.problem;
    if (r.status === "failed") { r.status = "pending"; r.error = ""; }
    if (r.valid && !r.dup && !r.sample && !r.selected) r.selected = true;
  };
  items.forEach((x, k) => {
    const el = document.getElementById("hf" + k), r = mappedData[x.i];
    if (!el || !r || r.status === "uploaded") return;
    const lv = document.getElementById("hfe" + k), kp = document.getElementById("hfk" + k), leave = !!(lv && lv.checked);
    const was = buStr(r[x.key]), first = (r.how && r.how[x.key] && r.how[x.key].from !== undefined) ? r.how[x.key].from : was;
    let v = leave ? "" : el.value.trim(); if (x.kind === "dob" && v) v = mdNormalizeDob(v);
    if (kp && v === was) {                                                  // Keep as written (or not any more)
      const kept = !!(r.keep && r.keep[x.key]);
      if (kp.checked === kept) return;
      r.keep = r.keep || {};
      if (kp.checked) { r.keep[x.key] = true; if (tag) buMarkDone(r, tag, x.key, true, { what: "keep", from: was, checked: true }); }
      else { delete r.keep[x.key]; if (tag) buMarkDone(r, tag, x.key, false); }
      n++; after(r); return;
    }
    if (!leave && x.blank && v === "") return;                              // an empty box changes nothing
    if (v === was || (BU_XLERR.test(was) && v === "" && !leave)) return;
    if (r.keep) delete r.keep[x.key];
    r[x.key] = v; n++;
    (r.typed = r.typed || {})[x.key] = true;
    const how = leave ? { what: "empty", from: first, checked: true } : x.sug && v === x.sug ? { what: "sugg", from: first, checked: false } : { what: "typed", from: first, checked: true };
    if (tag) buMarkDone(r, tag, x.key, true, how);
    if (r.fixed) delete r.fixed[x.key];
    if (x.key === "category") r._catSet = false;
    if (buMap(r)[x.key] === undefined && v) { r.extra = r.extra || {}; r.extra[x.key] = true; }
    after(r);
  });
  buCloseHandFix();
  renderTable(); scheduleDupCheck();
  showToast(`${n} cell${n === 1 ? "" : "s"} changed in the table (not saved yet).`, "success");
}

/* ── P2d.12: every detail of one row, to check it and correct any cell (same rules as Add records) ── */
function buOpenRowEdit(i) {
  const r = mappedData[i]; if (!r) return;
  const kindOf = k => k === "dob" ? "dob" : (typeof mdIsPhoneKey === "function" && mdIsPhoneKey(k)) ? "phone" : buType !== "staff" && k === "class" ? "class" : buType !== "staff" && k === "section" ? "section"
    : buType === "staff" && k === "category" ? "category" : buType === "staff" && k === "designation" ? "designation" : "text";
  const fields = schoolFields.map(f => ({ key: normalizeKey(f), label: f.trim(), kind: kindOf(normalizeKey(f)) }));
  const box = document.getElementById("rowEdit");
  box.__i = i; box.__fields = fields;
  document.getElementById("rowEditTitle").textContent = `${buRowLabel(r).replace(/^row/, "Row")}: ${buStr(r.name) || "(no name)"}`;
  const ctl = (x, k) => {
    const v = buStr(r[x.key]), id = `re${k}`;
    const sel = (list, first) => `<select id="${id}" class="bu-re" onchange="buRowEditInput(${k})">${first}${list.map(o => `<option value="${buEsc(o)}" ${o === v ? "selected" : ""}>${buEsc(o)}</option>`).join("")}${v && !list.includes(v) ? `<option value="${buEsc(v)}" selected>${buEsc(v)} (from file)</option>` : ""}</select>`;
    if (x.kind === "class") return sel(buList("classes"), `<option value="">Choose…</option>`);
    if (x.kind === "section") return sel(buList("sections"), `<option value="">—</option>`);
    if (x.kind === "category") return sel(["Staff", "Management"], `<option value="">Choose…</option>`);
    if (x.kind === "designation") return sel((typeof CONFIG !== "undefined" && CONFIG.designations) || [], `<option value="">Choose…</option>`);
    return `<input id="${id}" class="bu-re" type="text" value="${buEsc(v)}" ${x.kind === "dob" ? 'inputmode="numeric" maxlength="10" placeholder="dd/mm/yyyy"' : x.kind === "phone" ? 'inputmode="numeric" maxlength="10" placeholder="10 digits"' : ""} oninput="buRowEditInput(${k}, true)" onblur="buRowEditInput(${k}, false, true)">`;
  };
  document.getElementById("rowEditBody").innerHTML = `<p class="md-bu__dnote">Every detail of this row as it will be saved. Correct any of them; nothing is saved until you submit.</p>
    <div class="md-bu__reform">${fields.map((x, k) => `<label class="md-bu__rerow" for="re${k}"><span class="md-bu__relbl">${buEsc(x.label)}</span>${ctl(x, k)}<span class="bu-hfmsg" id="rem${k}"></span></label>`).join("")}</div>`;
  fields.forEach((x, k) => buRowEditInput(k));
  box.style.display = "block";
  document.getElementById("rowEditOverlay").style.display = "block";
}
function buRowEditInput(k, typing, leaving) {
  const box = document.getElementById("rowEdit"), x = (box.__fields || [])[k], el = document.getElementById("re" + k), r = mappedData[box.__i];
  if (!x || !el || !r) return;
  if (typing && (x.kind === "dob" || x.kind === "phone")) { const c = buCellClean(x.kind, el.value); if (c !== el.value && /^[\d/]*$/.test(buStr(r[x.key]) || "")) el.value = c; }
  if (leaving && x.kind === "dob" && el.value) el.value = mdNormalizeDob(el.value);
  const now = el.value.trim();
  const why = x.kind === "dob" ? (now ? mdDobProblem(mdNormalizeDob(now), buType === "staff" ? "staff" : "student") : "")
    : x.kind === "phone" ? (now ? mdPhoneProblem(now, x.label) : "") : BU_XLERR.test(now) ? "Excel error: type the right value"
    : (x.key === "name" || (x.kind === "class") || x.kind === "designation") && !now ? "Needed" : x.kind === "category" && !/^(staff|management)$/i.test(now) ? "Choose Staff or Management" : "";
  const m = document.getElementById("rem" + k);
  m.textContent = why ? "⚠ " + why : now !== buStr(r[x.key]) ? "✓ changed" : "";
  m.className = "bu-hfmsg " + (why ? "is-bad" : now !== buStr(r[x.key]) ? "is-ok" : "");
  el.classList.toggle("md-bu__bad", !!why);
  const sug = x.kind === "dob" && why ? buDobSuggest(now) : "";                // "15th Aug 2014" -> offer 15/08/2014
  if (sug) m.insertAdjacentHTML("beforeend", ` <button type="button" class="md-link md-bu__usesug" id="reSug${k}" onclick="buRowEditUse(${k}, '${sug}')">Use ${sug}</button>`);
}
function buRowEditUse(k, v) { const el = document.getElementById("re" + k); if (el) { el.value = v; buRowEditInput(k); } }
function buCloseRowEdit() {
  document.getElementById("rowEdit").style.display = "none";
  document.getElementById("rowEditOverlay").style.display = "none";
}
function buSaveRowEdit() {
  const box = document.getElementById("rowEdit"), r = mappedData[box.__i], fields = box.__fields || [];
  if (!r) return;
  let n = 0;
  const hf0 = document.getElementById("handFix"), tag = hf0 && hf0.style.display === "block" ? hf0.__tag : "";
  const listed = tag ? buHandFields(tag, r).map(x => x.key) : [];          // fixed here -> stays in the Fix here list as fixed
  fields.forEach((x, k) => {
    const el = document.getElementById("re" + k); if (!el) return;
    let v = el.value.trim(); if (x.kind === "dob" && v) v = mdNormalizeDob(v);
    if (v === buStr(r[x.key])) return;
    const prev = r.how && r.how[x.key] ? r.how[x.key].from : buStr(r[x.key]);
    if (r.how && r.how[x.key]) r.how[x.key] = { what: "typed", from: prev, checked: true };   // P2d.13
    if (r.keep) delete r.keep[x.key];
    r[x.key] = v; r.edited = true; n++;
    (r.typed = r.typed || {})[x.key] = true;
    if (r.fixed) delete r.fixed[x.key];
    if (x.key === "category") r._catSet = false;
    if (buMap(r)[x.key] === undefined && v) { r.extra = r.extra || {}; r.extra[x.key] = true; }
    if (listed.includes(x.key)) buMarkDone(r, tag, x.key, true, { what: "typed", from: prev, checked: true });
  });
  if (n) {
    const wasValid = r.valid;
    r.problem = rowProblem(r); r.valid = !r.problem;
    if (r.status === "failed") { r.status = "pending"; r.error = ""; }
    if (!wasValid && r.valid && !r.dup && !r.sample) r.selected = true;
  }
  buCloseRowEdit();
  renderTable(); scheduleDupCheck();
  const hf = document.getElementById("handFix");
  if (hf && hf.style.display === "block" && hf.__tag) buOpenHandFix(hf.__tag);              // the list behind shows the new values
  showToast(n ? `${n} detail${n === 1 ? "" : "s"} changed (not saved yet).` : "Nothing changed.", "success");
}

/* ── P2d.9: hidden rows - see them and tick the ones to include ── */
function buOpenHiddenReview() {
  const list = buHiddenSkipped;
  const shown = schoolFields.filter(f => !normalizeKey(f).includes("address"));
  const val = (x, f) => { const g = buGroups[buSheets[x.s].group] || { map: columnMap }, c = g.map[normalizeKey(f)]; if (c === undefined) return ""; const v = x.data[c]; return normalizeKey(f) === "dob" ? formatDOB(v) : buStr(v); };
  document.getElementById("hiddenReviewBody").innerHTML =
    `<p class="md-bu__dnote">These rows are hidden in your Excel file (often on purpose: left the school, old entries). Tick the ones to include; they are added to the table to check like the others. Address is not shown.</p>
     <div class="md-bu__dscroll"><table class="pr-table"><thead><tr><th><input type="checkbox" checked onclick="document.querySelectorAll('.hr-row').forEach(c => { c.checked = this.checked; }); buCountHidden();" title="Tick / untick all"></th><th>Row</th>${buSheets.length > 1 ? "<th>Sheet</th>" : ""}${shown.map(f => `<th>${buEsc(f)}</th>`).join("")}</tr></thead><tbody>` +
    list.map((x, k) => `<tr><td><input type="checkbox" class="hr-row" data-k="${k}" checked onchange="buCountHidden()"></td><td>${x.row}</td>${buSheets.length > 1 ? `<td>${buEsc(buSheets[x.s].name)}</td>` : ""}${shown.map(f => `<td>${buEsc(val(x, f))}</td>`).join("")}</tr>`).join("") + `</tbody></table></div>`;
  buCountHidden();
  document.getElementById("hiddenReview").style.display = "block";
  document.getElementById("hiddenReviewOverlay").style.display = "block";
}
function buCountHidden() {
  const n = document.querySelectorAll(".hr-row:checked").length, b = document.getElementById("hiddenReviewApply");
  b.textContent = `Include ticked (${n})`; b.disabled = !n;
}
function buCloseHiddenReview() {
  document.getElementById("hiddenReview").style.display = "none";
  document.getElementById("hiddenReviewOverlay").style.display = "none";
}
function buApplyHiddenReview() {
  const picked = [...document.querySelectorAll(".hr-row:checked")].map(c => buHiddenSkipped[Number(c.dataset.k)]).filter(Boolean);
  picked.forEach(x => { rawData.push(x.data); rawRowNo.push(x.row); rawSheet.push(x.s); buHiddenInclude.add(x.s + ":" + x.abs); });
  buHiddenSkipped = buHiddenSkipped.filter(x => !picked.includes(x));
  buCloseHiddenReview();
  buildTable();                                                            // rows already on show keep their edits; the new ones come at the end
  showToast(`${picked.length} hidden row${picked.length === 1 ? "" : "s"} added to the table.`, "success");
}
// (kept for older code) include every hidden row
function buSetIncludeHidden(on) { if (on) { buOpenHiddenReview(); buApplyHiddenReview(); } }

/* ── P2d.9: table order - by class first (Nursery, LKG, UKG, 1, 2 …); a click on a heading sorts by it ── */
function buClassRank(c) {
  const g = (buClassGuess(c) || buStr(c)).toLowerCase();
  if (!g) return 999;
  const pre = { playway: 0, nursery: 1, lkg: 2, ukg: 3 }[g];
  if (pre !== undefined) return pre;
  return /^\d{1,2}$/.test(g) ? 3 + Number(g) : 500;
}
function buSortBy(key) {
  buSort = buSort.key === key ? { key, dir: -buSort.dir } : { key, dir: 1 };
  renderTable();
}
function buSorted(idx) {
  const k = buSort.key, d = buSort.dir;
  const tie = (a, b) => (rawSheet[a] || 0) - (rawSheet[b] || 0) || (mappedData[a].rowNo - mappedData[b].rowNo);
  const KIND = { fix: 0, failed: 1, dup: 2, ready: 3, update: 4, merged: 5, updated: 6, saved: 7 };
  let cmp;
  if (k === "row") cmp = (a, b) => d * tie(a, b);
  else if (k === "class") cmp = (a, b) => d * (buClassRank(mappedData[a].class) - buClassRank(mappedData[b].class)) || buStr(mappedData[a].name).localeCompare(buStr(mappedData[b].name), undefined, { sensitivity: "base" }) || tie(a, b);   // class, then name A–Z
  else if (k === "status") cmp = (a, b) => d * ((KIND[buKind(mappedData[a])] || 0) - (KIND[buKind(mappedData[b])] || 0)) || tie(a, b);
  else if (k === "sheet") cmp = (a, b) => d * buStr(mappedData[a].sheet).localeCompare(buStr(mappedData[b].sheet)) || tie(a, b);
  else cmp = (a, b) => { const x = buStr(mappedData[a][k]), y = buStr(mappedData[b][k]);
    if (!x !== !y) return x ? -1 : 1;                                     // empty cells last
    return d * x.localeCompare(y, undefined, { numeric: true, sensitivity: "base" }) || tie(a, b); };
  return idx.slice().sort(cmp);
}

function buildTable() {
  buTypedKept = {};
  mappedData = rawData.map((row, i) => {
    const existing = mappedData[i] || {};
    const obj = {};
    const s = rawSheet[i] === undefined ? 0 : rawSheet[i], g = buSheets[s] ? buSheets[s].group : 0;
    Object.defineProperty(obj, "_g", { value: g, enumerable: false, writable: true });   // which matching the row uses
    obj.sheet = buSheets[s] ? buSheets[s].name : "";
    const map = buGroups[g] ? buGroups[g].map : columnMap;
    Object.defineProperty(obj, "_src", { value: {}, enumerable: false, writable: true });   // what the file's column gave (P2d.10)
    schoolFields.forEach(f => {
      const key = normalizeKey(f);
      const colIndex = map[key];
      let value = colIndex !== undefined ? row[colIndex] : "";
      if (key === "dob") {
        const raw = value;
        value = formatDOB(raw);
        // S2: a DOB written differently from the file is listed under "Changes" (an Excel date cell is not: it is a date already)
        const was = typeof raw === "string" ? raw.trim() : typeof raw === "number" && String(value) !== String(raw) && /^\d{8}$/.test(String(raw)) ? String(raw) : "";
        if (was && String(value) !== was) obj._dobFix = { from: was, to: String(value) };
      }
      obj[key] = value === undefined || value === null ? "" : value;
      obj._src[key] = String(obj[key]);
    });
    if (buType === "staff" && !String(obj.category || "").trim()) { obj.category = "Staff"; obj._catSet = true; }   // blank -> Staff (S3: listed)
    // P2d.10: a field keeps its changes (fixes, typing) only while it still reads the same column. When the column
    // changes, the new column's value is taken - except a cell you typed yourself, which is kept and pointed out.
    if (existing._src) schoolFields.forEach(f => {
      const k = normalizeKey(f), same = existing._src[k] === obj._src[k];
      if (same) { if (existing[k] !== undefined) obj[k] = existing[k]; if (existing.fixed && existing.fixed[k] !== undefined) (obj.fixed = obj.fixed || {})[k] = existing.fixed[k]; if (existing.extra && existing.extra[k]) (obj.extra = obj.extra || {})[k] = true; if (existing.typed && existing.typed[k]) (obj.typed = obj.typed || {})[k] = true; }
      else if (existing.typed && existing.typed[k]) { obj[k] = existing[k]; (obj.typed = obj.typed || {})[k] = true; (buTypedKept[k] = buTypedKept[k] || []).push(i); }
      if (k === "category" && !same) obj._catSet = !String(obj._src[k]).trim() && !(obj.typed && obj.typed.category);
    });
    if (existing.keep && existing._src) Object.keys(existing.keep).forEach(k => { if (existing._src[k] === obj._src[k] && buStr(existing[k]) === buStr(obj[k])) (obj.keep = obj.keep || {})[k] = true; });   // P2d.13
    obj.problem = rowProblem(obj);
    obj.valid = !obj.problem;
    obj.sample = existing.sample !== undefined ? existing.sample : buIsSample(obj);          // Q3: left in from Download sample
    obj.selected = existing.selected !== undefined ? existing.selected === true : obj.valid && !obj.sample;
    obj.status = existing.status || "pending";
    obj.newId = existing.newId || "";
    obj.error = existing.error || "";
    obj.edited = existing.edited || false;
    if (existing._catSet === false && obj._src.category === existing._src?.category) obj._catSet = false;
    ["dupSeen", "update", "dupState", "mergeUndo", "mergedFrom", "mergedInto", "mergeKeep", "skipBoth", "done", "how"].forEach(k => { if (existing[k] !== undefined && existing[k] !== null) obj[k] = existing[k]; });
    obj.dup = existing.dup || null;
    obj.allowDup = existing.allowDup || false;
    obj.rowNo = rawRowNo[i] || i + 2;
    return obj;
  });
  renderTable();
  scheduleDupCheck();
}

/* ── POSSIBLE DUPLICATES ── */
function scheduleDupCheck() {
  clearTimeout(dupTimer);
  dupTimer = setTimeout(runDupCheck, 400);
}

async function runDupCheck() {
  const idx = mappedData.map((r, i) => i).filter(i => mappedData[i].status !== "uploaded" && String(mappedData[i].name || "").trim());
  if (!idx.length) return;
  const seq = ++dupSeq;
  let res = null;
  try { res = await postToApi({ action: "checkDuplicates", school: school, type: buType, rows: idx.map(buildPayloadRow) }); } catch (err) { res = null; }
  if (seq !== dupSeq || !res || !Array.isArray(res.results)) return;      // a newer check is running, or no answer
  const found = {};
  res.results.forEach(x => { found[idx[x.row]] = x; });
  const changed = [];
  idx.forEach(i => {
    const r = mappedData[i], f = found[i] || null;
    const was = r.dup ? (r.dup.id || "row" + r.dup.same_as_row) : "", now = f ? (f.id || "row" + idx[f.same_as_row]) : "";
    if (f && f.same_as_row !== undefined) f.same_as_row = idx[f.same_as_row];
    const before = (r.dup ? JSON.stringify(r.dup) : "") + r.selected;
    r.dup = f;
    if (f && was !== now && !r.allowDup) r.selected = false;               // a new warning: unticked until confirmed
    if (!f) r.allowDup = false;
    if ((r.dup ? JSON.stringify(r.dup) : "") + r.selected !== before) changed.push(i);
  });
  changed.forEach(buRowRefresh);                                           // only the rows that changed (a cell being typed in keeps its cursor)
  buAfterChange();
  const n = Object.keys(found).length;
  if (n) showToast(`${n} row(s) look like people who already exist — review the ⚠ rows`, "error");
}

/* ── P2d.10: possible duplicates - side by side, every detail; you choose which ROW to keep (no values are edited here) ──
   Two rows of the file: the earlier row is selected at first. Keep it / Keep both (different people) / Skip both.
   Saved record vs a row of the file: the saved record is selected at first (= skip the row). Selecting the file's row
   = update the saved record with that row's details (Manage logins only). Keep both = add as a new student. */
let buDupState = null;
function buCanUpdate() {
  const admin = typeof isAdmin === "function" && isAdmin(), has = p => typeof hasPermission === "function" && hasPermission(p);
  return admin || (buType === "staff" ? has("manage") && has("staff") : has("manage"));
}
function buDupBox() {
  let box = document.getElementById("rtCompare");
  if (!box) { box = document.createElement("div"); box.id = "rtCompare"; document.body.appendChild(box); }
  box.className = "md-bu__cmp";
  return box;
}
// the two sides of a possible duplicate: left = saved record / the other row of the file, right = this row
function buDupSides(i) {
  const r = mappedData[i];
  if (!r || !r.dup) return null;
  const other = r.dup.id ? null : mappedData[r.dup.same_as_row];
  if (!r.dup.id && !other) return null;
  const saved = {};
  if (r.dup.id) (r.dup.record || []).forEach(([k, v]) => { saved[normalizeKey(k)] = { label: k, value: typeof rtNiceValue === "function" ? rtNiceValue(v) : buStr(v) }; });
  const left = r.dup.id ? (k => saved[k] ? buStr(saved[k].value) : "") : (k => buStr(other[k]));
  const right = k => buStr(r[k]);
  return { i, r, other, saved: !!r.dup.id, left, right, keys: schoolFields.map(normalizeKey), photo: r.dup.id && saved.photo_link ? saved.photo_link.value : "" };
}
// what "keep right" means for a saved record: the file row's details that differ (an empty cell never erases a saved detail)
function buDupChanges(sd) {
  const label = k => schoolFields.find(f => normalizeKey(f) === k) || k;
  return sd.keys.filter(k => sd.right(k) !== "" && sd.right(k) !== sd.left(k)).map(k => ({ key: k, label: label(k), from: sd.left(k), to: sd.right(k) }));
}
function viewDup(i, nav) {
  const sd = buDupSides(i); if (!sd) return;
  const r = sd.r;
  const prevKeep = r.dupSeen === "update" || (r.dupSeen === "merge" && r.mergeKeep === "right") ? "right" : "left";
  buDupState = Object.assign(sd, { nav, keep: prevKeep });
  buDrawDup();
}
function buDupPickSide(side) {
  const st = buDupState; if (!st) return;
  if (st.saved && side === "right" && !buCanUpdate()) return;
  st.keep = side; buDrawDup();
}
function buDrawDup() {
  const st = buDupState, r = st.r, box = buDupBox(), who = buType === "staff" ? "staff member" : "student";
  const canUp = !st.saved || buCanUpdate();
  const first = !st.saved && (mappedData.indexOf(st.other) < st.i);
  const lName = st.saved ? `Already saved (${buEsc(r.dup.id)})` : (buSheets.length > 1 ? `Row ${st.other.rowNo}, sheet "${buEsc(st.other.sheet)}"` : `Row ${st.other.rowNo} of your file`) + (first ? " (first)" : "");
  const rName = st.saved ? `You are adding — ${buEsc(buRowLabel(r))}` : (buSheets.length > 1 ? `Row ${r.rowNo}, sheet "${buEsc(r.sheet)}" (this row)` : `Row ${r.rowNo} (this row)`);
  const label = k => buEsc(schoolFields.find(f => normalizeKey(f) === k) || k);
  const same = k => st.left(k).toLowerCase() === st.right(k).toLowerCase();
  const matched = st.keys.filter(k => st.left(k) && same(k));
  const keepL = st.keep === "left";
  const cell = (k, side) => { const v = st[side](k), on = (side === "left") === keepL;
    return `<td class="md-bu__cmpc${same(k) ? " is-same" : " is-diff"}${on ? " is-keep" : " is-drop"}" onclick="buDupPickSide('${side}')">${v ? buEsc(v) : `<span class="md-bu__cmpnone">—</span>`}</td>`; };
  const ch = st.saved ? buDupChanges(st) : [];
  const keepRow = keepL ? st.other : r, dropRow = keepL ? r : st.other;
  let resultText;
  if (st.saved) resultText = keepL ? `<b>Result:</b> ${buEsc(r.dup.id)} stays as it is; ${buEsc(buRowLabel(r))} is not uploaded.`
    : ch.length ? `<b>Result:</b> ${buEsc(r.dup.id)} is updated with ${buEsc(buRowLabel(r))}'s details: ${ch.map(c => `${buEsc(c.label)} <code>${buEsc(c.from || "(empty)")}</code> → <code>${buEsc(c.to)}</code>`).join(", ")}. No new ${who} is added. Empty cells in your file don't erase saved details.`
    : `<b>Result:</b> nothing differs: ${buEsc(r.dup.id)} stays as it is; ${buEsc(buRowLabel(r))} is not uploaded.`;
  else resultText = `<b>Result:</b> ${buEsc(buRowLabel(keepRow))} is uploaded; ${buEsc(buRowLabel(dropRow))} is not.`;
  const nav = st.nav;
  const was = { skip: "You chose: keep the saved record (row skipped)", update: "You chose: update the saved record", merge: "You chose: keep one row", allow: "You chose: keep both", skipboth: "You chose: skip both" }[r.dupSeen] || (r.allowDup ? "You chose: keep both" : "Not decided yet");
  const photo = st.photo && typeof getPhotoUrl === "function" ? `<img class="md-bu__cmpphoto" src="${getPhotoUrl(st.photo, "w_120,h_120,c_fill")}" alt="">` : "";
  const sideBtn = (side, name, dis) => `<button type="button" class="md-bu__cmpside${st.keep === side ? " is-on" : ""}" aria-pressed="${st.keep === side}" onclick="buDupPickSide('${side}')" ${dis ? `disabled title="Updating a saved record needs the Manage records permission"` : ""}><span>${st.keep === side ? "● Keep" : "○ Skip"}</span><span class="md-bu__cmpname">${name}</span>${side === "left" ? photo : ""}</button>`;
  box.innerHTML = `<div class="md-bu__cmpbox" role="dialog" aria-modal="true" aria-labelledby="buCmpTitle">
    <button type="button" id="rtCmpClose" class="md-bu__cmpx" aria-label="Close (decide later)" onclick="buCloseDup()">✕</button>
    <h3 id="buCmpTitle">⚠ Possible duplicate ${nav ? `<span class="md-bu__cmpcount" id="rtCmpCounter">${nav.k + 1} of ${nav.list.length}</span>` : ""}</h3>
    <p class="md-bu__cmplead">${st.saved ? `${buEsc(buRowLabel(r)).replace(/^row/, "Row")} of your file looks like a ${who} who is already saved as <b>${buEsc(r.dup.id)}</b> (${buEsc(r.dup.reason)}).`
      : buSheets.length > 1 ? `${buEsc(buRowLabel(r)).replace(/^row/, "Row")} looks like the same ${who} as ${buEsc(buRowLabel(st.other))}.` : `Row <b>${r.rowNo}</b> looks like the same ${who} as row <b>${st.other.rowNo}</b> of your file.`} Click the one to keep.</p>
    ${matched.length ? `<div class="md-bu__cmpmatch"><span>Matched on:</span>${matched.map(k => `<span class="md-bu__cmpchip">${label(k)}</span>`).join("")}</div>` : ""}
    <div class="md-bu__dscroll"><table class="md-bu__cmpt">
      <thead><tr><th></th><th>${sideBtn("left", lName, false)}</th><th>${sideBtn("right", rName, !canUp)}</th></tr></thead>
      <tbody>${st.keys.map(k => `<tr><th scope="row">${same(k) && st.left(k) ? "✓ " : ""}${label(k)}</th>${cell(k, "left")}${cell(k, "right")}</tr>`).join("")}</tbody>
    </table></div>
    ${st.saved && !canUp ? `<p class="md-bu__dnote">Updating a saved ${who} from here needs the <b>Manage records</b> permission${buType === "staff" ? " and Staff data" : ""}.</p>` : ""}
    <p class="md-bu__cmpres" id="buCmpResult">${resultText}</p>
    <div class="md-bu__cmpbtns">
      ${st.saved
        ? (keepL || !ch.length
          ? `<button type="button" class="md-btn md-btn--primary" id="rtCmpSkip" onclick="buDupDecide('keep')">✋ Keep ${buEsc(r.dup.id)} — skip this row</button>`
          : `<button type="button" class="md-btn md-btn--primary" id="rtCmpUpdate" onclick="buDupDecide('keep')">✏️ Update ${buEsc(r.dup.id)} with this row's details (${ch.length} change${ch.length === 1 ? "" : "s"})</button>`)
        : `<button type="button" class="md-btn md-btn--primary" id="rtCmpSkip" onclick="buDupDecide('keep')">✋ Keep ${buEsc(buRowLabel(keepRow))} — skip ${buEsc(buRowLabel(dropRow))}</button>`}
      <button type="button" class="md-btn md-btn--secondary md-bu__cmpallow" id="rtCmpAllow" onclick="buDupDecide('both')">➕ ${st.saved ? "Different person — keep both (add as new)" : "Different people — keep both"}</button>
      ${st.saved ? "" : `<button type="button" class="md-btn md-btn--secondary" id="rtCmpSkipBoth" onclick="buDupDecide('skipboth')">Skip both</button>`}
      <button type="button" class="md-btn md-btn--ghost" id="rtCmpLater" onclick="buCloseDup()">${nav ? "Decide later" : "Close"}</button>
    </div>
    ${nav ? `<div class="md-bu__dupnav"><button type="button" class="md-btn md-btn--secondary md-btn--sm" id="buDupPrev" ${nav.k ? "" : "disabled"} onclick="buReviewDups(${nav.k - 1})">‹ Prev</button>
      <span>${buEsc(was)} · row ${r.rowNo}</span>
      <button type="button" class="md-btn md-btn--secondary md-btn--sm" id="buDupNext" onclick="buReviewDups(${nav.k + 1})">${nav.k + 1 < nav.list.length ? "Next ›" : "Finish"}</button></div>` : ""}
  </div>`;
  box.style.display = "flex";
}
function buCloseDup() { const b = document.getElementById("rtCompare"); if (b) b.style.display = "none"; buDupState = null; }
// clear an earlier decision on this pair (both rows)
function buUnmerge(r) {
  if (!r) return;
  if (r.mergeUndo) { Object.keys(r.mergeUndo).forEach(k => { r[k] = r.mergeUndo[k]; if (r.fixed) delete r.fixed[k]; }); r.mergeUndo = null; }
  r.mergedFrom = undefined; r.mergedInto = undefined; r.skipBoth = undefined;
  r.problem = rowProblem(r); r.valid = !r.problem;
}
// one decision for row i: what = keep (keepSide left/right) | both | skipboth. Used by the dialog and the table of all duplicates.
function buDupApply(i, what, keepSide) {
  const sd = buDupSides(i); if (!sd) return false;
  const r = sd.r;
  if (r.status === "uploaded" || r.status === "updated") return false;
  if (!sd.saved) { buUnmerge(r); buUnmerge(sd.other); }
  r.update = null; r.mergeKeep = undefined;
  if (sd.saved) {
    if (what === "both") { r.selected = r.valid; r.allowDup = true; r.dupSeen = "allow"; }
    else if (what === "keep" && keepSide === "right" && buCanUpdate() && buDupChanges(sd).length) {
      const ch = buDupChanges(sd), values = {}; ch.forEach(c => { values[c.key] = c.to; });
      r.update = { id: r.dup.id, values, changes: ch }; r.selected = true; r.allowDup = false; r.dupSeen = "update";
    } else { r.selected = false; r.allowDup = false; r.dupSeen = "skip"; }
    return true;
  }
  const o = sd.other, oi = mappedData.indexOf(o);
  if (what === "both") { r.selected = r.valid; r.allowDup = true; r.dupSeen = "allow"; if (o.valid && !o.dup) o.selected = true; }
  else if (what === "skipboth") { r.selected = false; o.selected = false; r.allowDup = false; r.dupSeen = "skipboth"; o.skipBoth = i; }
  else {
    const keep = keepSide === "right" ? r : o, drop = keepSide === "right" ? o : r;
    if (keep.valid) keep.selected = true;
    if (keep === r) r.allowDup = true;                                     // the other row is not uploaded, so this one goes alone
    drop.selected = false; drop.mergedInto = mappedData.indexOf(keep);
    r.dupSeen = "merge"; r.mergeKeep = keepSide === "right" ? "right" : "left";
  }
  return oi;
}
function buDupDecide(what) {
  const st = buDupState; if (!st) return;
  const nav = st.nav, oi = buDupApply(st.i, what, st.keep);
  buCloseDup();
  [st.i, typeof oi === "number" ? oi : -1].forEach(k => { if (k >= 0) buRowRedraw(k); });
  buAfterChange();
  if (nav) buReviewDups(nav.k + 1, nav.list);
}
/* ── P2d.10: all possible duplicates in one table - a decision per row, or one for all of them ── */
function buDupList() { return mappedData.map((r, i) => i).filter(i => mappedData[i].dup && mappedData[i].status !== "uploaded" && mappedData[i].status !== "updated"); }
function buDupCurrent(i) {
  const r = mappedData[i];
  if (r.dup.id) return r.dupSeen === "update" ? "update" : r.dupSeen === "allow" || (r.allowDup && !r.dupSeen) ? "both" : "keep";
  return r.dupSeen === "merge" ? (r.mergeKeep === "right" ? "keepthis" : "keepfirst") : r.dupSeen === "allow" || (r.allowDup && !r.dupSeen) ? "both" : r.dupSeen === "skipboth" ? "skipboth" : "keepfirst";
}
function buOpenDupTable() {
  const list = buDupList(), canUp = buCanUpdate();
  const label = k => buEsc(schoolFields.find(f => normalizeKey(f) === k) || k);
  const nSaved = list.filter(i => mappedData[i].dup.id).length, nFile = list.length - nSaved;
  document.getElementById("dupTableTitle").textContent = `Possible duplicates (${list.length})`;
  document.getElementById("dupTableBody").innerHTML =
    `<p class="md-bu__dnote">Choose what to do with each one, or set them all at once. Nothing is saved until you submit. 👁 compares a row side by side.</p>
     <div class="md-bu__dtall">
       ${nSaved ? `<div><b>Already saved (${nSaved}):</b> <button type="button" class="md-btn md-btn--secondary md-btn--sm" onclick="buDupSetAll('saved','keep')">All: keep saved, skip rows</button>
         ${canUp ? `<button type="button" class="md-btn md-btn--secondary md-btn--sm" onclick="buDupSetAll('saved','update')">All: update saved with the file</button>` : ""}
         <button type="button" class="md-btn md-btn--secondary md-btn--sm" onclick="buDupSetAll('saved','both')">All: add as new</button></div>` : ""}
       ${nFile ? `<div><b>Twice in your file (${nFile}):</b> <button type="button" class="md-btn md-btn--secondary md-btn--sm" onclick="buDupSetAll('file','keepfirst')">All: keep the first row</button>
         <button type="button" class="md-btn md-btn--secondary md-btn--sm" onclick="buDupSetAll('file','both')">All: keep both</button>
         <button type="button" class="md-btn md-btn--secondary md-btn--sm" onclick="buDupSetAll('file','skipboth')">All: skip both</button></div>` : ""}
     </div>
     <div class="md-bu__dscroll"><table class="pr-table md-bu__dttable"><thead><tr><th>Row</th>${buSheets.length > 1 ? "<th>Sheet</th>" : ""}<th>Name</th><th>Class</th><th>Looks like</th><th>Different details</th><th>What to do</th><th></th></tr></thead><tbody>` +
    list.map(i => {
      const sd = buDupSides(i), r = sd.r, cur = buDupCurrent(i);
      const diff = sd.keys.filter(k => (sd.left(k) || sd.right(k)) && sd.left(k).toLowerCase() !== sd.right(k).toLowerCase()).map(label);
      const up = sd.saved && canUp && buDupChanges(sd).length;
      const opt = (v, t, dis) => `<option value="${v}" ${cur === v ? "selected" : ""} ${dis ? "disabled" : ""}>${t}</option>`;
      const sel = sd.saved
        ? opt("keep", `Keep ${buEsc(r.dup.id)}, skip this row`) + (up ? opt("update", `Update ${buEsc(r.dup.id)} with this row`) : "") + opt("both", "Keep both (add as new)")
        : opt("keepfirst", `Keep ${buEsc(buRowLabel(sd.other))}`) + opt("keepthis", "Keep this row") + opt("both", "Keep both") + opt("skipboth", "Skip both");
      return `<tr><td>${r.rowNo}</td>${buSheets.length > 1 ? `<td>${buEsc(r.sheet)}</td>` : ""}<td>${buEsc(r.name || "")}</td><td>${buEsc(r.class || "")}</td>
        <td>${sd.saved ? `Saved <b>${buEsc(r.dup.id)}</b>` : buEsc(buRowLabel(sd.other))}<div class="pr-note">${buEsc(r.dup.reason || "")}</div></td>
        <td>${diff.length ? diff.join(", ") : `<span class="pr-note">none</span>`}</td>
        <td><select class="bu-dt" data-i="${i}" data-kind="${sd.saved ? "saved" : "file"}" aria-label="What to do with row ${r.rowNo}">${sel}</select></td>
        <td><button type="button" class="md-btn md-btn--ghost md-btn--sm" onclick="buDupFromTable(${i})" title="Compare side by side">👁</button></td></tr>`;
    }).join("") + `</tbody></table></div>`;
  document.getElementById("dupTable").style.display = "block";
  document.getElementById("dupTableOverlay").style.display = "block";
}
function buDupSetAll(kind, v) {
  document.querySelectorAll(`.bu-dt[data-kind="${kind}"]`).forEach(s => { if ([...s.options].some(o => o.value === v && !o.disabled)) s.value = v; });
}
function buCloseDupTable() {
  document.getElementById("dupTable").style.display = "none";
  document.getElementById("dupTableOverlay").style.display = "none";
}
function buDupFromTable(i) { buApplyDupTable(true); viewDup(i); }
function buApplyDupTable(keepOpen) {
  let n = 0;
  document.querySelectorAll(".bu-dt").forEach(s => {
    const i = Number(s.dataset.i), v = s.value;
    if (buDupCurrent(i) === v && mappedData[i].dupSeen) return;
    const ok = v === "keep" ? buDupApply(i, "keep", "left") : v === "update" ? buDupApply(i, "keep", "right") : v === "keepfirst" ? buDupApply(i, "keep", "left")
      : v === "keepthis" ? buDupApply(i, "keep", "right") : buDupApply(i, v);
    if (ok !== false) n++;
  });
  if (!keepOpen) buCloseDupTable();
  renderTable();
  if (!keepOpen) showToast(`${n} decision${n === 1 ? "" : "s"} made (not saved yet).`, "success");
}

// every possible duplicate (not yet saved), one after another
function buReviewDups(k, list) {
  list = list || (buDupState && buDupState.nav ? buDupState.nav.list : null) || mappedData.map((r, i) => i).filter(i => mappedData[i].dup && mappedData[i].status !== "uploaded" && mappedData[i].status !== "updated");
  if (!list.length) { showToast("No possible duplicates to review", "success"); return; }
  if (k < 0) k = 0;
  if (k >= list.length) {
    buCloseDup();
    const left = list.filter(i => mappedData[i].dup && !mappedData[i].allowDup && !mappedData[i].dupSeen && mappedData[i].status !== "uploaded").length;
    showToast(left ? `Reviewed. ${left} still not decided (they stay unticked).` : `All ${list.length} possible duplicates reviewed.`, "success");
    return;
  }
  viewDup(list[k], { k, list });
}

function statusCell(r, i) {
  if (i === undefined) i = mappedData.indexOf(r);
  const warn = buRowWarnings(i);
  const w = warn.length ? `<div class="md-bu__rowwarn">${warn.map(x => "⚠ " + buEsc(x)).join("<br>")}</div>` : "";
  return buStatusMain(r, i) + w;
}
function buStatusMain(r, i) {
  if (r.status === "uploaded") return `<span class="bu-status md-bu__st--saved" title="Saved">✓ ${buEsc(r.newId)}</span>`;
  if (r.status === "failed")   return `<span class="bu-status md-bu__st--bad" title="${buEsc(r.error)}">❌ Not saved: ${buEsc(r.error)}</span>`;
  if (r.status === "updated")  return `<span class="bu-status md-bu__st--saved" title="The saved record was updated">✓ Updated ${buEsc(r.newId)}</span>`;
  if (!r.valid)                return `<span class="bu-status md-bu__st--fix" title="${buEsc(r.problem)}">⚠ ${buEsc(r.problem)}</span>`;
  const view = `<button type="button" class="md-btn md-btn--secondary md-btn--sm bu-btn" onclick="viewDup(${i})" title="Compare and decide again">👁 View</button>`;
  if (r.mergedInto !== undefined && mappedData[r.mergedInto]) {
    const k = mappedData[r.mergedInto], j = r.mergedInto, back = k.dup && !k.dup.id && mappedData[k.dup.same_as_row] === r ? j : i;
    return `<button type="button" class="md-btn md-btn--secondary md-btn--sm bu-btn" onclick="viewDup(${back})" title="Compare and decide again">👁 View</button><div class="bu-status md-bu__st--off">Same person as ${buEsc(buRowLabel(k))}: not uploaded (that row is kept)</div>`;
  }
  if (r.update && r.status !== "uploaded") return `${view}<div class="bu-status md-bu__st--warn">✏️ Will update ${buEsc(r.update.id)}: ${buEsc(r.update.changes.map(c => c.label).join(", "))}</div>`;
  if (r.dup && r.dupSeen === "skipboth") { const o = mappedData[r.dup.same_as_row]; return `${view}<div class="bu-status md-bu__st--off">Skipped: same person as ${buEsc(buRowLabel(o))}, both left out</div>`; }
  if (r.skipBoth !== undefined && mappedData[r.skipBoth]) return `<button type="button" class="md-btn md-btn--secondary md-btn--sm bu-btn" onclick="viewDup(${r.skipBoth})" title="Compare and decide again">👁 View</button><div class="bu-status md-bu__st--off">Skipped: same person as ${buEsc(buRowLabel(mappedData[r.skipBoth]))}, both left out</div>`;
  if (r.dup && r.dupSeen === "skip") return `${view}<div class="bu-status md-bu__st--off">Same person as ${r.dup.id ? buEsc(r.dup.id) : "row " + ((mappedData[r.dup.same_as_row] || {}).rowNo || "")}: skipped</div>`;
  if (r.dup) {
    if (r.allowDup) return `<span class="bu-status md-bu__st--warn" title="You confirmed this is a different person">✔ Different person — will be added</span>`;
    if (r.dup.id) return `<button type="button" class="md-btn md-btn--secondary md-btn--sm bu-btn" onclick="viewDup(${i})" title="Compare with the saved record and decide">👁 View</button>
      <div class="bu-status md-bu__st--warn md-bu__dupwhy" onclick="viewDup(${i})" title="Click to compare">⚠ Possible duplicate of ${buEsc(r.dup.id)}<br><span>${buEsc(r.dup.reason)}</span></div>`;
    const other = mappedData[r.dup.same_as_row];
    return `<button type="button" class="md-btn md-btn--secondary md-btn--sm bu-btn" onclick="viewDup(${i})" title="Compare the two rows and decide">👁 View</button>
      <div class="bu-status md-bu__st--warn md-bu__dupwhy" onclick="viewDup(${i})" title="${buEsc(r.dup.reason)}">⚠ Same person as ${other ? (buSheets.length > 1 ? buEsc(buRowLabel(other)) : `row ${other.rowNo} of this file`) : `row ${r.dup.same_as_row + 1} of this file`}</div>`;
  }
  const from = r.mergedFrom ? `<div class="md-bu__rowwarn md-bu__rownote">with values from row ${r.mergedFrom}</div>` : "";
  return (r.selected ? `<span class="bu-status md-bu__st--ok">Ready</span>` : `<span class="bu-status md-bu__st--off">Not ticked</span>`) + from;
}

/* ── P2d.7: counts, filters, the rows on show ── */
function buKind(r) {
  if (r.status === "uploaded") return "saved";
  if (r.status === "updated") return "updated";
  if (r.status === "failed") return "failed";
  if (!r.valid) return "fix";
  if (r.mergedInto !== undefined) return "merged";
  if (r.skipBoth !== undefined || r.dupSeen === "skipboth") return "skipped";
  if (r.update) return "update";
  if (r.dup && !r.allowDup) return r.dupSeen === "skip" ? "skipped" : "dup";
  return "ready";
}
function buStats() {
  const s = { all: mappedData.length, ready: 0, fix: 0, dup: 0, saved: 0, failed: 0, ticked: 0, update: 0, updated: 0, merged: 0, skipped: 0 };
  mappedData.forEach(r => { s[buKind(r)]++; if (r.selected && r.valid && r.status !== "uploaded" && r.status !== "updated") s.ticked++; });
  return s;
}
function buVisible() {
  let idx;
  if (buFilter.startsWith("tag:")) { const t = buFilter.slice(4); idx = mappedData.map((r, i) => i).filter(i => buTags[i] && buTags[i].has(t)); }
  else idx = mappedData.map((r, i) => i).filter(i => buFilter === "all" || buKind(mappedData[i]) === buFilter);
  if (buSheetFilter) idx = idx.filter(i => mappedData[i].sheet === buSheetFilter);           // P2d.13: one sheet
  if (buClassFilter) idx = idx.filter(i => buClassKey(mappedData[i]) === buClassFilter);     // P2d.13: one class-section
  const q = buSearchText.trim().toLowerCase();
  if (q) idx = idx.filter(i => { const r = mappedData[i];                  // P2d.12: find a name, row number or any value
    return String(r.rowNo) === q || buStr(r.sheet).toLowerCase().includes(q) || buStr(r.newId).toLowerCase().includes(q) || schoolFields.some(f => buStr(r[normalizeKey(f)]).toLowerCase().includes(q)); });
  return buSorted(idx);
}
// P2d.13: Sheet ▾ and Class ▾ next to the status buttons
const buClassKey = r => `${buStr(r.class)}|${buStr(r.section)}`;
function buSetSheetFilter(v) { buSheetFilter = v; renderTable(); }
function buSetClassFilter(v) { buClassFilter = v; renderTable(); }
function buDrawPickers() {
  const sh = document.getElementById("buSheetSel"), cl = document.getElementById("buClassSel");
  if (!sh || !cl) return;
  const live = mappedData.map((r, i) => i);
  const fixN = list => list.filter(i => buKind(mappedData[i]) === "fix").length;
  const sheets = [...new Set(mappedData.map(r => r.sheet).filter(Boolean))];
  sh.hidden = sheets.length < 2;
  if (sheets.length < 2) buSheetFilter = "";
  sh.innerHTML = `<option value="">All sheets</option>` + sheets.map(n => { const l = live.filter(i => mappedData[i].sheet === n);
    return `<option value="${buEsc(n)}" ${n === buSheetFilter ? "selected" : ""}>${buEsc(n)} · ${l.length} row${l.length === 1 ? "" : "s"}${fixN(l) ? ` · ${fixN(l)} to fix` : ""}</option>`; }).join("");
  const keys = [...new Set(mappedData.map(buClassKey))].sort((a, b) => buClassRank(a.split("|")[0]) - buClassRank(b.split("|")[0]) || a.localeCompare(b));
  cl.hidden = buType === "staff" || keys.length < 2 || !schoolFields.some(f => normalizeKey(f) === "class");
  if (!keys.includes(buClassFilter)) buClassFilter = "";
  cl.innerHTML = `<option value="">All classes</option>` + keys.map(k => { const [c, sct] = k.split("|"), l = live.filter(i => buClassKey(mappedData[i]) === k);
    return `<option value="${buEsc(k)}" ${k === buClassFilter ? "selected" : ""}>${c ? buEsc(c) + (sct ? "-" + buEsc(sct) : "") : "(no class)"} · ${l.length} row${l.length === 1 ? "" : "s"}${fixN(l) ? ` · ${fixN(l)} to fix` : ""}</option>`; }).join("");
}
let buSearchText = "", buSearchTimer = null;
function buSearchInput(v) { buSearchText = String(v || ""); clearTimeout(buSearchTimer); buSearchTimer = setTimeout(renderTable, 150); }
const BU_FILTERS = [["all", "All rows"], ["ready", "Ready"], ["fix", "Need fixing"], ["dup", "Possible duplicates"], ["update", "To update"], ["merged", "Same person, not uploaded"], ["skipped", "Skipped"], ["saved", "Saved"], ["updated", "Updated"], ["failed", "Not saved"]];
function buSetFilter(f) {
  buFilter = f;
  renderTable();
}
function buRenderCounts() {
  const s = buStats();
  const el = document.getElementById("buCounts");
  if (!el) return;
  const bits = [`<b>${s.all}</b> row${s.all === 1 ? "" : "s"}`];
  if (s.ready) bits.push(`<b>${s.ready}</b> ready`);
  if (s.fix) bits.push(`<b class="md-bu__nbad">${s.fix}</b> need fixing`);
  if (s.dup) bits.push(`<b class="md-bu__nwarn">${s.dup}</b> possible duplicate${s.dup === 1 ? "" : "s"}`);
  if (s.saved) bits.push(`<b class="md-bu__nok">${s.saved}</b> saved`);
  if (s.failed) bits.push(`<b class="md-bu__nbad">${s.failed}</b> not saved`);
  if (s.update) bits.push(`<b class="md-bu__nwarn">${s.update}</b> to update`);
  if (s.updated) bits.push(`<b class="md-bu__nok">${s.updated}</b> updated`);
  if (s.merged + s.skipped) bits.push(`<b>${s.merged + s.skipped}</b> same person, not uploaded`);
  bits.push(`<b>${s.ticked}</b> ticked to save`);
  buDrawPickers();
  el.innerHTML = bits.join(" · ") + (buFilter !== "all" || buSearchText.trim() || buSheetFilter || buClassFilter ? ` · <b>${buVisible().length}</b> on show` : "");
  // P2d.12: big, coloured status buttons - the number first, then what it is
  document.getElementById("buFilters").innerHTML = BU_FILTERS
    .filter(([k]) => k === "all" || s[k] || buFilter === k)
    .map(([k, label]) => `<button type="button" class="md-bu__filter md-bu__filter--${k}" data-filter="${k}" aria-pressed="${buFilter === k}" onclick="buSetFilter('${k}')"><span class="md-bu__fcount">${s[k]}</span> <span class="md-bu__flabel">${label}</span></button>`).join("")
    + (buFilter.startsWith("tag:") ? `<button type="button" class="md-bu__filter md-bu__filter--tag" data-filter="${buEsc(buFilter)}" aria-pressed="true" onclick="buSetFilter('all')" title="Show all rows">Showing: ${buEsc(buTagLabel(buFilter.slice(4)))} <span>${buTagCount(buFilter.slice(4))}</span> ✕</button>` : "");
  const btn = document.getElementById("submitBtn");
  if (btn && !buBusy) btn.innerText = s.ticked ? `Submit ${s.ticked} ticked` : "Submit Selected";
}

/* ── P2d.7: "Changes" - every value the page itself changes, listed ── */
function buTitleCase(v) {
  return String(v).trim().replace(/\s+/g, " ").toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
}
function buChangeRows(kind) {
  const out = [];
  mappedData.forEach((r, i) => {
    if (kind === "dob" && r._dobFix && String(r.dob) === r._dobFix.to) out.push({ i, field: "DOB", from: r._dobFix.from, to: r._dobFix.to });
    if (kind === "category" && r._catSet && String(r.category) === "Staff") out.push({ i, field: "Category", from: "(empty)", to: "Staff" });
    if (kind === "case") schoolFields.forEach(f => {
      const k = normalizeKey(f);
      if ((k.includes("name") || k.includes("address")) && buMap(r)[k] !== undefined) {
        const v = String(r[k] === undefined || r[k] === null ? "" : r[k]);
        if (v.trim() && buTitleCase(v) !== v.trim()) out.push({ i, field: f, from: v.trim(), to: buTitleCase(v) });
      }
    });
  });
  return out;
}
function buRenderChanges() {
  const box = document.getElementById("buChanges");
  if (!box) return;
  const dob = buChangeRows("dob").length, cat = buChangeRows("category").length, cs = buChangeRows("case");
  const lines = [];
  if (dob) lines.push(`<div class="md-bu__chline"><span>DOB written as day/month/year in <b>${dob}</b> row${dob === 1 ? "" : "s"} (the date is the same).</span> <button type="button" class="md-link" onclick="buShowChange('dob')">View</button></div>`);
  if (cat) lines.push(`<div class="md-bu__chline"><span>Category was empty in <b>${cat}</b> row${cat === 1 ? "" : "s"}: set to <b>Staff</b>. Change it in the table if needed.</span> <button type="button" class="md-link" onclick="buShowChange('category')">View</button></div>`);
  if (cs.length) { const rows = new Set(cs.map(x => x.i)).size;
    lines.push(`<div class="md-bu__chline"><span>Names and addresses are saved with capital first letters (<code>${buEsc(cs[0].from.slice(0, 24))}</code> → <code>${buEsc(cs[0].to.slice(0, 24))}</code>), the same as Add records: <b>${rows}</b> row${rows === 1 ? "" : "s"}.</span> <button type="button" class="md-link" onclick="buShowChange('case')">View</button></div>`); }
  document.getElementById("buChangeLines").innerHTML = lines.join("");
  box.hidden = !lines.length;
}
function buShowChange(kind) {
  const list = buChangeRows(kind);
  const title = { dob: "DOB written as day/month/year", category: "Category set to Staff", case: "Saved with capital first letters" }[kind];
  document.getElementById("changeViewTitle").textContent = `${title} (${list.length})`;
  document.getElementById("changeViewBody").innerHTML = `<div class="md-bu__dscroll"><table class="pr-table"><thead><tr><th>Row</th><th>Name</th><th>Field</th><th>In your file</th><th>Saved as</th></tr></thead><tbody>` +
    list.map(x => `<tr><td>${buRowNo(x.i)}</td><td>${buEsc(mappedData[x.i].name || "")}</td><td>${buEsc(x.field)}</td><td><code>${buEsc(x.from)}</code></td><td><code>${buEsc(x.to)}</code></td></tr>`).join("") + `</tbody></table></div>`;
  document.getElementById("changeView").style.display = "block";
  document.getElementById("changeViewOverlay").style.display = "block";
}
function buCloseChangeView() {
  document.getElementById("changeView").style.display = "none";
  document.getElementById("changeViewOverlay").style.display = "none";
}

/* ── THE TABLE ── */
function rowHtml(i) {
  const r = mappedData[i];
  const locked = r.status === "uploaded";
  const cells = schoolFields.map(f => {
    const key = normalizeKey(f);
    const fixedFrom = r.fixed && r.fixed[key] !== undefined ? r.fixed[key] : null;   // R1: tidied by "Review and fix"
    if (buMap(r)[key] === undefined && !(r.extra && r.extra[key])) {
      if (buType === "staff" && key === "category") return locked ? `<td>${buEsc(r.category)}</td>` : `<td>${categoryCellHtml(i, r)}</td>`;
      return `<td class="md-bu__ign">Ignored</td>`;
    }
    if (!locked && buType === "staff" && key === "category") return `<td>${categoryCellHtml(i, r)}</td>`;
    if (!locked && buType === "staff" && key === "designation") return `<td>${designationCellHtml(i, r)}</td>`;
    const fixedAttr = fixedFrom !== null ? ` class="bu-fixed" title="Fixed from: ${buEsc(fixedFrom === "" ? "(empty)" : fixedFrom)}"` : "";
    // P2d.8: Class and Section are lists, as on Add records (a value from the file that is not in the list is kept)
    if (!locked && buType !== "staff" && (key === "class" || key === "section")) return `<td${fixedAttr}>${buListCellHtml(i, r, key)}</td>`;
    // P2d.8: DOB and phone cells follow the Add records typing rules
    const rule = key === "dob" ? "dob" : (typeof mdIsPhoneKey === "function" && mdIsPhoneKey(key)) ? "phone" : "";
    // P2d.12: a wrong value is marked in its own cell (red), as on Add records and Records
    const why = locked ? "" : buCellProblem(r, key, f);
    const attr = why ? ` class="md-bu__bad${fixedFrom !== null ? " bu-fixed" : ""}" title="${buEsc(why)}"` : (fixedAttr || ` title="Click to correct"`);
    return locked ? `<td>${buEsc(r[key])}</td>`
                  : `<td contenteditable="true"${attr}${rule ? ` data-rule="${rule}" inputmode="numeric" onblur="buCellDone(${i}, '${key}', this)"` : ""} oninput="editCell(${i}, '${key}', this.innerText, this)">${buEsc(r[key])}</td>`;
  }).join("");
  return `<tr data-i="${i}" style="background:${getRowColor(r)}">
      <td class="md-bu__ck"><input type="checkbox" ${r.selected === true && !locked ? "checked" : ""} ${locked || !r.valid ? "disabled" : ""} onchange="toggleRow(${i}, this.checked)" aria-label="Tick row ${r.rowNo}"><span class="md-bu__rowno" title="Row ${r.rowNo} of your file">${r.rowNo}</span>${locked ? "" : `<button type="button" class="md-bu__edit" onclick="buOpenRowEdit(${i})" title="See and edit every detail of row ${r.rowNo}" aria-label="Edit row ${r.rowNo}">✎</button>`}</td>
      <td class="md-bu__stcell" style="white-space:normal; max-width:none; min-width:200px; overflow:visible; text-align:left;">${statusCell(r, i)}</td>${buSheets.length > 1 ? `<td class="md-bu__sheetcell">${buEsc(r.sheet)}</td>` : ""}${cells}</tr>`;
}
// what is wrong with one cell ("" = fine): date of birth, phone, required and empty, Excel error
function buCellProblem(r, key, label) {
  const v = buStr(r[key]);
  if (BU_XLERR.test(v)) return v === "#FORMULA" ? "A formula Excel saved without its value" : "Excel error " + v;
  if (key === "dob" && v && typeof mdDobProblem === "function") return mdDobProblem(v, buType === "staff" ? "staff" : "student");
  if (v && typeof mdIsPhoneKey === "function" && mdIsPhoneKey(key)) return mdPhoneProblem(v, String(label || "Phone").trim());
  if (key === "name" && !v) return "Invalid student: no name";
  return "";
}
function buListCellHtml(i, r, key) {
  const list = buList(key === "class" ? "classes" : "sections"), v = buStr(r[key]);
  return `<select class="md-bu__cellsel" onchange="setCell(${i}, '${key}', this.value)" title="${key === "class" ? "Class" : "Section (may stay empty)"}"${key === "class" && !v ? ' style="border:2px solid #dc2626;"' : ""}>
      ${key === "class" ? (v ? "" : `<option value="" selected>Choose…</option>`) : `<option value="" ${v ? "" : "selected"}>—</option>`}
      ${list.map(x => `<option value="${buEsc(x)}" ${x === v ? "selected" : ""}>${buEsc(x)}</option>`).join("")}
      ${v && !list.includes(v) ? `<option value="${buEsc(v)}" selected>${buEsc(v)} (from file)</option>` : ""}
    </select>`;
}
// typing rules (Add records): DOB = digits and "/" (a "-", "." or space becomes "/"), 8 digits or 10 characters;
// phone = digits only, 10 at most. Only on a cell that already holds such a value (or is empty): a messy value
// from the file is never cut down while you type - "Review and fix" deals with it.
function buCellClean(rule, v) {
  if (rule === "dob") { let c = v.replace(/[-. ]/g, "/").replace(/[^\d/]/g, ""); return c.includes("/") ? c.slice(0, 10) : c.slice(0, 8); }
  if (rule === "phone") return v.replace(/\D/g, "").slice(0, 10);
  return v;
}
function buCaretEnd(el) {
  try { const rg = document.createRange(); rg.selectNodeContents(el); rg.collapse(false); const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(rg); } catch (err) { /* no selection support */ }
}
// leaving a DOB cell: 12072001 / 12-7-2001 -> 12/07/2001 (as on Add records)
function buCellDone(i, key, el) {
  if (key !== "dob" || typeof mdNormalizeDob !== "function") return;
  const v = el.innerText.trim(), tidy = mdNormalizeDob(v);
  if (tidy !== v) { el.innerText = tidy; editCell(i, key, tidy, el); }
}

function renderTable() {
  const sortTh = (key, label, cls) => { const on = buSort.key === key;
    return `<th class="md-bu__sortable${cls ? " " + cls : ""}" aria-sort="${on ? (buSort.dir > 0 ? "ascending" : "descending") : "none"}"><button type="button" class="md-bu__sortbtn" onclick="buSortBy('${key}')" title="Sort by ${buEsc(label)}">${buEsc(label)}<span class="md-bu__sortmark">${on ? (buSort.dir > 0 ? " ▲" : " ▼") : ""}</span></button></th>`; };
  document.getElementById("tableHead").innerHTML = `<tr>
      <th class="md-bu__ck"><input type="checkbox" onclick="selectAll(this)" title="Tick / untick every valid row on show (possible duplicates stay unticked until you decide)" aria-label="Tick all"><button type="button" class="md-bu__sortbtn md-bu__rowno" onclick="buSortBy('row')" title="Sort by row of your file">Row<span class="md-bu__sortmark">${buSort.key === "row" ? (buSort.dir > 0 ? " ▲" : " ▼") : ""}</span></button></th>
      ${sortTh("status", buType === "staff" ? "Staff ID / result" : "Student ID / result")}
      ${buSheets.length > 1 ? sortTh("sheet", "Sheet") : ""}
      ${schoolFields.map(f => { const k = normalizeKey(f); return sortTh(k === "class" ? "class" : k, f); }).join("")}
    </tr>`;
  buComputeTags();
  const idx = buVisible();
  const gen = ++buRenderGen;
  const body = document.getElementById("tableBody");
  const empty = document.getElementById("buEmpty");
  if (empty) empty.hidden = idx.length > 0 || !mappedData.length;
  if (idx.length <= BU_SYNC) { body.innerHTML = idx.map(rowHtml).join(""); buAfterChange(true); return; }
  // G7: a big file - every row is drawn, in steps, with a progress bar (the page stays usable)
  body.innerHTML = "";
  let k = 0;
  const step = () => {
    if (gen !== buRenderGen) return;                                       // a newer drawing started
    const end = Math.min(idx.length, k + BU_CHUNK);
    body.insertAdjacentHTML("beforeend", idx.slice(k, end).map(rowHtml).join(""));
    k = end;
    if (!buBusy) buProgress(k < idx.length, k / idx.length, `Showing rows: ${k} of ${idx.length}…`);
    if (k < idx.length) setTimeout(step, 0); else buAfterChange();
  };
  buAfterChange(true);
  step();
}
function buAfterChange(tagsReady) {
  if (!tagsReady) buComputeTags();
  buCtx.fresh = true;                                                      // the lines below re-use the reviews just made
  try {
    updatePhoneFixBar();                                                   // R1
    buUpdateClassBar();
    buRenderCounts();
    buRenderChanges();
    buRenderIssues();
  } finally { buCtx.fresh = false; }
}
// one row's tick, colour and status, without redrawing its cells
function buRowRefresh(i) {
  const tr = document.querySelector(`#tableBody tr[data-i="${i}"]`), r = mappedData[i];
  if (!tr || !r) return;
  tr.style.background = getRowColor(r);
  tr.children[1].innerHTML = statusCell(r, i);
  const cb = tr.querySelector("input[type=checkbox]");
  if (cb) { cb.disabled = r.status === "uploaded" || !r.valid; cb.checked = r.selected === true && r.status !== "uploaded"; }
}
// one row redrawn (its cells too)
function buRowRedraw(i) {
  const tr = document.querySelector(`#tableBody tr[data-i="${i}"]`);
  if (tr) tr.outerHTML = rowHtml(i);
}

function editCell(i, field, value, el) {
  const r = mappedData[i];
  (r.typed = r.typed || {})[field] = true;                                  // typed by a person (P2d.10)
  const rule = el && el.getAttribute ? el.getAttribute("data-rule") : "";
  if (rule) {
    const before = String(r[field] === undefined || r[field] === null ? "" : r[field]);
    const plain = rule === "phone" ? /^\d{0,10}$/.test(before) : /^[\d/]{0,10}$/.test(before);
    const clean = plain ? buCellClean(rule, value) : value;
    if (clean !== value) { el.innerText = clean; buCaretEnd(el); value = clean; }
  }
  r[field] = value; r.edited = true;
  if (r.how && r.how[field]) r.how[field] = { what: "typed", from: r.how[field].from, checked: true };   // P2d.13
  if (r.keep && r.keep[field]) delete r.keep[field];
  if (r.fixed && r.fixed[field] !== undefined) { delete r.fixed[field]; el.classList.remove("bu-fixed"); }   // R1
  { const why = buCellProblem(r, field, schoolFields.find(f => normalizeKey(f) === field)); el.classList.toggle("md-bu__bad", !!why); el.title = why || "Click to correct"; }   // P2d.12
  r.problem = rowProblem(r); r.valid = !r.problem;
  if (r.status === "failed") { r.status = "pending"; r.error = ""; }
  const row = el.parentElement;
  row.style.background = getRowColor(r);
  row.style.outline = "2px solid #007bff";
  const cb = row.querySelector("input[type=checkbox]");
  if (cb) { cb.disabled = !r.valid; if (r.valid && !r.dup && !r.selected) { r.selected = true; cb.checked = true; } }
  buAfterChange();
  row.children[1].innerHTML = statusCell(r, i);
  scheduleDupCheck();
}

function toggleRow(i, checked) {
  const r = mappedData[i];
  r.selected = checked;
  if (r.dup && !r.update) r.allowDup = checked;   // ticking a ⚠ row = "different person, add anyway"
  if (checked && (r.skipBoth !== undefined || r.dupSeen === "skipboth")) {   // ticked again: "skip both" is undone for the pair
    const j = r.skipBoth !== undefined ? r.skipBoth : mappedData.indexOf(mappedData[r.dup.same_as_row]);
    const a = r.skipBoth !== undefined ? mappedData[r.skipBoth] : r, b = r.skipBoth !== undefined ? r : mappedData[r.dup.same_as_row];
    a.dupSeen = a.allowDup ? "allow" : undefined; if (b) b.skipBoth = undefined; if (j >= 0) buRowRedraw(j);
  }
  if (checked && r.mergedInto !== undefined) { const j = r.mergedInto; buUnmerge(mappedData[j]); buUnmerge(r); r.allowDup = true; r.dupSeen = "allow"; buRowRedraw(j); }   // ticked again: both kept
  buRowRefresh(i);
  buAfterChange();
}

/* ── Category / Designation dropdowns (staff) ── */
function categoryCellHtml(i, r) {
  const v = String(r.category || "").trim().toLowerCase();
  const ok = v === "staff" || v === "management";
  return `<select onchange="setCell(${i}, 'category', this.value)" title="Staff or Management"
            style="padding:4px; border-radius:6px; ${ok ? "" : "border:2px solid #dc2626;"}">
      ${ok ? "" : (v ? `<option value="${buEsc(r.category)}" selected>${buEsc(r.category)} — not valid</option>`
                     : `<option value="" selected>Choose…</option>`)}
      <option value="Staff" ${v === "staff" ? "selected" : ""}>Staff</option>
      <option value="Management" ${v === "management" ? "selected" : ""}>Management</option>
    </select>`;
}

function designationCellHtml(i, r) {
  // Your config list. A designation from the file that is not in the list is kept (marked "from file")
  // and saved as written; it can be changed later in Manage Records.
  const list = (typeof CONFIG !== "undefined" && CONFIG.designations) ? CONFIG.designations : [];
  const v = String(r.designation || "").trim();
  const known = list.find(d => d.toLowerCase() === v.toLowerCase());
  return `<select onchange="setCell(${i}, 'designation', this.value)" title="Designation printed on the card" style="padding:4px; border-radius:6px; ${v ? "" : "border:2px solid #dc2626;"}">
      ${v ? "" : `<option value="" selected>Choose…</option>`}
      ${list.map(d => `<option value="${buEsc(d)}" ${known === d ? "selected" : ""}>${buEsc(d)}</option>`).join("")}
      ${v && !known ? `<option value="${buEsc(v)}" selected>${buEsc(v)} (from file)</option>` : ""}
    </select>`;
}

// keepFocus: update the row without redrawing its cells
function setCell(i, key, value, keepFocus) {
  const r = mappedData[i];
  r[key] = value; r.edited = true;
  (r.typed = r.typed || {})[key] = true;
  if (r.fixed && r.fixed[key] !== undefined) delete r.fixed[key];          // chosen by a person now
  if (key === "category") r._catSet = false;                              // chosen by a person: no longer a page change
  r.problem = rowProblem(r); r.valid = !r.problem;
  if (r.status === "failed") { r.status = "pending"; r.error = ""; }
  if (r.valid && !r.dup && !r.selected) r.selected = true;
  if (keepFocus) buRowRefresh(i); else buRowRedraw(i);
  buAfterChange();
  scheduleDupCheck();
}

function applyCategoryToTicked() {
  const v = document.getElementById("bulkCategory").value;
  let n = 0;
  mappedData.forEach(r => { if (r.selected && r.status !== "uploaded") { r.category = v; r._catSet = false; r.edited = true; r.problem = rowProblem(r); r.valid = !r.problem; n++; } });
  renderTable(); scheduleDupCheck();
  showToast(n ? `Category set to ${v} for ${n} row(s)` : "Tick the rows first", n ? "success" : "error");
}
// the rows on show; a possible duplicate is never ticked by "all" - it waits for your decision
function selectAll(el) {
  buVisible().forEach(i => {
    const r = mappedData[i];
    if (!r.valid || r.status === "uploaded") return;
    if (el.checked && ((r.dup && !r.allowDup && !r.update) || r.mergedInto !== undefined || r.sample || r.skipBoth !== undefined || r.dupSeen === "skipboth")) return;
    r.selected = el.checked;
    if (!el.checked && r.dup) r.allowDup = false;
    buRowRefresh(i);
  });
  buAfterChange();
}

function getRowColor(r) {
  if (r.status === "uploaded") return "#ccffcc";
  if (r.status === "failed")   return "#fee2e2";
  if (!r.valid)                return "#ffcccc";
  if (r.edited)                return "#e6f0ff";
  if (!r.selected)             return "#fff3cd";
  return "";
}

function validateMapping() {
  // staff: Category may be left out of the file - everyone is then saved as Staff
  const required = buRequiredKeys();
  const groups = buGroups.length ? buGroups : [{ map: columnMap, sheets: [0] }];
  for (let gi = 0; gi < groups.length; gi++) {
    for (const r of required) {
      if (groups[gi].map[r] !== undefined) continue;
      if (mappedData.some(x => x._g === gi && x.extra && x.extra[r])) continue;   // filled by a reviewed fix (class from the sheet name)
      if (r === "class" && groups[gi].sheets && groups[gi].sheets.length && groups[gi].sheets.every(s => buSheetClass(s))) continue;   // the sheet names give it (rows stay "Class is empty" until fixed)
      if (gi > 0) continue;                                                       // those rows are marked "… is empty" and can't be ticked
      alert(`Please match a column for "${schoolFields.find(f => normalizeKey(f) === r) || r}"`); return false;
    }
  }
  const todo = buMappingProblems();
  if (todo.length) {
    alert(`Check the column matching of ${todo.map(x => `"${buGroupName(x.g)}"`).join(", ")} in step 2 first (✓ Looks right). Those sheets have different headings.`);
    const b = document.getElementById("mappingBox"); if (b && b.scrollIntoView) b.scrollIntoView({ block: "start" });
    return false;
  }
  return true;
}

/* ── P2d.7: progress bar (drawing a big file, saving) ── */
function buProgress(on, frac, text) {
  const box = document.getElementById("buProgress");
  if (!box) return;
  box.hidden = !on;
  if (!on) return;
  document.getElementById("buProgressBar").style.width = Math.round(Math.max(0, Math.min(1, frac || 0)) * 100) + "%";
  document.getElementById("buProgressText").textContent = text || "";
}

/* ── SUBMIT: 200 rows at a time; the server answers row by row; each part's receipt prevents saving twice ── */
// parts that got no answer first (same rows, same receipt), then the rest in 200s
function buMakeParts(rowsIdx) {
  const left = new Set(rowsIdx), parts = [];
  Object.keys(pendingParts).forEach(key => {
    const p = key.split(",").map(Number);
    if (p.length && p.every(i => left.has(i))) { parts.push(p); p.forEach(i => left.delete(i)); }
    else delete pendingParts[key];
  });
  const rest = rowsIdx.filter(i => left.has(i));
  for (let k = 0; k < rest.length; k += BU_PART) parts.push(rest.slice(k, k + BU_PART));
  return parts;
}

async function submitData() {
  if (buBusy) return;
  if (!mappedData.length) { alert("Load a file first"); return; }
  if (!validateMapping()) return;
  const rowsIdx = mappedData.map((r, i) => i).filter(i => mappedData[i].valid && mappedData[i].selected === true && mappedData[i].status !== "uploaded" && mappedData[i].status !== "updated" && !mappedData[i].update && mappedData[i].mergedInto === undefined);
  const updIdx = mappedData.map((r, i) => i).filter(i => mappedData[i].update && mappedData[i].selected === true && mappedData[i].status !== "updated" && mappedData[i].status !== "uploaded");   // P2d.9: saved records to update
  if (!rowsIdx.length && !updIdx.length) { alert("No valid rows selected (rows already saved are skipped)"); return; }

  const parts = buMakeParts(rowsIdx), total = rowsIdx.length + updIdx.length;
  const btn = document.getElementById("submitBtn");
  buBusy = true; btn.disabled = true;
  let ok = 0, bad = 0, done = 0, already = false, stop = null;
  buProgress(true, 0, `Saving 0 of ${total}…`);
  for (const part of parts) {
    btn.innerText = `⏳ Saving ${done} of ${total}…`;
    const key = part.join(",");
    if (!pendingParts[key]) pendingParts[key] = makeBatchRef();
    pendingBatch = { ref: pendingParts[key], rows: key };
    const payload = part.map(i => {
      const obj = buildPayloadRow(i);
      if (mappedData[i].allowDup) obj._allow_duplicate = "1";    // confirmed: a different person
      return obj;
    });
    let res = null;
    try {
      res = await postToApi({ action: buType === "staff" ? "bulkUploadStaff" : "bulkUploadStudents", school: school,
                              data: payload, batch_ref: pendingBatch.ref, added_by: sessionStorage.getItem("username") || "unknown" });
    } catch (err) { res = null; }
    if (!res || res.error || !Array.isArray(res.results)) { stop = { error: res && res.error ? res.error : "", rows: total - done }; break; }
    res.results.forEach((r, j) => {
      const row = mappedData[part[j]];
      if (!row || !r) return;
      if (r.id) { row.status = "uploaded"; row.newId = String(r.id); row.error = ""; row.selected = false; ok++; }
      else {
        // "row 3 of this upload" -> the row of your file
        row.status = "failed"; bad++;
        row.error = String(r.error || "not saved").replace(/row (\d+) of this upload/, (m, n) => { const t = mappedData[part[Number(n) - 1]]; return t ? "row " + t.rowNo + " of your file" : m; });
      }
    });
    if (res.already_saved) already = true;
    delete pendingParts[key];
    done += part.length;
    part.forEach(buRowRefresh);
    buProgress(true, done / total, `Saving ${done} of ${total}…`);
  }
  // P2d.9: the saved records chosen for an update - only the values that change; safe to repeat
  let upd = 0, updBad = 0;
  if (!stop) for (const i of updIdx) {
    const r = mappedData[i], u = r.update;
    btn.innerText = `⏳ Saving ${done} of ${total}…`;
    let res = null;
    const by = sessionStorage.getItem("username") || "unknown";
    try {
      res = buType === "staff" ? await updateStaff(Object.assign({ school: school, staff_id: u.id, updated_by: by }, u.values))
                               : await apiGet(Object.assign({ action: "updateStudent", school: school, student_id: u.id, updated_by: by }, u.values));
    } catch (err) { res = null; }
    if (res && !res.error) { r.status = "updated"; r.newId = String(u.id); r.error = ""; r.selected = false; upd++; }
    else { r.status = "failed"; r.error = "Not updated: " + ((res && res.error) || "no answer from the server"); updBad++; }
    done++;
    buRowRefresh(i);
    buProgress(true, done / total, `Saving ${done} of ${total}…`);
  }
  buBusy = false; btn.disabled = false;
  buProgress(false);
  if (!stop) pendingBatch = null;

  const box = document.getElementById("buResult");
  if (stop && !ok && !bad && !upd) {
    box.className = "bu-result bad";
    box.innerHTML = stop.error
      ? `❌ Not uploaded: ${buEsc(stop.error)}`
      : `❌ No answer from the server. Nothing is marked as uploaded yet. Press <b>Submit</b> again — rows that were already saved are never saved twice.`;
    box.style.display = "block";
    showToast(stop.error ? "Not uploaded: " + stop.error : "No answer from the server — press Submit again", "error");
    renderTable();
    return;
  }
  box.className = "bu-result " + (bad || stop || updBad ? "bad" : "ok");
  box.innerHTML = `✓ Uploaded: <b>${ok}</b>` + (upd ? ` · ✏️ Updated: <b>${upd}</b>` : "") + (updBad ? ` · ❌ Not updated: <b>${updBad}</b>` : "") + (bad ? ` · ❌ Not uploaded: <b>${bad}</b> — see the red rows, correct them and press Submit again.` : "")
    + (stop ? `<br>❌ ${stop.error ? "Stopped: " + buEsc(stop.error) : "No answer from the server"} for the other <b>${stop.rows}</b> ticked row${stop.rows === 1 ? "" : "s"}. Press <b>Submit</b> again — rows that were already saved are never saved twice.` : "")
    + (already ? `<br><small>These rows had already been saved — nothing was added twice.</small>` : "");
  box.style.display = "block";
  showToast(`Uploaded: ${ok}` + (bad ? ` · Not uploaded: ${bad}` : "") + (stop ? " · some rows not sent" : ""), bad || stop ? "error" : "success");
  renderTable();
  buShowNext();
}

// G8: what to do next
function buShowNext() {
  const el = document.getElementById("buNext");
  const saved = mappedData.filter(r => r.status === "uploaded").length, updated = mappedData.filter(r => r.status === "updated").length;
  if (!el || (!saved && !updated)) return;
  const can = p => (typeof isAdmin === "function" && isAdmin()) || (typeof hasPermission === "function" && p.some(hasPermission));
  const links = [];
  if (can(["manage"])) links.push(`<a class="md-btn md-btn--secondary md-btn--sm" href="manage_student.html">Open in Records</a>`);
  if (can(["manage", "photos"])) links.push(`<a class="md-btn md-btn--secondary md-btn--sm" href="manage_photos.html">📷 Take photos</a>`);
  el.innerHTML = `<span><b>${saved}</b> ${buType === "staff" ? "staff" : "student" + (saved === 1 ? "" : "s")} added from this file${updated ? `, <b>${updated}</b> saved record${updated === 1 ? "" : "s"} updated` : ""}.</span>${links.join("")}`;
  el.hidden = false;
}

function buildPayloadRow(i) {
  const r = mappedData[i], obj = {};
  schoolFields.forEach(f => {
    const k = normalizeKey(f);
    // a field the file has no column for is not sent - unless a reviewed fix filled it ("3-A" -> Section A)
    if (buMap(r)[k] === undefined && !(buType === "staff" && k === "category") && !(r.extra && r.extra[k])) return;
    let v = r[k] === undefined || r[k] === null ? "" : String(r[k]);
    if (k.includes("phone") || k.includes("mobile") || k.includes("contact")) v = v.replace(/\n/g, "").trim();
    if (k.includes("address")) v = v.replace(/\n/g, " ").trim();
    obj[k] = v.trim();
  });
  return obj;
}

function makeBatchRef() {
  return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
}

/* ── P2d.7: leaving with rows not saved ── */
function buUnsavedCount() {
  return mappedData.filter(r => r.status !== "uploaded" && r.status !== "updated" && ((r.selected && r.valid) || r.status === "failed")).length;
}
window.addEventListener("beforeunload", function (e) {
  if (!buLeaving && buUnsavedCount()) { e.preventDefault(); e.returnValue = ""; return ""; }
});
function buChangeSchool() {
  const left = buUnsavedCount();
  if (left && !confirm(`${left} row${left === 1 ? " is" : "s are"} not saved yet. Change school anyway? They disappear from this screen.`)) return;
  buLeaving = true;
  location.href = "dashboard.html?pick=bulk";
}
document.addEventListener("click", e => { const p = document.getElementById("buSheetPanel"); if (p && !p.hidden && !e.target.closest(".md-bu__sheetdd")) buToggleSheetList(false); });
// Students / Staff tabs: ask first when rows are not saved (the tab switch clears the table)
document.addEventListener("click", function (e) {
  const b = e.target && e.target.closest ? e.target.closest("#recordTabs button[data-type]") : null;
  if (!b || b.classList.contains("on")) return;
  const left = buUnsavedCount();
  if (left && !confirm(`${left} row${left === 1 ? " is" : "s are"} not saved yet. Switch anyway? They disappear from this screen.`)) { e.stopPropagation(); e.preventDefault(); }
}, true);
document.addEventListener("keydown", function (e) {
  if (e.key !== "Escape") return;
  if (document.getElementById("rowEdit") && document.getElementById("rowEdit").style.display === "block") buCloseRowEdit();
  else if (document.getElementById("changeView") && document.getElementById("changeView").style.display === "block") buCloseChangeView();
  else if (document.getElementById("rtCompare") && document.getElementById("rtCompare").style.display === "flex") buCloseDup();
  else if (document.getElementById("dupTable") && document.getElementById("dupTable").style.display === "block") buCloseDupTable();
  else if (document.getElementById("fixReview") && document.getElementById("fixReview").style.display === "block") buCloseFixReview();
  else if (document.getElementById("classReview") && document.getElementById("classReview").style.display === "block") buCloseClassReview();
  else if (document.getElementById("phoneReview") && document.getElementById("phoneReview").style.display === "block") closePhoneReview();
});
// the file dropped on the page
document.addEventListener("DOMContentLoaded", function () {
  const drop = document.getElementById("buDrop");
  if (!drop) return;
  ["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("is-over"); }));
  ["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, () => drop.classList.remove("is-over")));
  drop.addEventListener("drop", e => {
    e.preventDefault();
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f) return;
    if (!/\.(xlsx|xls|csv)$/i.test(f.name)) { showToast("Drop an Excel file (.xlsx, .xls or .csv)", "error"); return; }
    const input = document.getElementById("fileInput");
    try { input.files = e.dataTransfer.files; } catch (err) { /* older browsers: kept below */ }
    buDroppedFile = input.files && input.files[0] === f ? null : f;
    document.getElementById("loadBtn").style.display = "inline-flex";
    buSetFileLabel(f.name);
    if (typeof XLSX !== "undefined") buReadWorkbook(f);
  });
});

/* ── SAMPLE + DOWNLOAD ── */
function downloadSample() {
  if (!schoolFields.length) { alert("School fields not loaded"); return; }
  const today = new Date().toISOString().split("T")[0];
  // Realistic examples (never "Sample": placeholder words in ID columns look like the same person to the
  // duplicate check). Columns without an obvious example stay empty.
  const staff = buType === "staff";
  const example = schoolFields.map(f => {
    const key = normalizeKey(f);
    if (key === "category") return "Staff";
    if (key === "designation") return "Teacher";
    if (key === "name") return staff ? "Ramesh Kumar" : "Aarav Sharma";
    if (key.includes("father") || key.includes("husband")) return staff ? "Suresh Kumar" : "Rajesh Sharma";
    if (key.includes("mother")) return "Sunita Sharma";
    if (key === "class") return "5";
    if (key === "section") return "A";
    if (key.includes("phone") || key.includes("mobile") || key.includes("contact")) return "9876543210";
    if (key === "dob" || key.includes("birth")) return staff ? "12/03/1985" : "15/08/2014";
    if (key.includes("address")) return "12, Main Road, City";
    if (key.includes("blood")) return "B+";
    if (key.includes("employee") || key === "emp_id") return "EMP001";
    if (key.includes("roll")) return "1";
    if (key.includes("admission")) return "ADM001";
    return "";
  });
  const ws = XLSX.utils.aoa_to_sheet([schoolFields, example]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Sample");
  XLSX.writeFile(wb, `${school}_${buType}_${today}_sample.xlsx`);
}

function downloadExcel() {
  if (!mappedData.length) { alert("No data to download"); return; }
  const today = new Date().toISOString().split("T")[0];
  const head = [buType === "staff" ? "Staff ID" : "Student ID", "Result"].concat(schoolFields, ["Row in your file"]);
  const rows = mappedData.map(r => [r.newId || "",
    r.status === "uploaded" ? "Uploaded" : r.status === "updated" ? "Updated the saved record" : r.status === "failed" ? "Not uploaded: " + r.error : (!r.valid ? r.problem
      : r.mergedInto !== undefined ? `Same person as row ${(mappedData[r.mergedInto] || {}).rowNo}: not uploaded` : r.update ? `Will update ${r.update.id} (not submitted yet)`
      : r.dup && r.dupSeen === "skip" ? "Same person: skipped" : r.dupSeen === "skipboth" || r.skipBoth !== undefined ? "Same person twice: both skipped" : (r.dup && !r.allowDup ? "Possible duplicate: not ticked" : (r.selected ? "Not submitted yet" : "Not selected")))]
    .concat(schoolFields.map(f => r[normalizeKey(f)] || ""), [r.rowNo || ""]));
  const ws = XLSX.utils.aoa_to_sheet([head].concat(rows));
  ws["!cols"] = head.map(() => ({ wch: 18 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, buType === "staff" ? "Staff" : "Students");
  XLSX.writeFile(wb, `${school}_${buType}_${today}_bulk_upload.xlsx`);
}

// Q9: only the rows that need fixing - to send back to the school
function buDownloadToFix() {
  const list = mappedData.map((r, i) => i).filter(i => { const k = buKind(mappedData[i]); return k === "fix" || k === "failed" || k === "dup"; });
  if (!list.length) { showToast("No rows need fixing", "success"); return; }
  const today = new Date().toISOString().split("T")[0];
  const head = ["Row in your file", "What to fix"].concat(schoolFields);
  const rows = list.map(i => { const r = mappedData[i];
    const why = r.status === "failed" ? "Not saved: " + r.error : !r.valid ? r.problem : r.dup && r.dup.id ? `Possible duplicate of ${r.dup.id} (${r.dup.reason})` : r.dup ? `Same person as row ${(mappedData[r.dup.same_as_row] || {}).rowNo} of this file` : "";
    return [r.rowNo, why].concat(schoolFields.map(f => r[normalizeKey(f)] === undefined || r[normalizeKey(f)] === null ? "" : r[normalizeKey(f)])); });
  const ws = XLSX.utils.aoa_to_sheet([head].concat(rows));
  ws["!cols"] = head.map((h, k) => ({ wch: k === 1 ? 44 : 18 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "To fix");
  XLSX.writeFile(wb, `${school}_${buType}_${today}_rows_to_fix.xlsx`);
}

// Any DOB from the file -> dd/mm/yyyy. S1: a value that cannot be read is kept exactly as written
// (never blank), so the row is marked "fix it" instead of losing the date.
function formatDOB(value) {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value === "number") {
    if (Number.isInteger(value) && value >= 10000000 && value <= 99999999) return formatDOB(String(value));   // 15082014 typed as a number
    if (value > 0 && value < 1000000 && typeof XLSX !== "undefined" && XLSX.SSF) {   // an Excel date cell
      const date = XLSX.SSF.parse_date_code(value);
      if (date && date.y) return `${String(date.d).padStart(2, "0")}/${String(date.m).padStart(2, "0")}/${date.y}`;
    }
    return String(value);
  }
  const str = value.toString().trim();
  if (!str) return "";
  const iso = /^(\d{4})-(\d{2})-(\d{2})T/.exec(str);
  if (iso) {
    const d = new Date(str), y = +iso[1], m = +iso[2], dd = +iso[3], c = new Date(Date.UTC(y, m - 1, dd));
    if (isNaN(d) || c.getUTCFullYear() !== y || c.getUTCMonth() !== m - 1 || c.getUTCDate() !== dd) return str;   // 30 Feb is not moved to 2 March
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  }
  // 15082014, 15.08.2014, 15-8-2014, 15 08 2014, 2014-08-15 -> 15/08/2014 (the same tidying as Add records)
  if (typeof mdNormalizeDob === "function") return mdNormalizeDob(str);
  return str;
}
