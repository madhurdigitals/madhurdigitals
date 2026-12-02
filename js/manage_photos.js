/* =============================================
   manage_photos.js  (P2d.1 redesign)
   - Grid: search name or ID, Class-Section, All / Missing / With photo; class → name order.
   - One student at a time: Prev / Next through the list as filtered, Find in this list, Take photo /
     Upload / Remove. A photo just added keeps its place in the list until the filters change.
   - Many photos at once: files, a folder or a ZIP. Names: the ID, or the ID then a space, _ , - or (.
     Same student twice → pick one. Not matched → assign. Replace all / Skip all. 3 at a time. Retry failed.
   ============================================= */

let school      = sessionStorage.getItem("school");
let school_name = sessionStorage.getItem("school_name");
const displayName = school_name || school;
document.getElementById("schoolName").innerText    = displayName;
document.getElementById("schoolNameTop").innerText = displayName;

let students   = [];
let phRow = null;      // this school's settings row (its fields)
let studentMap = {};   // Student_ID -> student object, for fast lookup
let stagedNew       = [];   // { file, student }               (kept for older code; filled from phItems)
let stagedConflict  = [];   // { file, student, decision }
let stagedUnmatched = [];   // { file, filenameId }

/* ── 🎓 Students | 👩‍🏫 Staff (staff S3a) ── */
let photoType = "students";
let pIdKey    = "Student_ID";
const pKey = id => String(id === undefined || id === null ? "" : id).trim().toLowerCase();   // S-60001 = s-60001
const phEsc = v => String(v === undefined || v === null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const phVal = v => String(v === undefined || v === null ? "" : v).trim();

function applyPhotoLabels(row) {
  const staff = photoType === "staff";
  const heading = document.querySelector(".heading-wrapper");
  if (heading && typeof rtRenderTabs === "function") rtRenderTabs(heading, row, () => { cancelStaging(); closeSinglePhotoPopup(); phResetFilters(); loadStudents(); });
  const set = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };
  set("statTotalLbl", staff ? "Total Staff" : "Total Students");
  set("gridTitle", staff ? "👩‍🏫 Staff" : "🎓 Students");
  set("bulkHint", staff ? "File name = the Staff ID only: <code>S-60001.jpg</code>, <code>.jpeg</code> or <code>.png</code>."
                        : "File name = the Student ID only: <code>80205.jpg</code>, <code>80205.jpeg</code> or <code>80205.png</code>.");
  set("phTileAllLbl", staff ? "All staff" : "All students");
  phClassBtnText();
}

// Line under a name: class + father for students, designation + category for staff
function personLine(s) {
  if (photoType === "staff") return [s.Designation, s.Category].filter(Boolean).join(" • ");
  const classSection = s.Section ? `${s.Class}-${s.Section}` : (s.Class || "");
  const fatherName = s["Father's Name"] || s["Fathers_Name"] || s["Father_Name"] || "";
  return `${classSection ? `Class ${classSection}` : ""}${fatherName ? ` • S/D/O ${fatherName}` : ""}`;
}
function phGroupOf(s) {
  if (photoType === "staff") return phVal(s.Designation);
  const c = phVal(s.Class), sec = phVal(s.Section);
  return sec ? `${c}-${sec}` : c;
}
function phShort(s) { return [phGroupOf(s), s[pIdKey]].filter(Boolean).join(" · "); }

function showToast(msg, type) {
  const t = document.getElementById("toast");
  if (!t) return;
  t.innerText = msg;
  t.className = "toast" + (type ? " toast-" + type : "");
  t.style.display = "block";
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => t.style.display = "none", 2800);
}

/* ── LOAD ── */
async function loadStudents() {
  if (typeof schoolsData === "undefined" || !schoolsData || !schoolsData.length) schoolsData = await getSchools();
  const row = typeof rtSchoolRow === "function" ? rtSchoolRow(schoolsData, school) : null;
  photoType = typeof rtCurrentType === "function" ? rtCurrentType(row) : "students";
  phRow = row;
  pIdKey = photoType === "staff" ? "Staff_ID" : "Student_ID";
  applyPhotoLabels(row);

  const raw = photoType === "staff" ? await getStaff(school) : await getStudents(school);
  if (!Array.isArray(raw)) { students = []; studentMap = {}; phBuildClassList(); updateStats(); renderPhotoGrid(); showToast((raw && raw.error) || "Could not load", "error"); return; }
  if (!raw || raw.length === 0) return;

  const headers = raw[0];
  students = raw.slice(1).map(row => {
    let obj = {};
    headers.forEach((h, i) => obj[h] = row[i]);
    return obj;
  });

  studentMap = {};
  students.forEach(s => { studentMap[pKey(s[pIdKey])] = s; });

  phBuildClassList();
  updateStats();
  renderPhotoGrid();
  phLoadLog();
}

loadStudents();
(function () { const v = phGetView(); document.getElementById("phViewCards").setAttribute("aria-pressed", v === "cards" ? "true" : "false"); document.getElementById("phViewTable").setAttribute("aria-pressed", v === "table" ? "true" : "false"); })();

function updateStats() {
  const total   = students.length;
  const withPic = students.filter(s => s["Photo_Link"]).length;
  document.getElementById("statTotal").innerText      = total;
  document.getElementById("statWithPhoto").innerText   = withPic;
  document.getElementById("statMissing").innerText     = total - withPic;
}

/* ── FILTERS + ORDER ── */
let phShowMode = "all";                 // all | missing | with
let phJust = new Set();                 // photos added since the filters last changed: they keep their place
let phList = [];                        // the ids shown, in order (Prev / Next go through these)

function phClassRank(s) {
  const list = (typeof CONFIG !== "undefined" && Array.isArray(CONFIG.classes) ? CONFIG.classes : []).map(c => String(c).toLowerCase());
  const i = list.indexOf(phVal(s.Class).toLowerCase());
  return i === -1 ? list.length : i;
}
function phCompare(a, b) {
  const n = (x, y) => x.localeCompare(y, undefined, { numeric: true, sensitivity: "base" });
  if (photoType === "staff") return n(phVal(a.Category), phVal(b.Category)) || n(phVal(a.Designation), phVal(b.Designation)) || n(phVal(a.Name), phVal(b.Name));
  return (phClassRank(a) - phClassRank(b)) || n(phVal(a.Class), phVal(b.Class)) || n(phVal(a.Section), phVal(b.Section)) || n(phVal(a.Name), phVal(b.Name));
}
// P2d.3: Class-Section is a tick list (several at once). Staff: Designation.
let phClasses = new Set();
function phBuildClassList() {
  const box = document.getElementById("phClassList");
  if (!box) return;
  const seen = new Map(), miss = new Map();
  students.slice().sort(phCompare).forEach(s => { const g = phGroupOf(s); if (!g) return; seen.set(g, (seen.get(g) || 0) + 1); if (!s["Photo_Link"]) miss.set(g, (miss.get(g) || 0) + 1); });
  phClasses = new Set([...phClasses].filter(g => seen.has(g)));
  const who = n => photoType === "staff" ? `${n} staff` : `${n} student${n === 1 ? "" : "s"}`;
  // P2d.5: "2-A   25 students · 10 photos missing" (or "✓ all have photos")
  box.innerHTML = seen.size ? [...seen].map(([g, n]) => { const m = miss.get(g) || 0;
      return `<label class="md-ph__tick md-ph__cls"><input type="checkbox" value="${phEsc(g)}" ${phClasses.has(g) ? "checked" : ""} onchange="phTickClass(this.value, this.checked)"> <span class="md-ph__clsname">${phEsc(g)}</span>
        <span class="md-ph__clsnums">${who(n)} · ${m ? `<b class="md-ph__clsmiss">${m} photo${m === 1 ? "" : "s"} missing</b>` : `<b class="md-ph__clsok">✓ all have photos</b>`}</span></label>`; }).join("")
                         : `<div class="md-ph__ddnone">No classes yet</div>`;
  phClassBtnText();
  phBuildMore();
}
function phClassBtnText() {
  const b = document.getElementById("phClassBtn"); if (!b) return;
  const all = photoType === "staff" ? "All designations" : "All classes";
  const list = [...phClasses];
  b.textContent = (list.length === 0 ? all : list.length <= 2 ? list.join(", ") : `${list.length} ${photoType === "staff" ? "designations" : "classes"}`) + " ▾";
}
function phTickClass(g, on) { if (on) phClasses.add(g); else phClasses.delete(g); phClassBtnText(); phFiltersChanged(); }
function phToggleClassList(force) {
  const l = document.getElementById("phClassList"), b = document.getElementById("phClassBtn");
  if (!l) return;
  const open = typeof force === "boolean" ? force : l.hidden;
  l.hidden = !open; b.setAttribute("aria-expanded", open ? "true" : "false");
}
// More filters: Missing (each field of this school) and Added by
let phMissing = new Set();
function phMissFields() { return phSchoolFields().filter(f => !/^(name|class|designation)$/i.test(f)); }
function phBuildMore() {
  const t = document.getElementById("phMissingTicks"), by = document.getElementById("phAddedBy");
  if (!t || !by) return;
  const fields = phMissFields();
  phMissing = new Set([...phMissing].filter(f => fields.includes(f)));
  t.innerHTML = fields.length ? fields.map(f => { const n = students.filter(s => !phFieldVal(s, f)).length;
      return `<label class="md-ph__tick"><input type="checkbox" value="${phEsc(f)}" ${phMissing.has(f) ? "checked" : ""} onchange="phTickMissing(this.value, this.checked)"> <span>${phEsc(f)}</span> <span class="md-ph__count">(${n})</span></label>`; }).join("")
    : `<div class="md-ph__ddnone">No other fields</div>`;
  const keep = by.value, people = [...new Set(students.map(s => phVal(s.Added_By)).filter(Boolean))].sort();
  by.innerHTML = `<option value="">Anyone</option>` + people.map(p => `<option value="${phEsc(p)}">${phEsc(p)}</option>`).join("");
  by.value = people.includes(keep) ? keep : "";
}
function phTickMissing(f, on) { if (on) phMissing.add(f); else phMissing.delete(f); phFiltersChanged(); }
function phToggleFilt(force) {
  const p = document.getElementById("phFiltPanel"), b = document.getElementById("phFiltBtn");
  if (!p) return;
  const open = typeof force === "boolean" ? force : p.hidden;
  p.hidden = !open; b.setAttribute("aria-expanded", open ? "true" : "false");
  if (!open && b.focus) b.focus();
}
function phSetShow(mode) {
  phShowMode = mode === "missing" || mode === "with" ? mode : "all";
  document.querySelectorAll(".md-ph__tile").forEach(b => b.setAttribute("aria-pressed", b.dataset.show === phShowMode ? "true" : "false"));
  const cb = document.getElementById("missingOnlyToggle"); if (cb) cb.checked = phShowMode === "missing";
  phFiltersChanged();
}
function phFiltersChanged() { phJust = new Set(); phShown = PH_PAGE; renderPhotoGrid(); }
function phResetFilters() {
  const s = document.getElementById("searchPhotoName"); if (s) s.value = "";
  phClasses = new Set(); phMissing = new Set();
  document.querySelectorAll("#phClassList input, #phMissingTicks input").forEach(x => { x.checked = false; });
  const by = document.getElementById("phAddedBy"); if (by) by.value = "";
  phClassBtnText(); phShown = PH_PAGE;
  phShowMode = "all";
  document.querySelectorAll(".md-ph__tile").forEach(b => b.setAttribute("aria-pressed", b.dataset.show === "all" ? "true" : "false"));
  const cb = document.getElementById("missingOnlyToggle"); if (cb) cb.checked = false;
  phJust = new Set();
}
function phMatches(s, q) {
  if (!q) return true;
  if (/^[sS]?-?\d+$/.test(q) && /\d/.test(q)) {                    // digits: an ID ending with them (S- optional for staff)
    const id = pKey(s[pIdKey]), d = q.toLowerCase().replace(/^s-?/, "");
    if (id.endsWith(d) || id === q.toLowerCase()) return true;
  }
  return phVal(s.Name).toLowerCase().includes(q.toLowerCase());
}
function phFiltered() {
  const q = (document.getElementById("searchPhotoName").value || "").trim();
  const by = document.getElementById("phAddedBy") ? document.getElementById("phAddedBy").value : "";
  // older code ticks #missingOnlyToggle directly
  const cb = document.getElementById("missingOnlyToggle");
  if (cb && cb.checked && phShowMode === "all") phShowMode = "missing";
  return students.filter(s => {
    if (!phMatches(s, q)) return false;
    if (phClasses.size && !phClasses.has(phGroupOf(s))) return false;
    for (const f of phMissing) if (phFieldVal(s, f) && !phJust.has(pKey(s[pIdKey]))) return false;   // a detail just filled in keeps its place
    if (by && phVal(s.Added_By) !== by) return false;
    const id = pKey(s[pIdKey]), has = !!s["Photo_Link"];
    if (phShowMode === "missing" && has && !phJust.has(id)) return false;
    if (phShowMode === "with" && !has) return false;
    return true;
  }).sort(phCompare);
}

/* ── PHOTO GRID ── */
let phSaving = new Set(), phFailed = new Map();   // id -> File that did not save (Retry)
let phCount = { saved: 0, failed: 0 };
// P2d.3: big schools: 120 at a time, then "Show more"
const PH_PAGE = 120;
let phShown = PH_PAGE;
function phShowMore() { phShown += PH_PAGE * 2; renderPhotoGrid(); }
function renderPhotoGrid() {
  const list = phFiltered();
  phList = list.map(s => pKey(s[pIdKey]));
  const page = list.slice(0, phShown);
  const grid = document.getElementById("photoGrid");
  grid.innerHTML = page.map(s => {
    const id = pKey(s[pIdKey]), hasPhoto = !!s["Photo_Link"];
    const state = phSaving.has(id) ? "saving" : phFailed.has(id) ? "failed" : phJust.has(id) ? "just" : hasPhoto ? "" : "missing";
    const thumb = hasPhoto
      ? `<img src="${getPhotoUrl(s["Photo_Link"], 'w_200,h_200,c_fill')}" alt="" loading="lazy">`
      : `<div class="no-photo-box">No photo</div>`;
    const tag = state === "saving" ? `<span class="md-ph__tag is-saving">Saving…</span>`
              : state === "failed" ? `<span class="md-ph__tag is-failed">Not saved · Retry</span>`
              : state === "just" ? `<span class="md-ph__tag is-just">✓ Just added</span>`
              : state === "missing" ? `<span class="md-ph__tag is-missing">No photo</span>` : "";
    return `
      <button type="button" class="photo-card ${state ? "is-" + state : ""} ${hasPhoto ? "" : "missing"}${singlePhotoStudentId && pKey(singlePhotoStudentId) === id ? " is-current" : ""}" data-id="${phEsc(id)}" onclick="openSinglePhotoPopup(${phEsc(JSON.stringify(String(s[pIdKey])))})"
        aria-label="${phEsc(phVal(s.Name))}, ${phEsc(phShort(s))}${hasPhoto ? "" : ", no photo"}">
        ${thumb}
        <span class="pc-name">${phEsc(phVal(s.Name) || "(no name)")}</span>
        <span class="pc-id">${phEsc(phShort(s))}</span>
        ${tag}
      </button>`;
  }).join("");
  phRenderTable(page);
  const left = list.length - page.length;
  const mw = document.getElementById("phMoreWrap"), mb = document.getElementById("phShowMore");
  if (mw) { mw.hidden = left <= 0; if (mb) mb.textContent = `Show more (${left.toLocaleString()} left)`; }
  const view = phGetView();
  grid.hidden = view !== "cards";
  const tw = document.getElementById("phTableWrap"); if (tw) tw.hidden = view !== "table" || !list.length;
  const empty = document.getElementById("phEmpty");
  if (empty) { empty.hidden = !!list.length || !students.length; empty.textContent = list.length ? "" : "No one matches these filters."; }
  phRenderTotals(list.length);
  if (singlePhotoStudentId) phRenderPanel();
}
function phRenderTotals(shown) {
  const total = students.length, withPic = students.filter(s => s["Photo_Link"]).length, missing = total - withPic;
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v.toLocaleString(); };
  set("phTileAll", total); set("phTileWith", withPic); set("phTileMiss", missing);
  const who = photoType === "staff" ? "staff" : (total === 1 ? "student" : "students");
  const el = document.getElementById("phTotals");
  if (el) el.innerHTML = `<b>Showing ${shown.toLocaleString()}</b> of ${total.toLocaleString()} ${who}`;
  // what is on, each with ✕; and Clear filters
  const q = (document.getElementById("searchPhotoName").value || "").trim();
  const by = document.getElementById("phAddedBy") ? document.getElementById("phAddedBy").value : "";
  const js = v => phEsc(JSON.stringify(String(v)));
  const chip = (text, code) => `<span class="md-ph__chip">${phEsc(text)}<button type="button" onclick="${code}" aria-label="Remove ${phEsc(text)}">✕</button></span>`;
  let html = "";
  if (phShowMode !== "all") html += chip(phShowMode === "missing" ? "Missing photos" : "With photo", "phSetShow('all')");
  [...phClasses].forEach(g => { html += chip((photoType === "staff" ? "" : "Class ") + g, `phUntickClass(${js(g)})`); });
  [...phMissing].forEach(f => { html += chip(`No ${f}`, `phUntickMissing(${js(f)})`); });
  if (by) html += chip(`Added by ${by}`, "phClearBy()");
  if (q) html += chip(`Search "${q}"`, "phClearSearch()");
  if (html) html += `<button type="button" class="md-rec__link" onclick="phClearAll()">Clear filters</button>`;
  const c = document.getElementById("phChips"); if (c) c.innerHTML = html;
  const fb = document.getElementById("phFiltBtn");
  if (fb) { const n = phMissing.size + (by ? 1 : 0); fb.textContent = n ? `More filters (${n})` : "More filters"; }
  // P2d.3: the button says what it does - the students WITHOUT a photo in this list; "all" is the small link
  const list = phList.map(id => studentMap[id]);
  const miss = list.filter(s => s && !s["Photo_Link"]).length;
  const st = document.getElementById("phStart"), sa = document.getElementById("phStartAll");
  if (st) {
    st.hidden = !miss;
    st.textContent = `📷 Take photos: ${miss.toLocaleString()} missing`;
  }
  if (sa) { sa.hidden = !shown || (miss === shown); sa.textContent = `Review all ${shown.toLocaleString()}`; sa.title = "Go through everyone shown, with or without a photo (for retakes)"; }
}
function phUntickClass(g) { phClasses.delete(g); const x = [...document.querySelectorAll("#phClassList input")].find(i => i.value === g); if (x) x.checked = false; phClassBtnText(); phFiltersChanged(); }
function phUntickMissing(f) { phMissing.delete(f); const x = [...document.querySelectorAll("#phMissingTicks input")].find(i => i.value === f); if (x) x.checked = false; phFiltersChanged(); }
function phClearBy() { const by = document.getElementById("phAddedBy"); if (by) by.value = ""; phFiltersChanged(); }
function phClearClass() { phClasses = new Set(); document.querySelectorAll("#phClassList input").forEach(x => { x.checked = false; }); phClassBtnText(); phFiltersChanged(); }
function phClearSearch() { const s = document.getElementById("searchPhotoName"); if (s) s.value = ""; phFiltersChanged(); }
function phClearAll() { phResetFilters(); renderPhotoGrid(); }

/* ── Cards / Table (remembered per device, like Records; filters are not remembered) ── */
function phIsPhone() { return !!(window.matchMedia && window.matchMedia("(max-width: 699px)").matches); }
function phViewKey() { return phIsPhone() ? "mdPhView:phone" : "mdPhView"; }
function phGetView() { let v = ""; try { v = localStorage.getItem(phViewKey()) || ""; } catch (e) { v = ""; } return v === "table" ? "table" : "cards"; }
function phSetView(v) {
  try { localStorage.setItem(phViewKey(), v === "table" ? "table" : "cards"); } catch (e) { /* private mode */ }
  document.getElementById("phViewCards").setAttribute("aria-pressed", phGetView() === "cards" ? "true" : "false");
  document.getElementById("phViewTable").setAttribute("aria-pressed", phGetView() === "table" ? "true" : "false");
  renderPhotoGrid();
}
// the third and fourth columns: class + father's name (students), designation + category (staff)
function phFatherKey() { const k = students.length ? Object.keys(students[0]).find(h => /father/i.test(h)) : ""; return k || ""; }
function phStatusHtml(id, s) {
  if (phSaving.has(id)) return `<span class="md-ph__tag is-saving">Saving…</span>`;
  if (phFailed.has(id)) return `<span class="md-ph__tag is-failed">Not saved · Retry</span>`;
  if (phJust.has(id)) return `<span class="md-ph__tag is-just">✓ Just added</span>`;
  return s["Photo_Link"] ? `<span class="md-ph__has">Has photo</span>` : `<span class="md-ph__tag is-missing">No photo</span>`;
}
function phRenderTable(list) {
  const head = document.getElementById("phTableHead"), body = document.getElementById("phTableBody");
  if (!head || !body) return;
  const staff = photoType === "staff", fk = phFatherKey();
  head.innerHTML = `<tr><th>Photo</th><th>Name</th><th>${staff ? "Staff ID" : "Student ID"}</th><th>${staff ? "Designation" : "Class"}</th><th>${staff ? "Category" : "Father's name"}</th><th>Photo</th></tr>`;
  body.innerHTML = list.map(s => {
    const id = pKey(s[pIdKey]), js = phEsc(JSON.stringify(String(s[pIdKey])));
    const thumb = s["Photo_Link"] ? `<img class="md-ph__thumb" src="${getPhotoUrl(s["Photo_Link"], "w_80,h_80,c_fill")}" alt="" loading="lazy">` : `<span class="md-ph__thumb md-ph__thumb--none">No photo</span>`;
    return `<tr data-id="${phEsc(id)}" class="${singlePhotoStudentId && pKey(singlePhotoStudentId) === id ? "is-current" : ""}" onclick="openSinglePhotoPopup(${js})">
      <td>${thumb}</td>
      <td><button type="button" class="md-ph__name" onclick="event.stopPropagation(); openSinglePhotoPopup(${js})">${phEsc(phVal(s.Name) || "(no name)")}</button></td>
      <td>${phEsc(s[pIdKey])}</td>
      <td>${phEsc(phGroupOf(s))}</td>
      <td>${phEsc(staff ? phVal(s.Category) : (fk ? phVal(s[fk]) : ""))}</td>
      <td>${phStatusHtml(id, s)}</td></tr>`;
  }).join("");
}
document.getElementById("searchPhotoName").addEventListener("input", phFiltersChanged);

/* ── ONE STUDENT AT A TIME ── */
let singlePhotoStudentId = null;
let phBack = null;                       // where Find came from (↩ Back)

// P2d.3: the panel goes through a list fixed when it opens: the missing ones of this list ("Take photos: N missing"),
// all of this list ("or go through all"), or - opened from a card - the list as shown. Saving a photo never moves it.
let phSess = { ids: [], kind: "list" };
function phStart(kind) {
  const ids = kind === "all" ? phList.slice() : phList.filter(id => studentMap[id] && !studentMap[id]["Photo_Link"]);
  if (!ids.length) return;
  phSess = { ids, kind: kind === "all" ? "all" : "missing" };
  phBack = null;
  openSinglePhotoPopup(studentMap[ids[0]][pIdKey], true);
}
function openSinglePhotoPopup(studentId, keepList) {
  const student = studentMap[pKey(studentId)];
  if (!student) return;
  const p = document.getElementById("singlePhotoPopup");
  const wasOpen = !p.hidden;
  if (!wasOpen && !keepList) phSess = { ids: phList.slice(), kind: "list" };
  singlePhotoStudentId = String(student[pIdKey]);
  p.hidden = false; p.classList.add("active");
  document.body.classList.add("md-ph--panel");
  document.getElementById("singlePhotoFile").value = "";
  phRenderPanel();
  if (!wasOpen) { const t = document.getElementById("phTake"); if (t && t.focus) t.focus(); }
}
function closeSinglePhotoPopup() {
  const p = document.getElementById("singlePhotoPopup");
  if (p) { p.hidden = true; p.classList.remove("active"); }
  document.body.classList.remove("md-ph--panel");
  phFindClose();
  const was = singlePhotoStudentId;
  singlePhotoStudentId = null;
  if (was) { const c = document.querySelector(`.photo-card[data-id="${typeof CSS !== "undefined" && CSS.escape ? CSS.escape(pKey(was)) : pKey(was)}"]`); if (c && c.focus) c.focus(); }
}
function phRenderPanel() {
  const id = pKey(singlePhotoStudentId), s = studentMap[id];
  if (!s) return;
  document.getElementById("singlePhotoTitle").textContent = phVal(s.Name) || "(no name)";
  document.getElementById("phPanelSub").textContent = [phGroupOf(s), (photoType === "staff" ? "Staff ID " : "ID ") + s[pIdKey]].filter(Boolean).join(" · ");
  phRenderFacts(s);
  const L = phSess.ids, i = L.indexOf(id);
  document.getElementById("phPos").textContent = i === -1 ? "Not in your list" : `${i + 1} of ${L.length}${phSess.kind === "missing" ? " missing" : ""}`;
  document.getElementById("phPos").classList.toggle("is-out", i === -1);
  const img = document.getElementById("singlePhotoPreview"), none = document.getElementById("phNoPic");
  if (s["Photo_Link"]) { img.src = getPhotoUrl(s["Photo_Link"], "w_400,h_400,c_fill"); img.hidden = false; none.hidden = true; }
  else { img.removeAttribute("src"); img.hidden = true; none.hidden = false; }
  document.getElementById("phRemove").hidden = !s["Photo_Link"] || !phCanRemove();
  const by = document.getElementById("phPhotoBy"); if (by) by.innerHTML = phLogLine(id, s);
  document.getElementById("phTake").textContent = s["Photo_Link"] ? "📷 Take new photo" : "📷 Take photo";
  const st = document.getElementById("phStatus");
  st.className = "md-ph__status";
  if (phSaving.has(id)) { st.textContent = "Saving…"; st.classList.add("is-saving"); }
  else if (phFailed.has(id)) { st.innerHTML = `Not saved. <button type="button" class="md-rec__link md-ph__retry" onclick="phRetry()">Retry</button>`; st.classList.add("is-failed"); }
  else if (phJust.has(id)) { st.textContent = "✓ Saved"; st.classList.add("is-just"); }
  else st.textContent = "";
  document.getElementById("phPrev").disabled = i <= 0;
  document.getElementById("phNext").disabled = i === -1 || i >= L.length - 1;
  const run = document.getElementById("phRun");
  run.innerHTML = (phCount.saved || phCount.failed)
    ? `This time: <b class="md-ph__ok">✓ ${phCount.saved} saved</b>${phCount.failed ? ` · <b class="md-ph__bad">✖ ${phCount.failed} not saved</b>` : ""}` : "";
  if (phBack && phBack !== id && studentMap[phBack]) run.innerHTML += ` <button type="button" class="md-rec__link" onclick="phGoBack()">↩ Back to ${phEsc(phVal(studentMap[phBack].Name))}</button>`;
}
// P2d.2: who is this - Father's name and DOB (staff: Category and Phone) at once; every other field under More details
function phSchoolFields() {
  if (photoType === "staff") return ["Category", "Designation"].concat(typeof rtStaffFields === "function" && phRow ? rtStaffFields(phRow) : []);
  return String((phRow && phRow.fields) || "").split(",").map(f => f.trim()).filter(Boolean);
}
const phIsAddress = f => /address/i.test(f);                        // P2d.5: the address is never listed on this page
const phIsContact = f => /phone|mobile|contact|whats\s*app/i.test(f); // Phone No., Contact Number, WhatsApp Number…
function phFieldVal(s, label) { return phVal(typeof mdFieldValue === "function" ? mdFieldValue(s, label) : s[label]); }
// P2d.6: Remove needs Add or Manage (a Photos-only login can replace, not remove - the server checks too)
function phPerms() {
  let p = []; try { p = JSON.parse(sessionStorage.getItem("permissions") || "[]"); } catch (e) { p = String(sessionStorage.getItem("permissions") || "").split(","); }
  return (Array.isArray(p) ? p : []).map(x => String(x).trim());
}
function phCanRemove() { if (sessionStorage.getItem("role") === "admin") return true; const p = phPerms(); return p.includes("manage") || p.includes("add") || p.includes("all"); }
// who took each photo, and when (photo_log on the server)
let phLog = {};
async function phLoadLog() {
  phLog = {};
  try {
    const r = await apiGet({ action: "getPhotoLog", school: school, kind: photoType === "staff" ? "staff" : "student" });
    if (r && !r.error && typeof r === "object") phLog = r;
  } catch (e) { phLog = {}; }
  if (singlePhotoStudentId) phRenderPanel();
}
function phLogLine(id, s) {
  const l = phLog[id];
  if (!l || !s["Photo_Link"] || l.removed) return "";
  return `Photo by ${phEsc(l.by || "?")}${l.at ? ` · ${phEsc(String(l.at).split(" ")[0])}` : ""}`;
}
function phCanEdit() {                                               // ✎ Edit: only logins that can manage records
  if (sessionStorage.getItem("role") === "admin") return true;
  let p = []; try { p = JSON.parse(sessionStorage.getItem("permissions") || "[]"); } catch (e) { p = String(sessionStorage.getItem("permissions") || "").split(","); }
  p = (Array.isArray(p) ? p : []).map(x => String(x).trim());
  return p.includes("manage") && (photoType !== "staff" || p.includes("staff"));
}
let phMoreOpen = false;
function phRenderFacts(s) {
  const fields = phSchoolFields().filter(f => !/^(name|class|section|designation)$/i.test(f) && !phIsAddress(f));
  const top = photoType === "staff"
    ? fields.filter(f => /^category$/i.test(f) || phIsContact(f)).slice(0, 2)
    : fields.filter(f => /father/i.test(f) || /^(dob|date of birth)$/i.test(f)).slice(0, 2);
  const rest = fields.filter(f => !top.includes(f));
  const dl = list => list.map(f => { const v = phFieldVal(s, f); return `<dt>${phEsc(f)}</dt><dd${v ? "" : ' class="md-ph__blank"'}>${v ? phEsc(v) : "Missing"}</dd>`; }).join("");
  const extra = [];
  if (s.Added_By) extra.push(`<dt>Added by</dt><dd>${phEsc(s.Added_By)}</dd>`);
  document.getElementById("phFacts").innerHTML = dl(top);
  const more = document.getElementById("phMore"), btn = document.getElementById("phMoreBtn");
  more.innerHTML = dl(rest) + extra.join("");
  btn.hidden = !rest.length && !extra.length;
  more.hidden = !phMoreOpen || btn.hidden;
  const hidMiss = rest.filter(f => !phFieldVal(s, f)).length;
  btn.setAttribute("aria-expanded", phMoreOpen ? "true" : "false");
  btn.innerHTML = phMoreOpen ? "Less details ▴" : `More details ▾${hidMiss ? ` <span class="md-ph__hidmiss">· ${hidMiss} missing</span>` : ""}`;
  const eb = document.getElementById("phEditBtn"); if (eb) eb.hidden = !phCanEdit();
}
function phToggleMore() { phMoreOpen = !phMoreOpen; const s = studentMap[pKey(singlePhotoStudentId)]; if (s) phRenderFacts(s); }
function phStep(d) {
  const L = phSess.ids, i = L.indexOf(pKey(singlePhotoStudentId));
  const j = i + d;
  if (i === -1 || j < 0 || j >= L.length) return;
  phBack = null;
  openSinglePhotoPopup(studentMap[L[j]][pIdKey], true);
}
function phGoBack() { const b = phBack; phBack = null; if (b && studentMap[b]) openSinglePhotoPopup(studentMap[b][pIdKey], true); }
function phWho(s) { return `${phVal(s.Name)} · ${phShort(s)}`; }
function phTake() {
  const s = studentMap[pKey(singlePhotoStudentId)]; if (!s) return;
  const id = s[pIdKey];
  mdCameraOpen(f => phSaveChecked(id, f), phWho(s));
}
function phUpload() {
  const s = studentMap[pKey(singlePhotoStudentId)]; if (!s) return;
  const id = s[pIdKey];
  mdPhotoChoose(f => phSaveChecked(id, f), phWho(s));
}
function phRetry() { const id = pKey(singlePhotoStudentId), f = phFailed.get(id); if (f) phSave(studentMap[id][pIdKey], f); }
// P2d.3: a student who already has a photo: old and new side by side first (Replace / Keep current)
let phRepDone = null;
function phConfirmReplace(s, file) {
  return new Promise(resolve => {
    const box = document.getElementById("phReplace");
    if (!box) { resolve(true); return; }
    document.getElementById("phRepWho").textContent = `${phVal(s.Name)} · ${phShort(s)}`;
    document.getElementById("phRepOld").src = getPhotoUrl(s["Photo_Link"], "w_400,h_400,c_fill");
    const nu = document.getElementById("phRepNew");
    nu.src = (typeof URL !== "undefined" && URL.createObjectURL) ? URL.createObjectURL(file) : "";
    box.hidden = false;
    phRepDone = yes => { box.hidden = true; phRepDone = null; resolve(yes); const t = document.getElementById("phTake"); if (t && t.focus) t.focus(); };
    const y = document.getElementById("phRepYes"); if (y && y.focus) y.focus();
  });
}
async function phSaveChecked(studentId, file) {
  const s = studentMap[pKey(studentId)];
  if (!s || !file) return false;
  if (s["Photo_Link"] && !(await phConfirmReplace(s, file))) { showToast("Current photo kept"); return false; }
  return phSave(studentId, file);
}
// save one photo; the panel stays on this student (Next is pressed by the person)
async function phSave(studentId, file) {
  const id = pKey(studentId), s = studentMap[id];
  if (!s || !file) return false;
  const oldLink = s["Photo_Link"] || "";
  phSaving.add(id); phFailed.delete(id);
  renderPhotoGrid();
  try {
    // new photo first; the old one is removed only after the new one is saved
    const link = await replacePhotoSafely(file, sessionStorage.getItem("school_id"), school, s[pIdKey], oldLink, photoType === "staff");
    s["Photo_Link"] = link;
    phLog[id] = { by: sessionStorage.getItem("username") || "", at: phNowText(), removed: false };
    phSaving.delete(id); phJust.add(id); phCount.saved++;
    phBuildClassList();
    if (pKey(singlePhotoStudentId) !== id) showToast(`Photo saved: ${phVal(s.Name)}`, "success");   // the open panel already says "✓ Saved"
    return true;
  } catch (err) {
    phSaving.delete(id); phFailed.set(id, file); phCount.failed++;
    showToast("Photo NOT saved: " + (err.message || "upload failed") + (oldLink ? " — the current photo is kept" : ""), "error");
    return false;
  } finally {
    updateStats(); renderPhotoGrid();
  }
}
function phNowText() { const d = new Date(), p = n => String(n).padStart(2, "0"); return `${p(d.getDate())}/${d.getMonth() + 1}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`; }
// older code: a file put into #singlePhotoFile is saved
async function uploadSinglePhoto() {
  const file = document.getElementById("singlePhotoFile").files[0];
  if (!file) { showToast("Select a photo first", "error"); return; }
  const ok = await phSave(singlePhotoStudentId, file);
  if (ok) document.getElementById("singlePhotoFile").value = "";
}
async function phRemove() {
  const id = pKey(singlePhotoStudentId), s = studentMap[id];
  if (!s || !s["Photo_Link"] || !phCanRemove()) return;
  if (!confirm(`Remove the photo of ${s[pIdKey]} ${phVal(s.Name)}?\n\nThe photo file is deleted too.`)) return;
  const old = s["Photo_Link"];
  try {
    await mdPhotoRemoveSaved(school, s[pIdKey], old, photoType === "staff");
    s["Photo_Link"] = ""; phJust.delete(id); delete phLog[id];
    showToast("Photo removed", "success");
  } catch (err) { showToast("Photo NOT removed: " + (err.message || "no answer from the server"), "error"); }
  updateStats(); renderPhotoGrid();
}

/* Find in this list: nothing moves until a name is picked (↑ ↓ Enter, or click) */
let phFindItems = [], phFindAt = -1, phFindWide = false, phFindWideShown = false;
function phFindClose() {
  const l = document.getElementById("phFindList"), f = document.getElementById("phFind");
  if (l) { l.hidden = true; l.innerHTML = ""; }
  if (f) f.setAttribute("aria-expanded", "false");
  phFindItems = []; phFindAt = -1; phFindWide = false;
}
function phFindRender() {
  const f = document.getElementById("phFind"), l = document.getElementById("phFindList");
  const q = (f.value || "").trim();
  if (!q) { phFindClose(); return; }
  const inList = phSess.ids.filter(id => phMatches(studentMap[id], q));
  phFindWideShown = !inList.length && phFindWide;
  phFindItems = (phFindWideShown ? Object.keys(studentMap).filter(id => phMatches(studentMap[id], q)).sort((a, b) => phCompare(studentMap[a], studentMap[b])) : inList).slice(0, 8);
  if (phFindAt >= phFindItems.length) phFindAt = phFindItems.length - 1;
  const who = photoType === "staff" ? "staff" : "the whole school";
  l.innerHTML = (phFindWideShown ? `<li class="md-ph__findhead">Not in your list. In ${who}:</li>` : "") + (phFindItems.length
    ? phFindItems.map((id, i) => { const s = studentMap[id]; return `<li role="option" id="phFindOpt${i}" aria-selected="${i === phFindAt}" class="${i === phFindAt ? "is-on" : ""}" data-id="${phEsc(id)}"><b>${phEsc(phVal(s.Name))}</b> <span>${phEsc(phShort(s))}${s["Photo_Link"] ? " · has a photo" : ""}</span></li>`; }).join("")
    : phFindWideShown ? `<li class="md-ph__findnone">No one with that name or ID</li>`
    : `<li class="md-ph__findnone">Not in this list. <button type="button" class="md-rec__link" id="phFindWideBtn" onclick="phFindWideGo()">Search ${who}</button></li>`);
  l.hidden = false; f.setAttribute("aria-expanded", "true");
  f.setAttribute("aria-activedescendant", phFindAt >= 0 ? "phFindOpt" + phFindAt : "");
}
function phFindWideGo() { phFindWide = true; phFindAt = -1; phFindRender(); const f = document.getElementById("phFind"); if (f && f.focus) f.focus(); }
function phFindPick(id) {
  if (!id || !studentMap[id]) return;
  const from = pKey(singlePhotoStudentId);
  phFindClose();
  document.getElementById("phFind").value = "";
  if (from !== id) phBack = from;
  openSinglePhotoPopup(studentMap[id][pIdKey], true);
}
(function phWireFind() {
  const f = document.getElementById("phFind"), l = document.getElementById("phFindList");
  if (!f || !l) return;
  f.addEventListener("input", () => { phFindAt = -1; phFindRender(); });
  f.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (l.hidden) phFindRender();
      if (!phFindItems.length) return;
      phFindAt = e.key === "ArrowDown" ? Math.min(phFindItems.length - 1, phFindAt + 1) : Math.max(0, phFindAt - 1);
      phFindRender();
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (phFindItems.length) phFindPick(phFindItems[phFindAt >= 0 ? phFindAt : 0]);
      else if (!phFindWide && (f.value || "").trim()) phFindWideGo();
    } else if (e.key === "Escape" && !l.hidden) { e.preventDefault(); e.stopPropagation(); phFindClose(); }
  });
  l.addEventListener("mousedown", e => e.preventDefault());
  l.addEventListener("click", e => { const li = e.target.closest("li[data-id]"); if (li) phFindPick(li.dataset.id); });
})();
document.getElementById("singlePhotoPopup").addEventListener("click", e => { if (e.target.id === "singlePhotoPopup") closeSinglePhotoPopup(); });

/* ── P2d.4: Bulk photo upload opens when needed (button, or photos dragged onto the page) ── */
function phBulkPending() { return phBusy || phItems.some(it => it.status !== "done"); }
function phBulkShow(open) {
  const c = document.getElementById("phBulkCard"), b = document.getElementById("phBulkOpen");
  if (!c) return;
  if (!open && phBulkPending()) {
    if (phBusy) { showToast("Photos are still uploading. Wait for them to finish.", "error"); return; }
    if (!confirm("Close bulk photo upload? The photos waiting in the review are left out.")) return;
    cancelStaging();
  }
  c.hidden = !open;
  if (b) { b.hidden = !!open; b.setAttribute("aria-expanded", open ? "true" : "false"); }
  if (open) { if (c.scrollIntoView) c.scrollIntoView({ block: "nearest" }); const f = c.querySelector(".md-ph__bulkbtns .md-btn"); if (f && f.focus) f.focus(); }
  else if (b && b.focus) b.focus();
}
// photos dragged from the computer onto the page open it (they are dropped on the drop area as before)
document.addEventListener("dragenter", e => {
  const dt = e.dataTransfer;
  if (dt && [...(dt.types || [])].includes("Files")) { const c = document.getElementById("phBulkCard"); if (c && c.hidden) phBulkShow(true); }
});

/* ── P2d.5: ✎ Edit details - the same popup and rules as Manage Records (Photo is handled in the panel; no address here) ── */
function normalizeKey(str) { return String(str).toLowerCase().replace(/[^a-z0-9]/g, "_").replace(/_+/g, "_"); }
function formatDOB(value) {
  if (!value) return "";
  const str = value.toString().trim().replace(/-/g, "/"), digits = str.replace(/\D/g, "");
  if (digits.length === 8) return `${digits.substring(0, 2)}/${digits.substring(2, 4)}/${digits.substring(4, 8)}`;
  const parts = str.split("/");
  if (parts.length === 3) return `${String(parts[0]).padStart(2, "0")}/${String(parts[1]).padStart(2, "0")}/${parts[2]}`;
  return str;
}
function phCloseEdit() { const b = document.getElementById("editPopup"); if (b) b.style.display = "none"; const e = document.getElementById("phEditBtn"); if (e && e.focus) e.focus(); }
function phOpenEdit() {
  if (!phCanEdit()) return;
  const id = pKey(singlePhotoStudentId), s = studentMap[id];
  if (!s) return;
  const box = document.getElementById("editPopup");
  const staff = photoType === "staff", sid = s[pIdKey];
  let html = `<div class="school-header"><h3>${staff ? "Edit Staff Member" : "Edit Student"}</h3><span class="close-btn" onclick="phCloseEdit()">✖</span></div>
    <div class="form-row"><label>${staff ? "Staff ID" : "Student ID"}</label><input value="${phEsc(sid)}" disabled></div>`;
  if (staff) {
    html += `<div class="form-row"><label>Name *</label><input id="edit_name" value="${phEsc(s.Name)}"></div>
      <div class="form-row"><label>Category *</label>${categorySelectHtml("edit_category", s.Category)}</div>
      <div class="form-row"><label>Designation *</label><div style="flex:1;">${designationSelectHtml("edit_designation", s.Designation)}</div></div>`;
    (typeof rtStaffFields === "function" && phRow ? rtStaffFields(phRow) : []).filter(l => !phIsAddress(l)).forEach(label => {
      let v = phFieldVal(s, label); if (normalizeKey(label) === "dob") v = formatDOB(v);
      html += `<div class="form-row"><label>${phEsc(label)}</label>${staffFieldInput(label, "edit_" + normalizeKey(label), v)}</div>`;
    });
  } else {
    phSchoolFields().filter(f => !phIsAddress(f)).forEach(f => {
      const key = normalizeKey(f);
      let value = phFieldVal(s, f);
      if (key === "dob") value = formatDOB(value);
      html += `<div class="form-row"><label>${phEsc(f)}</label>`;
      if (key === "class") html += `<select id="edit_${key}">${mdOptionsHtml(CONFIG.classes, value)}</select>`;
      else if (key === "section") html += `<select id="edit_${key}">${mdOptionsHtml(CONFIG.sections, value)}</select>`;
      else if (key === "dob") html += `<input id="edit_${key}" value="${mdEsc(value)}" placeholder="DD/MM/YYYY" inputmode="numeric">`;
      else html += `<input id="edit_${key}" value="${mdEsc(value)}">`;
      html += `</div>`;
    });
  }
  html += `<div class="btn-group"><button class="submit-btn" id="phEditSave" onclick="phSaveEdit()">Save</button><button class="clear-btn" onclick="phCloseEdit()">Cancel</button></div>`;
  box.innerHTML = html;
  box.style.display = "block";
  if (typeof attachDOBFormatterAll === "function") attachDOBFormatterAll();
  if (typeof attachPhoneValidation === "function") attachPhoneValidation();
  const first = box.querySelector("input:not([disabled]), select"); if (first && first.focus) first.focus();
}
async function phSaveEdit() {
  const id = pKey(singlePhotoStudentId), s = studentMap[id];
  if (!s) return;
  const box = document.getElementById("editPopup");
  if (typeof mdTidyDobInput === "function") box.querySelectorAll('input[data-dob-bound="1"]').forEach(mdTidyDobInput);
  const problem = typeof mdFormProblem === "function" ? mdFormProblem(box) : "";   // R1: DOB and phone rules
  if (problem) { showToast(problem, "error"); return; }
  const btn = document.getElementById("phEditSave");
  const keys = Object.keys(s), put = (k, v) => { const h = keys.find(x => normalizeKey(x) === k); if (h) s[h] = v; };
  let res = null;
  if (photoType === "staff") {
    const name = (document.getElementById("edit_name").value || "").trim(), designation = designationValue("edit_designation");
    if (!name || !designation) { showToast("Name and Designation are required", "error"); return; }
    const data = { school: school, staff_id: s[pIdKey], name: name, category: document.getElementById("edit_category").value, designation: designation };
    (typeof rtStaffFields === "function" && phRow ? rtStaffFields(phRow) : []).filter(l => !phIsAddress(l)).forEach(label => {
      const k = normalizeKey(label); let v = (document.getElementById("edit_" + k)?.value || "").trim(); if (k === "dob") v = formatDOB(v); data[k] = v;
    });
    btn.disabled = true; btn.textContent = "⏳ Saving…";
    try { res = await updateStaff(data); } catch (e) { res = null; }
    if (res && !res.error) { put("name", data.name); put("category", data.category); put("designation", data.designation); Object.keys(data).forEach(k => put(k, data[k])); }
  } else {
    const params = new URLSearchParams({ action: "updateStudent", school: school, student_id: s[pIdKey], updated_by: sessionStorage.getItem("username") || "unknown" });
    const vals = {};
    phSchoolFields().filter(f => !phIsAddress(f)).forEach(f => {
      const k = normalizeKey(f), el = document.getElementById("edit_" + k); if (!el) return;
      let v = el.value || ""; if (k === "dob") v = formatDOB(v); params.append(k, v); vals[k] = v;
    });
    btn.disabled = true; btn.textContent = "⏳ Saving…";
    try { res = await (await fetch(`${API_URL}?${params.toString()}`)).json(); } catch (e) { res = null; }
    if (res && !res.error) Object.keys(vals).forEach(k => put(k, vals[k]));
  }
  if (!res || res.error) { btn.disabled = false; btn.textContent = "Save"; showToast("NOT saved: " + ((res && res.error) || "no answer from the server"), "error"); return; }
  phJust.add(id);                       // keeps its place in the list (a Missing filter may no longer match)
  phCloseEdit();
  showToast("Saved", "success");
  phBuildClassList(); renderPhotoGrid();
}

/* ── MANY PHOTOS AT ONCE ── */
const dropzone = document.getElementById("dropzone");
const bulkFileInput = document.getElementById("bulkFileInput");
let phItems = [];
let phSkipped = 0;                       // files that are not JPG / PNG (left out)                        // every photo in the review: { file, name, filenameId, student, decision, pick, crop, status, error, url }
const PH_IMG = /\.(jpe?g|png)$/i;                 // P2d.2: JPG, JPEG and PNG only
const phIsImage = f => PH_IMG.test(f.name || "");

dropzone.addEventListener("dragover", e => { e.preventDefault(); dropzone.classList.add("dragover"); });
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
dropzone.addEventListener("drop", e => {
  e.preventDefault();
  dropzone.classList.remove("dragover");
  phFromDrop(e.dataTransfer);
});
dropzone.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); bulkFileInput.click(); } });
bulkFileInput.addEventListener("change", () => handleFiles(bulkFileInput.files));
document.getElementById("phFolderInput").addEventListener("change", e => { handleFiles(e.target.files); e.target.value = ""; });
document.getElementById("phZipInput").addEventListener("change", e => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) phFromZip(f); });
if (!("webkitdirectory" in document.createElement("input"))) { const b = document.getElementById("phFolderBtn"); if (b) b.hidden = true; }

// a drop can hold files, folders (read through) and ZIP files
async function phFromDrop(dt) {
  const out = [], zips = [];
  const items = dt.items ? [...dt.items] : [];
  const entries = items.map(it => it.webkitGetAsEntry && it.webkitGetAsEntry()).filter(Boolean);
  if (entries.length) {
    const walk = entry => new Promise(res => {
      if (entry.isFile) entry.file(f => { (/\.zip$/i.test(f.name) ? zips : out).push(f); res(); }, () => res());
      else if (entry.isDirectory) {
        const r = entry.createReader(), all = [];
        const more = () => r.readEntries(list => { if (!list.length) Promise.all(all.map(walk)).then(res); else { all.push(...list); more(); } }, () => res());
        more();
      } else res();
    });
    await Promise.all(entries.map(walk));
  } else [...(dt.files || [])].forEach(f => (/\.zip$/i.test(f.name) ? zips : out).push(f));
  for (const z of zips) out.push(...await phUnzip(z));
  handleFiles(out);
}
async function phFromZip(file) { handleFiles(await phUnzip(file)); }
function phLoadZipLib() {
  if (window.JSZip) return Promise.resolve(window.JSZip);
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js";
    s.onload = () => window.JSZip ? res(window.JSZip) : rej(new Error("no JSZip"));
    s.onerror = () => rej(new Error("could not load"));
    document.head.appendChild(s);
  });
}
async function phUnzip(file) {
  let JSZip;
  try { JSZip = await phLoadZipLib(); }
  catch (e) { showToast("ZIP files can't be opened right now (no internet?). Choose the folder or the photos instead.", "error"); return []; }
  try {
    const zip = await JSZip.loadAsync(file), out = [];
    const types = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };
    for (const e of Object.values(zip.files)) {
      if (e.dir || /(^|\/)(__MACOSX|\.)/.test(e.name)) continue;
      if (!PH_IMG.test(e.name)) { phSkipped++; continue; }
      const blob = await e.async("blob"), base = e.name.split("/").pop(), ext = base.split(".").pop().toLowerCase();
      out.push(new File([blob], base, { type: types[ext] || "image/jpeg" }));
    }
    if (!out.length) showToast("No JPG or PNG photos found in that ZIP file", "error");
    return out;
  } catch (e) { showToast("That ZIP file could not be opened", "error"); return []; }
}
// P2d.2: the file name must be the ID only (80205.jpg, S-60001.png). Anything else goes to "Not matched" (assign it).
function phMatchName(fileName) {
  const base = String(fileName || "").replace(/\.[^/.]+$/, "").trim();
  const whole = pKey(base);
  return { id: studentMap[whole] ? whole : null, base };
}
function handleFiles(fileList) {
  const all = Array.from(fileList || []).filter(f => !/(^|\/)\./.test(f.name || ""));   // hidden system files are ignored
  const files = all.filter(phIsImage);
  phSkipped += all.length - files.length;
  if (files.length === 0) { if (all.length) showToast("No JPG or PNG photos found there", "error"); if (phItems.length) renderStaging(); return; }
  phItems = phItems.filter(it => it.status !== "done");          // a new batch starts after the last one finished
  files.forEach(file => {
    const m = phMatchName(file.name);
    phItems.push({ file, name: file.name, filenameId: m.base, student: m.id ? studentMap[m.id] : null, decision: "skip", pick: false, crop: null, status: "", error: "" });
  });
  document.getElementById("resultSummary").style.display = "none";
  const card = document.getElementById("phBulkCard"); if (card && card.hidden) phBulkShow(true);
  renderStaging();
}
function phUrl(it) {
  const f = it.crop || it.file;
  if (it._for !== f) { if (it.url && typeof URL !== "undefined" && URL.revokeObjectURL) try { URL.revokeObjectURL(it.url); } catch (e) { /* fine */ } it.url = URL.createObjectURL(f); it._for = f; }
  return it.url;
}
// the groups of the review, worked out from phItems every time
function phGroups() {
  const live = phItems.filter(it => it.status !== "done");
  const byId = new Map();
  live.filter(it => it.student && it.status !== "failed").forEach(it => { const id = pKey(it.student[pIdKey]); if (!byId.has(id)) byId.set(id, []); byId.get(id).push(it); });
  const dups = [], fresh = [], conflict = [];
  byId.forEach(list => {
    if (list.length > 1) dups.push(list);
    else if (list[0].student["Photo_Link"]) conflict.push(list[0]);
    else fresh.push(list[0]);
  });
  return { dups, fresh, conflict, unmatched: live.filter(it => !it.student), failed: live.filter(it => it.status === "failed") };
}
function phToUpload() {
  const g = phGroups(), out = [];
  g.fresh.forEach(it => out.push(it));
  g.conflict.forEach(it => { if (it.decision === "replace") out.push(it); });
  g.dups.forEach(list => { const p = list.find(it => it.pick); if (p) out.push(p); });
  return out;
}
function phThumb(it) {
  return `<span class="md-ph__sq"><img src="${phUrl(it)}" alt=""></span>`;
}
function phItemIdx(it) { return phItems.indexOf(it); }
function renderStaging() {
  const g = phGroups();
  stagedNew = g.fresh.map(it => ({ file: it.file, student: it.student }));
  stagedConflict = g.conflict.map(it => ({ file: it.file, student: it.student, decision: it.decision }));
  stagedUnmatched = g.unmatched.map(it => ({ file: it.file, filenameId: it.filenameId }));
  const any = g.dups.length || g.fresh.length || g.conflict.length || g.unmatched.length || g.failed.length;
  document.getElementById("stagingArea").style.display = any ? "block" : "none";
  if (!any) return;
  const who = photoType === "staff" ? "staff member" : "student";
  const adj = it => `<button type="button" class="md-rec__link" onclick="phAdjust(${phItemIdx(it)})">${it.crop ? "✓ Adjusted · change" : "Adjust"}</button>`;
  const line = (it, extra) => `<div class="stage-row">${phThumb(it)}<div class="stage-info"><b>${phEsc(phVal(it.student.Name))}</b><span>${phEsc(phShort(it.student))} · ${phEsc(it.name)}${it.assigned ? " · assigned by you" : ""}</span></div>${extra || ""}</div>`;
  const total = phItems.filter(it => it.status !== "done").length;
  document.getElementById("phStageSum").innerHTML = `<b>${total} photo${total === 1 ? "" : "s"}:</b> ${g.fresh.length} new · ${g.conflict.length} already have a photo` +
    (g.dups.length ? ` · <span class="md-ph__warn">${g.dups.length} ${who}${g.dups.length === 1 ? "" : "s"} twice</span>` : "") +
    (g.unmatched.length ? ` · <span class="md-ph__warn">${g.unmatched.length} not matched</span>` : "") +
    (g.failed.length ? ` · <span class="md-ph__bad">${g.failed.length} not uploaded</span>` : "") +
    (phSkipped ? ` · <span class="md-ph__warn">${phSkipped} skipped: not JPG or PNG</span>` : "") +
    `<span class="md-ph__sqnote">Each photo is saved as the square shown (the middle of the photo). Use Adjust to move it.</span>`;

  document.getElementById("stageDup").innerHTML = g.dups.length ? `<h4>Same ${who} twice: pick one (${g.dups.length})</h4>` + g.dups.map(list => {
    const s = list[0].student, gid = phEsc(pKey(s[pIdKey]));
    const opts = list.map(it => `<label class="md-ph__pick">${phThumb(it)}<input type="radio" name="phdup_${gid}" ${it.pick ? "checked" : ""} onchange="phPickDup(${phItemIdx(it)})"> <span>${phEsc(it.name)}</span> ${adj(it)}</label>`).join("");
    const keep = `<label class="md-ph__pick md-ph__pick--none"><input type="radio" name="phdup_${gid}" ${list.every(it => !it.pick) ? "checked" : ""} onchange="phPickDup(-1, '${gid}')"> <span>${s["Photo_Link"] ? "Keep the current photo" : "None of these"}</span></label>`;
    return `<div class="stage-row md-ph__dup"><div class="stage-info"><b>${phEsc(phVal(s.Name))}</b><span>${phEsc(phShort(s))}${s["Photo_Link"] ? " · has a photo now" : ""}</span></div><div class="md-ph__picks">${opts}${keep}</div></div>`;
  }).join("") : "";

  document.getElementById("stageNew").innerHTML = g.fresh.length ? `<h4>New (${g.fresh.length}): will upload</h4>` + g.fresh.map(it => line(it, adj(it))).join("") : "";

  const rep = g.conflict.filter(it => it.decision === "replace").length;
  document.getElementById("stageConflict").innerHTML = g.conflict.length ? `<h4>Already has a photo (${g.conflict.length}): ${rep} to replace, ${g.conflict.length - rep} to skip
      <span class="md-ph__all"><button type="button" class="md-rec__link" onclick="phDecideAll('replace')">Replace all</button> · <button type="button" class="md-rec__link" onclick="phDecideAll('skip')">Skip all</button></span></h4>` +
    g.conflict.map(it => {
      const i = phItemIdx(it), s = it.student;
      return `<div class="stage-row">
        <div class="compare-thumbs"><span class="md-ph__sq"><img src="${getPhotoUrl(s['Photo_Link'], 'w_120,h_120,c_fill')}" alt="Current" title="Current"></span><span class="arrow">→</span>${phThumb(it)}</div>
        <div class="stage-info"><b>${phEsc(phVal(s.Name))}</b><span>${phEsc(phShort(s))} · ${phEsc(it.name)}</span></div>
        <button type="button" class="zoom-btn" onclick="openZoom(${i})">Compare</button> ${adj(it)}
        <div class="toggle-group">
          <button type="button" class="toggle-btn skip ${it.decision === 'skip' ? 'active' : ''}" aria-pressed="${it.decision === 'skip'}" onclick="setConflictDecision(${i}, 'skip')" title="Keep the current photo">Skip</button>
          <button type="button" class="toggle-btn replace ${it.decision === 'replace' ? 'active' : ''}" aria-pressed="${it.decision === 'replace'}" onclick="setConflictDecision(${i}, 'replace')" title="Use the new photo instead">Replace</button>
        </div>
      </div>`;
    }).join("") : "";

  document.getElementById("stageUnmatched").innerHTML = g.unmatched.length ? `<h4>Not matched (${g.unmatched.length}): no ${who} with this ID. Assign each one, or it is skipped.</h4>` +
    g.unmatched.map(it => { const i = phItemIdx(it); return `<div class="stage-row unmatched">${phThumb(it)}
        <div class="stage-info"><b>${phEsc(it.name)}</b><span>No ${photoType === "staff" ? "Staff ID" : "Student ID"} "${phEsc(it.filenameId)}"</span></div>
        <div class="md-ph__assign"><input type="search" autocomplete="off" placeholder="Assign: name or ID" aria-label="Assign ${phEsc(it.name)} to a ${who}" oninput="phAssignSearch(${i}, this)">
          <ul class="md-ph__findlist" id="phAssign${i}" hidden></ul></div></div>`; }).join("") : "";

  document.getElementById("stageFailed").innerHTML = g.failed.length ? `<h4 class="md-ph__bad">Not uploaded (${g.failed.length})
      <span class="md-ph__all"><button type="button" class="md-rec__link" onclick="phRetryFailed()">Retry failed</button></span></h4>` +
    g.failed.map(it => line(it, `<span class="md-ph__bad">${phEsc(it.error || "upload failed")}</span>`)).join("") : "";

  const n = phToUpload().length;
  const btn = document.getElementById("confirmUploadBtn");
  btn.textContent = n ? `Upload ${n} photo${n === 1 ? "" : "s"}` : "Nothing to upload";
  btn.disabled = !n || phBusy;
}
function setConflictDecision(index, decision) {
  const it = phItems[index];
  if (it) it.decision = decision;
  renderStaging();
}
function phDecideAll(decision) { phGroups().conflict.forEach(it => { it.decision = decision; }); renderStaging(); }
function phPickDup(index, gid) {
  const it = phItems[index];
  const id = it ? pKey(it.student[pIdKey]) : gid;
  phItems.forEach(x => { if (x.student && pKey(x.student[pIdKey]) === id) x.pick = false; });
  if (it) it.pick = true;
  renderStaging();
}
function phAdjust(index) {
  const it = phItems[index];
  if (!it) return;
  mdPhotoAdjustOpen(it.file, f => { it.crop = f; renderStaging(); }, it.student ? phWho(it.student) : it.name);
}
function phAssignSearch(index, input) {
  const l = document.getElementById("phAssign" + index), q = (input.value || "").trim();
  if (!q) { l.hidden = true; l.innerHTML = ""; return; }
  const hits = students.filter(s => phMatches(s, q)).sort(phCompare).slice(0, 6);
  l.innerHTML = hits.length ? hits.map(s => `<li role="option" data-id="${phEsc(pKey(s[pIdKey]))}" onclick="phAssign(${index}, this.dataset.id)"><b>${phEsc(phVal(s.Name))}</b> <span>${phEsc(phShort(s))}${s["Photo_Link"] ? " · has a photo" : ""}</span></li>`).join("")
                            : `<li class="md-ph__findnone">No ${photoType === "staff" ? "staff member" : "student"} found</li>`;
  l.hidden = false;
}
function phAssign(index, id) {
  const it = phItems[index];
  if (!it || !studentMap[id]) return;
  it.student = studentMap[id]; it.assigned = true;
  renderStaging();
}
function openZoom(index) {
  const item = phItems[index];
  if (!item || !item.student) return;
  const s = item.student;
  const line = personLine(s);
  const identity = `${phEsc(s.Name)} (#${phEsc(s[pIdKey])})${line ? ` — ${phEsc(line)}` : ""}`;
  document.getElementById("zoomImages").innerHTML = `
    <div class="zoom-who">${identity}</div>
    <div><img src="${getPhotoUrl(s['Photo_Link'], 'w_500,h_500,c_fill')}" alt=""><p>Current photo</p></div>
    <div><span class="md-ph__sq md-ph__sq--big"><img src="${phUrl(item)}" alt=""></span><p>New photo (as it will be saved)</p></div>`;
  document.getElementById("zoomOverlay").classList.add("active");
}
function closeZoom() {
  document.getElementById("zoomOverlay").classList.remove("active");
}
function cancelStaging() {
  phItems.forEach(it => { if (it.url && typeof URL !== "undefined" && URL.revokeObjectURL) try { URL.revokeObjectURL(it.url); } catch (e) { /* fine */ } });
  phItems = []; phSkipped = 0;
  stagedNew = []; stagedConflict = []; stagedUnmatched = [];
  document.getElementById("stagingArea").style.display = "none";
  bulkFileInput.value = "";
}

/* ── UPLOAD: 3 at a time; a failed photo stays in the review with Retry failed ── */
let phBusy = false;
async function confirmBulkUpload() {
  if (phBusy) return;
  const toUpload = phToUpload();
  if (toUpload.length === 0) { showToast("Nothing selected to upload", "error"); return; }
  await phRunUploads(toUpload);
}
function phRetryFailed() {
  const list = phItems.filter(it => it.status === "failed");
  list.forEach(it => { it.status = ""; it.error = ""; });
  if (list.length) phRunUploads(list);
}
async function phRunUploads(toUpload) {
  phBusy = true;
  const btn = document.getElementById("confirmUploadBtn");
  btn.disabled = true; btn.textContent = "Uploading…";
  const wrap = document.getElementById("progressWrap"), bar = document.getElementById("progressBar"), txt = document.getElementById("progressText");
  wrap.style.display = "block";
  const schoolId = sessionStorage.getItem("school_id");
  let next = 0, done = 0, ok = 0, bad = 0;
  const step = () => { txt.innerText = `Uploading ${done} of ${toUpload.length}…`; bar.style.width = `${(done / toUpload.length) * 100}%`; };
  step();
  const worker = async () => {
    while (next < toUpload.length) {
      const it = toUpload[next++], s = it.student, id = s[pIdKey];
      try {
        const file = it.crop || await mdPhotoSquare(it.file);
        const oldLink = s["Photo_Link"] || "";
        // new photo first; the old one is removed only after the new one is saved
        const publicId = await replacePhotoSafely(file, schoolId, school, id, oldLink, photoType === "staff");
        s["Photo_Link"] = publicId;
        phLog[pKey(id)] = { by: sessionStorage.getItem("username") || "", at: phNowText(), removed: false };
        it.status = "done"; ok++;
      } catch (err) {
        console.error(`Upload failed for ${id}:`, err);
        it.status = "failed"; it.error = (err && err.message) || "upload failed"; bad++;
      }
      done++; step();
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  phBusy = false;
  wrap.style.display = "none";
  const summary = document.getElementById("resultSummary");
  summary.style.display = "flex";
  summary.innerHTML = `<div class="result-pill ok">✓ ${ok} uploaded</div>` + (bad ? `<div class="result-pill fail">✖ ${bad} not uploaded: see below and press Retry failed</div>` : "");
  // what stays in the review: photos that failed, photos not matched yet, and "same student twice" groups
  // with nothing picked. Uploaded, skipped and not-picked photos leave it.
  const undecided = new Set(phGroups().dups.filter(list => !list.some(it => it.pick)).map(list => pKey(list[0].student[pIdKey])));
  phItems = phItems.filter(it => it.status === "failed" || !it.student || (it.status !== "done" && undecided.has(pKey(it.student[pIdKey]))));
  bulkFileInput.value = "";
  if (!phItems.length) cancelStaging(); else renderStaging();
  updateStats();
  renderPhotoGrid();
  showToast(`Upload complete: ${ok} uploaded` + (bad ? `, ${bad} not uploaded` : ""), bad ? "error" : "success");
}

/* ── SCHOOL SELECTOR ── */
function changeSchool(ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); document.getElementById("schoolBox").classList.add("active"); }
function hideSchoolSelector() { document.getElementById("schoolBox").classList.remove("active"); }

async function loadSchools() {
  const dropdown = document.getElementById("schoolSelect");
  dropdown.innerHTML = "<option>Loading...</option>";
  const raw = await getSchools();
  if (!raw || raw.length === 0) { dropdown.innerHTML = "<option>No Schools Found</option>"; return; }
  const headers = raw[0];
  const schools = raw.slice(1).map(r => {
    let obj = {};
    headers.forEach((h, i) => obj[h] = r[i]);
    return obj;
  });
  dropdown.innerHTML = `<option value="">Select School</option>` +
    schools.map(s => `<option value="${phEsc(s.school)}" data-id="${phEsc(s.school_id)}">${phEsc(s.school_name)}</option>`).join("");
  if (school) dropdown.value = school;
}

function applySchoolChange() {
  const dropdown = document.getElementById("schoolSelect");
  const selected = dropdown.options[dropdown.selectedIndex];
  const newSchool = selected.value;
  const newName   = selected.textContent.trim();
  const newId     = selected.getAttribute("data-id");
  if (!newSchool) { alert("Please select a school"); return; }
  sessionStorage.setItem("school", newSchool);
  sessionStorage.setItem("school_name", newName);
  sessionStorage.setItem("school_id", newId);
  document.getElementById("schoolName").innerText    = newName;
  document.getElementById("schoolNameTop").innerText = newName;
  school = newSchool;
  hideSchoolSelector();
  cancelStaging(); closeSinglePhotoPopup(); phResetFilters(); phCount = { saved: 0, failed: 0 }; phFailed = new Map(); phMissing = new Set();
  loadStudents();
}

loadSchools();

// the class list closes with a click outside it
document.addEventListener("click", e => {
  const l = document.getElementById("phClassList");
  if (l && !l.hidden && !(e.target.closest && e.target.closest(".md-ph__dd"))) phToggleClassList(false);
});
// the school chooser also closes with a click outside it
document.addEventListener("click", e => {
  const box = document.getElementById("schoolBox");
  if (!box || !box.classList.contains("active")) return;
  if (box.querySelector(".modal").contains(e.target) || (e.target.closest && e.target.closest("[onclick*='changeSchool']"))) return;
  hideSchoolSelector();
});

(function () {
  const y = document.getElementById("phRepYes"), k = document.getElementById("phRepKeep"), box = document.getElementById("phReplace");
  if (y) y.addEventListener("click", () => phRepDone && phRepDone(true));
  if (k) k.addEventListener("click", () => phRepDone && phRepDone(false));
  if (box) box.addEventListener("click", e => { if (e.target === box && phRepDone) phRepDone(false); });
})();
// P2d.3: photos still uploading, or waiting in the review: ask before leaving the page
window.addEventListener("beforeunload", e => {
  const pending = phBusy || phSaving.size || phItems.some(it => it.status !== "done");
  if (!pending) return;
  e.preventDefault(); e.returnValue = "Photos are still uploading or waiting to be uploaded. Leave anyway?";
  return e.returnValue;
});
// ── Esc closes one thing at a time; ← / → step through the list while the panel is open ──
document.addEventListener("keydown", function(e) {
  if (e.key === "Escape") {
    if (phRepDone) { phRepDone(false); return; }
    const ep = document.getElementById("editPopup");
    if (ep && ep.style.display === "block") { phCloseEdit(); return; }
    const fp = document.getElementById("phFiltPanel");
    if (fp && !fp.hidden) { phToggleFilt(false); return; }
    const cl = document.getElementById("phClassList");
    if (cl && !cl.hidden) { phToggleClassList(false); document.getElementById("phClassBtn").focus(); return; }
    const zoomOverlay = document.getElementById("zoomOverlay");
    if (zoomOverlay && zoomOverlay.classList.contains("active")) { closeZoom(); return; }
    const schoolBox = document.getElementById("schoolBox");
    if (schoolBox && schoolBox.classList.contains("active")) { hideSchoolSelector(); return; }
    if (singlePhotoStudentId) { closeSinglePhotoPopup(); return; }
    return;
  }
  if (!singlePhotoStudentId || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
  const t = e.target;
  if (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return;
  const cam = document.getElementById("mdCam");
  const ep = document.getElementById("editPopup");
  if ((cam && !cam.hidden) || phRepDone || (ep && ep.style.display === "block")) return;
  e.preventDefault();
  phStep(e.key === "ArrowRight" ? 1 : -1);
});
