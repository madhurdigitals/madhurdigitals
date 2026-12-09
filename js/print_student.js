/* P2e.1 (Print redesign): state used from the first moment the page loads */
let prHistory = {};        // id -> { times, at, by, mode, job }: card prints of this session (server: getPrintHistory)
let prState = {};          // id -> { ready, problems: [{k, text}], warn: [text], printed }
let prFit = {};            // id -> ["Name", …]: text that doesn't fit on the card (measured off-screen)
let prShow = "all";        // the box chosen above the table
let prInScope = [];        // after class + search (before the box)
let prFitRun = 0;          // a newer measuring run stops the older one
const prCssReady = {};     // built-in design id -> Promise (its CSS has loaded)
const prCssDone = {};      // built-in design id -> true once its CSS is in (P2e.1b: the card's box is measured after that)
let prDesignError = "";    // the design didn't load: no printing until it does
let selectedFields = [];
let prDesignNames = {};    // design id -> name
let students = [];
let filtered = [];
let headersGlobal = [];
let currentPage = 1;
let rowsPerPage = 20;
let schoolInfo = {};
let selectedStudentIds = new Set();
let cardPages = [];
let currentCardPage = 1;
let currentTemplateId = null;   // 🔥 UPDATED — no hardcoded default anymore
let currentOrientation = "landscape";   // 🔥 NEW — resolved per school's template
const templateOrientationCache = {};    // 🔥 NEW — avoids re-detecting every render

function isTemplateReady() {
  return !!(currentTemplateId && window.CARD_TEMPLATES && window.CARD_TEMPLATES[currentTemplateId]);
}

const school = sessionStorage.getItem("school");

/* ── WHICH CARDS? 🎓 Students · 👩‍🏫 Staff · 🏛 Management (S4b) ──
   Each type prints with its own ★ Default design. Staff cards need a Staff design (no fallback to the
   Student design); Management cards use the Staff design until a Management design exists. */
const P_TYPES = {
  student:    { icon: "🎓", label: "Students",   one: "student",      many: "students",      col: "template" },
  staff:      { icon: "👩‍🏫", label: "Staff",      one: "staff member", many: "staff members", col: "staff_template" },
  management: { icon: "🏛", label: "Management", one: "person",       many: "people",        col: "management_template" }
};
let printType = "student";
let pIdKey = "Student_ID";
let printDefault = "";          // the ★ Default design used for this type
let noDesign = false;           // staff/management: no design to print with yet
const idOf = s => String(s[pIdKey] === undefined || s[pIdKey] === null ? "" : s[pIdKey]);
function groupOf(s) {
  if (printType === "student") return s.Section ? `${s.Class}-${s.Section}` : `${s.Class}`;
  return String(s.Designation || "");
}
function pCanStaff() {
  let perms = [];
  try { perms = JSON.parse(sessionStorage.getItem("permissions") || "[]") || []; } catch (err) { perms = []; }
  return sessionStorage.getItem("role") === "admin" || perms.includes("staff");
}

function setupPrintTypes() {
  const staffOn = String(schoolInfo.staff_enabled || "").toLowerCase() === "yes" && pCanStaff();
  const want = sessionStorage.getItem("printType");
  printType = staffOn && P_TYPES[want] ? want : "student";
  pIdKey = printType === "student" ? "Student_ID" : "Staff_ID";
  const bar = document.getElementById("printTypeTabs");
  if (bar) {
    bar.style.display = staffOn ? "flex" : "none";
    bar.innerHTML = Object.keys(P_TYPES).map(k => `<button type="button" data-type="${k}" aria-pressed="${k === printType}" class="${k === printType ? "on" : ""}"
        title="Print ${P_TYPES[k].label.toLowerCase()} cards">${P_TYPES[k].icon} ${P_TYPES[k].label}</button>`).join("");
    bar.onclick = e => {
      const b = e.target.closest("button[data-type]");
      if (!b || b.disabled || pLoading || b.dataset.type === printType) return;
      sessionStorage.setItem("printType", b.dataset.type);
      resetPrintPage();
      loadStudents();
    };
  }
  const t = P_TYPES[printType];
  const h = document.getElementById("printHeading"); if (h) h.textContent = `${t.icon} Print ${t.label}`;
  const g = document.getElementById("groupBtn"); if (g) g.textContent = printType === "student" ? "All classes ▾" : "All designations ▾";
}

function resetPrintPage() {
  students = []; filtered = []; selectedStudentIds = new Set(); cardPages = []; currentPage = 1;
  prHistory = {}; prState = {}; prFit = {}; prShow = "all"; prFitRun++;
  document.getElementById("cardSection").style.display = "none";
  const cl = document.getElementById("checklistSection"); if (cl) cl.style.display = "none";
  document.getElementById("searchName").value = "";
}

/* ── LOADING: tabs locked, a clear message in the table, buttons wait (no silent waiting, no double clicks) ── */
let pLoading = false;
function setPrintLoading(on, what) {
  pLoading = on;
  document.querySelectorAll("#printTypeTabs button").forEach(b => {
    b.disabled = on;
    b.style.cursor = on ? "wait" : "";
    b.style.opacity = on && !b.classList.contains("on") ? ".6" : "";
    const base = b.textContent.replace(/^⏳\s*/, "");
    b.textContent = on && b.classList.contains("on") ? "⏳ " + base : base;
  });
  ["generateBtn", "checklistBtn", "missingBtn"].forEach(id => { const el = document.getElementById(id); if (el) el.disabled = on || (id === "generateBtn" && (noDesign || !!prDesignError)); });
  if (on) {
    prLoad = { what: what || "the list", steps: { school: "doing", list: "", design: "", history: "" }, count: null };
    const head = document.querySelector("thead"); if (head) head.innerHTML = "";
    prLoadDraw();
  }
}
// P2e.1f: change school (like the other pages). The page opens again for the new school, so its session,
// design, list and print history all start fresh (nothing from the old school is kept by mistake).
async function prOpenSchool() {
  const box = document.getElementById("prSchoolBox"), sel = document.getElementById("prSchoolSelect"), err = document.getElementById("prSchoolErr");
  if (!box || !sel) return;
  if (err) err.textContent = "";
  box.hidden = false;
  try {
    const raw = await getSchools(), h = raw[0] || [];
    const list = raw.slice(1).map(r => { const o = {}; h.forEach((k, i) => o[k] = r[i]); return o; }).filter(x => x.school !== "" && x.school !== undefined)
      .sort((a, b) => String(a.school_name || a.school).localeCompare(String(b.school_name || b.school)));
    sel.innerHTML = list.map(x => `<option value="${prEsc(x.school)}" data-id="${prEsc(x.school_id)}"${String(x.school).toLowerCase() === String(school).toLowerCase() ? " selected" : ""}>${prEsc(x.school_name || x.school)}</option>`).join("") || "<option value=''>No schools</option>";
  } catch (e) { sel.innerHTML = "<option value=''>Couldn't load the schools</option>"; }
  sel.focus();
}
function prCloseSchool() { const box = document.getElementById("prSchoolBox"); if (box) box.hidden = true; }
function prApplySchool() {
  const sel = document.getElementById("prSchoolSelect"), err = document.getElementById("prSchoolErr"), opt = sel && sel.options[sel.selectedIndex];
  if (!opt || !opt.value) { if (err) err.textContent = "Choose a school."; return; }
  if (String(opt.value).toLowerCase() === String(school).toLowerCase()) { prCloseSchool(); return; }
  if (pdfBusy()) { if (err) err.textContent = "Wait until the PDF is ready."; return; }
  sessionStorage.setItem("school", opt.value);
  sessionStorage.setItem("school_name", opt.textContent.trim());
  sessionStorage.setItem("school_id", opt.getAttribute("data-id") || "");
  prReload();
}
function prReload() { location.reload(); }
function pdfBusy() { const o = document.getElementById("pdfLoadingOverlay"); return !!(o && o.style.display === "flex"); }
document.addEventListener("keydown", e => { if (e.key === "Escape") { const b = document.getElementById("prSchoolBox"); if (b && !b.hidden) prCloseSchool(); } });
document.addEventListener("click", e => { const b = document.getElementById("prSchoolBox"); if (b && !b.hidden && e.target === b) prCloseSchool(); });

// P2e.1f: a progress bar while the page loads (the school, then the list, the design and print history at the same time)
let prLoad = null;
const PR_LOAD_STEPS = [["school", "School"], ["list", "List"], ["design", "Card design"], ["history", "Printed before"]];
function prLoadStep(k, state, count) {
  if (!prLoad) return;
  prLoad.steps[k] = state;
  if (count !== undefined) prLoad.count = count;
  prLoadDraw();
}
function prLoadDraw() {
  const tb = document.getElementById("studentTable");
  if (!tb || !prLoad || !pLoading) return;
  const done = PR_LOAD_STEPS.filter(x => prLoad.steps[x[0]] === "done").length, pct = Math.round(100 * (done + 0.35) / PR_LOAD_STEPS.length);
  const label = k => k === "list" ? `${printType === "student" ? "Student" : P_TYPES[printType].label} list${prLoad.count !== null ? ` (${prLoad.count.toLocaleString("en-IN")})` : ""}` : PR_LOAD_STEPS.find(x => x[0] === k)[1];
  tb.innerHTML = `<tr><td colspan="20" class="md-pr__loadrow"><div class="md-pr__load" role="status" aria-live="polite">
    <div class="md-pr__loadtop"><b>Loading ${prEsc(prLoad.what)}…</b><span>${done} of ${PR_LOAD_STEPS.length} done</span></div>
    <div class="md-pr__bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>
    <ol class="md-pr__steps">${PR_LOAD_STEPS.map(x => { const st = prLoad.steps[x[0]]; return `<li class="${st}">${st === "done" ? "✓ " : st === "doing" ? "⏳ " : ""}${prEsc(label(x[0]))}</li>`; }).join("")}</ol>
  </div></td></tr>`;
}

// LOAD DATA
async function loadStudents() {
  if (pLoading) return;
  setPrintLoading(true, "");
  try { await loadStudentsNow(); } finally { setPrintLoading(false); }
}

async function loadStudentsNow() {
  if (window.mdSession) await mdSession.ready;           // SE1: the chosen session of this school
  // P2e.1f: the session check has just fetched the schools, so this answer comes from the copy it saved (no second wait)
  const rawSchools = await getSchools(!sessionStorage.getItem("schoolsCache"));
  const sh = rawSchools[0] || [];
  const allSchools = rawSchools.slice(1).map(row => { const o = {}; sh.forEach((h, i) => o[h] = row[i]); return o; });
  schoolInfo = allSchools.find(s => s.school !== "" && s.school !== undefined && school &&
                                    String(s.school).toLowerCase() === String(school).toLowerCase()) || {};
  setSessionOnSchool();
  setupPrintTypes();
  setPrintLoading(true, `the ${printType === "student" ? "student" : P_TYPES[printType].label.toLowerCase()} list`);
  prLoadStep("school", "done");
  // P2e.1f: the list, the design and who was printed before are asked for at the same time (was one after another)
  ["list", "design", "history"].forEach(k => prLoadStep(k, "doing"));
  const listP = (printType === "student" ? getStudents(school) : getStaff(school))
    .then(r => { prLoadStep("list", "done", Array.isArray(r) ? Math.max(0, r.length - 1) : 0); return r; });
  const designP = loadSchoolInfo(rawSchools).then(() => prLoadStep("design", "done"));
  const historyP = prLoadHistory().then(() => prLoadStep("history", "done"));
  const [raw] = await Promise.all([listP, designP, historyP]);
  if (!Array.isArray(raw) || !raw.length) {
    students = []; filtered = []; headersGlobal = [];
    renderSmartTable(); renderPagination();
    alert((raw && raw.error) || "Could not load the list");
    return;
  }

  const headers = raw[0];
  const hidden = ["timestamp", "status", "deleted_at", "deleted_by", "restored_at", "restored_by"];
  headersGlobal = headers.filter(h => !hidden.includes(String(h).toLowerCase()));

  students = raw.slice(1).map(r => {
    let obj = {};
    headers.forEach((h, i) => obj[h] = r[i]);
    return obj;
  });
  if (printType !== "student") {           // Staff cards: Category Staff; Management cards: Category Management
    students = students.filter(s => (String(s.Category || "").toLowerCase() === "management") === (printType === "management"));
  }

  students.sort(prCompare);                                // P2e.1: class (Nursery, LKG, UKG, 1…12) → section → name
  filtered = [...students];
  generateFieldSelector();
  prComputeAll();                                          // the design (its fields decide what "ready" means) and print history are in
  // P2e.1: ticked by default = ready and not printed before; the rest is unticked, with the reason shown
  selectedStudentIds = new Set(students.filter(s => prState[idOf(s)].ready && !prState[idOf(s)].printed).map(idOf));
  generateClassSectionOptions();
  applyFilter();
  updateSelectionUI();
  attachGlobalSelect();
  updateGlobalCheckbox();
  prMeasureAll();                                          // in the background: text that doesn't fit on the card
}

loadStudents();

// 🔥 UPDATED — loads both JS and CSS for a template, using registry-derived folder paths
async function loadTemplateAssets(templateId) {
  if (window.CARD_TEMPLATES && window.CARD_TEMPLATES[templateId]) return;

  const paths = getTemplatePaths(templateId);

  // Load CSS (fire and forget — doesn't block rendering, but should be quick)
  const cssId = `template-css-${templateId}`;
  if (!document.getElementById(cssId)) {
    const link = document.createElement("link");
    link.id = cssId;
    link.rel = "stylesheet";
    link.href = `${paths.css}?v=${Date.now()}`;
    prCssReady[templateId] = new Promise(res => { link.onload = res; link.onerror = res; setTimeout(res, 4000); }).then(() => { prCssDone[templateId] = true; });
    document.head.appendChild(link);
  }

  // Load JS — must complete before we can render
  await new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `${paths.js}?v=${Date.now()}`;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`Failed to load template: ${templateId}`));
    document.head.appendChild(script);
  });
}


// 🔥 NEW — loads a custom (drag-and-drop) template's data and builds its CARD_TEMPLATES entry on the fly
async function loadCustomTemplateAssets(templateId) {
  if (window.CARD_TEMPLATES && window.CARD_TEMPLATES[templateId] && window.CARD_TEMPLATES[templateId].__isCustom) return;

  const params = new URLSearchParams({ action: "getCustomTemplates" });
  const res = await fetch(`${API_URL}?${params.toString()}`);
  const raw = await res.json();

  if (!raw || raw.length < 2) throw new Error("No custom templates found");

  const headers = raw[0];
  const rows = raw.slice(1).map(r => {
    let obj = {};
    headers.forEach((h, i) => obj[h] = r[i]);
    return obj;
  });

  const row = rows.find(r => r.template_id === templateId);
  if (!row) throw new Error(`Custom template "${templateId}" not found`);
  if (row.template_name) prDesignNames[templateId] = String(row.template_name);            // P2e.1: the name in the summary

  // A school design based on a built-in (code) template: print it with that built-in template
  if (row.base_template) {
    await loadTemplateAssets(row.base_template);
    const base = window.CARD_TEMPLATES && window.CARD_TEMPLATES[row.base_template];
    if (!base) throw new Error(`Built-in template "${row.base_template}" not found`);
    window.CARD_TEMPLATES[templateId] = Object.assign({}, base, { __isCustom: true, __base: row.base_template });
    return;
  }

  let layout;
  try {
    layout = JSON.parse(row.layout_json || "{}");
  } catch (e) {
    throw new Error(`Invalid layout JSON for "${templateId}"`);
  }

  const frontBgUrl = row.front_bg_link ? getPhotoUrl(row.front_bg_link, "w_1000") : "";
  const backBgUrl  = row.back_bg_link  ? getPhotoUrl(row.back_bg_link, "w_1000")  : "";

  window.CARD_TEMPLATES = window.CARD_TEMPLATES || {};
  window.CARD_TEMPLATES[templateId] = {
    __isCustom: true,
    __layout: layout,                                      // P2e.1: which fields the card shows
    orientation: row.orientation || "landscape",
    renderFront: function(student, schoolInfo, options) {
      return renderCustomTemplateSide(layout.front, student, schoolInfo, frontBgUrl);
    },
    renderBack: layout.back ? function(schoolInfo) {
      return renderCustomTemplateSide(layout.back, {}, schoolInfo, backBgUrl);
    } : null
  };
}


// RENDER TABLE
// P2e.1: one row per person: tick, photo, ID, name, class (or designation), status in words
function renderTable(data) {
  const thead = document.querySelector("thead"), tbody = document.getElementById("studentTable");
  const grpHead = printType === "student" ? "Class" : "Designation";
  thead.innerHTML = `<tr><th class="md-pr__cbx"><span class="sr-only">Tick</span></th><th>Photo</th><th>ID</th><th>Name</th><th>${grpHead}</th><th>Status</th></tr>`;
  if (!data.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="md-pr__empty">${students.length ? "No one matches. Change the class, the search or the box above." : `No ${P_TYPES[printType].many} in this school yet.`}</td></tr>`;
    return;
  }
  tbody.innerHTML = data.map(s => {
    const id = idOf(s), st = prState[id] || { problems: [], warn: [] }, on = selectedStudentIds.has(id);
    const photo = s.Photo_Link ? `<span class="md-pr__ph md-pr__ph--yes" title="Has a photo">✓</span>` : `<span class="md-pr__ph md-pr__ph--no">None</span>`;
    return `<tr data-id="${prEsc(id)}" class="${on ? "is-on" : ""} ${st.ready ? "" : "is-notready"}">
      <td class="md-pr__cbx"><input type="checkbox" class="rowCheck" value="${prEsc(id)}" ${on ? "checked" : ""} aria-label="Tick ${prEsc(s.Name || id)}"></td>
      <td>${photo}</td><td class="md-pr__id">${prEsc(id)}</td><td class="md-pr__name">${prEsc(s.Name || "")}<div class="md-pr__mstatus">${prStatusHtml(s)}</div></td><td>${prEsc(groupOf(s).replace(/-$/, ""))}</td>
      <td class="md-pr__status">${prStatusHtml(s)}</td></tr>`;
  }).join("");
  attachCheckboxEvents();
}

function generateFieldSelector() {

  const container = document.getElementById("fieldSelector");

  const excludeAlways = ["added_by", "added_via", "updated_by"];

  const fields = headersGlobal.filter(h => {
    const key = h.toLowerCase().replace(/[^a-z0-9]/g, "_");
    return !key.includes("photo") && !excludeAlways.includes(key);
  });

  // default = all remaining selected
  selectedFields = [...fields];

  container.innerHTML = fields.map(f => `<label><input type="checkbox" value="${prEsc(f)}" checked> ${prEsc(f)}</label>`).join("");
  container.querySelectorAll("input").forEach(cb => {
    cb.addEventListener("change", () => {
      selectedFields = [...container.querySelectorAll("input:checked")].map(i => i.value);
      prComputeAll(); applyFilter(); updateSelectionUI(); prMeasureAll();      // P2e.1: what is "missing" follows the fields on the card
    });
  });

}


function renderSmartTable() {                              // P2e.1: every row is drawn (no pages)
  renderTable(filtered);
}

function renderPagination() { const c = document.getElementById("pagination"); if (c) c.innerHTML = ""; }
function renderPaginationOld() {
  const totalPages = Math.ceil(filtered.length / rowsPerPage);
  const container = document.getElementById("pagination");

  if (filtered.length <= rowsPerPage) {
    container.innerHTML = "";
    return;
  }

  let buttons = "";

  for (let i = 1; i <= totalPages; i++) {
    buttons += `
      <button onclick="goToPage(${i})"
        ${i === currentPage ? "style='font-weight:bold'" : ""}>
        ${i}
      </button>
    `;
  }

  container.innerHTML = `
    <button onclick="prevPage()">⬅</button>
    ${buttons}
    <button onclick="nextPage()">➡</button>
  `;
}

function goToPage(page) {
  currentPage = page;
  renderSmartTable();
  renderPagination();
}

function nextPage() {
  const totalPages = Math.ceil(filtered.length / rowsPerPage);
  if (currentPage < totalPages) {
    currentPage++;
    renderSmartTable();
    renderPagination();
  }
}

function prevPage() {
  if (currentPage > 1) {
    currentPage--;
    renderSmartTable();
    renderPagination();
  }
}

function attachCheckboxEvents() {

  const selectAll = document.getElementById("selectAll");

  if (selectAll) {

    selectAll.checked = document.querySelectorAll(".rowCheck")
      .length === document.querySelectorAll(".rowCheck:checked").length;

    selectAll.addEventListener("change", function () {

      const checked = this.checked;

      document.querySelectorAll(".rowCheck").forEach(cb => {

        const id = cb.value;

        cb.checked = checked;

        if (checked) {
          selectedStudentIds.add(id);
        } else {
          selectedStudentIds.delete(id);
        }

      });
      updateSelectionUI();
    });
    

  }

  document.querySelectorAll(".rowCheck").forEach(cb => {

    const id = cb.value;

    // restore state when rendering
    cb.checked = selectedStudentIds.has(id);

    cb.addEventListener("change", () => {

      if (cb.checked) {
        selectedStudentIds.add(id);
      } else {
        selectedStudentIds.delete(id);
      }
      const tr = cb.closest("tr"); if (tr) tr.classList.toggle("is-on", cb.checked);

      updateSelectAllState();
      updateSelectionUI();
    });
    

  });
}

// EVENTS
document.getElementById("searchName")
  .addEventListener("input", applyFilter);


function applyFilter() {

  const name = document.getElementById("searchName").value.toLowerCase();

  const selectedCS = [...document.querySelectorAll(".csCheck:checked")]
    .map(cb => cb.value);

  prInScope = students.filter(s => {
    const cs = groupOf(s);
    return (String(s.Name || "").toLowerCase().includes(name) || idOf(s).toLowerCase().includes(name)) &&
      (selectedCS.length === 0 || selectedCS.includes(cs));
  });
  filtered = prInScope.filter(s => prShows(s));              // P2e.1: the box chosen above (Ready, No photo…)
  const g = document.getElementById("groupBtn");
  if (g) g.textContent = (selectedCS.length ? selectedCS.slice(0, 3).join(", ") + (selectedCS.length > 3 ? ` +${selectedCS.length - 3}` : "") : printType === "student" ? "All classes" : "All designations") + " ▾";
  prDrawTiles();
  updateSelectionUI();

  currentPage = 1; // 🔥 VERY IMPORTANT

  renderSmartTable();   
  renderPagination();  
}

function toggleDropdown(id, event) {

  event.stopPropagation(); // 🔥 important

  const el = document.getElementById(id);

  const isOpen = el.style.display === "block";

  document.querySelectorAll(".dropdown-content")
    .forEach(d => d.style.display = "none");

  el.style.display = isOpen ? "none" : "block";
}

document.addEventListener("click", function (e) {

  const dropdowns = document.querySelectorAll(".dropdown");

  dropdowns.forEach(container => {

    const dropdown = container.querySelector(".dropdown-content");

    if (dropdown && !container.contains(e.target)) {
      dropdown.style.display = "none";
    }

  });

});

// GENERATE CARDS
function generateCards() {
  if (noDesign) { prNotice(`No ${P_TYPES[printType].label} design yet. Create one in Template Builder first.`); return; }

  const selected = prTicked();                               // P2e.1: ticked, in the chosen classes / search

  if (selected.length === 0) { prNotice(`Tick at least one ${P_TYPES[printType].one}.`); return; }
  if (prDesignError) { prNotice(prDesignError); return; }
  prNotice("");
  closeChecklist();                                          // P2e.1c: one panel at a time
  document.getElementById("cardSection").style.display = "block";
  prCardSummary(selected);
  const cs = document.getElementById("cardSection"); if (cs.scrollIntoView) cs.scrollIntoView({ behavior: "smooth", block: "start" });

  // P2e.1b: as many cards per A4 sheet as fit at the design's real size (10 for a standard card)
  // P2e.1c: classes run on (default), or each class starts a new sheet
  cardPages = prChunk(selected, prSheetLayout().per, prCardsByClass);
  prCardSummary(selected);

  // reset page
  currentCardPage = 1;

  // render first page
  renderCardPage();
  renderCardPagination();
}

// 🔥 UPDATED — uses resolveTemplateId() from the registry, no hardcoded fallback
async function loadSchoolInfo(given) {

  const raw = given || await getSchools(true);             // P2e.1f: the schools already fetched by the page, if given

  const headers = raw[0];

  const schools = raw.slice(1).map(row => {
    let obj = {};
    headers.forEach((h, i) => obj[h] = row[i]);
    return obj;
  });

  schoolInfo = schools.find(
    s => s.school !== "" && s.school !== undefined && school &&
         String(s.school).toLowerCase() === String(school).toLowerCase()
  ) || {};

  // SE1: the session printed on cards (Session field in designs, built-in templates)
  setSessionOnSchool();

  // The school's ★ Default design for THIS card type; other designs of this type can be chosen on the page
  let tpl = String(schoolInfo[P_TYPES[printType].col] || "");
  let note = "";
  if (printType === "management" && !tpl) {
    tpl = String(schoolInfo.staff_template || "");
    if (tpl) note = "No Management design yet — printing with the ★ Staff design.";
  }
  showDesignMessage(printType !== "student" && !tpl, note);
  if (printType !== "student" && !tpl) return;          // nothing to print with
  printDefault = tpl;
  await activateTemplate(tpl);              // always the ★ Default of this card type (chosen in Template Builder)
}

function setSessionOnSchool() {
  const ses = (window.mdSession && mdSession.current()) || String(schoolInfo.active_session || "").replace(/^'/, "");
  schoolInfo.session = ses;
  schoolInfo.session_long = /^\d{4}-\d{2}$/.test(ses) ? `${ses.slice(0, 4)}-${Number(ses.slice(0, 4)) + 1}` : "";
}

/* ── PRINT JOBS LOG (SE1): every print / PDF / back sheet / checklist is recorded first ── */
function printedIds() { return cardPages.flat().map(idOf); }
// P2e.1: every print is recorded first. A reprint needs a reason (asked here, required by the server).
// No record = no print, except for an admin who chooses "Print anyway".
async function recordPrint(kind, mode, ids, extra) {
  let reason = "", note = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    let res = null;
    try {
      res = await postToApi(Object.assign({ action: "logPrintJob", school: school, card_type: printType, kind, mode,
                              session: schoolInfo.session || "", design: currentTemplateId || "", ids, reason, reason_note: note }, extra || {}));
    } catch (err) { res = null; }
    if (res && res.status === "logged") { prNotice(""); prAfterRecord(kind, mode, ids); return true; }
    if (res && res.error_code === "reason_needed") {
      const r = await prAskReason(res.reprints || 0, reason === "Other" && !note);
      if (!r) return false;
      reason = r.reason; note = r.note;
      continue;
    }
    if (res && res.error && !res.auth_error && /can't be printed|not in the school's current list|session|Staff data/i.test(res.error)) { prNotice(res.error); return false; }
    const why = res && (res.error || res.auth_error) ? ` (${res.error || res.auth_error})` : "";
    if (sessionStorage.getItem("role") === "admin") {
      return confirm(`This print could not be recorded${why}.\nPrints are recorded for your history and billing.\n\nPrint anyway? (admin only)`);
    }
    prNotice(`Couldn't record this print${why}. Check the internet and try again. Nothing was printed.`);
    return false;
  }
  return false;
}
// after a recorded card print: those people are "printed before" now
function prAfterRecord(kind, mode, ids) {
  if (kind !== "cards" || (mode !== "print" && mode !== "pdf")) return;
  const today = (() => { const d = new Date(); return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`; })();
  const by = sessionStorage.getItem("username") || "";
  (ids || []).forEach(id => { const h = prHistory[id] || (prHistory[id] = { times: 0 }); h.times++; h.at = today; h.by = by; h.mode = mode; });
  prComputeAll(); applyFilter();
}

// Staff / Management without a design: say so clearly, with a way to make one
function showDesignMessage(missing, note) {
  noDesign = !!missing;
  const box = document.getElementById("noDesignBox");
  if (box) {
    box.style.display = (missing || note) ? "block" : "none";
    box.style.background = missing ? "#fef2f2" : "#eff6ff";
    box.style.borderColor = missing ? "#fca5a5" : "#bfdbfe";
    box.innerHTML = missing
      ? `⚠ <b>No ${printType === "management" ? "Staff or Management" : "Staff"} design yet</b> — these cards can't be printed until one exists.
         <a href="template_builder.html?school=${encodeURIComponent(school)}" style="margin-left:8px; font-weight:700;">🎨 Create one in Template Builder</a>`
      : `ℹ ${note}`;
  }
  const gen = document.getElementById("generateBtn");
  if (gen) gen.disabled = !!missing;

}

// Loads one design / template and makes it the one cards are printed with
async function activateTemplate(rawTemplateValue) {

  // P2e.1: a design that doesn't load is never swapped for another one - printing waits until it loads
  prDesignError = "";
  if (rawTemplateValue.indexOf("custom_") === 0) {
    currentTemplateId = rawTemplateValue;
    try {
      await loadCustomTemplateAssets(currentTemplateId);
    } catch (err) {
      console.warn(`Custom template "${currentTemplateId}" failed to load:`, err);
      prDesignFailed(currentTemplateId);
      return;
    }
  } else {
    currentTemplateId = resolveTemplateId(rawTemplateValue);
    try {
      await loadTemplateAssets(currentTemplateId);
    } catch (err) {
      console.warn(`Template "${currentTemplateId}" failed to load:`, err);
      prDesignFailed(currentTemplateId);
      return;
    }
  }
  if (!isTemplateReady()) { prDesignFailed(currentTemplateId); return; }      // the file loaded but the design isn't in it
  prDesignShow();

  currentOrientation = await getTemplateOrientation(currentTemplateId);

  // Show/hide back-sheet buttons based on whether this template has a back design
  const template = window.CARD_TEMPLATES[currentTemplateId];
  const printBackBtn = document.getElementById("printBackBtn");
  const downloadBackBtn = document.getElementById("downloadBackBtn");
  const hasBack = !!(template && template.renderBack);
  if (printBackBtn) printBackBtn.style.display = hasBack ? "inline-block" : "none";
  if (downloadBackBtn) downloadBackBtn.style.display = hasBack ? "inline-block" : "none";

}

function attachGlobalSelect() {

  const global = document.getElementById("globalSelect");
  if (!global || global.dataset.bound) return;      // once - the list can reload (Students / Staff / Management)
  global.dataset.bound = "1";

  global.addEventListener("change", function () {

    // P2e.1: the rows on show (after class, search and the box above)
    if (this.checked) filtered.forEach(s => selectedStudentIds.add(idOf(s)));
    else filtered.forEach(s => selectedStudentIds.delete(idOf(s)));

    renderSmartTable(); // refresh checkboxes
    updateSelectionUI();
    updateGlobalCheckbox();
  });

}

function updateGlobalCheckbox() {

  const global = document.getElementById("globalSelect");
  if (!global) return;

  const total = filtered.length;
  const selected = filtered.filter(s => selectedStudentIds.has(idOf(s))).length;

  if (selected === 0) {
    global.checked = false;
    global.indeterminate = false;
  } 
  else if (selected === total) {
    global.checked = true;
    global.indeterminate = false;
  } 
  else {
    global.checked = false;
    global.indeterminate = true; // 🔥 important
  }

}

function updateSelectAllState() {
  const selectAll = document.getElementById("selectAll");

  if (!selectAll) return;

  const all = document.querySelectorAll(".rowCheck");
  const checked = document.querySelectorAll(".rowCheck:checked");

  selectAll.checked = all.length === checked.length;
}


// ADDRESS LIMIT
function truncate(text) {
  return text.length > 40 ? text.substring(0, 40) + "..." : text;
}

function generateClassSectionOptions() {

  const unique = [...new Set(students.map(groupOf).filter(Boolean))].sort((a, b) => {
    if (printType !== "student") return a.localeCompare(b);
    const [c1, s1] = a.split("-"), [c2, s2] = b.split("-");
    return prClassRank(c1) - prClassRank(c2) || String(c1).localeCompare(String(c2), undefined, { numeric: true }) || (s1 || "").localeCompare(s2 || "");
  });
  const container = document.getElementById("classSectionOptions");
  // P2e.1: "5-A · 42 · 3 not ready"
  container.innerHTML = unique.map(cs => {
    const l = students.filter(s => groupOf(s) === cs), nr = l.filter(s => !(prState[idOf(s)] || {}).ready).length;
    return `<label><input type="checkbox" class="csCheck" value="${prEsc(cs)}"> <b>${prEsc(cs)}</b> <span class="md-pr__ddn">· ${l.length}${nr ? ` · <span class="md-pr__ddbad">${nr} not ready</span>` : " · ✓ all ready"}</span></label>`;
  }).join("") || `<div class="md-pr__ddnone">No classes</div>`;

  document.querySelectorAll(".csCheck").forEach(cb => {
    cb.addEventListener("change", applyFilter);
  });
}

async function downloadCardsPDF() {
  if (cardPages.length === 0) {
    prNotice("Preview the cards first.");
    return;
  }
  if (!(await recordPrint("cards", "pdf", printedIds()))) return;
  // P2e.1f: one sheet at a time (fast, little memory), 300 dpi
  const box = document.getElementById("cardContainer"), htmls = cardPages.map((page, i) => prSheetHtml(page, i, cardPages.length));
  const ok = await prPdf(htmls, i => { box.innerHTML = htmls[i]; return box.querySelector(".page"); }, `${schoolInfo.school_name || school}_${printType}_cards.pdf`, "cards");
  renderCardPage();                                         // back to the sheet being looked at
  if (!ok) prNotice("The PDF couldn't be created. Try again.");
}

function renderCardPage() {
  if (!isTemplateReady()) {
    prNotice("The design is still loading. Try again in a moment.");
    return;
  }
  const container = document.getElementById("cardContainer");
  const pageData = cardPages[currentCardPage - 1] || [];
  container.innerHTML = prSheetHtml(pageData, currentCardPage - 1, cardPages.length);       // P2e.1b: real size
}

function renderCardPagination() {
  const h = prPagerHtml(currentCardPage, cardPages.length, "goToCardPage", "Sheet");
  ["cardPagination", "cardPagination2"].forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = h; });
}

function goToCardPage(page) {
  currentCardPage = Math.max(1, Math.min(cardPages.length || 1, page));
  renderCardPage();
  renderCardPagination();
  prScrollTo("cardPagination");
}

function renderAllCardPages() {
  if (!isTemplateReady()) {
    prNotice("The design is still loading. Try again in a moment.");
    return;
  }
  const container = document.getElementById("cardContainer");
  container.innerHTML = cardPages.map((page, i) => prSheetHtml(page, i, cardPages.length)).join("");
}

async function printAllCards() {
  if (cardPages.length === 0) { prNotice("Preview the cards first."); return; }
  if (!(await recordPrint("cards", "print", printedIds()))) return;
  renderAllCardPages();
  prPrintNow();
}

// BACK SHEETS (P2e.1b): one back for every front, in the same places on the sheet as the fronts
function prBackTemplate() {
  if (!isTemplateReady()) { prNotice("The design is still loading. Try again in a moment."); return null; }
  const template = window.CARD_TEMPLATES[currentTemplateId];
  if (!template || !template.renderBack) { prNotice("This design has no back side."); return null; }
  if (!cardPages.length) { prNotice("Preview the cards first."); return null; }
  return template;
}
function renderBackSheets(template) {
  document.getElementById("cardContainer").innerHTML = cardPages.map((page, i) => prSheetHtml(page, i, cardPages.length, { back: template })).join("");
}
async function printBackSheet() {
  const template = prBackTemplate(); if (!template) return;
  if (!(await recordPrint("cards", "back_print", printedIds()))) return;
  renderBackSheets(template);
  prPrintNow();
}

async function downloadBackSheetPDF() {
  const template = prBackTemplate(); if (!template) return;
  if (!(await recordPrint("cards", "back_pdf", printedIds()))) return;
  const box = document.getElementById("cardContainer"), htmls = cardPages.map((page, i) => prSheetHtml(page, i, cardPages.length, { back: template }));
  const ok = await prPdf(htmls, i => { box.innerHTML = htmls[i]; return box.querySelector(".page"); }, `${schoolInfo.school_name || school}_${printType}_back_sheets.pdf`, "backs");
  renderCardPage();
  if (!ok) prNotice("The PDF couldn't be created. Try again.");
}

function updateSelectionUI() {
  const t = P_TYPES[printType], ticked = prTicked();
  const count = ticked.length, notReady = ticked.filter(s => !(prState[idOf(s)] || {}).ready).length;
  const label = document.getElementById("selectionCount");
  if (label) label.innerText = `${count} ${count === 1 ? t.one : t.many} ticked`;
  const btn = document.getElementById("generateBtn");
  if (btn) btn.innerText = `Preview cards (${count})`;
  const sum = document.getElementById("prSumText");
  if (sum) {
    const pages = Math.ceil(count / prPerSheet()), des = prDesignName();
    sum.innerHTML = `<b>${count} card${count === 1 ? "" : "s"}</b>${count ? ` · ${pages} A4 page${pages === 1 ? "" : "s"}` : ""}${des ? ` · ${prEsc(des)}` : ""}${schoolInfo.session ? ` · ${prEsc(schoolInfo.session)}` : ""}` +
      (notReady ? ` <span class="md-pr__sumbad">· ${notReady} ticked ${notReady === 1 ? "has a problem" : "have problems"}</span>` : "");
  }
  const lbl = document.getElementById("globalSelectLbl"); if (lbl) lbl.textContent = `Tick all shown (${filtered.length})`;
  updateGlobalCheckbox();
}

// 🔥 NEW — measures a template's own intrinsic card size to determine orientation
async function detectTemplateOrientation(templateId) {
  const probe = document.createElement("div");
  probe.className = `card-size-template_${templateId}`;
  probe.style.cssText = "position:absolute; visibility:hidden; left:-9999px; top:-9999px;";
  document.body.appendChild(probe);

  const rect = probe.getBoundingClientRect();
  document.body.removeChild(probe);

  if (rect.width === 0 && rect.height === 0) {
    console.warn(`No card-size-template_${templateId} CSS found — defaulting to landscape.`);
    return "landscape";
  }

  return rect.width >= rect.height ? "landscape" : "portrait";
}

// 🔥 NEW — explicit metadata first, auto-detection as fallback, cached either way
async function getTemplateOrientation(templateId) {
  if (templateOrientationCache[templateId]) return templateOrientationCache[templateId];

  const template = window.CARD_TEMPLATES[templateId];
  if (template && (template.orientation === "landscape" || template.orientation === "portrait")) {
    templateOrientationCache[templateId] = template.orientation;
    return template.orientation;
  }

  const detected = await detectTemplateOrientation(templateId);
  templateOrientationCache[templateId] = detected;
  return detected;
}

// 🔥 NEW — returns correct jsPDF orientation + page dimensions for a card orientation
function getPdfPageDims(orientation) {
  return orientation === "portrait"
    ? { pdfOrientation: "l", width: 297, height: 210 }
    : { pdfOrientation: "p", width: 210, height: 297 };
}

// 🔥 NEW — injects/updates a dynamic @page rule right before printing
function setPrintPageOrientation(orientation) {
  let styleEl = document.getElementById("dynamicPageOrientation");
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "dynamicPageOrientation";
    document.head.appendChild(styleEl);
  }
  styleEl.innerHTML = orientation === "portrait"
    ? "@page { size: A4 landscape; margin: 0; }"
    : "@page { size: A4; margin: 0; }";
}


// The CSS class a card needs: custom designs, designs based on a built-in template, built-in templates
function cardClassFor(templateId) {
  const t = window.CARD_TEMPLATES && window.CARD_TEMPLATES[templateId];
  if (t && t.__base) return `t2-card-${t.__base}`;
  return String(templateId).indexOf("custom_") === 0 ? "custom-card" : `t2-card-${templateId}`;
}

// ── CARD DESIGN CHOICE: a school can have several designs (★ Default first) ──
async function setupDesignChoice() {
  const wrap = document.getElementById("designChoiceWrap");
  const sel  = document.getElementById("designSelect");
  if (!wrap || !sel) return;
  let rows = [];
  try {
    const raw = await fetch(`${API_URL}?action=getCustomTemplates`).then(r => r.json());
    if (raw && raw.length > 1) {
      const h = raw[0];
      rows = raw.slice(1).map(r => { const o = {}; h.forEach((k, i) => o[k] = r[i]); return o; });
    }
  } catch (err) { rows = []; }
  const code = String(school || "").toLowerCase();
  const typeOf = r => { const v = String(r.card_type || "").toLowerCase(); return P_TYPES[v] ? v : "student"; };
  const wantType = printType === "management" && !schoolInfo.management_template ? "staff" : printType;
  const designs = rows.filter(r => String(r.visibility || "").toLowerCase() === "school" &&
                                   String(r.owner_school || "").toLowerCase() === code && typeOf(r) === wantType);
  const def = printDefault;
  const nameOf = id => {
    const c = rows.find(r => r.template_id === id);
    if (c) return c.template_name;
    const b = (typeof TEMPLATE_REGISTRY !== "undefined" ? TEMPLATE_REGISTRY : []).find(t => t.id === id);
    return b ? b.name : id;
  };
  const options = [{ id: def, name: nameOf(def) }].concat(designs.filter(d => d.template_id !== def).map(d => ({ id: d.template_id, name: d.template_name })));
  options.forEach(o => { prDesignNames[o.id] = o.name; });                     // P2e.1: the name shown in the summary
  if (options.length <= 1) { wrap.style.display = "none"; return; }
  sel.innerHTML = options.map((o, i) => `<option value="${o.id}">${i === 0 ? "★ " : ""}${String(o.name).replace(/</g, "&lt;")}${i === 0 ? " (default)" : ""}</option>`).join("");
  sel.value = currentTemplateId === def ? def : sel.value;
  wrap.style.display = "";
  prDesignShow();
}

async function switchDesign(templateId) {
  const sel = document.getElementById("designSelect");
  if (sel) sel.disabled = true;
  try {
    await activateTemplate(templateId);
    prComputeAll(); applyFilter(); updateSelectionUI(); prMeasureAll();         // P2e.1: readiness follows the design
    if (cardPages.length && !prDesignError) { renderCardPage(); renderCardPagination(); prCardSummary(cardPages.flat()); }
  } finally {
    if (sel) sel.disabled = false;
  }
}


/* =============================================
   📋 DATA VERIFICATION CHECKLIST - for the school to check the data before printing (P2e.1b)
   Table view: A4 landscape, every field of the school (address too), class-section and ID on every row,
   rows split over pages by their real height. Card view: the real cards at real size with the
   CHECKLIST mark (PDF only). Both: class-section, then name A–Z. The missing list has the same two views.
   ============================================= */
const CL_ROWS_PER_PAGE = 12;                 // only when row heights can't be measured
const clEsc = v => String(v === undefined || v === null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;");
function clPick(s, re) {
  const k = Object.keys(s).find(k => re.test(String(k).toLowerCase().replace(/[^a-z0-9]/g, "_")));
  return k ? String(s[k] === undefined || s[k] === null ? "" : s[k]).replace(/^'/, "") : "";
}
function clDate(v) {
  if (v instanceof Date) return `${String(v.getDate()).padStart(2, "0")}/${String(v.getMonth() + 1).padStart(2, "0")}/${v.getFullYear()}`;
  const iso = /^(\d{4})-(\d{2})-(\d{2})T/.exec(String(v || ""));
  if (iso) { const d = new Date(v); if (!isNaN(d)) return clDate(d); }
  return String(v || "").replace(/^'/, "");
}
// every field of the school's sheet, in the sheet's order (not the system columns, not those with their own column)
const CL_SYSTEM = ["student_id", "name", "class", "section", "category", "designation", "photo_id", "photo_link", "timestamp", "added_by", "added_via", "updated_by",
                   "status", "deleted_at", "deleted_by", "restored_at", "restored_by"];
function checklistColumns() {
  const fields = (headersGlobal || []).filter(h => { const k = prNorm(h); return k && !CL_SYSTEM.includes(k) && k !== prNorm(pIdKey); });
  return fields.map(h => [String(h).replace(/_/g, " "), s => { const v = s[h]; return v instanceof Date ? clDate(v) : (/dob|birth|date/i.test(h) ? clDate(v) : String(v === undefined || v === null ? "" : v).replace(/^'/, "")); }, prNorm(h)]);
}
function clGroupLabel() { return printType === "student" ? "Class-Section" : "Designation"; }
function clGroupOf(s) { return printType === "student" ? (groupOf(s).replace(/-$/, "") || "—") : (s.Designation || "—"); }
function clPhotoCell(s) {
  return s.Photo_Link && typeof getPhotoUrl === "function"
    ? `<img src="${getPhotoUrl(s.Photo_Link, "w_90,h_110,c_fill,e_grayscale")}" crossorigin="anonymous" alt="">` : `<div class="cl-nophoto">No photo</div>`;
}
// P2e.1c: classes on pages. Automatic until the operator picks: whole classes ticked → each class on a new page;
// a few people from different classes → they run on (no half-empty pages)
let clByClassPick = null;
let prCardsByClass = false;                  // card sheets: classes run on (no card space wasted) unless ticked
let clPages = [], clPage = 1;                // the list's pages (HTML) and the one on screen
function prGroupsOf(list) {
  const out = []; list.forEach(s => { const g = clGroupOf(s), last = out[out.length - 1]; if (last && last.g === g) last.list.push(s); else out.push({ g, list: [s] }); });
  return out;
}
function prChunk(list, per, byGroup) {
  const out = [];
  (byGroup ? prGroupsOf(list).map(x => x.list) : [list]).forEach(part => { for (let i = 0; i < part.length; i += per) out.push(part.slice(i, i + per)); });
  return out;
}
function clAutoByClass() {
  const base = clMode === "missing" ? prInScope : prTicked();
  const all = {}, mine = {};
  students.forEach(s => { const g = clGroupOf(s); all[g] = (all[g] || 0) + 1; });
  base.forEach(s => { const g = clGroupOf(s); mine[g] = (mine[g] || 0) + 1; });
  const gs = Object.keys(mine);
  return gs.length > 0 && gs.every(g => mine[g] === all[g]);
}
function clByClass() { return clByClassPick !== null ? clByClassPick : clAutoByClass(); }
function clSetByClass(v) { clByClassPick = !!v; clPage = 1; clDraw(); }
function clRange(r) { return !r ? "" : r[0] === r[1] ? String(r[0]) : `${r[0]}–${r[1]}`; }
// the class-wise count (page 1, or its own first page)
// P2e.1f: the class-wise count as pages: only as many tables side by side as fit across the page, and as many rows as fit down it;
// a school with many classes gets a second count page (the list starts after it)
function clSumLayout(narrow) {
  const miss = clMode === "missing";
  return { cols: narrow ? (miss ? 1 : 2) : (miss ? 2 : 3), rows: narrow ? 44 : 30 };
}
function clSummaryPageCount(people, narrow) { const L = clSumLayout(narrow); return Math.max(1, Math.ceil(prGroupsOf(people).length / (L.cols * L.rows))); }
function clSummaryPages(people, ranges, unit, narrow) {
  const miss = clMode === "missing";                              // the missing list also counts what is missing
  const rows = prGroupsOf(people).map(x => ({ g: x.g, n: x.list.length, np: x.list.filter(s => prKinds(s).has("nophoto")).length, dm: x.list.filter(s => prKinds(s).has("details")).length }));
  const tot = rows.reduce((a, r) => ({ n: a.n + r.n, np: a.np + r.np, dm: a.dm + r.dm }), { n: 0, np: 0, dm: 0 });
  const who = miss ? "With something missing" : (printType === "student" ? "Students" : "People");
  const th = `<tr><th>${clGroupLabel()}</th><th>${who}</th>${miss ? "<th>No photo</th><th>Details missing</th>" : ""}<th>On ${unit.toLowerCase()}</th></tr>`;
  const tr = r => `<tr><td><b>${clEsc(r.g)}</b></td><td>${r.n}</td>${miss ? `<td>${r.np || ""}</td><td>${r.dm || ""}</td>` : ""}<td>${clRange(ranges[r.g])}</td></tr>`;
  const totRow = `<tr class="cl-tot"><td>Total (${rows.length} ${printType === "student" ? (rows.length === 1 ? "class" : "classes") : (rows.length === 1 ? "group" : "groups")})</td><td>${tot.n}</td>${miss ? `<td>${tot.np || ""}</td><td>${tot.dm || ""}</td>` : ""}<td></td></tr>`;
  const L = clSumLayout(narrow), perPage = L.cols * L.rows, pages = Math.max(1, Math.ceil(rows.length / perPage));
  const first = pages + 1;                                       // the list starts right after the count
  const out = [];
  for (let p = 0; p < pages; p++) {
    const part = rows.slice(p * perPage, (p + 1) * perPage), cols = Math.min(L.cols, Math.max(1, Math.ceil(part.length / L.rows))), per = Math.ceil(part.length / cols) || 1;
    const tables = [];
    for (let c = 0; c < cols; c++) tables.push(`<table class="cl-sumt"><thead>${th}</thead><tbody>${part.slice(c * per, (c + 1) * per).map(tr).join("")}${p === pages - 1 && c === cols - 1 ? totRow : ""}</tbody></table>`);
    out.push(`<div class="cl-sum"><div class="cl-sumh">${printType === "student" ? "Class-wise count" : "Count by designation"}${pages > 1 ? ` (${p + 1} of ${pages})` : ""}</div><div class="cl-sumcols">${tables.join("")}</div>` +
      (p === pages - 1 ? `<p class="cl-sumnote">The list starts on page ${first}. Don't need ${pages > 1 ? "these pages" : "this page"}? Print from page ${first}.</p>` : "") + `</div>`);
  }
  return out;
}
function clSummaryHtml(people, ranges, unit, narrow) { return clSummaryPages(people, ranges, unit, narrow).join(""); }
function clHead(title, p, total, groups) {
  const gl = (groups || []).length ? (groups.length > 4 ? `${groups.slice(0, 4).join(", ")} +${groups.length - 4} more` : groups.join(", ")) : "";
  const lbl = printType === "student" ? (groups.length === 1 ? "Class" : "Classes") : (groups.length === 1 ? "Designation" : "Designations");
  return `<div class="cl-head">
        <b class="cl-school">${clEsc(schoolInfo.school_name || school)}</b>
        <span class="cl-title">${clEsc(title)}</span>
        <span class="cl-meta">${gl ? `${lbl}: <span class="cl-on">${clEsc(gl)}</span> · ` : ""}Session ${clEsc(schoolInfo.session || "")} · ${clDate(new Date())} · Page ${p + 1} of ${total}</span>
      </div>`;
}
function clRows(people, restart) {                          // restart: numbers start at 1 in every class (each class on its own pages)
  const rows = []; let last = null, n = 0;
  people.forEach(s => { const g = clGroupOf(s); if (g !== last) { rows.push({ group: g }); last = g; if (restart) n = 0; } rows.push({ s, n: ++n }); });
  return rows;
}
// measure the rows and the summary on a hidden page of the same size (no layout engine → count rows instead)
function clMeasure(pageHtml, sumHtml, cls, w, h) {
  let stage = document.getElementById("clMeasure");
  if (!stage) { stage = document.createElement("div"); stage.id = "clMeasure"; stage.className = "md-raw md-pr__measure"; stage.setAttribute("aria-hidden", "true"); document.body.appendChild(stage); }
  const m = { ok: false, avail: 0, heights: [], gh: 0, sumH: 0 };
  try {
    stage.innerHTML = pageHtml;
    const page = stage.querySelector(".cl-page"), body = page && page.querySelector("tbody"), foot = page && page.querySelector(".cl-foot");
    if (page && body && page.clientHeight) {
      const pr = page.getBoundingClientRect(), br = body.getBoundingClientRect(), mm = pr.height / parseFloat(page.dataset.h);
      m.avail = pr.height - (br.top - pr.top) - (foot ? foot.offsetHeight : 0) - 10 * mm - 2 * mm;   // 10 mm page edge, 2 mm to spare
      m.heights = [...body.children].map(tr => tr.getBoundingClientRect().height);
      const gi = [...body.children].findIndex(tr => tr.classList.contains("cl-group")); m.gh = gi >= 0 ? m.heights[gi] : 0;
      if (sumHtml) { stage.innerHTML = `<div class="cl-page ${cls}" data-w="${w}" data-h="${h}">${sumHtml}</div>`; const sm = stage.querySelector(".cl-sum"); m.sumH = sm ? sm.getBoundingClientRect().height + 4 * mm : 0; }
      m.ok = m.heights.some(x => x > 0) && m.avail > 0;
    }
  } catch (err) { m.ok = false; }
  stage.innerHTML = "";
  return m;
}
// rows → pages. A heading never ends a page; a class that runs on gets its heading again; with byClass every class starts a page
function clPaginate(rows, m, byClass, reserve) {
  const pages = []; let cur = [], used = 0, group = null;
  const room = () => m.ok ? m.avail - (pages.length === 0 ? reserve : 0) : CL_ROWS_PER_PAGE;
  const push = () => { pages.push(cur); cur = []; used = 0; };
  rows.forEach((r, i) => {
    const h = m.ok ? m.heights[i] : 1;
    if (r.group !== undefined) {
      if (cur.length && (byClass || used + h + (m.ok ? (m.heights[i + 1] || 0) : 1) > room())) push();
      group = r.group; cur.push(r); used += h; return;
    }
    if (cur.length && used + h > room()) { push(); cur.push({ group }); used = m.ok ? m.gh : 1; }
    cur.push(r); used += h;
  });
  if (cur.length) pages.push(cur);
  return pages.map((pr, i) => {
    const groups = [...new Set(pr.filter(r => r.group !== undefined).map(r => r.group))], last = groups[groups.length - 1];
    const next = pages[i + 1], runsOn = next && next[0].group === last;
    return { rows: pr, groups, ends: runsOn ? groups.slice(0, -1) : groups };
  });
}
// a list as A4 pages: the class-wise count on page 1 (or on its own first page when classes start new pages or it is long)
function clBuildTable(spec) {
  const byClass = clByClass(), w = spec.land ? 297 : 210, h = spec.land ? 210 : 297, cls = spec.land ? "cl-land" : "";
  const rows = clRows(spec.people, byClass);
  const groupHtml = g => `<tr class="cl-group"><td colspan="${spec.colspan}">${clGroupLabel()}: ${clEsc(g)}</td></tr>`;
  const body = list => list.map(r => r.group !== undefined ? groupHtml(r.group) : spec.rowHtml(r)).join("");
  const table = list => `<table class="cl-table"><thead>${spec.head}</thead><tbody>${body(list)}</tbody></table>`;
  const page = (p, total, inner, info) => `
    <div class="cl-page ${cls}" data-w="${w}" data-h="${h}">
      ${clHead(spec.title, p, total, info.groups)}
      ${inner}
      <div class="cl-foot">${spec.foot(info, byClass)}</div>
    </div>`;
  const m = clMeasure(page(0, 1, table(rows), { groups: [], ends: [] }), "", cls, w, h);
  const split = clPaginate(rows, m, byClass, 0);
  // P2e.1e/f: the count has its own page(s) first, so the list can be printed from the page after it
  const off = clSummaryPageCount(spec.people, false), total = split.length + off, ranges = {};
  split.forEach((pg, i) => pg.groups.forEach(g => { const r = ranges[g] || (ranges[g] = [i + 1 + off, i + 1 + off]); r[1] = i + 1 + off; }));
  const out = split.map((pg, i) => page(i + off, total, table(pg.rows), pg));
  const sums = clSummaryPages(spec.people, ranges, "Pages", false);
  return sums.map((sum, i) => page(i, total, sum, { groups: [], ends: [], cover: true })).concat(out);
}

function buildChecklistPages() {
  if (clMode === "missing") return buildMissingPages();
  const people = prTicked().sort(prCompare);                // class-section, then name A–Z
  const cols = checklistColumns(), student = printType === "student";
  return clBuildTable({
    people, land: true, colspan: cols.length + 6,
    title: student ? "Data verification checklist" : `Data verification checklist — ${P_TYPES[printType].label}`,
    head: `<tr><th class="cl-n">No.</th><th class="cl-ph">Photo</th><th class="cl-id">ID</th>${student ? `<th class="cl-grp">Class-Section</th><th>Name</th>` : `<th>Name</th><th>Designation</th>`}${cols.map(c => `<th${/address/.test(c[2]) ? ` class="cl-addr"` : ""}>${clEsc(c[0])}</th>`).join("")}<th class="cl-ok">✓ / Correction</th></tr>`,
    rowHtml: r => `<tr><td>${r.n}</td><td>${clPhotoCell(r.s)}</td><td class="cl-nw">${clEsc(idOf(r.s))}</td>` +
      (student ? `<td class="cl-nw"><b>${clEsc(clGroupOf(r.s))}</b></td><td><b>${clEsc(r.s.Name)}</b></td>` : `<td><b>${clEsc(r.s.Name)}</b></td><td>${clEsc(r.s.Designation || "")}</td>`) +
      `${cols.map(c => `<td>${clEsc(c[1](r.s))}</td>`).join("")}<td></td></tr>`,
    foot: (info, byClass) => `<span>Checked by: ____________________</span>` +
      (byClass && !info.cover && info.ends.length ? `<span>Class teacher: ____________________ &nbsp; Date: ____________</span>` : "") +
      `<span>Signature &amp; stamp: ____________________</span>`
  });
}

const CL_CSS = `
  .cl-page { width:210mm; height:297mm; padding:10mm; box-sizing:border-box; background:#fff; color:#000; overflow:hidden;
             font-family:Arial, sans-serif; font-size:9.5pt; display:flex; flex-direction:column; page-break-after:always; break-after:page; margin:0 auto 6mm; text-align:left; }
  .cl-page.cl-land { width:297mm; height:210mm; font-size:8.5pt; }
  .cl-head { display:flex; align-items:baseline; justify-content:space-between; gap:4mm; border-bottom:1.5px solid #000; padding-bottom:1.5mm; margin-bottom:2.5mm; font-size:8.5pt; }
  .cl-school { font-size:11pt; font-weight:700; flex:none; max-width:45%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .cl-title { font-size:9.5pt; flex:none; }
  .cl-meta { text-align:right; }
  .cl-meta .cl-on { font-weight:700; }
  .cl-table { width:100%; border-collapse:collapse; }
  .cl-table th, .cl-table td { border:1px solid #000; padding:1mm 1.4mm; text-align:left; vertical-align:middle; }
  .cl-table th { background:#fff; font-weight:700; }
  .cl-table th, .cl-table td, .cl-sumt th, .cl-sumt td { font-size:inherit; max-width:none; overflow:visible; white-space:normal; text-overflow:clip; position:static; overflow-wrap:anywhere; }
  .cl-sum { margin:0 0 4mm; }
  .cl-sumh { font-weight:700; font-size:10pt; margin-bottom:1.5mm; }
  .cl-sumcols { display:flex; gap:5mm; align-items:flex-start; }
  .cl-sumt { border-collapse:collapse; flex:1; font-size:8.5pt; }
  .cl-sumt th, .cl-sumt td { border:1px solid #000; padding:.8mm 1.6mm; text-align:center; vertical-align:middle; }
  .cl-sumt th:first-child, .cl-sumt td:first-child { text-align:left; }
  .cl-sumt th { font-weight:700; color:#000; text-transform:none; letter-spacing:0; background:#e8e8e8; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  .cl-sumt { flex:0 1 auto; min-width:60mm; }
  .cl-sumt tbody tr:nth-child(even):not(.cl-tot) td { background:#f6f6f6; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  .cl-sumt th, .cl-sumt td { overflow-wrap:normal; word-break:normal; }
  .cl-sumt th:not(:first-child) { white-space:nowrap; }
  .cl-sumt .cl-tot td { font-weight:700; border-top:2px solid #000; }
  .cl-sumnote { margin:3mm 0 0; font-size:8.5pt; font-style:italic; }
  .cl-cover { position:absolute; left:10mm; top:10mm; right:10mm; bottom:10mm; display:flex; flex-direction:column; color:#000; text-align:left; font-family:Arial, sans-serif; font-size:9.5pt; }
  .cl-table tr:hover { transform:none; background:none; }
  .cl-table tr { break-inside:avoid; }
  .cl-table .cl-n { width:7mm; } .cl-table .cl-ph { width:12mm; } .cl-table .cl-ok { width:30mm; } .cl-table .cl-addr { width:45mm; }
  .cl-table .cl-nw { white-space:nowrap; overflow-wrap:normal; }
  .cl-table img { width:10mm; height:12.5mm; object-fit:cover; display:block; filter:grayscale(1); }
  .cl-nophoto { width:10mm; height:12.5mm; border:1px dashed #000; font-size:6pt; display:flex; align-items:center; justify-content:center; text-align:center; box-sizing:border-box; }
  .cl-group td { font-weight:700; background:#fff; border-top:2px solid #000; }
  .cl-foot { margin-top:auto; padding-top:4mm; display:flex; justify-content:space-between; font-size:8.5pt; }
  @media print { .cl-page { margin:0; } }`;

let clMode = "checklist";                    // "checklist" | "missing"
let clView = "table";                        // "table" | "cards"
function clEnsureCss() { if (!document.getElementById("clCss")) { const st = document.createElement("style"); st.id = "clCss"; st.textContent = CL_CSS; document.head.appendChild(st); } }
function clPeople() { return clMode === "missing" ? prMissingPeople() : prTicked().sort(prCompare); }
function clTitleText() {
  const n = clPeople().length, who = printType === "student" ? (n === 1 ? "student" : "students") : (n === 1 ? "person" : "people");
  return `${clMode === "missing" ? "Missing list" : "Checklist"} · ${n} ${who}`;
}
function clSubText() { return clMode === "missing" ? "Only the people with something missing, for the class teacher" : "For the school to check the data before printing"; }
function clDraw() {
  const box = document.getElementById("checklistContainer"); if (!box) return;
  clEnsureCss();
  const ti = document.getElementById("checklistTitle"); if (ti) ti.textContent = clTitleText();
  const sub = document.getElementById("clSub"); if (sub) sub.textContent = clSubText();
  document.querySelectorAll("#clViews [data-view]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.view === clView)));
  const by = clByClass();
  document.querySelectorAll("#clClasses [data-by]").forEach(b => b.setAttribute("aria-pressed", String((b.dataset.by === "new") === by)));
  const hint = document.getElementById("clClassHint");
  if (hint) hint.textContent = clByClassPick !== null ? "" : by ? "Chosen because whole classes are ticked (easy to hand out)" : "Chosen because only some students of these classes are ticked (no half-empty pages)";
  const pb = document.getElementById("clPrintBtn"); if (pb) pb.hidden = clView === "cards";      // card view: PDF only (the mark is part of the picture)
  const note = document.getElementById("clViewNote");
  if (clView === "cards") {
    const err = clCardViewProblem();
    if (err) { clPages = []; box.innerHTML = `<div class="md-pr__clerr">${prEsc(err)}</div>`; clPagerDraw(); if (note) note.textContent = ""; return; }
    clPages = clCardPages(clPeople(), clMode === "missing");
    if (note) note.textContent = "Real cards at real size, marked CHECKLIST · PDF only";
  } else {
    clPages = buildChecklistPages();
    if (note) note.textContent = "";
  }
  clPage = Math.max(1, Math.min(clPage, clPages.length || 1));
  clShowPage();
}
// one page on screen at a time (print and PDF still have every page)
function clShowPage() {
  const box = document.getElementById("checklistContainer"); if (!box) return;
  box.innerHTML = clPages[clPage - 1] || "";
  if (clView === "cards") clFinishCards(box);
  clPagerDraw();
}
function clPagerDraw() { const h = prPagerHtml(clPage, clPages.length, "clGoPage", "Page"); ["clPager", "clPager2"].forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = h; }); }
function clGoPage(n) { clPage = Math.max(1, Math.min(clPages.length || 1, n)); clShowPage(); prScrollTo("clPager"); }
// ‹ Prev · Page [3] of 40 · Next ›
function prPagerHtml(cur, total, fn, word) {
  if (total <= 1) return total === 1 ? `<span class="md-pr__pgtxt">${word} 1 of 1</span>` : "";
  const w = word.toLowerCase();
  let opts = ""; for (let i = 1; i <= total; i++) opts += `<option value="${i}"${i === cur ? " selected" : ""}>${i}</option>`;
  return `<div class="md-pr__pgrow">` +
    `<button type="button" class="md-btn md-btn--primary md-btn--sm md-pr__pgbtn" onclick="${fn}(${cur - 1})"${cur <= 1 ? " disabled" : ""}>← Previous ${w}</button>` +
    `<span class="md-pr__pgtxt">${word} <b>${cur}</b> of ${total}<label class="md-pr__pggo">Go to <select onchange="${fn}(+this.value)" aria-label="Go to ${w}">${opts}</select></label></span>` +
    `<button type="button" class="md-btn md-btn--primary md-btn--sm md-pr__pgbtn" onclick="${fn}(${cur + 1})"${cur >= total ? " disabled" : ""}>Next ${w} →</button></div>`;
}
// after a page change from the bottom bar, bring the top of the page back into view
function prScrollTo(id) { const el = document.getElementById(id); if (el && el.getBoundingClientRect && el.getBoundingClientRect().top < 0 && el.scrollIntoView) el.scrollIntoView({ block: "start" }); }
function clSetView(v) { clView = v === "cards" ? "cards" : "table"; clPage = 1; clDraw(); }
function clCardViewProblem() {
  if (noDesign) return `No ${P_TYPES[printType].label} design yet, so there is no card view. Use the table view.`;
  if (prDesignError) return prDesignError;
  if (!isTemplateReady()) return "The design is still loading. Try again in a moment.";
  return "";
}
function showChecklist() {
  if (!prTicked().length) { prNotice(`Tick at least one ${P_TYPES[printType].one}.`); return; }
  if (clMode !== "checklist") clByClassPick = null;           // a choice made for the other list doesn't carry over
  clMode = "checklist"; prNotice("");
  clOpen();
}
function clOpen() {
  const sec = document.getElementById("checklistSection"), box = document.getElementById("checklistContainer");
  if (!sec || !box) return;
  const cs = document.getElementById("cardSection"); if (cs) cs.style.display = "none";      // P2e.1c: one panel at a time
  clPage = 1;
  clDraw();
  sec.style.display = "block";
  if (sec.scrollIntoView) sec.scrollIntoView({ behavior: "smooth", block: "start" });
}

function checklistIds() { return clPeople().map(idOf); }
function clKind() { return clMode === "missing" ? "missing" : "checklist"; }

// Print the table in its own window, so only the list is printed (black & white, A4)
async function printChecklist() {
  if (clView === "cards") { prNotice("The card view is only a PDF. Use Download PDF."); return; }
  // open the window right away (pop-up blockers only allow it straight after the click), then record
  const w = window.open("", "_blank");
  if (!w) { prNotice("Allow pop-ups for this site to print the list."); return; }
  w.document.write("<p style='font-family:Arial; padding:24px;'>⏳ Preparing the list…</p>");
  if (!(await recordPrint(clKind(), "print", checklistIds()))) { w.close(); return; }
  const pages = buildChecklistPages(), land = true;          // P2e.1c: the missing list is landscape too
  w.document.open();
  w.document.write(`<!DOCTYPE html><html><head><title>${clMode === "missing" ? "Missing list" : "Data verification checklist"}</title><style>${CL_CSS} @page { size:A4${land ? " landscape" : ""}; margin:0; } body { margin:0; }
    #clWait { position:fixed; top:8px; left:8px; background:#fff; border:1px solid #000; padding:6px 10px; font:13px Arial, sans-serif; } @media print { #clWait { display:none; } }</style></head>
    <body><div id="clWait">Loading photos…</div>${pages.join("")}</body></html>`);
  w.document.close();
  // P2e.1c: print only once every photo has loaded (or after 60 s), so no photo prints blank
  let printed = false;
  const go = () => { if (printed || w.closed) return; printed = true; const m = w.document.getElementById && w.document.getElementById("clWait"); if (m) m.remove(); w.focus(); w.print(); };
  const t0 = Date.now();
  const tick = () => {
    if (printed || w.closed) return;
    const imgs = w.document.images ? [...w.document.images] : [], done = imgs.filter(i => i.complete).length;
    const m = w.document.getElementById && w.document.getElementById("clWait"); if (m) m.textContent = `Loading photos… ${done} of ${imgs.length}`;
    if (done >= imgs.length || Date.now() - t0 > 60000) go(); else setTimeout(tick, 300);
  };
  setTimeout(tick, 300);
}

async function downloadChecklistPDF() {
  if (clView === "cards") { const err = clCardViewProblem(); if (err) { prNotice(err); return; } }
  if (!(await recordPrint(clKind(), "pdf", checklistIds()))) return;
  const box = document.getElementById("checklistContainer");
  if (!box) return;
  clDraw();                                                // the list as it is now
  if (!clPages.length) return;
  const sel = clView === "cards" ? ".md-pr__clsheet" : ".cl-page";
  const name = `${schoolInfo.school_name || school}_${printType}_${clMode === "missing" ? "missing_list" : "checklist"}${clView === "cards" ? "_cards" : ""}.pdf`;
  // P2e.1f: one page at a time (a 185-page list took 6 minutes when every page was on the screen at once)
  const ok = await prPdf(clPages, i => { box.innerHTML = clPages[i]; if (clView === "cards") clFinishCards(box); return box.querySelector(sel); }, name, "list");
  clShowPage();                                            // back to the page being looked at
  if (!ok) prNotice("The PDF couldn't be created. Try again.");
}


/* =============================================
   P2e.1 PRINT REDESIGN: who is ready, who was printed before, proofs, the missing list
   ============================================= */
const PR_REASONS = ["Data corrected (school's mistake)", "Data corrected (vendor's mistake)", "Lost", "Damaged", "Design changed", "Other"];
const PR_TILES = [["all", "All"], ["ready", "Ready"], ["nophoto", "No photo"], ["details", "Details missing"], ["fit", "May not fit"], ["printed", "Printed before"]];
function prEsc(v) { return String(v === undefined || v === null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
const prNorm = v => String(v || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

// Nursery, LKG, UKG, then 1…12, then anything else
function prClassRank(c) {
  const v = String(c || "").trim().toUpperCase().replace(/[.\s-]/g, "");
  const pre = { PLAYWAY: 0, PLAYGROUP: 0, PG: 0, PRENURSERY: 1, NURSERY: 2, NUR: 2, LKG: 3, UKG: 4, KG: 4 };
  if (pre[v] !== undefined) return pre[v];
  if (/^\d+$/.test(v)) return 100 + Number(v);
  return 1000;
}
function prCompare(a, b) {
  if (printType === "student") {
    return prClassRank(a.Class) - prClassRank(b.Class) || String(a.Class || "").localeCompare(String(b.Class || ""), undefined, { numeric: true }) ||
      String(a.Section || "").localeCompare(String(b.Section || "")) || String(a.Name || "").localeCompare(String(b.Name || ""));
  }
  return String(a.Designation || "").localeCompare(String(b.Designation || "")) || String(a.Name || "").localeCompare(String(b.Name || ""));
}

// The fields this design prints: a drag-and-drop design says it in its layout; built-in designs use "Fields on the card"
function prCustomLayout() {
  const t = window.CARD_TEMPLATES && window.CARD_TEMPLATES[currentTemplateId];
  return t && t.__layout && !t.__base ? t.__layout : null;
}
function prFieldsOnCard() {
  const lay = prCustomLayout();
  const list = lay ? ((lay.front && lay.front.fields) || []).filter(f => (f.source || "student") === "student" && f.dataField && f.type !== "photo" && f.type !== "image").map(f => f.dataField)
                   : (selectedFields || []);
  const seen = new Set();
  return list.filter(f => { const k = prNorm(f); if (!k || seen.has(k) || k === "section" || k.indexOf("address") !== -1) return false; seen.add(k); return true; });
}
function prDesignHasPhoto() {
  const lay = prCustomLayout();
  return lay ? ((lay.front && lay.front.fields) || []).some(f => f.type === "photo") : true;
}
// a person's value for a field (null = the school has no such column)
function prValueOf(s, field) {
  const nk = prNorm(field), key = Object.keys(s).find(k => prNorm(k) === nk);
  if (key === undefined) return null;
  const v = s[key];
  return v instanceof Date ? clDate(v) : String(v === undefined || v === null ? "" : v).replace(/^'/, "").trim();
}
function prLabelOf(field) { const nk = prNorm(field); const h = (headersGlobal || []).find(k => prNorm(k) === nk); return String(h || field).replace(/_/g, " "); }
function prCheckOne(s) {
  const id = idOf(s), problems = [], warn = [];
  if (prDesignHasPhoto() && !String(s.Photo_Link || "").trim()) problems.push({ k: "photo", text: "No photo" });
  prFieldsOnCard().forEach(f => {
    const v = prValueOf(s, f);
    if (v === null) return;
    const nk = prNorm(f), label = prLabelOf(f);
    if (v === "") { problems.push({ k: "missing", text: `${label} missing` }); return; }
    if ((nk === "dob" || nk.indexOf("birth") !== -1) && typeof mdDobProblem === "function" && mdDobProblem(v, printType === "student" ? "student" : "staff")) problems.push({ k: "wrong", text: "Wrong DOB" });
    else if (typeof mdIsPhoneKey === "function" && mdIsPhoneKey(nk) && typeof mdPhoneProblem === "function" && mdPhoneProblem(v, label)) problems.push({ k: "wrong", text: `Wrong ${label.toLowerCase()}` });
  });
  (prFit[id] || []).forEach(f => warn.push(`${f} may not fit`));
  return { ready: !problems.length, problems, warn, printed: prHistory[id] || null };
}
function prTicked() { return prInScope.filter(s => selectedStudentIds.has(idOf(s))); }
function prComputeAll() { prState = {}; students.forEach(s => { prState[idOf(s)] = prCheckOne(s); }); }
function prKinds(s) {
  const st = prState[idOf(s)] || { problems: [], warn: [] }, k = new Set();
  if (st.ready && !st.printed) k.add("ready");
  if (st.problems.some(p => p.k === "photo")) k.add("nophoto");
  if (st.problems.some(p => p.k !== "photo")) k.add("details");
  if (st.warn.length) k.add("fit");
  if (st.printed) k.add("printed");
  return k;
}
function prShows(s) { return prShow === "all" || prKinds(s).has(prShow); }
function prDrawTiles() {
  const box = document.getElementById("prTiles"); if (!box) return;
  const n = { all: prInScope.length }; PR_TILES.forEach(([k]) => { if (k !== "all") n[k] = prInScope.filter(s => prKinds(s).has(k)).length; });
  box.innerHTML = PR_TILES.filter(([k]) => k === "all" || k === "ready" || n[k] || prShow === k)
    .map(([k, label]) => `<button type="button" class="md-pr__tile md-pr__tile--${k}" data-show="${k}" aria-pressed="${prShow === k}" onclick="prSetShow('${k}')"><b>${n[k]}</b><span>${label}</span></button>`).join("");
}
function prSetShow(k) { prShow = prShow === k && k !== "all" ? "all" : k; applyFilter(); }
function prStatusHtml(s) {
  const st = prState[idOf(s)]; if (!st) return "";
  const bits = st.problems.map(p => `<span class="md-pr__bad">${prEsc(p.text)}</span>`);
  if (st.problems.some(p => p.k === "photo")) bits.push(`<a class="md-pr__fix" href="manage_photos.html">Photos page</a>`);
  if (st.problems.some(p => p.k !== "photo")) bits.push(`<a class="md-pr__fix" href="manage_student.html">Fix in Records</a>`);
  st.warn.forEach(w => bits.push(`<span class="md-pr__warn">${prEsc(w)}</span>`));
  if (st.printed) bits.push(`<span class="md-pr__printed">Printed ${prEsc(st.printed.at)}${st.printed.by ? ` by ${prEsc(st.printed.by)}` : ""}${st.printed.times > 1 ? ` · ${st.printed.times} times` : ""}</span>`);
  if (!bits.length) bits.push(`<span class="md-pr__ok">Ready</span>`);
  return bits.join(" ");
}

// who was printed before (this school, session and card type)
async function prLoadHistory() {
  prHistory = {};
  const note = document.getElementById("prFitNote");
  try {
    const res = await apiGet({ action: "getPrintHistory", school: school, session: schoolInfo.session || "", card_type: printType });
    if (res && res.status === "ok" && res.printed) { prHistory = res.printed; return; }
    if (note) note.textContent = "⚠ Couldn't check who was printed before.";
  } catch (err) { if (note) note.textContent = "⚠ Couldn't check who was printed before."; }
}

// messages on the page instead of pop-ups
function prNotice(text) {
  const m = document.getElementById("prMsg"); if (!m) return;
  m.textContent = text || ""; m.hidden = !text;
}
function prDesignName(id) {
  id = id || currentTemplateId; if (!id) return "";
  if (prDesignNames[id]) return (id === printDefault ? "★ " : "") + prDesignNames[id];
  const b = (typeof TEMPLATE_REGISTRY !== "undefined" ? TEMPLATE_REGISTRY : []).find(t => t.id === id);
  return (id === printDefault ? "★ " : "") + (b ? b.name : (String(id).indexOf("custom_") === 0 ? "School design" : id));
}
function prDesignFailed(id) {
  prDesignError = `The design "${prDesignName(id).replace(/^★ /, "")}" couldn't be loaded. Check the internet and reload the page. Cards can't be printed until it loads.`;
  const box = document.getElementById("noDesignBox");
  if (box) { box.style.display = "block"; box.className = "md-pr__note md-pr__note--bad"; box.dataset.err = "1"; box.textContent = "⚠ " + prDesignError; }
  ["generateBtn"].forEach(i => { const el = document.getElementById(i); if (el) el.disabled = true; });
  ["printBackBtn", "downloadBackBtn"].forEach(i => { const el = document.getElementById(i); if (el) el.style.display = "none"; });
}
function prDesignShow() {
  const box = document.getElementById("noDesignBox");
  if (box && box.dataset.err) { box.style.display = "none"; delete box.dataset.err; box.className = "md-pr__note"; }
  if (!noDesign) ["generateBtn"].forEach(i => { const el = document.getElementById(i); if (el) el.disabled = pLoading; });
  const fb = document.getElementById("prFieldsBox"); if (fb) fb.hidden = !!prCustomLayout();
  const dt = document.getElementById("prDesignTag"); if (dt) dt.textContent = currentTemplateId && !prDesignError ? `Design: ${prDesignName()}` : "";
  const tag = document.getElementById("prSessionTag");
  if (tag) { tag.hidden = !schoolInfo.session; tag.innerHTML = `<span class="md-school__label">Session</span> ${prEsc(schoolInfo.session || "")}`; }
}
function prCardSummary(list) {
  const el = document.getElementById("prCardSum"); if (!el) return;
  const bad = list.filter(s => !(prState[idOf(s)] || {}).ready).length, again = list.filter(s => (prState[idOf(s)] || {}).printed).length;
  const pages = Math.ceil(list.length / prPerSheet()), L = prSheetLayout();
  const sheets = cardPages.length && cardPages.flat().length === list.length ? cardPages.length : pages;
  el.innerHTML = `<b>${list.length} card${list.length === 1 ? "" : "s"}</b> · ${sheets} A4 sheet${sheets === 1 ? "" : "s"} · ${prEsc(prDesignName())} · real size ${prMmText(L.cw)} × ${prMmText(L.ch)} mm, ${L.per} per sheet` +
    (bad ? ` · <span class="md-pr__sumbad">${bad} with problems</span>` : "") + (again ? ` · ${again} printed before` : "");
}
function closeCards() {
  document.getElementById("cardSection").style.display = "none";
  const s = document.getElementById("prSummary"); if (s && s.scrollIntoView) s.scrollIntoView({ block: "center" });
}
function closeChecklist() { const sec = document.getElementById("checklistSection"); if (sec) sec.style.display = "none"; }

// the reprint reason (the server asks for it when a ticked card was printed before)
let prReasonResolve = null;
function prAskReason(n) {
  return new Promise(res => {
    prReasonResolve = res;
    const t = P_TYPES[printType];
    document.getElementById("prReasonText").textContent = `${n} of these cards ${n === 1 ? "was" : "were"} printed before. Why ${n === 1 ? "is it" : "are they"} printed again? The reason is saved with the print.`;
    document.getElementById("prReasonList").innerHTML = PR_REASONS.map((r, i) => `<label class="md-pr__reason"><input type="radio" name="prReason" value="${prEsc(r)}" onchange="prReasonPicked()"> ${prEsc(r)}</label>`).join("");
    const note = document.getElementById("prReasonNote"); note.value = ""; note.hidden = true;
    document.getElementById("prReasonErr").textContent = "";
    document.getElementById("prReason").hidden = false; document.getElementById("prReasonOverlay").hidden = false;
    const first = document.querySelector('#prReasonList input'); if (first && first.focus) first.focus();
  });
}
function prReasonPicked() {
  const v = (document.querySelector('#prReasonList input:checked') || {}).value, note = document.getElementById("prReasonNote");
  note.hidden = v !== "Other"; if (v === "Other" && note.focus) note.focus();
  document.getElementById("prReasonErr").textContent = "";
}
function prReasonOk() {
  const v = (document.querySelector('#prReasonList input:checked') || {}).value, note = document.getElementById("prReasonNote").value.trim();
  const err = document.getElementById("prReasonErr");
  if (!v) { err.textContent = "Choose a reason."; return; }
  if (v === "Other" && !note) { err.textContent = "Write why they are printed again."; return; }
  prReasonDone({ reason: v, note: v === "Other" ? note : "" });
}
function prReasonDone(r) {
  document.getElementById("prReason").hidden = true; document.getElementById("prReasonOverlay").hidden = true;
  const f = prReasonResolve; prReasonResolve = null; if (f) f(r);
}
document.addEventListener("keydown", e => { if (e.key === "Escape" && prReasonResolve) prReasonDone(null); });

// MISSING LIST: the people shown who are not ready, by class, with what is missing (for the class teacher)
function prMissingPeople() { return prInScope.filter(s => !(prState[idOf(s)] || {}).ready).sort(prCompare); }
function showMissingList() {
  const people = prMissingPeople();
  if (!people.length) { prNotice("Everyone shown is ready: nothing is missing."); return; }
  if (clMode !== "missing") clByClassPick = null;
  prNotice(""); clMode = "missing";
  clOpen();
}
function prMissingText(s) { return ((prState[idOf(s)] || { problems: [] }).problems || []).map(x => x.text).join(", "); }
function buildMissingPages() {
  const people = prMissingPeople(), student = printType === "student";
  return clBuildTable({
    people, land: true, colspan: 9,
    title: `Missing details and photos${student ? "" : " — " + P_TYPES[printType].label}`,
    head: `<tr><th class="cl-n">No.</th><th class="cl-id">ID</th>${student ? `<th class="cl-grp">Class-Section</th><th>Name</th><th>Father's Name</th>` : `<th>Name</th><th>Designation</th><th>Category</th>`}<th>Phone</th><th class="cl-addr">Address</th><th>What is missing</th><th style="width:26mm;">Given / done</th></tr>`,
    rowHtml: r => `<tr><td>${r.n}</td><td class="cl-nw">${clEsc(idOf(r.s))}</td>` +
      (student ? `<td class="cl-nw"><b>${clEsc(clGroupOf(r.s))}</b></td><td><b>${clEsc(r.s.Name)}</b></td><td>${clEsc(clPick(r.s, /father/))}</td>`
               : `<td><b>${clEsc(r.s.Name)}</b></td><td>${clEsc(r.s.Designation || "")}</td><td>${clEsc(r.s.Category || "")}</td>`) +
      `<td class="cl-nw">${clEsc(clPick(r.s, /phone|mobile|contact/))}</td><td>${clEsc(clPick(r.s, /address/))}</td><td>${clEsc(prMissingText(r.s))}</td><td></td></tr>`,
    foot: () => `<span>Class teacher: ____________________</span><span>Returned on: ____________</span>`
  });
}

/* =============================================
   P2e.1b SHEETS: cards at the design's real size, as many per A4 sheet as fit (10 for a standard card),
   centred, with cut marks in the margin. 300 dpi PDFs. The card checklist (real cards + CHECKLIST mark).
   ============================================= */
const PR_PX_MM = 96 / 25.4;                 // CSS pixels in one millimetre
const PR_PDF_SCALE = 300 / 96;              // PDFs at 300 dpi
const PR_MARK = "CHECKLIST";
const PR_STRIP = "CHECKLIST · NOT AN ID CARD";
let prSizeCache = {};
function prMmText(v) { return String(Math.round(v * 10) / 10); }
// the card's size in mm: a drag-and-drop design says it; built-in designs keep their old box; else the standard card
// a card's own padding + border, top and bottom, in mm (built-in designs: the box grows by it, as it always did)
function prCardExtra(cls) {
  const host = document.getElementById("prMeasure") || document.body, el = document.createElement("div");
  el.className = `id-card ${cls}`; el.style.cssText = "position:absolute;visibility:hidden;left:-9999px;top:0;width:10mm;height:10mm;";
  host.appendChild(el);
  const cs = getComputedStyle(el), px = ["paddingTop", "paddingBottom", "borderTopWidth", "borderBottomWidth"].reduce((a, k) => a + (parseFloat(cs[k]) || 0), 0);
  el.remove();
  return px / PR_PX_MM;
}
function prCardSize(templateId) {
  templateId = templateId || currentTemplateId;
  const key = `${templateId}|${currentOrientation}`;
  if (prSizeCache[key]) return prSizeCache[key];
  const t = window.CARD_TEMPLATES && window.CARD_TEMPLATES[templateId];
  const portrait = currentOrientation === "portrait";
  const lay = t && t.__layout && !t.__base ? t.__layout : null;
  let out = null;
  if (lay && lay.front && parseFloat(lay.front.width_mm) > 0 && parseFloat(lay.front.height_mm) > 0) {
    out = { w: parseFloat(lay.front.width_mm), h: parseFloat(lay.front.height_mm), from: "design" };
  } else if (t) {
    // built-in designs keep the exact box they always printed in (94 × 51.4 mm inside, plus the card's own padding and border),
    // so their cards come out the same size as before
    const base = t.__base || templateId, ex = prCardExtra(cardClassFor(templateId));
    const sw = portrait ? 51.4 : 94, sh = portrait ? 94 : 51.4;
    out = { w: sw, h: sh + ex, from: prCssDone[base] ? "design" : "loading", builtin: true };
  }
  if (!out) out = portrait ? { w: 54, h: 85.6, from: "standard" } : { w: 85.6, h: 54, from: "standard" };
  if (out.from === "design") prSizeCache[key] = out;                 // asked again once the design's CSS is in
  return out;
}
function prBetter(a, b) { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; }
// how cells of cw × ch mm fit on A4: the most per sheet, then the sheet the cards suit, then the roomier gaps/margins
function prLayout(cw, ch, o) {
  o = o || {};
  const top = o.top || 0, bottom = o.bottom || 0, prefer = o.prefer || (cw >= ch ? "p" : "l");
  let best = null;
  ["p", "l"].forEach(orient => {
    const pw = orient === "p" ? 210 : 297, ph = orient === "p" ? 297 : 210;
    [3, 2].forEach(gap => [5, 4].forEach(m => {
      const cols = Math.max(0, Math.floor((pw - 2 * m + gap) / (cw + gap))), rows = Math.max(0, Math.floor((ph - 2 * m - top - bottom + gap) / (ch + gap)));
      const c = { orient, pw, ph, cols, rows, per: cols * rows, gap, m };
      const key = [c.per, orient === prefer ? 1 : 0, gap, m];
      if (!best || prBetter(key, best.key)) best = Object.assign(c, { key });
    }));
  });
  if (!best.per) {                                                     // bigger than A4 allows: one per sheet, on the sheet it suits
    const l = cw > ch;
    best = { orient: l ? "l" : "p", pw: l ? 297 : 210, ph: l ? 210 : 297, cols: 1, rows: 1, per: 1, gap: 0, m: 0, tooBig: true };
  }
  const gw = best.cols * cw + (best.cols - 1) * best.gap, gh = best.rows * ch + (best.rows - 1) * best.gap;
  return Object.assign(best, { cw, ch, gw, gh, x0: (best.pw - gw) / 2, y0: top + (best.ph - top - bottom - gh) / 2 });
}
function prSheetLayout() { const sz = prCardSize(); return Object.assign(prLayout(sz.w, sz.h), { from: sz.from }); }
function prPerSheet() { return currentTemplateId && window.CARD_TEMPLATES && window.CARD_TEMPLATES[currentTemplateId] ? prSheetLayout().per : 10; }
function prSlot(L, i) { const c = i % L.cols, r = Math.floor(i / L.cols); return { c, r, x: L.x0 + c * (L.cw + L.gap), y: L.y0 + r * (L.ch + L.gap) }; }
function prBox(x, y, w, h) { return `position:absolute;left:${x.toFixed(2)}mm;top:${y.toFixed(2)}mm;width:${w}mm;height:${h}mm;box-sizing:border-box;margin:0;`; }
function prRenderOpts() { return { selectedFields, schoolCode: school, session: schoolInfo.session, sessionLong: schoolInfo.session_long }; }
// cut marks: short lines in the margin, in line with every card edge (never on a card)
function prCutMarks(L, n) {
  if (!n || L.tooBig) return "";
  const usedCols = Math.min(L.cols, n), usedRows = Math.ceil(n / L.cols), out = [];
  const gh = usedRows * L.ch + (usedRows - 1) * L.gap, gw = usedCols * L.cw + (usedCols - 1) * L.gap;
  const lenV = Math.min(3, L.y0 - 1.5), lenH = Math.min(3, L.x0 - 1.5);
  const line = (x, y, w, h) => `<i class="md-pr__cut" style="left:${x.toFixed(2)}mm;top:${y.toFixed(2)}mm;width:${w}mm;height:${h}mm;"></i>`;
  if (lenV >= 1) for (let c = 0; c < usedCols; c++) [L.x0 + c * (L.cw + L.gap), L.x0 + c * (L.cw + L.gap) + L.cw].forEach(x => {
    out.push(line(x - 0.1, L.y0 - 0.8 - lenV, 0.2, lenV));
    out.push(line(x - 0.1, L.y0 + gh + 0.8, 0.2, lenV));
  });
  if (lenH >= 1) for (let r = 0; r < usedRows; r++) [L.y0 + r * (L.ch + L.gap), L.y0 + r * (L.ch + L.gap) + L.ch].forEach(y => {
    out.push(line(L.x0 - 0.8 - lenH, y - 0.1, lenH, 0.2));
    out.push(line(L.x0 + gw + 0.8, y - 0.1, lenH, 0.2));
  });
  return out.join("");
}
// which classes are on a sheet, by place: "5-A (1–7) · 5-B (8–10)"
function prSheetGroups(list) {
  const out = []; list.forEach((s, i) => { const g = printType === "student" ? (groupOf(s).replace(/-$/, "") || "—") : (s.Designation || "—"); const last = out[out.length - 1];
    if (last && last.g === g) last.to = i + 1; else out.push({ g, from: i + 1, to: i + 1 }); });
  return out.map(x => `${x.g} (${x.from === x.to ? x.from : `${x.from}–${x.to}`})`).join(" · ");
}
function prSheetHtml(list, idx, total, opts) {
  opts = opts || {};
  const L = prSheetLayout(), t = window.CARD_TEMPLATES[currentTemplateId], cls = cardClassFor(currentTemplateId);
  const back = opts.back ? opts.back.renderBack(schoolInfo) : null;
  const cards = list.map((s, i) => { const p = prSlot(L, i);
    return `<div class="id-card ${cls}" style="${prBox(p.x, p.y, L.cw, L.ch)}">${back !== null ? back : t.renderFront(s, schoolInfo, prRenderOpts())}</div>`; }).join("");
  const room = L.ph - (L.y0 + L.gh);
  const label = room >= 6 && !L.tooBig ? `<div class="md-pr__sheetlbl" style="left:${L.x0.toFixed(2)}mm;width:${L.gw}mm;bottom:3.2mm;">${clEsc(schoolInfo.school_name || school)} · ${opts.back ? "Backs · " : ""}Sheet ${idx + 1} of ${total} · ${clEsc(prSheetGroups(list))}</div>` : "";
  return `<div class="page md-pr__sheet${L.orient === "l" ? " page-portrait" : ""}" data-w="${L.pw}" data-h="${L.ph}" style="width:${L.pw}mm;height:${L.ph}mm;">${cards}${prCutMarks(L, list.length)}${label}</div>`;
}
// P2e.1c: card sheets: classes run on (default) or each class on a new sheet; a class summary to pack and deliver against
function prSetCardsByClass(v) {
  prCardsByClass = !!v;
  if (!cardPages.length) return;
  cardPages = prChunk(cardPages.flat(), prSheetLayout().per, prCardsByClass);
  currentCardPage = 1; renderCardPage(); renderCardPagination(); prCardSummary(cardPages.flat());
}
function printCardSummary() {
  if (!cardPages.length) { prNotice("Preview the cards first."); return; }
  const ranges = {}, counts = {};
  cardPages.forEach((list, i) => prGroupsOf(list).forEach(x => { const r = ranges[x.g] || (ranges[x.g] = [i + 1, i + 1]); r[1] = i + 1; counts[x.g] = (counts[x.g] || 0) + x.list.length; }));
  const gs = Object.keys(counts), n = cardPages.flat().length;
  const w = window.open("", "_blank");
  if (!w) { prNotice("Allow pop-ups for this site to print the class summary."); return; }
  w.document.write(`<!DOCTYPE html><html><head><title>Class summary</title><style>@page { size: A4; margin: 0; } body { margin: 0; font-family: Arial, sans-serif; color: #000; }
    .p { width: 210mm; min-height: 297mm; padding: 12mm; box-sizing: border-box; } h1 { font-size: 15pt; margin: 0; } .m { font-size: 10pt; margin: 2mm 0 5mm; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5pt; } th, td { border: 1px solid #000; padding: 1.6mm 2mm; text-align: center; } th:first-child, td:first-child { text-align: left; }
    tfoot td { font-weight: 700; border-top: 2px solid #000; } .f { display: flex; justify-content: space-between; margin-top: 12mm; font-size: 10pt; }</style></head><body><div class="p">
    <h1>${clEsc(schoolInfo.school_name || school)}: ${printType === "student" ? "cards by class" : "cards by designation"}</h1>
    <div class="m">Session ${clEsc(schoolInfo.session || "")} · ${clDate(new Date())} · ${clEsc(prDesignName())} · ${n} cards on ${cardPages.length} A4 sheets${prCardsByClass ? " (each class on a new sheet)" : ""}</div>
    <table><thead><tr><th>${clGroupLabel()}</th><th>Cards</th><th>Sheets</th><th>Packed</th><th>Delivered</th></tr></thead>
    <tbody>${gs.map(g => `<tr><td><b>${clEsc(g)}</b></td><td>${counts[g]}</td><td>${clRange(ranges[g])}</td><td></td><td></td></tr>`).join("")}</tbody>
    <tfoot><tr><td>Total</td><td>${n}</td><td>${cardPages.length}</td><td></td><td></td></tr></tfoot></table>
    <div class="f"><span>Packed by: ____________________</span><span>Received by (school): ____________________</span></div>
  </div></body></html>`);
  w.document.close();
  let printed = false;
  const go = () => { if (printed || w.closed) return; printed = true; w.focus(); w.print(); };
  w.onload = go; setTimeout(go, 600);
}

// print the cards now (Ctrl+P on this page prints only a note: see .md-pr--printing in app.css)
function prSetPage(orient) {
  let el = document.getElementById("dynamicPageOrientation");
  if (!el) { el = document.createElement("style"); el.id = "dynamicPageOrientation"; document.head.appendChild(el); }
  el.innerHTML = orient === "l" ? "@page { size: A4 landscape; margin: 0; }" : "@page { size: A4; margin: 0; }";
}
function prPrintNow() {
  prSetPage(prSheetLayout().orient);
  document.body.classList.add("md-pr--printing");
  setTimeout(() => {
    window.print();
    setTimeout(() => { document.body.classList.remove("md-pr--printing"); renderCardPage(); }, 500);
  }, 200);
}
// pages → one PDF, each page a 300 dpi picture (the CHECKLIST mark is part of the picture)
// P2e.1f: pages → one PDF, drawn one at a time. Only the page being drawn is on the screen, and the PDF tool is told to skip
// the rest of the web page (it used to copy the whole page, with every other sheet and the long table, for every page).
async function prPdf(htmls, draw, fileName, what) {
  if (!htmls.length) return false;
  const overlay = document.getElementById("pdfLoadingOverlay"), text = document.getElementById("pdfLoadingText");
  if (overlay) overlay.style.display = "flex";
  const say = t => { if (text) text.innerText = t; };
  try {
    // every photo starts loading now, so most are ready when their page is drawn
    const srcs = new Set(); htmls.forEach(h => { const re = /<img[^>]+src="([^"]+)"/g; let m; while ((m = re.exec(h))) srcs.add(m[1].replace(/&amp;/g, "&")); });
    const pre = [...srcs].map(src => { const im = new Image(); im.crossOrigin = "anonymous"; im.src = src; return im; });
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (err) { /* draw anyway */ }
    const { jsPDF } = window.jspdf;
    let pdf = null; const t0 = Date.now();
    for (let i = 0; i < htmls.length; i++) {
      const left = i ? Math.round((Date.now() - t0) / i * (htmls.length - i) / 1000) : null;
      say(`Creating page ${i + 1} of ${htmls.length}…${left !== null && left > 2 ? ` about ${left > 90 ? Math.round(left / 60) + " min" : left + " s"} left` : ""}`);
      const el = await draw(i);
      if (!el) continue;
      await Promise.all([...el.querySelectorAll("img")].map(img => img.complete ? null : new Promise(r => { img.addEventListener("load", r); img.addEventListener("error", r); setTimeout(r, 15000); })));
      const w = parseFloat(el.dataset.w) || 210, h = parseFloat(el.dataset.h) || 297, o = w > h ? "l" : "p";
      const canvas = await html2canvas(el, { scale: what === "list" ? 1.75 : PR_PDF_SCALE, useCORS: true, backgroundColor: "#ffffff",   // lists are read, not cut: lighter files
        ignoreElements: n => !(n === el || el.contains(n) || n.contains(el) || n.tagName === "HEAD" || n.tagName === "STYLE" || n.tagName === "LINK" || (n.closest && n.closest("head"))) });
      const img = canvas.toDataURL("image/jpeg", what === "list" ? 0.8 : 0.92);
      if (!pdf) pdf = new jsPDF(o, "mm", "a4"); else pdf.addPage("a4", o);
      pdf.addImage(img, "JPEG", 0, 0, w, h, undefined, "FAST");
      if (canvas.width) { canvas.width = 0; canvas.height = 0; }      // free the memory before the next page
    }
    pre.length = 0;
    if (!pdf) return false;
    say("Saving PDF…");
    pdf.save(fileName);
    return true;
  } catch (err) {
    console.error(err);
    return false;
  } finally {
    if (overlay) overlay.style.display = "none";
  }
}

// ── CARD CHECKLIST: the real cards at real size, a see-through frame, corner ribbon and strip, a faint CHECKLIST behind ──
const CL_SW = 3.5, CL_SG = 1;               // the strip: 3.5 mm wide, 1 mm from the card
// the strip goes beside the card (landscape cards) or above it (portrait cards), unless the other way fits more cards on the sheet
function clCardLayout() {
  const sz = prCardSize(), land = sz.w >= sz.h, o = { top: 5, bottom: 5, prefer: land ? "p" : "l" };
  const side = prLayout(sz.w + CL_SW + CL_SG, sz.h, o), top = prLayout(sz.w, sz.h + CL_SW + CL_SG, o);
  const useSide = side.per > top.per || (side.per === top.per && land);
  return Object.assign(useSide ? side : top, { w: sz.w, h: sz.h, land, side: useSide });
}
function clStripText(s, missing) { return missing ? `MISSING: ${prMissingText(s).toUpperCase() || "—"}` : PR_STRIP; }
function clCardHtml(s, x, y, L, side, missing) {
  const t = window.CARD_TEMPLATES[currentTemplateId], cls = cardClassFor(currentTemplateId), w = L.w, h = L.h;
  let cx = x, cy = y, strip;
  const tx = prEsc(clStripText(s, missing));
  if (L.side) {
    const sx = side === "right" ? x + w + CL_SG : x; cx = side === "right" ? x : x + CL_SW + CL_SG;
    strip = `<div class="md-pr__clstrip" style="left:${sx.toFixed(2)}mm;top:${y.toFixed(2)}mm;width:${CL_SW}mm;height:${h}mm;"><span class="md-pr__clstriptx" style="width:${h}mm;left:${((CL_SW - h) / 2).toFixed(2)}mm;top:${((h - CL_SW) / 2).toFixed(2)}mm;transform:rotate(${side === "right" ? 90 : -90}deg);">${tx}</span></div>`;
  } else {
    cy = y + CL_SW + CL_SG;
    strip = `<div class="md-pr__clstrip" style="left:${x.toFixed(2)}mm;top:${y.toFixed(2)}mm;width:${w}mm;height:${CL_SW}mm;"><span class="md-pr__clstriptx" style="width:${w}mm;left:0;top:0;">${tx}</span></div>`;
  }
  const diag = Math.sqrt(w * w + h * h), fs = (0.62 * diag / 7.2).toFixed(2), ang = (-Math.atan(h / w) * 180 / Math.PI).toFixed(1);
  const d = 0.13 * Math.min(w, h), rw = 2 * d * Math.SQRT2 + 8;
  return `<div class="md-pr__clframe" style="left:${(cx - 0.7).toFixed(2)}mm;top:${(cy - 0.7).toFixed(2)}mm;width:${(w + 1.4).toFixed(2)}mm;height:${(h + 1.4).toFixed(2)}mm;"></div>${strip}` +
    `<div class="id-card ${cls} md-pr__clcard" data-id="${prEsc(idOf(s))}" style="${prBox(cx, cy, w, h)}">${t.renderFront(s, schoolInfo, prRenderOpts())}` +
    `<div class="md-pr__clmarks"><div class="md-pr__clwm"><span style="font-size:${fs}mm;transform:rotate(${ang}deg);">${PR_MARK}</span></div>` +
    `<div class="md-pr__clrib" style="left:${(w - d - rw / 2).toFixed(2)}mm;top:${(d - 1.7).toFixed(2)}mm;width:${rw.toFixed(2)}mm;">${PR_MARK}</div></div></div>`;
}
function clCardPages(people, missing) {
  const L = clCardLayout(), chunks = prChunk(people, L.per, clByClass());
  const title = `${missing ? "Missing list" : "Card checklist"}${printType === "student" ? "" : " — " + P_TYPES[printType].label}`;
  const narrow = L.pw < L.ph, off = clSummaryPageCount(people, narrow);   // first: the class-wise count
  const total = chunks.length + off, ranges = {};
  chunks.forEach((list, i) => prGroupsOf(list).forEach(x => { const r = ranges[x.g] || (ranges[x.g] = [i + 1 + off, i + 1 + off]); r[1] = i + 1 + off; }));
  const size = `data-w="${L.pw}" data-h="${L.ph}" style="width:${L.pw}mm;height:${L.ph}mm;"`;
  const covers = clSummaryPages(people, ranges, "Pages", narrow).map((sum, i) => `<div class="md-pr__clsheet" ${size}><div class="cl-cover">${clHead(title, i, total, [])}${sum}
      <div class="cl-foot"><span>Checked by: ____________________</span><span>Signature &amp; stamp: ____________________</span></div></div></div>`);
  return covers.concat(chunks.map((list, p) => {
    const cells = list.map((s, i) => { const q = prSlot(L, i); return clCardHtml(s, q.x, q.y, L, L.side && L.cols === 2 && q.c === 1 ? "right" : "left", missing); }).join("");
    return `<div class="md-pr__clsheet" ${size}>
      <div class="md-pr__clhd" style="left:${L.x0.toFixed(2)}mm;top:${(L.y0 - 5).toFixed(2)}mm;width:${L.gw.toFixed(2)}mm;"><b>${clEsc(schoolInfo.school_name || school)} · ${clEsc(title)}</b><span>Session ${clEsc(schoolInfo.session || "")} · ${clDate(new Date())} · Page ${p + 1 + off} of ${total}</span></div>
      ${cells}
      <div class="md-pr__clft" style="left:${L.x0.toFixed(2)}mm;top:${(L.y0 + L.gh + 1).toFixed(2)}mm;width:${L.gw.toFixed(2)}mm;"><span>Checked by: ______________ &nbsp; Signature &amp; stamp: ______________</span><b>${clEsc(prSheetGroups(list))}</b></div>
    </div>`;
  }));
}
// after drawing: the Student ID just above the photo (only where it covers nothing), else in the strip; strip text fits its strip
function clFinishCards(box) {
  box.querySelectorAll(".md-pr__clcard").forEach(card => {
    const sid = card.dataset.id, strip = card.previousElementSibling && card.previousElementSibling.querySelector(".md-pr__clstriptx");
    if (!clPlaceId(card, sid) && strip) strip.textContent = `${strip.textContent} · ID ${sid}`;
  });
  box.querySelectorAll(".md-pr__clstriptx").forEach(sp => {
    let fs = 1.9;
    for (let k = 0; k < 8 && sp.clientWidth && sp.scrollWidth > sp.clientWidth + 1; k++) { fs -= 0.1; sp.style.fontSize = fs.toFixed(1) + "mm"; sp.style.letterSpacing = (fs * 0.12).toFixed(2) + "mm"; }
  });
}
function clFindPhoto(card, cr) {
  const area = cr.width * cr.height; let best = null, ba = 0;
  const consider = el => { const r = el.getBoundingClientRect(), a = r.width * r.height; if (!a || a > area * 0.5) return; const asp = r.height / r.width; if (asp < 0.7 || asp > 1.9) return; if (a > ba) { best = r; ba = a; } };
  card.querySelectorAll("img, [class*='photo'], [class*='Photo']").forEach(el => { if (!el.closest(".md-pr__clmarks")) consider(el); });
  if (!best) card.querySelectorAll("span, div").forEach(el => { if (!el.closest(".md-pr__clmarks") && el.children.length === 0 && el.textContent.trim() === "Photo" && el.parentElement) consider(el.parentElement); });
  return best;
}
function clPlaceId(card, sid) {
  const cr = card.getBoundingClientRect(), marks = card.querySelector(".md-pr__clmarks");
  if (!cr.width || !marks || !sid) return false;
  const k = cr.width / parseFloat(card.style.width), ph = clFindPhoto(card, cr);
  if (!ph) return false;
  const lbl = document.createElement("div"); lbl.className = "md-pr__clid"; lbl.textContent = `ID ${sid}`; lbl.style.visibility = "hidden";
  marks.appendChild(lbl);
  const lr = lbl.getBoundingClientRect();
  let left = ph.left + ph.width / 2 - lr.width / 2;
  left = Math.max(cr.left + 0.5 * k, Math.min(left, cr.right - 0.5 * k - lr.width));
  const top = ph.top - 0.4 * k - lr.height, box = { left, top, right: left + lr.width, bottom: top + lr.height };
  const hit = r => r.width && r.height && r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top;
  let clash = top < cr.top + 0.3 * k;
  if (!clash) {
    const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n && !clash; n = walker.nextNode()) {
      if (!n.textContent.trim() || (n.parentElement && n.parentElement.closest(".md-pr__clmarks"))) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      if ([...rg.getClientRects()].some(hit)) clash = true;
    }
    card.querySelectorAll("img").forEach(im => { if (clash || im.closest(".md-pr__clmarks")) return; const r = im.getBoundingClientRect(); if (r.width * r.height < cr.width * cr.height * 0.5 && hit(r)) clash = true; });
  }
  if (clash) { lbl.remove(); return false; }
  const mr = marks.getBoundingClientRect();
  lbl.style.left = ((left - mr.left) / k).toFixed(2) + "mm"; lbl.style.top = ((top - mr.top) / k).toFixed(2) + "mm"; lbl.style.visibility = "";
  return true;
}

// PRINTER TEST SHEET: two 100 mm rulers and the card's outline at real size, to check the printer prints at 100%
function printTestSheet() {
  const sz = currentTemplateId && window.CARD_TEMPLATES && window.CARD_TEMPLATES[currentTemplateId] ? prCardSize() : { w: 85.6, h: 54 };
  const w = window.open("", "_blank");
  if (!w) { prNotice("Allow pop-ups for this site to print the test sheet."); return; }
  const ticks = (vert) => { let s = ""; for (let i = 0; i <= 100; i++) { const L = i % 10 === 0 ? 6 : i % 5 === 0 ? 4 : 2.5;
    s += vert ? `<line x1="0" y1="${i + 2}" x2="${L}" y2="${i + 2}"/>` : `<line x1="${i + 2}" y1="0" x2="${i + 2}" y2="${L}"/>`;
    if (i % 10 === 0) s += vert ? `<text x="7.5" y="${i + 3.2}">${i / 10}</text>` : `<text x="${i + 2}" y="10" text-anchor="middle">${i / 10}</text>`; } return s; };
  w.document.write(`<!DOCTYPE html><html><head><title>Printer test sheet</title><style>
    @page { size: A4; margin: 0; } body { margin: 0; font-family: Arial, sans-serif; color: #000; }
    .p { width: 210mm; height: 297mm; padding: 15mm; box-sizing: border-box; }
    h1 { font-size: 16pt; margin: 0 0 3mm; } ol { font-size: 10.5pt; line-height: 1.6; margin: 0 0 8mm; padding-left: 6mm; }
    svg { display: block; overflow: visible; } svg line { stroke: #000; stroke-width: .25; } svg text { font-size: 3px; font-family: Arial; }
    .row { display: flex; gap: 15mm; align-items: flex-start; } .lbl { font-size: 9pt; margin: 2mm 0 6mm; }
    .card { width: ${sz.w}mm; height: ${sz.h}mm; border: .3mm solid #000; box-sizing: border-box; display: flex; align-items: center; justify-content: center; font-size: 10pt; text-align: center; }
  </style></head><body><div class="p">
    <h1>Printer test sheet</h1>
    <ol><li>Print this page with <b>Scale 100%</b> (not "Fit to page"), <b>Margins: None</b> and <b>Background graphics</b> ticked. On Epson printers, <b>Borderless off</b> and <b>Reduce/Enlarge off</b>.</li>
      <li>Measure the long line with a ruler. It must be exactly <b>10 cm</b>.</li>
      <li>If it is shorter or longer, fix the setting above and print this page again. Then print the cards with the same settings.</li></ol>
    <svg width="104mm" height="12mm" viewBox="0 0 104 12">${ticks(false)}<line x1="2" y1="0" x2="102" y2="0"/></svg>
    <div class="lbl">This line: 10 cm (0 to 10)</div>
    <div class="row">
      <svg width="12mm" height="104mm" viewBox="0 0 12 104">${ticks(true)}<line x1="0" y1="2" x2="0" y2="102"/></svg>
      <div><div class="card">Card size<br>${prMmText(sz.w)} × ${prMmText(sz.h)} mm</div><div class="lbl">The card outline must measure ${prMmText(sz.w)} × ${prMmText(sz.h)} mm.</div></div>
    </div>
  </div></body></html>`);
  w.document.close();
  let printed = false;
  const go = () => { if (printed || w.closed) return; printed = true; w.focus(); w.print(); };
  w.onload = go; setTimeout(go, 800);
}

// TEXT THAT DOESN'T FIT: every card is drawn off-screen once and checked for cut-off text
function prFitNoteSet(t) { const n = document.getElementById("prFitNote"); if (n && !/Couldn't check/.test(n.textContent)) n.textContent = t; }
function prFieldOfText(text, s) {
  const t = String(text || "").trim().replace(/[.…]+$/, "").trim(); if (!t) return "Text";
  const fields = ["Name"].concat(prFieldsOnCard()), vals = fields.map(f => ({ f, v: prValueOf(s, f) })).filter(x => x.v);
  const exact = vals.find(x => x.v === t || x.v.toLowerCase() === t.toLowerCase());
  if (exact) return prLabelOf(exact.f);
  // the text holds the value ("Name: Rahul"), or the value starts with the text (cut short with "…"); short values only match exactly
  const inside = vals.filter(x => x.v.length >= 3 && t.toLowerCase().indexOf(x.v.toLowerCase()) !== -1).sort((a, b) => b.v.length - a.v.length)[0];
  if (inside) return prLabelOf(inside.f);
  const start = t.length >= 4 ? vals.find(x => x.v.toLowerCase().indexOf(t.toLowerCase()) === 0) : null;
  return start ? prLabelOf(start.f) : "Text";
}
// text cut off on the card: an element with its own text that goes past the card's edge, or is clipped inside its box.
// The cause is reported (the longest such text, e.g. a long name that pushes the whole column out), plus any field clipped in its own box.
function prOverflowFields(card, s) {
  if (!card || !card.getBoundingClientRect) return [];
  const cr = card.getBoundingClientRect(); if (!cr.width || !cr.height) return [];
  const hits = [];
  card.querySelectorAll("*").forEach(el => {
    const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join("").trim();
    if (!own) return;
    const r = el.getBoundingClientRect(); if (!r.width && !r.height) return;
    const cs = getComputedStyle(el);
    const inner = (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== "visible") ||
                  (el.clientHeight > 0 && el.scrollHeight > el.clientHeight * 1.3 + 2 && cs.overflowY !== "visible");
    const v = Math.max(2, r.height * 0.3);            // a line's empty space above/below the letters may be cut without harm
    let outside = r.right > cr.right + 1 || r.bottom > cr.bottom + v || r.left < cr.left - 1;
    for (let p = el.parentElement; !outside && p && p !== card.parentElement; p = p.parentElement) {     // a parent box that cuts it off
      const ps = getComputedStyle(p);
      if (ps.overflowX === "visible" && ps.overflowY === "visible") continue;
      const pr = p.getBoundingClientRect();
      if (r.right > pr.right + 1 || r.bottom > pr.bottom + v || r.left < pr.left - 1 || r.top < pr.top - v) outside = true;
    }
    if (inner || outside) hits.push({ own, inner });
  });
  // only the person's own data counts (design text like a shortened school name is the same on every card)
  const mine = hits.map(h => Object.assign(h, { field: prFieldOfText(h.own, s) })).filter(h => h.field !== "Text");
  if (!mine.length) return [];
  const out = new Set([mine.slice().sort((a, b) => b.own.length - a.own.length)[0].field]);
  mine.filter(h => h.inner).forEach(h => out.add(h.field));
  return [...out];
}
async function prMeasureAll() {
  const run = ++prFitRun; prFit = {};
  const stage = document.getElementById("prMeasure");
  if (!stage || !students.length || noDesign || prDesignError || !isTemplateReady()) { prFitNoteSet(""); return; }
  const t = window.CARD_TEMPLATES[currentTemplateId], base = t.__base || currentTemplateId;
  if (prCssReady[base]) await prCssReady[base];
  if (run === prFitRun) updateSelectionUI();                // the sheet count follows the design's real size
  try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (err) { /* measure anyway */ }
  if (run !== prFitRun) return;
  const cardClass = cardClassFor(currentTemplateId), list = students.slice(), step = 50, sz = prCardSize();
  for (let i = 0; i < list.length; i += step) {
    if (run !== prFitRun) return;
    const chunk = list.slice(i, i + step);
    stage.innerHTML = `<div class="md-pr__measuregrid">${chunk.map(s =>                 // P2e.1b: at the real size they print at
      `<div class="id-card ${cardClass}" style="position:relative;flex:none;width:${sz.w}mm;height:${sz.h}mm;box-sizing:border-box;margin:0;">${t.renderFront(s, schoolInfo, prRenderOpts())}</div>`).join("")}</div>`;
    stage.querySelectorAll(".id-card").forEach((el, k) => { const s = chunk[k]; const f = prOverflowFields(el, s); if (s && f.length) prFit[idOf(s)] = f; });
    if (list.length > step) prFitNoteSet(`Checking that the text fits on the card… ${Math.min(i + step, list.length)} of ${list.length}`);
    await new Promise(r => setTimeout(r, 0));
  }
  if (run !== prFitRun) return;
  stage.innerHTML = "";
  // a field cut off on most cards is the design, not the person: one note instead of a warning on every row
  const per = {}; Object.values(prFit).forEach(list => list.forEach(f => { per[f] = (per[f] || 0) + 1; }));
  const designWide = Object.keys(per).filter(f => list.length > 5 && per[f] > list.length / 2);
  if (designWide.length) Object.keys(prFit).forEach(id => { prFit[id] = prFit[id].filter(f => !designWide.includes(f)); if (!prFit[id].length) delete prFit[id]; });
  prFitNoteSet(designWide.length ? `⚠ On this design, ${designWide.join(" and ")} ${designWide.length === 1 ? "looks" : "look"} cut off on most cards. Check the design in Template Builder.` : "");
  if (Object.keys(prFit).length || designWide.length) { prComputeAll(); applyFilter(); }
}
