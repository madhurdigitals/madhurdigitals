/* =============================================
   export_student.js - Export (🎓 Students | 👩‍🏫 Staff)   P2e.2 redesign
   1 Who: classes (in class order), search, added after a date / not exported before, tick or untick people.
   2 Columns: in the order you choose, with your own headings ("For card printing", "All details",
     "Last used for this school").
   3 Preview: the first rows exactly as they will be in the file.
   4 Download: Excel (every cell text, headings in row 1, an "About" sheet) and a photos ZIP
     (original photos named by ID + missing_photos.txt). Both are recorded first: no record, no file.
   IDs are text (students 50001, staff S-50001). Deleted staff and students who left are never in the list.
   ============================================= */
let students = [];          // everyone of this school / session, sorted class → name
let filtered = [];          // after classes, search and the "Show" choice (these are exported, minus the unticked)
let allHeaders = [];        // the sheet's columns (status columns left out)
let selectedFields = [];    // [{ key, head }] columns in the file, in order (key = a column, or _class_section / _photo_file)
let currentPage = 1;
let rowsPerPage = 50;
let schoolInfo = {};
let selectedStudentIds = new Set();   // ticked IDs (text)
let exType = "students";
let exIdKey = "Student_ID";
let exHistory = {};          // id -> { times, at, by, what }   (this session)
let exLastColumns = "";      // the columns used last time for this school + type (JSON)
let exGroups = new Set();    // the classes (or designations) shown
let exGroupList = [];        // [[key, count]] in class order
let exTag = "";              // "", "nophoto", "details", "before": the table shows only those
let exLoading = false;
let exBusyRun = 0;
let exEmptyCols = [];        // chosen columns empty for (almost) everyone shown: one note instead of a warning on every row

const school = sessionStorage.getItem("school");
const EX_HIDDEN = ["status", "deleted_at", "deleted_by", "restored_at", "restored_by", "student_status", "status_session", "photo_id"];
const EX_SYSTEM = ["timestamp", "added_by", "added_via", "updated_by", "photo_link"];
const EX_NICE = { student_id: "Student ID", staff_id: "Staff ID", timestamp: "Added on", added_by: "Added by", added_via: "Added via", updated_by: "Updated by", mobile_no: "Mobile No" };
const exId = s => String(s[exIdKey] === undefined || s[exIdKey] === null ? "" : s[exIdKey]);
const exWord = n => exType === "staff" ? `staff member${n !== 1 ? "s" : ""}` : `student${n !== 1 ? "s" : ""}`;
const exNorm = v => String(v || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
function exEsc(v) { return String(v === undefined || v === null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
const exVal = v => String(v === undefined || v === null ? "" : v).replace(/^'/, "").trim();

function showToast(msg, type) {
  const t = document.getElementById("toast");
  if (!t) return;
  t.textContent = msg;
  t.className = "ex-toast is-on" + (type ? " ex-toast--" + type : "");
  clearTimeout(t._h);
  t._h = setTimeout(() => { t.className = "ex-toast"; }, 4000);
}
function exMsg(text) {
  const m = document.getElementById("exMsg"); if (!m) return;
  m.hidden = !text; m.textContent = text || "";
}

/* ── class order: Playway, Nursery, LKG, UKG, then 1…12, then anything else A–Z ── */
function exClassRank(c) {
  const v = String(c || "").trim().toUpperCase().replace(/^(CLASS|STD|STANDARD|GRADE)\b/, "").replace(/[.\s_-]/g, "");
  const pre = { PLAYWAY: 0, PLAYGROUP: 0, PG: 0, PRENURSERY: 1, NURSERY: 2, NUR: 2, LKG: 3, KG1: 3, JRKG: 3, UKG: 4, KG2: 4, SRKG: 4, KG: 4 };
  if (pre[v] !== undefined) return pre[v];
  const d = /^(\d{1,2})(ST|ND|RD|TH)?$/.exec(v);
  if (d) return 100 + Number(d[1]);
  const roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"].indexOf(v);
  if (roman !== -1) return 101 + roman;
  return 1000;
}
function exCompare(a, b) {
  if (exType === "staff") {
    return String(a.Category || "").localeCompare(String(b.Category || "")) || String(a.Designation || "").localeCompare(String(b.Designation || "")) ||
      String(a.Name || "").localeCompare(String(b.Name || ""));
  }
  return exClassRank(a.Class) - exClassRank(b.Class) || String(a.Class || "").localeCompare(String(b.Class || ""), undefined, { numeric: true }) ||
    String(a.Section || "").localeCompare(String(b.Section || "")) || String(a.Name || "").localeCompare(String(b.Name || ""));
}
function groupKey(s) {
  if (exType === "staff") return String(s.Designation || s.Category || "").trim() || "(no designation)";
  const c = exVal(s.Class), sec = exVal(s.Section);
  return (sec ? `${c}-${sec}` : c) || "(no class)";
}

// ========================
// LOAD DATA
// ========================
async function loadStudents() {
  exLoading = true;
  exTableMessage("Loading the list…");
  const rawSchools = await getSchools(true);
  const row = typeof rtSchoolRow === "function" ? rtSchoolRow(rawSchools, school) : null;
  exType = typeof rtCurrentType === "function" ? rtCurrentType(row) : "students";
  exIdKey = exType === "staff" ? "Staff_ID" : "Student_ID";
  loadSchoolInfo(rawSchools);
  applyExportLabels(row);
  if (window.mdSession) { try { await mdSession.ready; } catch (err) { /* active session */ } }

  const [raw, hist] = await Promise.all([
    exType === "staff" ? getStaff(school) : getStudents(school),
    apiGet({ action: "getExportHistory", school, type: exType, session: exSession() }).catch(() => null)
  ]);
  exLoading = false;
  exHistory = (hist && hist.exported) || {};
  exLastColumns = (hist && hist.last_columns) || "";
  if (!Array.isArray(raw) || raw.length < 2) {
    students = []; filtered = []; allHeaders = (Array.isArray(raw) && raw[0]) || []; exGroupList = [];
    generateClassSectionOptions(); exStartColumns(); applyFilter();
    exTableMessage((raw && raw.error) || `No ${exWord(2)} to export in this school yet.`);
    return;
  }
  const headers = raw[0];
  allHeaders = headers.filter(h => !EX_HIDDEN.includes(exNorm(h)));
  students = raw.slice(1).map(r => { const o = {}; headers.forEach((h, i) => o[h] = r[i]); return o; })
    .filter(s => exId(s) !== "").sort(exCompare);
  selectedStudentIds = new Set(students.map(exId));   // everyone ticked to start with
  currentPage = 1;
  generateClassSectionOptions();
  exStartColumns();
  applyFilter();
}

function exSession() {
  return (window.mdSession && mdSession.current && mdSession.current()) || exVal(schoolInfo.active_session);
}

function applyExportLabels(row) {
  const staff = exType === "staff";
  const bar = document.getElementById("exTypeTabs");
  const staffOn = typeof rtSchoolHasStaff === "function" && rtSchoolHasStaff(row) && rtCanSeeStaff();
  if (bar) {
    bar.hidden = !staffOn;
    bar.innerHTML = staffOn ? [["students", "🎓 Students"], ["staff", "👩‍🏫 Staff"]].map(([k, l]) =>
      `<button type="button" data-type="${k}" aria-pressed="${k === exType}" class="${k === exType ? "on" : ""}">${l}</button>`).join("") : "";
    bar.onclick = e => {
      const b = e.target.closest("button[data-type]");
      if (!b || exLoading || b.dataset.type === exType) return;
      rtSetType(b.dataset.type);
      document.getElementById("searchName").value = "";
      exTag = ""; exGroups = new Set();
      loadStudents();
    };
  }
  const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
  set("exHeading", staff ? "💾 Export Staff" : "💾 Export Students");
  set("exGroupLbl", staff ? "Designations" : "Classes");
  set("exSheetPerLbl", staff ? "One sheet per designation" : "One sheet per class");
  set("exFolderLbl", staff ? "A folder per designation" : "A folder per class");
  const pn = document.getElementById("exPhotoName");
  if (pn) pn.options[0].textContent = staff ? "S-50001.jpg" : "50001.jpg", pn.options[1].textContent = staff ? "Ramesh_Kumar_S-50001.jpg" : "Aarav_Sharma_50001.jpg";
}

// ========================
// SCHOOL INFO + CHANGE SCHOOL
// ========================
function loadSchoolInfo(raw) {
  const headers = (raw && raw[0]) || [];
  const schools = (raw || []).slice(1).map(row => { const obj = {}; headers.forEach((h, i) => obj[h] = row[i]); return obj; });
  schoolInfo = schools.find(s => s.school !== "" && s.school !== undefined && school &&
                                 String(s.school).toLowerCase() === String(school).toLowerCase()) || {};
}
async function exOpenSchool() {
  const box = document.getElementById("exSchoolBox"), sel = document.getElementById("exSchoolSelect"), err = document.getElementById("exSchoolErr");
  if (!box || !sel) return;
  if (err) err.textContent = "";
  box.hidden = false;
  try {
    const raw = await getSchools(true), h = raw[0] || [];
    const list = raw.slice(1).map(r => { const o = {}; h.forEach((k, i) => o[k] = r[i]); return o; }).filter(x => x.school !== "" && x.school !== undefined)
      .sort((a, b) => String(a.school_name || a.school).localeCompare(String(b.school_name || b.school)));
    sel.innerHTML = list.map(x => `<option value="${exEsc(x.school)}" data-id="${exEsc(x.school_id)}"${String(x.school).toLowerCase() === String(school).toLowerCase() ? " selected" : ""}>${exEsc(x.school_name || x.school)}</option>`).join("") || "<option value=''>No schools</option>";
  } catch (e) { sel.innerHTML = "<option value=''>Couldn't load the schools</option>"; }
  sel.focus();
}
function exCloseSchool() { const box = document.getElementById("exSchoolBox"); if (box) box.hidden = true; }
function exApplySchool() {
  const sel = document.getElementById("exSchoolSelect"), err = document.getElementById("exSchoolErr"), opt = sel && sel.options[sel.selectedIndex];
  if (!opt || !opt.value) { if (err) err.textContent = "Choose a school."; return; }
  if (String(opt.value).toLowerCase() === String(school).toLowerCase()) { exCloseSchool(); return; }
  if (!document.getElementById("exBusy").hidden) { if (err) err.textContent = "Wait until the download is ready."; return; }
  sessionStorage.setItem("school", opt.value);
  sessionStorage.setItem("school_name", opt.textContent.trim());
  sessionStorage.setItem("school_id", opt.getAttribute("data-id") || "");
  exReload();
}
function exReload() { location.reload(); }
document.addEventListener("keydown", e => { if (e.key === "Escape") { const b = document.getElementById("exSchoolBox"); if (b && !b.hidden) exCloseSchool(); } });
document.addEventListener("click", e => { const b = document.getElementById("exSchoolBox"); if (b && !b.hidden && e.target === b) exCloseSchool(); });

// ========================
// 1 WHO: classes, search, "Show", tags, table
// ========================
function generateClassSectionOptions() {
  const count = {};
  students.forEach(s => { const k = groupKey(s); count[k] = (count[k] || 0) + 1; });
  const seen = []; students.forEach(s => { const k = groupKey(s); if (!seen.includes(k)) seen.push(k); });   // students are sorted: class order
  exGroupList = seen.map(k => [k, count[k]]);
  exGroups = new Set(seen);
  exDrawGroups();
}
function exDrawGroups() {
  const box = document.getElementById("classSectionOptions"); if (!box) return;
  box.innerHTML = exGroupList.map(([k, n]) => `<button type="button" class="ex-chip csCheck" aria-pressed="${exGroups.has(k)}" value="${exEsc(k)}" data-k="${exEsc(k)}">${exEsc(k)} <span>${n}</span></button>`).join("") ||
    `<span class="ex-sub">No ${exType === "staff" ? "designations" : "classes"} yet</span>`;
  const more = document.getElementById("exGroupsMore");
  if (more) {
    box.classList.toggle("is-open", box.dataset.open === "1");
    // closed: exactly 3 rows of chips (no chip cut in half, on a laptop or a phone)
    box.style.maxHeight = "";
    const chips = [...box.querySelectorAll("button")], tops = [...new Set(chips.map(c => c.offsetTop))].sort((a, b) => a - b);
    const tall = tops.length > 3;
    if (tall && box.dataset.open !== "1") box.style.maxHeight = (tops[3] - 4) + "px";
    more.hidden = !tall;
    more.textContent = box.dataset.open === "1" ? "Show fewer" : `Show all ${exGroupList.length} ${exType === "staff" ? "designations" : "classes"}`;
  }
  box.onclick = e => {
    const b = e.target.closest("button[data-k]"); if (!b) return;
    const k = b.getAttribute("data-k");
    exGroups.has(k) ? exGroups.delete(k) : exGroups.add(k);
    b.setAttribute("aria-pressed", exGroups.has(k));
    applyFilter();
  };
}
let exResizeT = 0;
window.addEventListener("resize", () => { clearTimeout(exResizeT); exResizeT = setTimeout(() => { if (exGroupList.length) exDrawGroups(); }, 200); });
function exGroupsMore() {
  const box = document.getElementById("classSectionOptions");
  box.dataset.open = box.dataset.open === "1" ? "" : "1";
  exDrawGroups();
}
function exGroupsAll(on) {
  exGroups = new Set(on ? exGroupList.map(x => x[0]) : []);
  exDrawGroups(); applyFilter();
}
function exSetWhen(v) {
  const d = document.getElementById("exAfter");
  if (d) { d.hidden = v !== "after"; if (v === "after" && !d.value) d.focus(); }
  applyFilter();
}
document.getElementById("searchName").addEventListener("input", () => applyFilter());

// "dd/MM/yyyy HH:mm" (or a date) -> yyyy-mm-dd, for "Added after"
function exDay(v) {
  const s = exVal(v);
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) { const d = new Date(s); if (!isNaN(d) && /T/.test(s)) return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; return m[0]; }
  return "";
}
function exTimestampKey() { return allHeaders.find(h => exNorm(h) === "timestamp"); }

function exInScope() {
  const q = String(document.getElementById("searchName").value || "").trim().toLowerCase();
  const when = (document.getElementById("exWhen") || {}).value || "all";
  const after = (document.getElementById("exAfter") || {}).value || "";
  const tsKey = exTimestampKey();
  return students.filter(s => {
    if (!exGroups.has(groupKey(s))) return false;
    if (q && !(String(s.Name || "").toLowerCase().includes(q) || exId(s).toLowerCase().includes(q))) return false;
    if (when === "new" && exHistory[exId(s)]) return false;
    if (when === "after" && after) { const d = exDay(tsKey ? s[tsKey] : ""); if (!d || d <= after) return false; }
    return true;
  });
}
function exHasPhoto(s) { return !!exVal(s.Photo_Link); }
// the chosen columns that are empty for this person (photo and system columns aside)
function exCheckCols() {
  return selectedFields.filter(c => c.key !== "_photo_file" && !EX_SYSTEM.includes(exNorm(c.key)) && exNorm(c.key) !== exNorm(exIdKey));
}
function exFindEmptyCols() {
  exEmptyCols = [];
  if (filtered.length < 5) return;
  exCheckCols().forEach(c => {
    const empty = filtered.filter(s => !exCell(s, c, null)).length;
    if (empty >= filtered.length * 0.9) exEmptyCols.push(c.key);
  });
}
function exMissing(s) {
  return exCheckCols().filter(c => !exEmptyCols.includes(c.key) && !exCell(s, c, null)).map(c => c.head);
}

function applyFilter() {
  filtered = exInScope();
  currentPage = 1;
  exDrawTags();
  renderSmartTable();
  updateSelectionUI();
  exDrawPreview();
}
function selectedPeople() { return filtered.filter(s => selectedStudentIds.has(exId(s))); }

function exDrawTags() {
  const box = document.getElementById("exTags"); if (!box) return;
  exFindEmptyCols();
  const n = { nophoto: 0, details: 0, before: 0 };
  filtered.forEach(s => { if (!exHasPhoto(s)) n.nophoto++; if (exMissing(s).length) n.details++; if (exHistory[exId(s)]) n.before++; });
  if (exTag && !n[exTag]) exTag = "";
  const tag = (k, label, cls) => n[k] ? `<button type="button" class="ex-tag ${cls}" data-t="${k}" aria-pressed="${exTag === k}">${n[k].toLocaleString("en-IN")} ${label}</button>` : "";
  box.innerHTML = `<span class="ex-tag ex-tag--ok">${filtered.length.toLocaleString("en-IN")} in these ${exType === "staff" ? "designations" : "classes"}</span>` +
    tag("nophoto", "no photo", "ex-tag--warn") + tag("details", "details missing", "ex-tag--warn") + tag("before", "exported before", "ex-tag--grey") +
    (exTag ? `<button type="button" class="ex-link" onclick="exTagUntick()">Untick these</button> · <button type="button" class="ex-link" onclick="exSetTag('')">Show all</button>`
           : (n.nophoto || n.details || n.before ? `<span class="ex-sub">Click one to see who</span>` : "")) +
    (exEmptyCols.length ? `<span class="ex-emptycols">${exEsc(exEmptyCols.map(k => (selectedFields.find(c => c.key === k) || {}).head || exNice(k)).join(", "))} ${exEmptyCols.length === 1 ? "is" : "are"} empty for almost everyone here · <button type="button" class="ex-link" onclick="exDropEmptyCols()">Take ${exEmptyCols.length === 1 ? "it" : "them"} out of the file</button></span>` : "");
  box.onclick = e => { const b = e.target.closest("button[data-t]"); if (b) exSetTag(exTag === b.dataset.t ? "" : b.dataset.t); };
}
function exDropEmptyCols() {
  selectedFields = selectedFields.filter(c => !exEmptyCols.includes(c.key));
  document.querySelectorAll(".ex-presets button[data-p]").forEach(b => b.setAttribute("aria-pressed", "false"));
  generateFieldSelector(); exDrawTags(); renderSmartTable(); exDrawPreview();
}
function exSetTag(t) { exTag = t; currentPage = 1; exDrawTags(); renderSmartTable(); }
function exTagRows() {
  if (exTag === "nophoto") return filtered.filter(s => !exHasPhoto(s));
  if (exTag === "details") return filtered.filter(s => exMissing(s).length);
  if (exTag === "before") return filtered.filter(s => exHistory[exId(s)]);
  return filtered;
}
function exTagUntick() {
  exTagRows().forEach(s => selectedStudentIds.delete(exId(s)));
  renderSmartTable(); updateSelectionUI(); exDrawPreview();
}

function exTableMessage(text) {
  const tb = document.getElementById("studentTable"), th = document.querySelector(".ex-table thead");
  if (th) th.innerHTML = "";
  if (tb) tb.innerHTML = `<tr><td class="ex-empty" colspan="9">${exEsc(text)}</td></tr>`;
  const pg = document.getElementById("pagination"); if (pg) pg.innerHTML = "";
}

function renderSmartTable() {
  const rows = exTagRows();
  const pages = Math.max(1, Math.ceil(rows.length / rowsPerPage));
  if (currentPage > pages) currentPage = pages;
  const page = rows.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  renderTable(page);
  renderPagination(rows.length);
}
function renderTable(data) {
  const thead = document.querySelector(".ex-table thead"), tbody = document.getElementById("studentTable");
  if (!students.length) return;
  const staff = exType === "staff";
  thead.innerHTML = `<tr><th class="ex-cbx"><input type="checkbox" id="selectAll" title="Tick / untick everyone on this page" aria-label="Tick everyone on this page"></th>
    <th>${staff ? "Staff ID" : "Student ID"}</th><th>Name</th><th>${staff ? "Designation" : "Class"}</th><th>Photo</th><th>Notes</th></tr>`;
  if (!data.length) { tbody.innerHTML = `<tr><td class="ex-empty" colspan="6">Nobody here. Choose more ${staff ? "designations" : "classes"} or change "Show".</td></tr>`; return; }
  tbody.innerHTML = data.map(s => {
    const id = exId(s), miss = exMissing(s), h = exHistory[id];
    const notes = [miss.length ? `<span class="ex-bad">Missing: ${exEsc(miss.join(", "))}</span>` : "",
                   h ? `<span class="ex-grey">Exported ${h.times > 1 ? h.times + " times, last " : ""}${exEsc(h.at)}</span>` : ""].filter(Boolean).join(" ");
    return `<tr><td class="ex-cbx"><input type="checkbox" class="rowCheck" value="${exEsc(id)}" aria-label="Export ${exEsc(s.Name || id)}"></td>
      <td class="ex-id">${exEsc(id)}</td><td class="ex-name">${exEsc(s.Name)}</td><td>${exEsc(groupKey(s))}</td>
      <td>${exHasPhoto(s) ? `<span class="ex-ph ex-ph--yes">Yes</span>` : `<span class="ex-ph ex-ph--no">No</span>`}</td><td class="ex-notes">${notes}</td></tr>`;
  }).join("");
  attachCheckboxEvents();
}
function renderPagination(total) {
  const box = document.getElementById("pagination"); if (!box) return;
  const pages = Math.ceil(total / rowsPerPage);
  if (pages <= 1) { box.innerHTML = ""; return; }
  box.innerHTML = `<button type="button" class="md-btn md-btn--primary md-btn--sm" onclick="prevPage()" ${currentPage <= 1 ? "disabled" : ""}>‹ Previous</button>
    <span>Page <b>${currentPage}</b> of ${pages}</span>
    <label class="ex-inl">Go to <input type="number" min="1" max="${pages}" value="${currentPage}" class="ex-goto" onchange="goToPage(Number(this.value))" aria-label="Go to page"></label>
    <button type="button" class="md-btn md-btn--primary md-btn--sm" onclick="nextPage()" ${currentPage >= pages ? "disabled" : ""}>Next ›</button>`;
}
function goToPage(page) {
  const pages = Math.max(1, Math.ceil(exTagRows().length / rowsPerPage));
  currentPage = Math.min(pages, Math.max(1, Math.round(page) || 1));
  renderSmartTable();
}
function nextPage() { goToPage(currentPage + 1); }
function prevPage() { goToPage(currentPage - 1); }

function attachCheckboxEvents() {
  const boxes = [...document.querySelectorAll("#studentTable .rowCheck")];
  boxes.forEach(cb => {
    cb.checked = selectedStudentIds.has(cb.value);
    cb.addEventListener("change", () => {
      cb.checked ? selectedStudentIds.add(cb.value) : selectedStudentIds.delete(cb.value);
      updateSelectAllState(); updateSelectionUI(); exDrawPreview();
    });
  });
  const all = document.getElementById("selectAll");
  if (all) {
    all.addEventListener("change", function () {
      boxes.forEach(cb => { cb.checked = this.checked; this.checked ? selectedStudentIds.add(cb.value) : selectedStudentIds.delete(cb.value); });
      updateSelectionUI(); exDrawPreview();
    });
  }
  updateSelectAllState();
}
function updateSelectAllState() {
  const all = document.getElementById("selectAll"); if (!all) return;
  const boxes = document.querySelectorAll("#studentTable .rowCheck"), on = document.querySelectorAll("#studentTable .rowCheck:checked");
  all.checked = boxes.length > 0 && boxes.length === on.length;
  all.indeterminate = on.length > 0 && on.length < boxes.length;
}
// "Tick all shown": everyone in the chosen classes (all pages, or only the tag shown)
document.getElementById("globalSelect").addEventListener("change", function () {
  exTagRows().forEach(s => this.checked ? selectedStudentIds.add(exId(s)) : selectedStudentIds.delete(exId(s)));
  renderSmartTable(); updateSelectionUI(); exDrawPreview();
});
function updateGlobalCheckbox() {
  const g = document.getElementById("globalSelect"); if (!g) return;
  const rows = exTagRows(), on = rows.filter(s => selectedStudentIds.has(exId(s))).length;
  g.checked = rows.length > 0 && on === rows.length;
  g.indeterminate = on > 0 && on < rows.length;
}
// the count = exactly the people that will be in the file
function updateSelectionUI() {
  const people = selectedPeople(), n = people.length, photos = people.filter(exHasPhoto).length;
  const set = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
  set("selectionCount", `${n.toLocaleString("en-IN")} ${exWord(n)} selected`);
  set("exXlCount", `${n.toLocaleString("en-IN")} ${exWord(n)}`);
  set("exZipCount", `${photos.toLocaleString("en-IN")} photo${photos === 1 ? "" : "s"}${n - photos ? ` (${n - photos} without)` : ""}`);
  updateGlobalCheckbox();
}

// ========================
// 2 COLUMNS
// ========================
function exNice(h) {
  if (h === "_class_section") return "Class-Section";
  if (h === "_photo_file") return "Photo file";
  return EX_NICE[exNorm(h)] || String(h).replace(/_/g, " ").replace(/\s+/g, " ").trim();
}
// every column that can go in the file
function exAvailable() {
  const keys = allHeaders.filter(h => exNorm(h) !== "photo_link");
  const out = [];
  const id = keys.find(h => exNorm(h) === exNorm(exIdKey)); if (id) out.push(id);
  if (exType === "students" && keys.some(h => exNorm(h) === "class")) out.push("_class_section");
  keys.forEach(h => { if (!out.includes(h)) out.push(h); });
  out.push("_photo_file");
  return out;
}
function exPreset(p) {
  const avail = exAvailable(), has = k => avail.includes(k);
  const byNorm = n => avail.find(h => exNorm(h) === n);
  if (p === "last" && exLastColumns) {
    try {
      const list = JSON.parse(exLastColumns).filter(c => c && has(c.key)).map(c => ({ key: c.key, head: String(c.head || exNice(c.key)).slice(0, 60) }));
      if (list.length) return list;
    } catch (err) { /* fall back to card printing */ }
  }
  if (p === "all") return avail.filter(k => k !== "_class_section").map(k => ({ key: k, head: exNice(k) }));
  // for card printing: ID, Name, Class-Section (or Designation), the school's own fields, Photo file
  const first = [byNorm(exNorm(exIdKey)), byNorm("name")].concat(exType === "staff" ? [byNorm("designation")] : [has("_class_section") ? "_class_section" : null]).filter(Boolean);
  const skip = ["class", "section", "category"].concat(EX_SYSTEM);
  const rest = avail.filter(k => k !== "_photo_file" && k !== "_class_section" && !first.includes(k) && !skip.includes(exNorm(k)));
  return first.concat(rest).concat(["_photo_file"]).map(k => ({ key: k, head: exNice(k) }));
}
function exStartColumns() {
  const last = document.getElementById("exPresetLast"); if (last) last.hidden = !exLastColumns;
  exUsePreset(exLastColumns ? "last" : "cards", true);
}
function exUsePreset(p, quiet) {
  selectedFields = exPreset(p);
  document.querySelectorAll(".ex-presets button[data-p]").forEach(b => b.setAttribute("aria-pressed", b.dataset.p === p));
  generateFieldSelector();
  if (!quiet) applyFilter();
}
function generateFieldSelector() {
  const list = document.getElementById("fieldSelector"), off = document.getElementById("exColsOff");
  if (!list) return;
  list.innerHTML = selectedFields.map((c, i) => `<li class="ex-col" draggable="true" data-i="${i}">
      <span class="ex-grip" aria-hidden="true">⠿</span>
      <input type="text" value="${exEsc(c.head)}" maxlength="60" aria-label="Heading for ${exEsc(exNice(c.key))}" data-i="${i}">
      <span class="ex-colsrc">${c.key === "_photo_file" || c.key === "_class_section" || exNice(c.key) === c.head ? "" : exEsc(exNice(c.key))}</span>
      <button type="button" class="ex-ib" data-mv="-1" data-i="${i}" aria-label="Move up" ${i === 0 ? "disabled" : ""}>↑</button>
      <button type="button" class="ex-ib" data-mv="1" data-i="${i}" aria-label="Move down" ${i === selectedFields.length - 1 ? "disabled" : ""}>↓</button>
      <button type="button" class="ex-ib" data-rm="${i}" aria-label="Take ${exEsc(c.head)} out of the file">✕</button></li>`).join("") ||
    `<li class="ex-sub">No columns. Add some from the right, or choose a "Start from".</li>`;
  const used = new Set(selectedFields.map(c => c.key));
  off.innerHTML = exAvailable().filter(k => !used.has(k)).map(k => `<button type="button" class="ex-chip" data-add="${exEsc(k)}">+ ${exEsc(exNice(k))}</button>`).join("") ||
    `<span class="ex-sub">Every column is in the file.</span>`;
}
(function exColumnEvents() {
  const list = document.getElementById("fieldSelector"), off = document.getElementById("exColsOff");
  const changed = () => { document.querySelectorAll(".ex-presets button[data-p]").forEach(b => b.setAttribute("aria-pressed", "false")); generateFieldSelector(); exDrawTags(); renderSmartTable(); exDrawPreview(); };
  list.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.rm !== undefined) { selectedFields.splice(Number(b.dataset.rm), 1); return changed(); }
    if (b.dataset.mv) {
      const i = Number(b.dataset.i), j = i + Number(b.dataset.mv);
      if (j < 0 || j >= selectedFields.length) return;
      [selectedFields[i], selectedFields[j]] = [selectedFields[j], selectedFields[i]];
      changed();
      const btn = document.querySelector(`#fieldSelector button[data-i="${j}"][data-mv="${b.dataset.mv}"]`) || document.querySelector(`#fieldSelector input[data-i="${j}"]`);
      if (btn && btn.focus) btn.focus();
    }
  });
  list.addEventListener("input", e => {
    const inp = e.target.closest("input[data-i]"); if (!inp) return;
    selectedFields[Number(inp.dataset.i)].head = inp.value;
    document.querySelectorAll(".ex-presets button[data-p]").forEach(b => b.setAttribute("aria-pressed", "false"));
    exDrawPreview();
  });
  list.addEventListener("change", e => {   // an emptied heading goes back to the column's own name
    const inp = e.target.closest("input[data-i]"); if (!inp) return;
    const c = selectedFields[Number(inp.dataset.i)];
    if (!String(c.head).trim()) { c.head = exNice(c.key); inp.value = c.head; exDrawPreview(); }
  });
  off.addEventListener("click", e => {
    const b = e.target.closest("button[data-add]"); if (!b) return;
    const k = b.getAttribute("data-add");
    const at = selectedFields.findIndex(c => c.key === "_photo_file");
    const col = { key: k, head: exNice(k) };
    k === "_photo_file" || at === -1 ? selectedFields.push(col) : selectedFields.splice(at, 0, col);
    changed();
  });
  let from = -1;   // drag and drop (laptop); ↑ ↓ work everywhere
  list.addEventListener("dragstart", e => { const li = e.target.closest("li[data-i]"); if (!li) return; from = Number(li.dataset.i); li.classList.add("is-drag"); try { e.dataTransfer.setData("text/plain", String(from)); } catch (err) { /* old browsers */ } });
  list.addEventListener("dragover", e => { if (from >= 0) e.preventDefault(); });
  list.addEventListener("drop", e => {
    e.preventDefault();
    const li = e.target.closest("li[data-i]"); if (!li || from < 0) return;
    const to = Number(li.dataset.i);
    if (to !== from) { const [c] = selectedFields.splice(from, 1); selectedFields.splice(to, 0, c); }
    from = -1; changed();
  });
  list.addEventListener("dragend", () => { from = -1; list.querySelectorAll(".is-drag").forEach(x => x.classList.remove("is-drag")); });
})();

// ========================
// 3 PREVIEW + values in the file
// ========================
function exSafeName(v) { return String(v || "").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "").slice(0, 80); }
// the photo's file name in the ZIP (and in the "Photo file" column); "" when there is no photo
function exPhotoFile(s, opts) {
  if (!exHasPhoto(s)) return "";
  const o = opts || exPhotoOpts();
  const base = o.name === "name_id" && exSafeName(s.Name) ? `${exSafeName(s.Name)}_${exSafeName(exId(s))}` : exSafeName(exId(s));
  return (o.folders ? exSafeName(groupKey(s)) + "/" : "") + base + ".jpg";
}
function exPhotoOpts() {
  return { name: (document.getElementById("exPhotoName") || {}).value || "id", folders: !!(document.getElementById("exPhotoFolders") || {}).checked };
}
function exCell(s, c, opts) {
  if (c.key === "_photo_file") return exPhotoFile(s, opts);
  if (c.key === "_class_section") { const cl = exVal(s.Class), se = exVal(s.Section); return se ? `${cl}-${se}` : cl; }
  const v = s[c.key];
  if (v instanceof Date) return `${String(v.getDate()).padStart(2, "0")}/${String(v.getMonth() + 1).padStart(2, "0")}/${v.getFullYear()}`;
  const t = exVal(v);
  const iso = /^(\d{4})-(\d{2})-(\d{2})T[\d:.]+Z$/.exec(t);   // a date that came back as a real date
  if (iso) { const d = new Date(t); if (!isNaN(d)) return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`; }
  return t;
}
function exHeads() {
  const seen = {};
  return selectedFields.map(c => {   // two columns with the same heading get "(2)": software that links columns by name needs them different
    let h = String(c.head || "").trim() || exNice(c.key);
    const k = h.toLowerCase(); seen[k] = (seen[k] || 0) + 1;
    return seen[k] > 1 ? `${h} (${seen[k]})` : h;
  });
}
function exDrawPreview() {
  const t = document.getElementById("exPreview"), sub = document.getElementById("exPrevSub"); if (!t) return;
  const people = selectedPeople(), opts = exPhotoOpts();
  if (sub) sub.textContent = people.length ? `· first ${Math.min(5, people.length)} of ${people.length.toLocaleString("en-IN")}, exactly as in the file` : "";
  if (!selectedFields.length) { t.innerHTML = `<tr><td class="ex-empty">Add at least one column.</td></tr>`; return; }
  if (!people.length) { t.innerHTML = `<tr><td class="ex-empty">Nobody is selected.</td></tr>`; return; }
  t.innerHTML = `<thead><tr>${exHeads().map(h => `<th>${exEsc(h)}</th>`).join("")}</tr></thead><tbody>` +
    people.slice(0, 5).map(s => `<tr>${selectedFields.map(c => { const v = exCell(s, c, opts); return `<td${v ? "" : ` class="ex-blank"`}>${exEsc(v)}</td>`; }).join("")}</tr>`).join("") + `</tbody>`;
  updateSelectionUI();
}

// ========================
// 4 DOWNLOAD: recorded first (no record, no file)
// ========================
function portalName() {
  try { const b = JSON.parse(sessionStorage.getItem("brand") || "null"); if (b && b.name) return b.name; } catch (err) { /* default */ }
  return "Madhur Digitals";
}
function exFileBase() {
  const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return [exSafeName(schoolInfo.school_name || school || "export"), exType, exSession(), day].filter(Boolean).join("_");
}
async function exRecord(what, people) {
  let res = null;
  try {
    res = await postToApi({ action: "logExportJob", school, type: exType, what, session: exSession(),
      ids: people.map(exId), columns: what === "excel" ? JSON.stringify(selectedFields.map(c => ({ key: c.key, head: c.head }))) : "" });
  } catch (err) { res = null; }
  if (!res || res.error || res.auth_error || res.status !== "logged") {
    const why = (res && (res.error || res.auth_error)) || "no answer from the server. Check the internet and try again";
    exMsg(`${what === "excel" ? "Excel" : "Photos"} NOT downloaded: ${why}`);
    showToast("Not downloaded: the export couldn't be recorded", "error");
    return null;
  }
  exMsg("");
  // these people now count as exported before
  people.forEach(s => { const h = exHistory[exId(s)] || (exHistory[exId(s)] = { times: 0, at: "", by: "", what: [] }); h.times++; h.at = String(res.at || "").slice(0, 10); h.by = res.by; });
  if (what === "excel") exLastColumns = JSON.stringify(selectedFields.map(c => ({ key: c.key, head: c.head })));
  const last = document.getElementById("exPresetLast"); if (last) last.hidden = !exLastColumns;
  return res;
}
function exCheckReady(needCols) {
  const people = selectedPeople();
  if (!people.length) { exMsg(`Select at least one ${exWord(1)}.`); return null; }
  if (needCols && !selectedFields.length) { exMsg("Add at least one column."); return null; }
  return people;
}

let exExporting = false;
function exSheetName(name, used) {
  let n = String(name || "Sheet").replace(/[\\\/\?\*\[\]:]/g, " ").trim().slice(0, 28) || "Sheet", k = n, i = 2;
  while (used.has(k.toLowerCase())) k = `${n.slice(0, 26)} ${i++}`;
  used.add(k.toLowerCase());
  return k;
}
// rows of text: every cell a text cell (phone numbers, IDs and dates stay exactly as typed)
function exSheet(heads, rows) {
  const ws = XLSX.utils.aoa_to_sheet([heads].concat(rows));
  Object.keys(ws).forEach(a => { if (a[0] !== "!" && ws[a]) { ws[a].t = "s"; ws[a].v = String(ws[a].v === undefined || ws[a].v === null ? "" : ws[a].v); ws[a].z = "@"; } });
  ws["!cols"] = heads.map((h, i) => ({ wch: Math.min(50, Math.max(8, String(h).length + 2, ...rows.slice(0, 300).map(r => String(r[i] || "").length + 2))) }));
  return ws;
}
async function exportExcel() {
  if (exExporting) return;
  const people = exCheckReady(true); if (!people) return;
  const btn = document.getElementById("exportExcelBtn");
  exExporting = true;
  if (btn) { btn.disabled = true; btn.textContent = "Preparing Excel…"; }
  try {
    const log = await exRecord("excel", people);
    if (!log) return;
    const heads = exHeads(), opts = exPhotoOpts(), rowOf = s => selectedFields.map(c => exCell(s, c, opts));
    const wb = XLSX.utils.book_new(), used = new Set();
    const perClass = (document.querySelector("input[name=exSheets]:checked") || {}).value === "class";
    if (perClass) {
      const groups = [];
      people.forEach(s => { const k = groupKey(s); let g = groups.find(x => x[0] === k); if (!g) groups.push(g = [k, []]); g[1].push(rowOf(s)); });
      groups.forEach(([k, rows]) => XLSX.utils.book_append_sheet(wb, exSheet(heads, rows), exSheetName(k, used)));
    } else {
      XLSX.utils.book_append_sheet(wb, exSheet(heads, people.map(rowOf)), exSheetName(exType === "staff" ? "Staff" : "Students", used));
    }
    const about = [["School", String(schoolInfo.school_name || school || "")], ["School code", String(school || "")], ["Session", exSession()],
      ["Records", exType === "staff" ? "Staff" : "Students"], ["Count", String(people.length)], ["Columns", heads.join(", ")],
      ["Exported by", String(log.by || "")], ["Exported on", String(log.at || "")], ["From", portalName()], ["Record no.", String(log.job_id || "")]];
    XLSX.utils.book_append_sheet(wb, exSheet(["About this file", ""], about), exSheetName("About", used));
    XLSX.writeFile(wb, exFileBase() + ".xlsx");
    showToast(`Excel ready: ${people.length} ${exWord(people.length)} (recorded)`, "success");
    renderSmartTable(); exDrawTags();
  } catch (err) {
    console.error(err);
    exMsg("The Excel file couldn't be made. Try again.");
  } finally {
    exExporting = false;
    if (btn) { btn.disabled = false; btn.textContent = "Download Excel"; }
  }
}

// ── Photos ZIP: original photos, named by ID; missing_photos.txt for the rest ──
function exPhotoUrl(link) {
  const [publicId, version] = String(link || "").split("|");
  if (!publicId) return "";
  return `https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME}/image/upload/${version ? `v${version}/` : ""}${publicId}.jpg`;
}
function exBusy(title, text, pct) {
  const box = document.getElementById("exBusy");
  if (title === null) { box.hidden = true; return; }
  box.hidden = false;
  document.getElementById("exBusyTitle").textContent = title;
  document.getElementById("exBusyText").textContent = text || "";
  const bar = document.getElementById("exBusyBar"); if (bar) bar.style.width = Math.max(2, Math.min(100, pct || 0)) + "%";
  const pb = box.querySelector("[role=progressbar]"); if (pb) pb.setAttribute("aria-valuenow", String(Math.round(pct || 0)));
}
function exCancelPhotos() { exBusyRun++; exBusy(null); showToast("Photos download stopped"); }
async function exFetchPhoto(url, tries) {
  for (let t = 0; t < (tries || 3); t++) {
    try {
      const r = await fetch(url, { mode: "cors" });
      if (r.ok) { const b = await r.blob(); if (b && b.size > 0) return b; }
      if (r.status === 404) return null;
    } catch (err) { /* try again */ }
    await new Promise(res => setTimeout(res, 400 * (t + 1)));
  }
  return null;
}
async function exportPhotos() {
  if (exExporting) return;
  const people = exCheckReady(false); if (!people) return;
  if (typeof JSZip !== "function") { exMsg("The ZIP tool didn't load. Reload the page and try again."); return; }
  exExporting = true;
  const run = ++exBusyRun, opts = exPhotoOpts();
  try {
    exBusy("Recording the download…", "", 2);
    const log = await exRecord("photos", people);
    if (!log || run !== exBusyRun) { exBusy(null); return; }
    const zip = new JSZip(), withPhoto = people.filter(exHasPhoto), missing = [];
    people.filter(s => !exHasPhoto(s)).forEach(s => missing.push([exId(s), s.Name, groupKey(s), "no photo"]));
    let done = 0, i = 0, bytes = 0;
    const t0 = Date.now();
    const worker = async () => {
      while (i < withPhoto.length && run === exBusyRun) {
        const s = withPhoto[i++];
        const blob = await exFetchPhoto(exPhotoUrl(s.Photo_Link), 3);
        if (run !== exBusyRun) return;
        if (blob) { zip.file(exPhotoFile(s, opts), blob, { binary: true }); bytes += blob.size; }
        else missing.push([exId(s), s.Name, groupKey(s), "couldn't download (try again later)"]);
        done++;
        const left = done ? Math.round((Date.now() - t0) / done * (withPhoto.length - done) / 1000) : 0;
        exBusy("Downloading photos…", `${done.toLocaleString("en-IN")} of ${withPhoto.length.toLocaleString("en-IN")} · ${(bytes / 1048576).toFixed(1)} MB${done < withPhoto.length ? ` · about ${left} s left` : ""}`, 5 + 85 * done / Math.max(1, withPhoto.length));
      }
    };
    exBusy("Downloading photos…", `0 of ${withPhoto.length}`, 5);
    await Promise.all(Array.from({ length: Math.min(6, Math.max(1, withPhoto.length)) }, worker));
    if (run !== exBusyRun) return;
    const head = `${schoolInfo.school_name || school} · ${exType === "staff" ? "Staff" : "Students"} · Session ${exSession()} · ${log.at} · ${log.by}\n` +
      `${withPhoto.length - missing.filter(m => m[3] !== "no photo").length} photos in this ZIP, ${missing.length} missing\n\nID\tName\t${exType === "staff" ? "Designation" : "Class"}\tWhy\n`;
    zip.file("missing_photos.txt", head + (missing.length ? missing.map(m => m.map(x => String(x || "")).join("\t")).join("\n") : "(nobody: every photo is in the ZIP)") + "\n");
    exBusy("Making the ZIP file…", "Almost done", 92);
    const blob = await zip.generateAsync({ type: "blob", compression: "STORE" }, m => exBusy("Making the ZIP file…", `${Math.round(m.percent)}%`, 92 + m.percent * 0.08));
    if (run !== exBusyRun) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = exFileBase() + "_photos.zip";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(a.href); } catch (err) { /* ignore */ } }, 60000);
    exBusy(null);
    const failed = missing.filter(m => m[3] !== "no photo").length;
    showToast(`Photos ready: ${withPhoto.length - failed} in the ZIP${missing.length ? `, ${missing.length} listed in missing_photos.txt` : ""} (recorded)`, failed ? "error" : "success");
    renderSmartTable(); exDrawTags();
  } catch (err) {
    console.error(err);
    exBusy(null);
    exMsg("The photos ZIP couldn't be made. Try again (or fewer classes at a time).");
  } finally {
    exExporting = false;
  }
}

loadStudents();
