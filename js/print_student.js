/* P2e.1 (Print redesign): state used from the first moment the page loads */
let prHistory = {};        // id -> { times, at, by, mode, job }: card prints of this session (server: getPrintHistory)
let prState = {};          // id -> { ready, problems: [{k, text}], warn: [text], printed }
let prFit = {};            // id -> ["Name", …]: text that doesn't fit on the card (measured off-screen)
let prShow = "all";        // the box chosen above the table
let prInScope = [];        // after class + search (before the box)
let prFitRun = 0;          // a newer measuring run stops the older one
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

/* =============================================
   T1c.2: CARDS PRINT ONLY WITH THE SCHOOL'S TEMPLATE BUILDER 2.0 DESIGN
   The design + the exact version set for printing (Schools → Edit school → Card designs, or Template Builder →
   Use for printing). No design set = no real cards (the checklist table, sample cards and the missing list still work).
   The old designs (v1, built-in) are no longer printed.
   ============================================= */
let prD2 = null;             // { value, design_id, version, latest, name, from, design, brand, sch, back }
let prD2Key = 0;             // every card's SVG gets its own ids (shadows, clips)
let prD2People = new Map();  // person -> the engine's values for the card (built once per load)
let prChecked = {};          // id -> { design, at, by }: the last card checklist in the real design (the version the school checked)
const PR_SAMPLE = "__sample";
function prHex6(c) { c = String(c || "").trim(); if (/^#[0-9a-f]{3}$/i.test(c)) c = "#" + c.slice(1).split("").map(x => x + x).join(""); return /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : ""; }
function prInitials(name) { const w = String(name || "").replace(/[^A-Za-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean); return (w.length > 1 ? w.map(x => x[0]).join("") : (w[0] || "").slice(0, 3)).toUpperCase().slice(0, 4); }
// the school as the design sees it (the same rules as Template Builder 2.0), with the session being printed
function prD2School(b, d) {
  const E = window.TB2, c1 = prHex6(b.card_color) || "#1b3a8c", staff = printType !== "student", br = b.brand || {};
  const fields = ((staff ? b.staff_fields : b.fields) || []).slice();
  // the list's own columns are on every card too (a school's field list may leave them out)
  (staff ? ["Name", "Designation"] : ["Name", "Class", "Section"]).forEach(f => { if (!fields.some(x => E.normF(x) === E.normF(f))) fields.push(f); });
  const s = { id: b.school, real: true, name: br.card_name || b.school_name, short: br.short_name || prInitials(b.school_name), addr: br.card_addr || b.address, tel: br.card_tel || b.contact, mail: br.card_mail || "", web: br.card_web || "",   // Q1: email / website (QR codes)
    c1, c2: prHex6(br.c2) || E.shade(c1, 45), c3: prHex6(br.c3) || E.shade(c1, -45), colorsSet: !!(prHex6(br.c2) && prHex6(br.c3)),
    session: schoolInfo.session || b.session, logo: b.logo, signUrl: br.sign, sign: !!br.sign,
    fields, map: Object.assign({}, (br.field_map || {})[staff ? "staff" : "student"] || {}), guessed: {}, sides: Number(b.card_sides) === 1 ? 1 : 2 };
  const pal = d && d.palette;
  if (pal) Object.assign(s, { c1: pal.c1, c2: pal.c2, c3: pal.c3, colorsSet: true });   // a design with its own colours keeps them
  return s;
}
function prCellText(v) { return v instanceof Date ? clDate(v) : String(v === undefined || v === null ? "" : v).replace(/^'/, "").trim(); }
// one person's values for the card: each meaning from the school field matched to it (as in Template Builder 2.0)
function prD2Person(s) {
  let st = prD2People.get(s); if (st) return st;
  const E = window.TB2, sch = prD2.sch, cells = {};
  Object.keys(s).forEach(k => { cells[E.normF(k)] = prCellText(s[k]); });
  const cell = name => cells[E.normF(name)] || "";
  st = {};
  for (const f of sch.fields) {
    const v = cell(f); st["f_" + E.normF(f)] = v;
    // a school field holding a picture link (full https link, or "public_id|version") can feed a photo frame
    const u = /^https:\/\//.test(v) ? v : /^[\w-]+(\/[\w.-]+)+(\|\d+)?$/.test(v) && typeof getPhotoUrl === "function" ? getPhotoUrl(v, "c_fill,g_face,w_480,h_560") : "";
    if (u) st["img_f_" + E.normF(f)] = u;
  }
  for (const m of Object.keys(E.MEAN)) { const f = E.fieldFor(sch, m); if (f) st[m] = cell(f); }
  st.class = prCellText(s.Class); st.section = prCellText(s.Section);
  st.student_id = prCellText(s.Student_ID);
  const empF = E.fieldFor(sch, "staff_id");
  if (!sch.fields.some(f => E.normF(f) === E.normF(empF || ""))) st.staff_id = prCellText(s.Staff_ID);   // no own Employee ID field: our staff ID
  const link = prCellText(s.Photo_Link);
  st.photoUrl = link && typeof getPhotoUrl === "function" ? getPhotoUrl(link, "c_fill,g_face,w_480,h_560") : "";
  prD2People.set(s, st);
  return st;
}
function prD2Svg(side, s, o) {
  const d = prD2.design, r = window.TB2.render({ w: d.w, h: d.h, objs: d[side] || [] }, prD2.sch, s ? prD2Person(s) : {}, { k: "p" + (++prD2Key), final: !!(o && o.final) });
  return `<svg class="md-pr__d2svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${d.w} ${d.h}" width="100%" height="100%" preserveAspectRatio="none" role="img" aria-label="Card">${r.svg}</svg>`;
}
// the design + version this school prints this card type with (asked every time the page or the card type loads)
async function prLoadDesign() {
  prDesignError = ""; prD2 = null; prD2People = new Map(); currentTemplateId = null; printDefault = "";
  showDesignMessage(false, "");
  let r = null;
  try { r = await apiGet({ action: "getPrintDesignV2", school: school, card_type: printType }); } catch (err) { r = null; }
  if (!r || r.error || r.auth_error) { prDesignFailedText((r && (r.error || r.message)) || "The card design couldn't be loaded. Check the internet and reload the page."); return; }
  if (r.status !== "ok") { showDesignMessage(true, ""); return; }
  let d = null; try { d = JSON.parse(r.design); } catch (err) { d = null; }
  const bad = !window.TB2 ? "the design tools didn't load" : !d ? "it couldn't be read" : window.TB2.validate(d);
  if (bad) { prDesignFailedText(`The card design "${r.name}" can't be used (${bad}). Open it in Template Builder and save it again, or tell Madhur Digitals. Cards can't be printed until then.`); return; }
  // I2a: the design's own fonts are loaded first (the fit check and the cards measure text with them)
  const used = window.TB2.fontsUsed(d), extra = used.filter(f => !(window.TB2.FONT_BASE || []).includes(f));
  if (extra.length) showDesignMessage(false, "Loading the card's fonts…");
  try { await window.TB2.loadFonts(used, 8000); } catch (err) { /* checked just below */ }
  // I2b: a font that didn't arrive would print the cards in another font without anyone noticing, so printing waits for it
  const failed = window.TB2.fontsFailed ? window.TB2.fontsFailed(used) : [];
  if (failed.length) { prDesignFailedText(`The card's font${failed.length > 1 ? "s" : ""} ${failed.join(", ")} couldn't be loaded (check the internet). The cards would print in another font, so they can't be printed until ${failed.length > 1 ? "they load" : "it loads"}.`);
    const box = document.getElementById("noDesignBox"); if (box) { const b = document.createElement("button"); b.type = "button"; b.className = "md-btn md-btn--ghost"; b.style.marginLeft = "8px"; b.textContent = "Try again"; b.onclick = () => prLoadDesign(); box.appendChild(b); }
    return; }
  prD2 = { value: r.value, design_id: r.design_id, version: Number(r.version), latest: Number(r.latest), name: r.name, from: r.from, design: d, brand: r.brand };
  prD2.sch = prD2School(r.brand, d);
  prD2.back = prD2.sch.sides === 2 && Array.isArray(d.back) && d.back.some(o => !o.hidden);
  window.CARD_TEMPLATES = window.CARD_TEMPLATES || {};
  window.CARD_TEMPLATES[r.value] = { __d2: true, __size: { w: d.w, h: d.h }, orientation: d.w >= d.h ? "landscape" : "portrait",
    renderFront: (s, info, o) => prD2Svg("front", s, o), renderBack: prD2.back ? (info, s, o) => prD2Svg("back", s, o) : null };
  currentTemplateId = printDefault = r.value;
  prDesignNames[r.value] = `${r.name} · version ${r.version}`;
  const notes = [];
  if (r.from === "staff" && printType === "management") notes.push(`No Management design is set: printing with the Staff design "${r.name}".`);
  if (prD2.latest > prD2.version) notes.push(`Printing uses version ${prD2.version} of "${r.name}". Version ${prD2.latest} is saved in Template Builder but not set for printing.`);
  showDesignMessage(false, notes.join(" "));
  prDesignShow();
  const vb = document.getElementById("prViewBack"); if (vb) vb.hidden = !prD2.back;     // T1c.3: Back cards only for 2 card sides + a back
}
function prDesignFailedText(text) {
  prDesignError = text;
  const box = document.getElementById("noDesignBox");
  if (box) { box.style.display = "block"; box.className = "md-pr__note md-pr__note--bad"; box.dataset.err = "1"; box.textContent = "⚠ " + text; }
  ["generateBtn"].forEach(i => { const el = document.getElementById(i); if (el) el.disabled = true; });
  const vb = document.getElementById("prViewBack"); if (vb) vb.hidden = true;
}
// the plain sample card of the checklist: a data check, not the final card (works without a design)
const PR_SAMPLE_SIZE = { w: 90, h: 57 };
function prSampleFields() {
  const fs = prD2 ? prFieldsOnCard(true) : (selectedFields || []), seen = new Set(), skip = /^(name|class|section|designation|student_?id|staff_?id)$/;
  return fs.filter(f => { const k = prNorm(f); if (!k || seen.has(k) || skip.test(k)) return false; seen.add(k); return true; });
}
function prSampleHtml(s) {
  const id = idOf(s), url = s.Photo_Link && typeof getPhotoUrl === "function" ? getPhotoUrl(s.Photo_Link, "c_fill,g_face,w_240,h_280") : "";
  const rows = prSampleFields().map(f => { const v = prValueOf(s, f); if (v === null) return "";
    return `<div class="md-pr__smprow"><span>${prEsc(prLabelOf(f))}:</span> ${v ? prEsc(v) : `<b class="md-pr__smpmiss">missing</b>`}</div>`; }).join("");
  return `<div class="md-pr__smp"><div class="md-pr__smph"><b>${prEsc(schoolInfo.school_name || school)}</b><span>DATA CHECK · NOT THE FINAL CARD</span></div>` +
    `<div class="md-pr__smpb"><div class="md-pr__smpph">${url ? `<img src="${prEsc(url)}" alt="">` : `<span>No photo</span>`}</div>` +
    `<div class="md-pr__smpd"><div class="md-pr__smpname">${prEsc(s.Name || "")}</div><div class="md-pr__smpid">ID ${prEsc(id)} · ${prEsc(clGroupOf(s))}</div>${rows}</div></div></div>`;
}
window.CARD_TEMPLATES = window.CARD_TEMPLATES || {};
window.CARD_TEMPLATES[PR_SAMPLE] = { __sample: true, __size: PR_SAMPLE_SIZE, orientation: "landscape", renderFront: s => prSampleHtml(s), renderBack: null };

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
  prBatch = 0; prBatchDraw();
  prCardSummary(selected);

  // reset page
  currentCardPage = 1;

  // render first page (T1c.3: always starts on Front cards)
  prView = "front";
  prDrawView();
}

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

  // T1c.2: the Template Builder 2.0 design + version set for printing this card type (Management: else the Staff one)
  await prLoadDesign();
}

function setSessionOnSchool() {
  const ses = (window.mdSession && mdSession.current()) || String(schoolInfo.active_session || "").replace(/^'/, "");
  schoolInfo.session = ses;
  schoolInfo.session_long = /^\d{4}-\d{2}$/.test(ses) ? `${ses.slice(0, 4)}-${Number(ses.slice(0, 4)) + 1}` : "";
}

/* ── PRINT JOBS LOG (SE1): every print / PDF / back sheet / checklist is recorded first ── */
function printedIds() { return prBatchPages().flat().map(idOf); }
// P2e.1: every print is recorded first. A reprint needs a reason (asked here, required by the server).
// No record = no print, except for an admin who chooses "Print anyway".
async function recordPrint(kind, mode, ids, extra) {
  let reason = "", note = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    let res = null;
    await prBusy(reason ? "Recording this print with the reason…" : "Recording this print…");   // T1c.3.1: never a blank wait
    try {
      res = await postToApi(Object.assign({ action: "logPrintJob", school: school, card_type: printType, kind, mode,
                              session: schoolInfo.session || "", design: currentTemplateId || "", ids, reason, reason_note: note }, extra || {}));
    } catch (err) { res = null; }
    if (res && res.status === "logged") { prNotice(""); prAfterRecord(kind, mode, ids); return true; }
    prBusyEnd();
    if (res && res.error_code === "reason_needed") {
      prBusyEnd();                                          // the question is above everything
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

// No design set for this card type: say so clearly, with where to set one (T1c.2: every card type)
function prTypeWord() { return { student: "Student", staff: "Staff", management: "Management" }[printType] || "Student"; }
function prPerms() { try { return JSON.parse(sessionStorage.getItem("permissions") || "[]") || []; } catch (err) { return []; } }
function showDesignMessage(missing, note) {
  noDesign = !!missing;
  const box = document.getElementById("noDesignBox");
  if (box) {
    delete box.dataset.err;
    box.style.display = (missing || note) ? "block" : "none";
    box.className = "md-pr__note" + (missing ? " md-pr__note--bad" : "");
    box.style.background = missing ? "#fef2f2" : "#eff6ff";
    box.style.borderColor = missing ? "#fca5a5" : "#bfdbfe";
    const admin = sessionStorage.getItem("role") === "admin", perms = prPerms();
    const links = [];
    if (admin || perms.includes("schools") || perms.includes("own_schools")) links.push(`<a href="school_management.html" class="md-pr__fix">Schools → Edit school → Card designs</a>`);
    if (admin || perms.includes("templates")) links.push(`<a href="template_builder_v2.html?school=${encodeURIComponent(school || "")}" class="md-pr__fix">🎨 Template Builder</a>`);
    box.innerHTML = missing
      ? `⚠ <b>No card design is set for ${prTypeWord()} cards</b>: real cards can't be printed until one is set. The checklist (table or sample cards) and the missing list still work.` +
        (links.length ? ` Set it in ${links.join(" or ")}.` : " Ask your admin to set the school's card design.")
      : `ℹ ${prEsc(note)}`;
  }
  const gen = document.getElementById("generateBtn");
  if (gen) gen.disabled = !!missing;
  const fb = document.getElementById("prFieldsBox"); if (fb) fb.hidden = !!prD2;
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
  const ids = printedIds();
  if (!prVersionOk(ids)) return;
  if (!(await recordPrint("cards", "pdf", ids))) return;
  // P2e.1f: one sheet at a time (fast, little memory). T1c.2: 300 or 600 dpi; big schools: one batch of sheets per PDF
  const box = document.getElementById("cardContainer"), b0 = prBatch * PR_BATCH, htmls = prBatchPages().map((page, i) => prSheetHtml(page, b0 + i, cardPages.length));
  const ok = await prPdf(htmls, i => { box.innerHTML = htmls[i]; return box.querySelector(".page"); }, `${schoolInfo.school_name || school}_${printType}_cards${prBatchTag()}.pdf`, "cards");
  renderCardPage();                                         // back to the sheet being looked at
  if (!ok) prNotice(prPdfProblem || "The PDF couldn't be created. Try again."); else prBatchDone("PDF saved");
}

function renderCardPage() {
  if (!isTemplateReady()) {
    prNotice("The design is still loading. Try again in a moment.");
    return;
  }
  const container = document.getElementById("cardContainer");
  if (prView === "summary" || prView === "test") { container.innerHTML = (prView === "summary" ? prSummaryPages() : prTestPages()).join(""); return; }
  const pageData = cardPages[currentCardPage - 1] || [];
  const back = prView === "back" && prD2 && prD2.back ? window.CARD_TEMPLATES[currentTemplateId] : null;
  container.innerHTML = prSheetHtml(pageData, currentCardPage - 1, cardPages.length, back ? { back } : undefined);       // P2e.1b: real size
}

function renderCardPagination() {
  const sheets = prView === "front" || prView === "back";
  const h = sheets ? prPagerHtml(currentCardPage, cardPages.length, "goToCardPage", prView === "back" ? "Back sheet" : "Sheet") : "";
  ["cardPagination", "cardPagination2"].forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = h; });
}

function goToCardPage(page) {
  currentCardPage = Math.max(1, Math.min(cardPages.length || 1, page));
  renderCardPage();
  renderCardPagination();
  prScrollTo("prViews");                                     // the new sheet is seen from its top
}

/* ── T1c.3: WHAT IS LOOKED AT (and printed): Front cards / Back cards / Class summary / Printer test sheet ──
   One choice row on top, the preview, the pager, then Print / Download PDF for the chosen thing. */
let prView = "front";
function prSetView(v) {
  if (v === "back" && !(prD2 && prD2.back)) v = "front";
  prView = ["front", "back", "summary", "test"].includes(v) ? v : "front";
  prDrawView();
  prScrollTo("prViews");
}
function prBatchCardCount() { return prBatchPages().flat().length; }
function prDrawView() {
  document.querySelectorAll("#prViews [data-pv]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.pv === prView)));
  const vb = document.getElementById("prViewBack"); if (vb) vb.hidden = !(prD2 && prD2.back);
  const sheets = prView === "front" || prView === "back", n = prBatchCardCount();
  prActLabels();
  const row = document.getElementById("prByClassRow"); if (row) row.hidden = !sheets;
  const bb = document.getElementById("prBatchBox"); if (bb) bb.hidden = !sheets || cardPages.length <= PR_BATCH;
  const dpi = document.getElementById("prDpiBox"); if (dpi) dpi.hidden = prView === "summary";
  const tips = document.getElementById("prPrintTips"); if (tips) tips.hidden = prView === "summary";   // printer settings are for cards / the test sheet
  const bn = document.getElementById("prBatchNote"); if (bn && !sheets) bn.textContent = "";
  const note = document.getElementById("prViewNote");
  if (note) note.textContent = prView === "back" ? "Each back is in the same place on its sheet as its front. Cut the cards and pair each back with its front."
    : prView === "summary" ? "Cards and sheets per class, to pack and deliver against. Plain paper; not recorded as printed."
    : prView === "test" ? "Page 1: measure the 10 cm lines. Page 2: a real card sheet with every card place, its cut marks and card 1. Not recorded. Printing the PDF: use Actual size / 100%."
    : "";
  renderCardPage();
  renderCardPagination();
}
// the Print / Download PDF words for what is chosen (also after a job: the next batch may have another count)
function prActLabels() {
  const n = prBatchCardCount(), pb = document.getElementById("printCardsBtn"), db = document.getElementById("pdfCardsBtn");
  if (pb) pb.textContent = prView === "front" ? `Print ${n} front card${n === 1 ? "" : "s"}` : prView === "back" ? `Print ${n} back card${n === 1 ? "" : "s"}`
    : prView === "summary" ? "Print class summary" : "Print test sheet";
  if (db) db.textContent = "Download PDF";
}
function prDoPrint() {
  return prRun("printCardsBtn", prView === "summary" || prView === "test" ? "Opening…" : "Preparing…", () => {
    if (prView === "back") return printBackSheet();
    if (prView === "summary") return printCardSummary();
    if (prView === "test") return printTestSheet();
    return printAllCards();
  });
}
function prDoPdf() {
  return prRun("pdfCardsBtn", "Saving PDF…", () => {
    if (prView === "back") return downloadBackSheetPDF();
    if (prView === "summary") return prDocPdf(prSummaryPages(), `${schoolInfo.school_name || school}_${printType}_class_summary.pdf`, "list");
    if (prView === "test") return prDocPdf(prTestPages(), `${schoolInfo.school_name || school}_printer_test_sheet.pdf`, "cards");
    return downloadCardsPDF();
  });
}
/* T1c.3.1: ONE PRINT / PDF AT A TIME. Recording a print on the server takes a few seconds; a second click in that time
   recorded it twice. Now the buttons are off (the clicked one says what it does) and the words show at once. */
let prJob = "";
const PR_JOB_CTRLS = ["printCardsBtn", "pdfCardsBtn", "clPrintBtn", "clPdfBtn", "prBatch", "prPdfDpi"];
function prJobLock(on, btnId, word) {
  PR_JOB_CTRLS.forEach(id => {
    const b = document.getElementById(id); if (!b) return;
    b.disabled = on;
    if (on && id === btnId && word) { b.dataset.prText = b.textContent; b.textContent = word; }
    else if (!on && b.dataset.prText !== undefined) { b.textContent = b.dataset.prText; delete b.dataset.prText; }
  });
  document.querySelectorAll("#prViews [data-pv]").forEach(b => { b.disabled = on; });
  ["cardSection", "checklistSection"].forEach(id => { const el = document.getElementById(id); if (el) el.setAttribute("aria-busy", String(on)); });
}
async function prRun(btnId, word, fn) {
  if (prJob) return;                                        // one is running: this click does nothing
  prJob = btnId; prJobLock(true, btnId, word);
  try { return await fn(); }                                // fn starts in this click (a print window may open)
  finally {
    prJob = ""; prJobLock(false); prBusyEnd();
    if (cardPages.length) prActLabels();
  }
}
// a short wait with words (drawing many sheets): the same box as the PDF progress
async function prBusy(text) {
  const o = document.getElementById("pdfLoadingOverlay"), t = document.getElementById("pdfLoadingText");
  if (t) t.innerText = text; if (o) o.style.display = "flex";
  await new Promise(r => setTimeout(r, 30));                // the words are on screen before the work starts
}
function prBusyEnd() { const o = document.getElementById("pdfLoadingOverlay"); if (o) o.style.display = "none"; }
async function prDocPdf(pages, name, what) {
  const box = document.getElementById("cardContainer");
  const ok = await prPdf(pages, i => { box.innerHTML = pages[i]; return box.querySelector(".md-pr__doc"); }, name, what);
  renderCardPage();
  if (!ok) prNotice(prPdfProblem || "The PDF couldn't be created. Try again.");
}

function renderAllCardPages(back) {
  if (!isTemplateReady()) {
    prNotice("The design is still loading. Try again in a moment.");
    return;
  }
  const container = document.getElementById("cardContainer"), b0 = prBatch * PR_BATCH;
  container.innerHTML = prBatchPages().map((page, i) => prSheetHtml(page, b0 + i, cardPages.length, back ? { back } : undefined)).join("");
}

async function printAllCards() {
  if (cardPages.length === 0) { prNotice("Preview the cards first."); return; }
  const ids = printedIds();
  if (!prVersionOk(ids)) return;
  if (!(await recordPrint("cards", "print", ids))) return;
  await prBusy(`Preparing ${prBatchPages().length} sheet${prBatchPages().length === 1 ? "" : "s"} for the printer…`);
  renderAllCardPages();
  await prPrintNow();
  prBatchDone("Sent to the printer");
}

// BACK SHEETS (P2e.1b): one back for every front, in the same places on the sheet as the fronts
function prBackTemplate() {
  if (!isTemplateReady()) { prNotice("The design is still loading. Try again in a moment."); return null; }
  const template = window.CARD_TEMPLATES[currentTemplateId];
  if (!template || !template.renderBack) { prNotice("This design has no back side."); return null; }
  if (!cardPages.length) { prNotice("Preview the cards first."); return null; }
  return template;
}
function renderBackSheets(template) { renderAllCardPages(template); }
async function printBackSheet() {
  const template = prBackTemplate(); if (!template) return;
  if (!(await recordPrint("cards", "back_print", printedIds()))) return;
  await prBusy(`Preparing ${prBatchPages().length} back sheet${prBatchPages().length === 1 ? "" : "s"} for the printer…`);
  renderBackSheets(template);
  await prPrintNow();
}

async function downloadBackSheetPDF() {
  const template = prBackTemplate(); if (!template) return;
  if (!(await recordPrint("cards", "back_pdf", printedIds()))) return;
  const box = document.getElementById("cardContainer"), b0 = prBatch * PR_BATCH, htmls = prBatchPages().map((page, i) => prSheetHtml(page, b0 + i, cardPages.length, { back: template }));
  const ok = await prPdf(htmls, i => { box.innerHTML = htmls[i]; return box.querySelector(".page"); }, `${schoolInfo.school_name || school}_${printType}_back_sheets${prBatchTag()}.pdf`, "backs");
  renderCardPage();
  if (!ok) prNotice(prPdfProblem || "The PDF couldn't be created. Try again.");
}

/* T1c.2: BIG SCHOOLS PRINT IN BATCHES of 25 sheets: each batch is printed / saved as a PDF and recorded on its own */
const PR_BATCH = 25;
let prBatch = 0;
let prPdfDpi = 300;                          // card PDFs: 300 dpi, or 600 dpi (sharper, bigger file)
function prSetDpi(v) { prPdfDpi = Number(v) === 600 ? 600 : 300; }
function prBatchCount() { return Math.max(1, Math.ceil(cardPages.length / PR_BATCH)); }
function prBatchPages() { return cardPages.length > PR_BATCH ? cardPages.slice(prBatch * PR_BATCH, (prBatch + 1) * PR_BATCH) : cardPages; }
function prBatchTag() { return cardPages.length > PR_BATCH ? `_sheets_${prBatch * PR_BATCH + 1}-${Math.min(cardPages.length, (prBatch + 1) * PR_BATCH)}` : ""; }
function prBatchLabel(k) { const a = k * PR_BATCH, list = cardPages.slice(a, a + PR_BATCH); return `Sheets ${a + 1}–${a + list.length} (${list.flat().length} cards)`; }
function prBatchDraw() {
  const box = document.getElementById("prBatchBox"), sel = document.getElementById("prBatch"), note = document.getElementById("prBatchNote");
  const many = cardPages.length > PR_BATCH;
  if (box) box.hidden = !many;
  if (note && !many) note.textContent = "";
  if (!sel || !many) return;
  prBatch = Math.max(0, Math.min(prBatchCount() - 1, prBatch));
  sel.innerHTML = Array.from({ length: prBatchCount() }, (_, k) => `<option value="${k}"${k === prBatch ? " selected" : ""}>${prBatchLabel(k)}</option>`).join("");
}
function prSetBatch(k) {
  prBatch = Math.max(0, Math.min(prBatchCount() - 1, Number(k) || 0));
  prBatchDraw(); prDrawView();
  const note = document.getElementById("prBatchNote"); if (note) note.textContent = "";
  goToCardPage(prBatch * PR_BATCH + 1);
}
// after a batch is printed / saved: the next batch is chosen (the note says so)
function prBatchDone(what) {
  if (cardPages.length <= PR_BATCH) return;
  const note = document.getElementById("prBatchNote"), was = prBatchLabel(prBatch).replace(/ \(.*$/, "");
  if (prBatch < prBatchCount() - 1) {
    prBatch++; prBatchDraw(); goToCardPage(prBatch * PR_BATCH + 1); prDrawView();
    if (note) note.textContent = `✓ ${what}: ${was}. Next batch chosen: ${prBatchLabel(prBatch)}.`;
  } else if (note) note.textContent = `✓ ${what}: ${was}. That was the last batch.`;
}
// T1c.2: cards the school checked on another version (or design) than the one that prints now: ask first
function prVersionOk(ids) {
  const cur = currentTemplateId, diff = (ids || []).filter(id => prChecked[id] && prChecked[id].design && prChecked[id].design !== cur);
  if (!diff.length) return true;
  const c = prChecked[diff[0]], m = /^(d2_\d+)@(\d+)$/.exec(c.design || ""), same = m && prD2 && m[1] === prD2.design_id;
  const was = same ? `version ${m[2]} of "${prD2.name}"` : "another card design";
  return confirm(`${diff.length} of these ${diff.length === 1 ? "card was" : "cards were"} checked by the school on ${was} (card checklist of ${c.at}).\n` +
    `${diff.length === 1 ? "It" : "They"} will print with ${prDesignName().replace(/^★ /, "")}.\n\nPrint anyway?`);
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

// The CSS class of a card: a Template Builder 2.0 design (T1c.2) or the checklist's plain sample card
function cardClassFor(templateId) {
  const t = window.CARD_TEMPLATES && window.CARD_TEMPLATES[templateId];
  return t && t.__sample ? "md-pr__smpcard" : "d2-card";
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
let clView = "table";                        // "table" | "sample" (plain sample cards) | "cards" (the real design, T1c.2)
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
  const pb = document.getElementById("clPrintBtn"); if (pb) pb.hidden = clView !== "table";      // card views: PDF only (the mark is part of the picture)
  const rb = document.querySelector('#clViews [data-view="cards"]');
  if (rb) rb.title = noDesign ? `No ${prTypeWord()} card design is set: use Sample cards or Table` : "The real cards in the school's design, marked CHECKLIST";
  const note = document.getElementById("clViewNote");
  if (clView === "cards" || clView === "sample") {
    const err = clView === "cards" ? clCardViewProblem() : "";
    if (err) { clPages = []; box.innerHTML = `<div class="md-pr__clerr">${prEsc(err)}</div>`; clPagerDraw(); if (note) note.textContent = ""; return; }
    clPages = clCardPages(clPeople(), clMode === "missing");
    if (note) note.textContent = clView === "sample" ? "Plain sample cards: a data check, not the final card · PDF only"
      : `Real cards in ${prDesignName()}, at real size, marked CHECKLIST · PDF only`;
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
  if (clView !== "table") clFinishCards(box);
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
function clSetView(v) { clView = v === "cards" || v === "sample" ? v : "table"; clPage = 1; clDraw(); }
function clCardViewProblem() {
  if (noDesign) return `No card design is set for ${prTypeWord()} cards, so there is no real design view. Use Sample cards or Table.`;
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
function clViewName() { return clView === "cards" ? "real" : clView === "sample" ? "sample" : "table"; }
function printChecklist() { return prRun("clPrintBtn", "Preparing…", clPrintNow); }
function downloadChecklistPDF() { return prRun("clPdfBtn", "Saving PDF…", clPdfNow); }
async function clPrintNow() {
  if (clView !== "table") { prNotice("The card views are only a PDF. Use Download PDF."); return; }
  // open the window right away (pop-up blockers only allow it straight after the click), then record
  const w = window.open("", "_blank");
  if (!w) { prNotice("Allow pop-ups for this site to print the list."); return; }
  w.document.write("<p style='font-family:Arial; padding:24px;'>⏳ Preparing the list…</p>");
  if (!(await recordPrint(clKind(), "print", checklistIds(), { view: clViewName() }))) { w.close(); return; }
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

async function clPdfNow() {
  if (clView === "cards") { const err = clCardViewProblem(); if (err) { prNotice(err); return; } }
  const ids = checklistIds();
  if (!(await recordPrint(clKind(), "pdf", ids, { view: clViewName() }))) return;
  if (clView === "cards" && clKind() === "checklist") ids.forEach(id => { prChecked[id] = { design: currentTemplateId, at: clDate(new Date()), by: sessionStorage.getItem("username") || "" }; });
  const box = document.getElementById("checklistContainer");
  if (!box) return;
  clDraw();                                                // the list as it is now
  if (!clPages.length) return;
  const sel = clView !== "table" ? ".md-pr__clsheet" : ".cl-page";
  const name = `${schoolInfo.school_name || school}_${printType}_${clMode === "missing" ? "missing_list" : "checklist"}${clView === "cards" ? "_cards" : clView === "sample" ? "_sample_cards" : ""}.pdf`;
  // P2e.1f: one page at a time (a 185-page list took 6 minutes when every page was on the screen at once)
  const ok = await prPdf(clPages, i => { box.innerHTML = clPages[i]; if (clView !== "table") clFinishCards(box); return box.querySelector(sel); }, name, "list");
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

// The fields the card prints (T1c.2): the school fields the 2.0 design shows (front, and back for two-sided cards);
// without a design: "Fields on the card". Address and Section are never required (as before). all = with the address.
function prD2Objs() {
  if (!prD2) return [];
  return (prD2.design.front || []).concat(prD2.back ? prD2.design.back || [] : []).filter(o => !o.hidden && !o.noPrint);
}
function prFieldsOnCard(all) {
  let list;
  if (prD2) {
    const E = window.TB2, sch = prD2.sch, mean = [];
    prD2Objs().forEach(o => {
      if (o.type === "text" && o.text == null && o.bind && !/^brand:/.test(o.bind)) mean.push(o.bind);
      else if (o.type === "rows") (o.rows || []).forEach(m => mean.push(m));
      else if (o.type === "photo" && o.bind && /^f_/.test(o.bind)) mean.push(o.bind);
    });
    list = [];
    mean.forEach(m => {
      if (m === "student_id" || m === "staff_id") return;
      if (m === "class_section") { const c = E.fieldFor(sch, m); if (c) list.push(c); return; }
      const f = E.fieldFor(sch, m); if (f) list.push(f);
    });
  } else list = selectedFields || [];
  const seen = new Set();
  return list.filter(f => { const k = prNorm(f); if (!k || seen.has(k) || k === "section" || (!all && k.indexOf("address") !== -1)) return false; seen.add(k); return true; });
}
function prDesignHasPhoto() {
  return prD2 ? prD2Objs().some(o => o.type === "photo" && !(o.bind && /^f_/.test(o.bind))) : true;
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
  prHistory = {}; prChecked = {};
  const note = document.getElementById("prFitNote");
  try {
    const res = await apiGet({ action: "getPrintHistory", school: school, session: schoolInfo.session || "", card_type: printType });
    if (res && res.status === "ok" && res.printed) { prHistory = res.printed; prChecked = res.checked || {}; return; }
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
  return (id === printDefault ? "★ " : "") + (prDesignNames[id] || id);
}
function prDesignShow() {
  const box = document.getElementById("noDesignBox");
  if (box && box.dataset.err) { box.style.display = "none"; delete box.dataset.err; box.className = "md-pr__note"; }
  if (!noDesign) ["generateBtn"].forEach(i => { const el = document.getElementById(i); if (el) el.disabled = pLoading; });
  const fb = document.getElementById("prFieldsBox"); if (fb) fb.hidden = !!prD2;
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
const PR_MARK = "CHECKLIST";
const PR_STRIP = "CHECKLIST · NOT AN ID CARD";
function prMmText(v) { return String(Math.round(v * 10) / 10); }
// the card's size in mm: the 2.0 design's own size (T1c.2), the plain sample card, else the standard card
function prCardSize(templateId) {
  templateId = templateId || currentTemplateId;
  const t = window.CARD_TEMPLATES && window.CARD_TEMPLATES[templateId];
  if (t && t.__size) return { w: t.__size.w, h: t.__size.h, from: "design" };
  return { w: 85.6, h: 54, from: "standard" };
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
  const ro = Object.assign(prRenderOpts(), { final: true });        // T1c.2: final cards leave out what the design marks "Don't print"
  const cards = list.map((s, i) => { const p = prSlot(L, i);
    return `<div class="id-card ${cls}" style="${prBox(p.x, p.y, L.cw, L.ch)}">${opts.back ? opts.back.renderBack(schoolInfo, s, ro) : t.renderFront(s, schoolInfo, ro)}</div>`; }).join("");
  const room = L.ph - (L.y0 + L.gh);
  const label = room >= 6 && !L.tooBig ? `<div class="md-pr__sheetlbl" style="left:${L.x0.toFixed(2)}mm;width:${L.gw}mm;bottom:3.2mm;">${clEsc(schoolInfo.school_name || school)} · ${opts.back ? "Backs · " : ""}Sheet ${idx + 1} of ${total} · ${clEsc(prSheetGroups(list))}</div>` : "";
  return `<div class="page md-pr__sheet${L.orient === "l" ? " page-portrait" : ""}" data-w="${L.pw}" data-h="${L.ph}" style="width:${L.pw}mm;height:${L.ph}mm;">${cards}${prCutMarks(L, list.length)}${label}</div>`;
}
// P2e.1c: card sheets: classes run on (default) or each class on a new sheet; a class summary to pack and deliver against
function prSetCardsByClass(v) {
  prCardsByClass = !!v;
  if (!cardPages.length) return;
  cardPages = prChunk(cardPages.flat(), prSheetLayout().per, prCardsByClass);
  prBatch = 0; prBatchDraw();
  currentCardPage = 1; renderCardPage(); renderCardPagination(); prCardSummary(cardPages.flat());
}
// P2e.1c: the class summary (cards and sheets per class, Packed / Delivered columns), 28 classes per page
function prSummaryPages() {
  if (!cardPages.length) return [];
  const ranges = {}, counts = {};
  cardPages.forEach((list, i) => prGroupsOf(list).forEach(x => { const r = ranges[x.g] || (ranges[x.g] = [i + 1, i + 1]); r[1] = i + 1; counts[x.g] = (counts[x.g] || 0) + x.list.length; }));
  const gs = Object.keys(counts), n = cardPages.flat().length, per = 28, total = Math.max(1, Math.ceil(gs.length / per));
  const head = `<h1>${clEsc(schoolInfo.school_name || school)}: ${printType === "student" ? "cards by class" : "cards by designation"}</h1>
    <div class="ps-m">Session ${clEsc(schoolInfo.session || "")} · ${clDate(new Date())} · ${clEsc(prDesignName())} · ${n} cards on ${cardPages.length} A4 sheets${prCardsByClass ? " (each class on a new sheet)" : ""}</div>`;
  const pages = [];
  for (let k = 0; k < total; k++) {
    const part = gs.slice(k * per, (k + 1) * per), last = k === total - 1;
    pages.push(prDocPage(`${head}<table><thead><tr><th>${clGroupLabel()}</th><th>Cards</th><th>Sheets</th><th>Packed</th><th>Delivered</th></tr></thead>
      <tbody>${part.map(g => `<tr><td><b>${clEsc(g)}</b></td><td>${counts[g]}</td><td>${clRange(ranges[g])}</td><td></td><td></td></tr>`).join("")}</tbody>
      ${last ? `<tfoot><tr><td>Total</td><td>${n}</td><td>${cardPages.length}</td><td></td><td></td></tr></tfoot>` : ""}</table>
      ${last ? `<div class="ps-f"><span>Packed by: ____________________</span><span>Received by (school): ____________________</span></div>` : ""}
      ${total > 1 ? `<div class="ps-pg">Page ${k + 1} of ${total}</div>` : ""}`, false, "md-pr__doc--sum"));
  }
  return pages;
}
function printCardSummary() {
  if (!cardPages.length) { prNotice("Preview the cards first."); return; }
  prPrintDoc(prSummaryPages(), "Class summary", "class summary");
}

// print the cards now (Ctrl+P on this page prints only a note: see .md-pr--printing in app.css)
function prSetPage(orient) {
  let el = document.getElementById("dynamicPageOrientation");
  if (!el) { el = document.createElement("style"); el.id = "dynamicPageOrientation"; document.head.appendChild(el); }
  el.innerHTML = orient === "l" ? "@page { size: A4 landscape; margin: 0; }" : "@page { size: A4; margin: 0; }";
}
async function prPrintNow() {
  prSetPage(prSheetLayout().orient);
  await prWaitImages(document.getElementById("cardContainer"));      // T1c.2: every photo / logo is in before the printer gets the sheets
  document.body.classList.add("md-pr--printing");
  await new Promise(r => setTimeout(r, 200));
  window.print();
  setTimeout(() => { document.body.classList.remove("md-pr--printing"); renderCardPage(); }, 500);
}
function prSvgLinks(root) {
  const out = new Set();
  if (root) root.querySelectorAll("image, img").forEach(n => { const u = n.getAttribute("href") || n.getAttribute("xlink:href") || n.getAttribute("src") || ""; if (/^https:\/\//.test(u)) out.add(u); });
  return [...out];
}
async function prWaitImages(root) {
  const urls = prSvgLinks(root); if (!urls.length) { prBusyEnd(); return; }
  const overlay = document.getElementById("pdfLoadingOverlay"), text = document.getElementById("pdfLoadingText");
  let done = 0;
  if (text) text.innerText = `Loading photos… 0 of ${urls.length}`;
  if (overlay) overlay.style.display = "flex";
  try {
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (err) { /* print anyway */ }
    await Promise.all(urls.map(u => new Promise(r => {
      let fin = false; const end = () => { if (fin) return; fin = true; done++; if (text) text.innerText = `Loading photos… ${done} of ${urls.length}`; r(); };
      const im = new Image(); im.onload = end; im.onerror = end; im.src = u; setTimeout(end, 60000);
    })));
  } finally { if (overlay) overlay.style.display = "none"; }
}
// T1c.2: a 2.0 card is an SVG drawn by the browser. For the PDF it becomes a picture with its fonts, photos and logo inside it
// (a picture can't fetch them itself). If one can't be fetched, the PDF is not made (never a card without its photo).
let prPdfProblem = "";
const prDataUrls = new Map();
function prB64(buf) { const u = new Uint8Array(buf); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
// I2a: only the fonts this design uses, with the files inside (Latin, Devanagari, Arabic parts); kept per font by the engine
async function prFontCss() {
  if (!prD2 || !window.TB2 || !window.TB2.fontCssReport) return "";
  const r = await window.TB2.fontCssReport(window.TB2.fontsUsed(prD2.design));
  // I2b: never a PDF in another font: a font that can't be put inside stops the PDF with a message
  if (r.missing.length) throw new Error(`The card's font ${r.missing.join(", ")} couldn't be loaded for the PDF. Check the internet and try again.`);
  return r.css;
}
async function prDataUrl(u) {
  if (prDataUrls.has(u)) return prDataUrls.get(u);
  const p = (async () => {
    const res = await fetch(u, { mode: "cors" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const blob = await res.blob();
    return await new Promise((ok, bad) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result)); fr.onerror = bad; fr.readAsDataURL(blob); });
  })();
  prDataUrls.set(u, p);
  try { return await p; } catch (err) { prDataUrls.delete(u); throw err; }
}
async function prInlineSvgs(root) {
  const svgs = root ? [...root.querySelectorAll("svg.md-pr__d2svg")] : []; if (!svgs.length) return;
  const fonts = await prFontCss();
  const imgs = await Promise.all(svgs.map(async svg => {
    let x = new XMLSerializer().serializeToString(svg);
    for (const u of prSvgLinks(svg)) {
      let du;
      try { du = await prDataUrl(u); } catch (err) { throw new Error("A photo or logo couldn't be loaded for the PDF. Check the internet and try again."); }
      x = x.split(`"${u.replace(/&/g, "&amp;")}"`).join(`"${du}"`).split(`"${u}"`).join(`"${du}"`);
    }
    const vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(x);
    x = x.replace(/ width="100%" height="100%"/, vb ? ` width="${vb[1]}mm" height="${vb[2]}mm"` : "").replace(/^(<svg[^>]*>)/, `$1<style>${fonts}</style>`);
    const img = document.createElement("img");
    img.style.cssText = "display:block;width:100%;height:100%;";
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(x);
    return img;
  }));
  // every card of the sheet is ready (decoded) before the sheet is drawn
  await Promise.all(imgs.map(img => typeof img.decode === "function" ? img.decode().catch(() => {}) : new Promise(r => { img.onload = r; img.onerror = r; setTimeout(r, 3000); })));
  svgs.forEach((svg, i) => svg.replaceWith(imgs[i]));
}
// pages → one PDF, each page a 300 dpi picture (the CHECKLIST mark is part of the picture)
// P2e.1f: pages → one PDF, drawn one at a time. Only the page being drawn is on the screen, and the PDF tool is told to skip
// the rest of the web page (it used to copy the whole page, with every other sheet and the long table, for every page).
async function prPdf(htmls, draw, fileName, what) {
  prPdfProblem = "";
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
      await prInlineSvgs(el);                                 // T1c.2: 2.0 cards → pictures with their fonts and photos inside
      await Promise.all([...el.querySelectorAll("img")].map(img => img.complete ? null : typeof img.decode === "function" ? Promise.race([img.decode().catch(() => {}), new Promise(r => setTimeout(r, 15000))])
        : new Promise(r => { img.addEventListener("load", r); img.addEventListener("error", r); setTimeout(r, 15000); })));
      const w = parseFloat(el.dataset.w) || 210, h = parseFloat(el.dataset.h) || 297, o = w > h ? "l" : "p";
      const canvas = await html2canvas(el, { scale: what === "list" ? 1.75 : prPdfDpi / 96, useCORS: true, backgroundColor: "#ffffff",   // lists are read, not cut: lighter files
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
    if (err && /couldn't be loaded/.test(err.message || "")) prPdfProblem = err.message;
    return false;
  } finally {
    if (overlay) overlay.style.display = "none";
  }
}

// ── CARD CHECKLIST: the real cards at real size, a see-through frame, corner ribbon and strip, a faint CHECKLIST behind ──
const CL_SW = 3.5, CL_SG = 1;               // the strip: 3.5 mm wide, 1 mm from the card
// the strip goes beside the card (landscape cards) or above it (portrait cards), unless the other way fits more cards on the sheet
function clTplId() { return clView === "sample" ? PR_SAMPLE : currentTemplateId; }
function clCardLayout() {
  const sz = prCardSize(clTplId()), land = sz.w >= sz.h, o = { top: 5, bottom: 5, prefer: land ? "p" : "l" };
  const side = prLayout(sz.w + CL_SW + CL_SG, sz.h, o), top = prLayout(sz.w, sz.h + CL_SW + CL_SG, o);
  const useSide = side.per > top.per || (side.per === top.per && land);
  return Object.assign(useSide ? side : top, { w: sz.w, h: sz.h, land, side: useSide });
}
function clStripText(s, missing) { return missing ? `MISSING: ${prMissingText(s).toUpperCase() || "—"}` : clView === "sample" ? "DATA CHECK · NOT THE FINAL CARD" : PR_STRIP; }
function clCardHtml(s, x, y, L, side, missing) {
  const tid = clTplId(), t = window.CARD_TEMPLATES[tid], cls = cardClassFor(tid), w = L.w, h = L.h;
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
  const title = `${missing ? "Missing list" : "Card checklist"}${printType === "student" ? "" : " — " + P_TYPES[printType].label}` +
    (clView === "sample" ? " · sample cards (data check, not the final card)" : prD2 ? ` · ${prDesignNames[currentTemplateId] || ""}` : "");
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
    if (card.querySelector(".md-pr__smp")) return;                 // the sample card shows the ID itself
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
// T1c.3: the class summary and the printer test sheet are pages of their own (.md-pr__doc): looked at on the page,
// saved as a PDF, or printed in a window of their own (with the same look). The look is here, scoped to .md-pr__doc.
const PR_DOC_CSS = `
.md-pr__doc { position: relative; background: #fff; color: #000; font-family: Arial, sans-serif; box-sizing: border-box; overflow: hidden; margin: 0 auto 12px; text-align: left; }
.md-pr__doc--p { padding: 15mm; } .md-pr__doc--sum { padding: 12mm; }
.md-pr__doc h1 { font-size: 16pt; margin: 0 0 3mm; line-height: 1.2; } .md-pr__doc--sum h1 { font-size: 15pt; margin: 0; }
.md-pr__doc ol { font-size: 10.5pt; line-height: 1.6; margin: 0 0 8mm; padding-left: 6mm; }
.md-pr__doc .pt-ruler { display: block; overflow: visible; } .md-pr__doc .pt-ruler line { stroke: #000; stroke-width: .25; } .md-pr__doc .pt-ruler text { font-size: 3px; font-family: Arial; }
.md-pr__doc .pt-row { display: flex; gap: 15mm; align-items: flex-start; } .md-pr__doc .pt-lbl { font-size: 9pt; margin: 2mm 0 6mm; }
.md-pr__doc .pt-card { border: .3mm solid #000; box-sizing: border-box; display: flex; align-items: center; justify-content: center; font-size: 10pt; text-align: center; }
.md-pr__doc .pt-slot { border: .2mm dashed #888; display: flex; align-items: center; justify-content: center; font-size: 14pt; color: #aaa; overflow: hidden; }
.md-pr__doc .pt-slot > svg { display: block; width: 100%; height: 100%; }
.md-pr__doc .md-pr__cut { position: absolute; background: #000; display: block; }
.md-pr__doc .pt-note { position: absolute; font-size: 8pt; color: #333; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.md-pr__doc .ps-m { font-size: 10pt; margin: 2mm 0 5mm; }
.md-pr__doc table { width: 100%; border-collapse: collapse; font-size: 10.5pt; } .md-pr__doc th, .md-pr__doc td { border: 1px solid #000; padding: 1.6mm 2mm; text-align: center; }
.md-pr__doc th:first-child, .md-pr__doc td:first-child { text-align: left; } .md-pr__doc tfoot td { font-weight: 700; border-top: 2px solid #000; }
.md-pr__doc .ps-f { display: flex; justify-content: space-between; margin-top: 12mm; font-size: 10pt; } .md-pr__doc .ps-pg { position: absolute; right: 12mm; bottom: 8mm; font-size: 9pt; }`;
function prDocCss() { if (!document.getElementById("prDocCss")) { const st = document.createElement("style"); st.id = "prDocCss"; st.textContent = PR_DOC_CSS; document.head.appendChild(st); } }
function prDocPage(inner, land, cls) {
  prDocCss();
  const w = land ? 297 : 210, h = land ? 210 : 297;
  return `<div class="md-pr__doc ${cls || ""}${land ? " md-pr__doc--l" : ""}" data-w="${w}" data-h="${h}" style="width:${w}mm;height:${h}mm;">${inner}</div>`;
}
// the printer test sheet: page 1 = 10 cm rulers + the card outline; page 2 (T1c.2, Epson L805) = a real card sheet with
// every card place outlined, its cut marks, and card 1 in the school's design
function prTestPages() {
  const sz = currentTemplateId && window.CARD_TEMPLATES && window.CARD_TEMPLATES[currentTemplateId] ? prCardSize() : { w: 85.6, h: 54 };
  const L = prLayout(sz.w, sz.h), first = prTicked()[0] || students[0];
  const one = isTemplateReady() && first ? window.CARD_TEMPLATES[currentTemplateId].renderFront(first, schoolInfo, Object.assign(prRenderOpts(), { final: true })) : "";
  const ticks = (vert) => { let s = ""; for (let i = 0; i <= 100; i++) { const n = i % 10 === 0 ? 6 : i % 5 === 0 ? 4 : 2.5;
    s += vert ? `<line x1="0" y1="${i + 2}" x2="${n}" y2="${i + 2}"/>` : `<line x1="${i + 2}" y1="0" x2="${i + 2}" y2="${n}"/>`;
    if (i % 10 === 0) s += vert ? `<text x="7.5" y="${i + 3.2}">${i / 10}</text>` : `<text x="${i + 2}" y="10" text-anchor="middle">${i / 10}</text>`; } return s; };
  const p1 = prDocPage(`<h1>Printer test sheet</h1>
    <ol><li>Print this page with <b>Scale 100%</b> (not "Fit to page"), <b>Margins: None</b> and <b>Background graphics</b> ticked. On Epson printers, <b>Borderless off</b> and <b>Reduce/Enlarge off</b>. Printing the PDF: <b>Actual size / 100%</b>.</li>
      <li>Measure the long line with a ruler. It must be exactly <b>10 cm</b>.</li>
      <li>If it is shorter or longer, fix the setting above and print this page again. Then print the cards with the same settings.</li>
      <li>Page 2 is a real card sheet: load the card sheet you print on (Epson L805: the same paper type and quality you use for cards). Check that the card and the dashed places sit where your sheet's cards are, and that the colours look right.</li></ol>
    <svg class="pt-ruler" width="104mm" height="12mm" viewBox="0 0 104 12" xmlns="http://www.w3.org/2000/svg">${ticks(false)}<line x1="2" y1="0" x2="102" y2="0"/></svg>
    <div class="pt-lbl">This line: 10 cm (0 to 10)</div>
    <div class="pt-row">
      <svg class="pt-ruler" width="12mm" height="104mm" viewBox="0 0 12 104" xmlns="http://www.w3.org/2000/svg">${ticks(true)}<line x1="0" y1="2" x2="0" y2="102"/></svg>
      <div><div class="pt-card" style="width:${sz.w}mm;height:${sz.h}mm;">Card size<br>${prMmText(sz.w)} × ${prMmText(sz.h)} mm</div><div class="pt-lbl">The card outline must measure ${prMmText(sz.w)} × ${prMmText(sz.h)} mm.</div></div>
    </div>`, false, "md-pr__doc--p md-pr__doc--test");
  const slots = Array.from({ length: L.per }, (_, i) => { const q = prSlot(L, i);
    return `<div class="pt-slot" style="${prBox(q.x, q.y, L.cw, L.ch)}">${i === 0 && one ? one : `<span>${i + 1}</span>`}</div>`; }).join("");
  const p2 = prDocPage(`${slots}${prCutMarks(L, L.per)}
    <div class="pt-note" style="left:${L.x0.toFixed(2)}mm;width:${L.gw}mm;top:${Math.max(1, L.y0 - 4.5).toFixed(2)}mm;">Card sheet test · ${prMmText(sz.w)} × ${prMmText(sz.h)} mm · ${L.per} per A4 sheet${one ? ` · card 1: ${clEsc(first.Name || "")} in ${clEsc(prDesignName().replace(/^★ /, ""))}` : ""}</div>`, L.orient === "l", "md-pr__doc--test");
  return [p1, p2];
}
// pages → a window of their own, printed once the card fonts (and card 1's photo) are in (at most ~3 s)
function prPrintDoc(pages, title, what) {
  const w = window.open("", "_blank");
  if (!w) { prNotice(`Allow pop-ups for this site to print the ${what}.`); return; }
  const fontLinks = [...document.querySelectorAll('link[href*="fonts.googleapis.com/css2"]')].map(l => `<link href="${clEsc(l.href)}" rel="stylesheet">`).join("");   // I2a: the design's own fonts too
  w.document.write(`<!DOCTYPE html><html><head><title>${clEsc(title)}</title><style>${PR_DOC_CSS}
    @page { size: A4; margin: 0; } @page land { size: A4 landscape; margin: 0; } body { margin: 0; }
    .md-pr__doc { margin: 0; page-break-after: always; break-after: page; } .md-pr__doc:last-child { page-break-after: auto; break-after: auto; }
    .md-pr__doc--l { page: land; }
  </style>${fontLinks}</head><body>${pages.join("")}</body></html>`);
  w.document.close();
  let printed = false;
  const go = () => { if (printed || w.closed) return; printed = true;
    const f = w.document && w.document.fonts && w.document.fonts.ready; Promise.race([f || Promise.resolve(), new Promise(r => setTimeout(r, 1500))]).then(() => { if (!w.closed) { w.focus(); w.print(); } }); };
  w.onload = go; setTimeout(go, 1500);
}
function printTestSheet() { prPrintDoc(prTestPages(), "Printer test sheet", "test sheet"); }

// TEXT THAT DOESN'T FIT (T1c.2): every card is drawn once by the design engine, which reports the text it had to cut
// (after shrinking it as far as the design allows). Only the person's own data counts, never the design's fixed text.
function prFitNoteSet(t) { const n = document.getElementById("prFitNote"); if (n && !/Couldn't check/.test(n.textContent)) n.textContent = t; }
function prD2FitOf(s) {
  const E = window.TB2, d = prD2.design, sch = prD2.sch, st = prD2Person(s), out = new Set();
  const label = m => { const f = E.fieldFor(sch, m); return f ? prLabelOf(f) : E.meanLabel(m, sch); };
  ["front"].concat(prD2.back ? ["back"] : []).forEach(side => {
    const objs = d[side] || [], r = E.render({ w: d.w, h: d.h, objs }, sch, st, { k: "m", final: true });
    objs.forEach(o => {
      const i = r.info[o.id]; if (!i) return;
      if (o.type === "text" && i.cut && o.text == null && o.bind && !/^brand:/.test(o.bind)) out.add(label(o.bind));
      if (o.type === "rows") {
        (o.rows || []).forEach(m => { if ((i.cut || []).includes(E.meanLabel(m, sch))) out.add(label(m)); });
        if (i.over && !(i.cut || []).length) {            // the rows are taller than their space: the longest value is the cause
          const vals = (o.rows || []).map(m => ({ m, v: String(E.val(sch, st, m) || "") })).sort((a, b) => b.v.length - a.v.length);
          if (vals[0] && vals[0].v) out.add(label(vals[0].m));
        }
      }
    });
  });
  return [...out];
}
async function prMeasureAll() {
  const run = ++prFitRun; prFit = {};
  if (!students.length || noDesign || prDesignError || !prD2 || !isTemplateReady()) { prFitNoteSet(""); return; }
  if (run === prFitRun) updateSelectionUI();                // the sheet count follows the design's real size
  const list = students.slice(), step = 100;
  for (let i = 0; i < list.length; i += step) {
    if (run !== prFitRun) return;
    list.slice(i, i + step).forEach(s => { const f = prD2FitOf(s); if (f.length) prFit[idOf(s)] = f; });
    if (list.length > step) prFitNoteSet(`Checking that the text fits on the card… ${Math.min(i + step, list.length)} of ${list.length}`);
    await new Promise(r => setTimeout(r, 0));
  }
  if (run !== prFitRun) return;
  // a field cut off on most cards is the design, not the person: one note instead of a warning on every row
  const per = {}; Object.values(prFit).forEach(l => l.forEach(f => { per[f] = (per[f] || 0) + 1; }));
  const designWide = Object.keys(per).filter(f => list.length > 5 && per[f] > list.length / 2);
  if (designWide.length) Object.keys(prFit).forEach(id => { prFit[id] = prFit[id].filter(f => !designWide.includes(f)); if (!prFit[id].length) delete prFit[id]; });
  prFitNoteSet(designWide.length ? `⚠ On this design, ${designWide.join(" and ")} ${designWide.length === 1 ? "looks" : "look"} cut off on most cards. Check the design in Template Builder.` : "");
  if (Object.keys(prFit).length || designWide.length) { prComputeAll(); applyFilter(); }
}
