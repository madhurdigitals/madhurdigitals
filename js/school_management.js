/* P2f.1: Schools list + Edit school side panel.
   Kept from the old page (other code and the tests use them): schoolsData, loadSchools, renderSchools, editSchool,
   updateSchoolData, updateSchool, deleteSchoolData, closePopup, getEditPermissions, lockExportForNonAdmins,
   fillSessionSettings, smMayRunSessions, goNewSession, toggleEditStaff, askMoveDesigns, editDesigns, and the ids
   edit_* / editPermGrid / editSessionHint / schoolTable / vendorFilter / showingNote / totalSchools / overlay / editPopup.
   New: only what changed is sent; the school login's real permissions are shown (Manage Users can change them);
   📸 Photos is in the list (saving used to remove it); fields are chips (add, hide, reorder; hidden fields keep their
   data); the logo is uploaded from the computer, only when Save is pressed; Delete asks for the school code. */

schoolsData = [];

/* ── VENDORS (owner of each school) ── */
let vendorsData = [];   // from getVendors(); empty if they could not be loaded

function escHtml(v) {
  return String(v === undefined || v === null ? "" : v)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function vKind(v)        { return String(v.kind || "").trim().toLowerCase(); }
function vIsPlatform(v)  { return vKind(v) === "platform" || String(v.vendor_id) === "1"; }
function vIsHolding(v)   { return vKind(v) === "holding"; }
function vIsArchived(v)  { return String(v.status || "").toLowerCase() === "archived"; }
function schoolVendorId(s) { const v = String(s.vendor_id === undefined ? "" : s.vendor_id).trim(); return v === "" ? "1" : v; }
function findVendorById(id) { return vendorsData.find(v => String(v.vendor_id) === String(id)); }
function vendorChip(id) {
  const v = findVendorById(id);
  if (!v) return `<span class="vendor-chip">vendor ${escHtml(id)}</span>`;
  const cls = vIsHolding(v) ? "holding" : vIsPlatform(v) ? "platform" : "";
  return `<span class="vendor-chip ${cls}">${escHtml(v.name)}</span>`;
}

// Only an admin with Manage Vendors may change a school's owner (the server checks this too).
function iCanManageVendors() {
  return getRole() === "admin" && getPermissions().includes("vendors");
}

async function loadVendorsForSchools() {
  if (getRole() === "vendor") { vendorsData = []; return; }   // a vendor may not list vendors - and doesn't need to
  const res = await getVendors();
  vendorsData = (res && !res.error && Array.isArray(res.vendors)) ? res.vendors : [];
}

function fillVendorFilter() {
  const sel  = document.getElementById("vendorFilter");
  const keep = sel.value;
  const counts = {};
  schoolsData.forEach(s => { const id = schoolVendorId(s); counts[id] = (counts[id] || 0) + 1; });

  // every vendor that isn't archived, plus any vendor that owns a school (even if not loaded)
  const ids = vendorsData.filter(v => !vIsArchived(v)).map(v => String(v.vendor_id));
  Object.keys(counts).forEach(id => { if (!ids.includes(id)) ids.push(id); });
  ids.sort((a, b) => Number(a) - Number(b));

  sel.innerHTML = `<option value="">All vendors (${schoolsData.length})</option>` + ids.map(id => {
    const v = findVendorById(id);
    const name = v ? v.name : "vendor " + id;
    return `<option value="${escHtml(id)}">${escHtml(name)} (${counts[id] || 0})</option>`;
  }).join("");
  sel.value = ids.includes(keep) ? keep : "";
}

/* ── small helpers ── */
const smStr = v => String(v === undefined || v === null ? "" : v);
const smNormKey = s => smStr(s).toLowerCase().replace(/[^a-z0-9]/g, "_").replace(/_+/g, "_");   // = the server's normalizeKey
const smLooseKey = s => smStr(s).toLowerCase().replace(/[^a-z0-9\u0080-\uffff]/g, "");          // = the server's fieldLooseKey: "Phone No." = "phone no"
const smCap = f => { f = smStr(f).trim(); return f ? f.charAt(0).toUpperCase() + f.slice(1) : f; };
const smSplit = csv => { const seen = {}, out = []; smStr(csv).split(",").forEach(f => { f = smCap(f); const k = f.toLowerCase(); if (f && !seen[k]) { seen[k] = 1; out.push(f); } }); return out; };
const smPermList = csv => [...new Set(smStr(csv).split(",").map(p => p.trim()).filter(Boolean))].sort();
const smToast = (msg, kind) => { if (window.mdLayout && mdLayout.toast) mdLayout.toast(msg, kind); };
const smIsAdmin = () => sessionStorage.getItem("role") === "admin";
const smLogoOk = u => /^https:\/\//i.test(smStr(u).trim());
const smInitials = name => smStr(name).trim().split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join("").toUpperCase() || "?";

/* ── LIST ── */
const SM_LIST = { sort: { key: "id", dir: 1 }, loading: false, failed: false };

/* LOAD */
async function loadSchools() {
  SM_LIST.loading = true; SM_LIST.failed = false;
  if (!schoolsData.length) renderSchools();
  const btn = document.getElementById("smRefresh"); if (btn) btn.disabled = true;
  try {
    const [raw] = await Promise.all([getSchools(true), loadVendorsForSchools()]);
    const headers = raw[0] || [];
    schoolsData = raw.slice(1).map(r => {
      let obj = {};
      headers.forEach((h, i) => obj[h] = r[i]);
      return obj;
    });
  } catch (err) {
    SM_LIST.failed = true;
  }
  SM_LIST.loading = false;
  if (btn) btn.disabled = false;

  document.getElementById("totalSchools").innerText = schoolsData.length;
  const word = document.getElementById("totalSchoolsWord"); if (word) word.textContent = schoolsData.length === 1 ? "school" : "schools";
  fillVendorFilter();
  renderSchools();
}

function smSortValue(s, key) {
  if (key === "code") return smStr(s.school).toLowerCase();
  if (key === "name") return smStr(s.school_name).toLowerCase();
  if (key === "created") { const t = Date.parse(s.created_at); return isNaN(t) ? 0 : t; }
  const n = Number(s.school_id); return isNaN(n) ? 0 : n;
}
function smMatches(s, q) {
  if (!q) return true;
  return [s.school_id, s.school, s.school_name, s.address, s.contact].some(v => smStr(v).toLowerCase().includes(q));
}
function smFormatDate(v) {
  const t = Date.parse(v); if (isNaN(t)) return smStr(v);
  const d = new Date(t); return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
}

function renderSchools() {
  smCloseMenu(true);
  const filter = document.getElementById("vendorFilter").value;
  const qBox   = document.getElementById("schoolSearch");
  const q      = qBox ? qBox.value.trim().toLowerCase() : "";
  const list   = schoolsData.filter(s => (!filter || schoolVendorId(s) === filter) && smMatches(s, q));
  const { key, dir } = SM_LIST.sort;
  list.sort((a, b) => { const x = smSortValue(a, key), y = smSortValue(b, key); return (x < y ? -1 : x > y ? 1 : 0) * dir || (Number(a.school_id) - Number(b.school_id)); });

  document.getElementById("showingNote").innerText =
    (filter || q) ? `Showing ${list.length} of ${schoolsData.length}` : "";
  const clr = document.getElementById("smClearFilters"); if (clr) clr.hidden = !(filter || q);
  document.querySelectorAll("th .sm-sort").forEach(b => {
    const th = b.closest("th");
    if (b.dataset.sort === key) th.setAttribute("aria-sort", dir === 1 ? "ascending" : "descending"); else th.removeAttribute("aria-sort");
  });

  const table = document.getElementById("schoolTable");
  const empty = document.getElementById("smEmpty");
  const openId = SM.open ? String(SM.open.school_id) : "";
  if (SM_LIST.loading && !schoolsData.length) {
    table.innerHTML = `<tr class="sm-loading"><td colspan="8">Loading schools…</td></tr>`; empty.hidden = true; return;
  }
  if (SM_LIST.failed && !schoolsData.length) {
    table.innerHTML = ""; empty.hidden = false;
    empty.innerHTML = `<b>The schools could not be loaded.</b>Check the internet connection.<br><button type="button" class="md-btn md-btn--secondary" onclick="loadSchools()">Try again</button>`;
    return;
  }
  if (!list.length) {
    table.innerHTML = ""; empty.hidden = false;
    empty.innerHTML = schoolsData.length
      ? `<b>No school matches.</b>Try other words, or clear the filters.<br><button type="button" class="md-btn md-btn--secondary" onclick="smClearFilters()">Clear filters</button>`
      : `<b>No schools yet.</b>${document.body.classList.contains("vendor-mode") ? "" : `<a class="md-btn md-btn--primary admin-only" href="add_school.html">➕ Add school</a>`}`;
    return;
  }
  empty.hidden = true;
  const sessions = smMayRunSessions(), canDel = smMayDelete();
  table.innerHTML = list.map(s => {
    const id = escHtml(s.school_id), logo = smLogoOk(s.logo) ? smStr(s.logo).trim() : "";
    return `
    <tr data-id="${id}" class="${String(s.school_id) === openId ? "is-open" : ""}">
      <td class="sm-id">${id}</td>
      <td class="sm-code">${escHtml(s.school)}</td>
      <td class="admin-only sm-vendor-col">${vendorChip(schoolVendorId(s))}</td>
      <td class="sm-school-col"><div class="sm-school">
        <span class="sm-school__logo" aria-hidden="true">${logo ? `<img src="${escHtml(logo)}" alt="" loading="lazy" onerror="this.replaceWith(document.createTextNode('${escHtml(smInitials(s.school_name))}'))">` : escHtml(smInitials(s.school_name))}</span>
        <span><span class="sm-school__name">${escHtml(s.school_name) || "-"}</span>${s.address ? `<span class="sm-school__addr">${escHtml(s.address)}</span>` : ""}</span>
      </div></td>
      <td class="sm-contact">${escHtml(s.contact)}</td>
      <td class="sm-logincell sm-login-col">User: <b>${escHtml(smStr(s.school).toLowerCase())}</b></td>
      <td class="sm-added">${escHtml(smFormatDate(s.created_at)) || "-"}</td>
      <td class="sm-actcell"><div class="sm-acts">
        <button type="button" class="md-btn md-btn--secondary md-btn--sm" data-edit="${id}" aria-label="Edit ${escHtml(s.school_name || s.school)}">✏️ Edit</button>
        ${(sessions || canDel) ? `<button type="button" class="sm-more" data-more="${id}" aria-haspopup="menu" aria-expanded="false" aria-controls="smMenu-${id}" aria-label="More for ${escHtml(s.school_name || s.school)}" title="More">⋮</button>
        <div class="sm-menu" id="smMenu-${id}" role="menu" hidden>
          ${sessions ? `<button type="button" role="menuitem" data-school="${escHtml(s.school)}" data-session="1"
            title="Move this school to its next session (promotion), or undo the last one">🔁 Session</button>` : ""}
          ${canDel ? `${sessions ? "<hr>" : ""}<button type="button" role="menuitem" class="sm-del-btn" data-del="${id}">🗑 Delete school</button>` : ""}
        </div>` : ""}
      </div></td>
    </tr>`;
  }).join("");
}

function smClearFilters() {
  document.getElementById("schoolSearch").value = "";
  document.getElementById("vendorFilter").value = "";
  renderSchools();
}

// the row buttons and the ⋮ menus (an open menu sits on <body>, so it is handled here, not on the table)
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest("#schoolTable button, #smDeletedTable button, .sm-menu button"); if (!b) return;
  if (b.dataset.more !== undefined) { smToggleMenu(b); return; }
  const more = b.closest(".sm-menu") ? document.querySelector(`[data-more][aria-controls="${b.closest(".sm-menu").id}"]`) : null;
  if (b.dataset.edit !== undefined) { smCloseMenu(true); SM.opener = b; editSchool(b.dataset.edit); }
  else if (b.dataset.session) { smCloseMenu(true); goNewSession(b.dataset.school); }
  else if (b.dataset.del !== undefined) { smCloseMenu(true); SM.delOpener = more || b; deleteSchoolData(b.dataset.del); }
});

/* ⋮ menu per school (Session, Delete): opened beside its button, above everything; Esc / click outside / scroll close it */
let smMenuOpen = null;
function smToggleMenu(btn) {
  const menu = document.getElementById(btn.getAttribute("aria-controls")); if (!menu) return;
  if (smMenuOpen === menu) { smCloseMenu(); return; }
  smCloseMenu(true);
  menu._home = menu.parentNode; document.body.appendChild(menu);   // above every row (the pinned cells would cover it)
  menu.hidden = false; btn.setAttribute("aria-expanded", "true"); smMenuOpen = menu; menu._btn = btn;
  smPlaceMenu();
  const first = menu.querySelector('[role="menuitem"]:not([hidden])'); if (first) first.focus();
}
// beside its button; a scroll moves it along (closing on every scroll closed it on phones right after the tap)
function smPlaceMenu() {
  const menu = smMenuOpen, btn = menu && menu._btn; if (!menu || !btn) return;
  const r = btn.getBoundingClientRect();
  if (!btn.isConnected || r.bottom < 0 || r.top > window.innerHeight) { smCloseMenu(true); return; }
  const mw = menu.offsetWidth || 210, mh = menu.offsetHeight || 100;
  const left = Math.max(8, Math.min(r.right - mw, window.innerWidth - mw - 8));
  const top = (r.bottom + 4 + mh > window.innerHeight - 8 && r.top - 4 - mh > 8) ? r.top - 4 - mh : r.bottom + 4;
  menu.style.left = left + "px"; menu.style.top = top + "px";
}
function smCloseMenu(quiet) {
  if (!smMenuOpen) return;
  const menu = smMenuOpen; smMenuOpen = null; menu.hidden = true;
  if (menu._home && menu._home.isConnected) menu._home.appendChild(menu); else menu.remove();   // back into its row (or gone with it)
  const btn = document.querySelector(`[data-more][aria-controls="${menu.id}"]`);
  if (btn) { btn.setAttribute("aria-expanded", "false"); if (!quiet) { try { btn.focus(); } catch (e) { /* */ } } }
}
document.addEventListener("click", e => { if (smMenuOpen && !e.target.closest(".sm-menu, [data-more]")) smCloseMenu(true); });
document.addEventListener("keydown", e => {
  if (!smMenuOpen) return;
  const items = [...smMenuOpen.querySelectorAll('[role="menuitem"]')].filter(x => x.offsetParent !== null || !x.hidden);
  const i = items.indexOf(document.activeElement);
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); smCloseMenu(); }
  else if (e.key === "ArrowDown") { e.preventDefault(); (items[(i + 1) % items.length] || items[0]).focus(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); (items[(i - 1 + items.length) % items.length] || items[0]).focus(); }
  else if (e.key === "Tab") smCloseMenu(true);
}, true);
window.addEventListener("scroll", () => { if (smMenuOpen) smPlaceMenu(); }, true);
window.addEventListener("resize", () => { if (smMenuOpen) smPlaceMenu(); });
document.querySelectorAll("th .sm-sort").forEach(b => b.addEventListener("click", () => {
  const k = b.dataset.sort;
  SM_LIST.sort = { key: k, dir: SM_LIST.sort.key === k ? -SM_LIST.sort.dir : (k === "created" ? -1 : 1) };
  renderSchools();
}));

function formatPerms(perms) {
  if (!perms) return "-";
  return perms.split(",").map(p => `<span class="md-badge md-badge--plain">${escHtml(p.trim())}</span>`).join(" ");
}

/* ══════════════════════ EDIT SCHOOL PANEL ══════════════════════ */
const SM = {
  open: null,          // the school being edited (row from getSchools)
  snap: null,          // the values when the panel opened (to see what changed)
  setup: null,         // getSchoolSetupV2: the login + the sheets' columns
  setupSeq: 0,
  permBase: null,      // the permissions the boxes were filled from ("a,b"); null = not known yet
  permFromLogin: false,
  permsTouched: false,
  logo: { mode: "keep", blob: null, url: "" },   // keep | new | remove
  f: { student: [], staff: [] },                 // shown fields, in order: { label, isNew }
  hid: { student: [], staff: [] },               // hidden fields with data: { label, wasShown }
  sel: { student: -1, staff: -1 },
  saving: false,
  tab: "details",
  opener: null, delOpener: null
};
const SM_STAFF_FIXED = ["Name", "Category", "Designation"];
const SM_STAFF_DEFAULT = "Father's/Husband's Name,DOB,Phone,Address,Blood Group,Employee ID";
const SM_RESERVED = ["Student_ID", "Staff_ID", "Photo_ID", "Photo_Link", "Timestamp", "Added_By", "Added_Via", "Updated_By",
  "Student_Status", "Status_Session", "Status_Changed_At", "Status_Changed_By"].map(smLooseKey);
const SM_KEY_FIELDS = { name: "Name", student_name: "Name", class: "Class", section: "Section" };
const SM_PERM_ORDER = ["add", "manage", "print", "export", "bulk", "form", "restore", "staff", "photos"];

/* EDIT */
function editSchool(id) {
  const s = schoolsData.find(x => String(x.school_id) === String(id));
  if (!s) return;
  SM.open = s; SM.setup = null; SM.permBase = null; SM.permFromLogin = false; SM.permsTouched = false;
  SM.logo = { mode: "keep", blob: null, url: "" }; SM.sel = { student: -1, staff: -1 };
  smShowErr(""); smDiscardBar(false);

  document.getElementById("edit_school_id").value   = s.school_id;
  document.getElementById("edit_school").value      = s.school;
  document.getElementById("edit_school_name").value = smStr(s.school_name);
  document.getElementById("edit_address").value     = smStr(s.address);
  document.getElementById("edit_contact").value     = smStr(s.contact);
  document.getElementById("edit_fields").value      = smStr(s.fields);
  document.getElementById("edit_staff_enabled").checked = String(s.staff_enabled || "").toLowerCase() === "yes";
  document.getElementById("edit_staff_fields").value = smStr(s.staff_fields) || SM_STAFF_DEFAULT;
  toggleEditStaff();
  fillSessionSettings(s);
  document.getElementById("edit_logo").value        = smStr(s.logo);
  document.getElementById("edit_color").value       = /^#[0-9a-f]{6}$/i.test(smStr(s.card_color).trim()) ? smStr(s.card_color).trim() : "#FF5733";
  smColourText();
  document.getElementById("edit_card_sides").value  = String(s.card_sides === undefined || s.card_sides === null ? "" : s.card_sides).trim() === "1" ? "1" : "2";   // L1
  editDesigns.load(s.school);   // T1c.1: the Template Builder 2.0 design each card type prints with

  // Vendor (owner): active + suspended vendors and Unassigned Schools; never archived ones
  // (unless it is the school's current owner, so the panel shows the truth).
  const vendorSel = document.getElementById("edit_vendor");
  const curVid    = schoolVendorId(s);
  const options   = vendorsData.filter(v => !vIsArchived(v) || String(v.vendor_id) === curVid)
    .sort((a, b) => Number(a.vendor_id) - Number(b.vendor_id));
  if (!options.some(v => String(v.vendor_id) === curVid)) options.unshift({ vendor_id: curVid, name: "vendor " + curVid });
  vendorSel.innerHTML = options.map(v => {
    const tag = vIsHolding(v) ? " (waiting for a new owner)" : vIsPlatform(v) ? " (your own schools)" : vIsArchived(v) ? " (archived)" : "";
    return `<option value="${escHtml(v.vendor_id)}">${escHtml(v.name)}${tag}</option>`;
  }).join("");
  vendorSel.value = curVid;
  vendorSel.disabled = !iCanManageVendors() || !vendorsData.length;
  document.getElementById("editVendorHint").innerText = !vendorsData.length
    ? "Vendors could not be loaded - the owner will not change."
    : vendorSel.disabled ? "Only an admin with Manage Vendors can change the owner." : "";

  // Permissions: from the school's row first; the login's own (the real ones) replace them when they arrive
  smFillPerms(s.permissions);
  smRenderLogin();

  // fields as chips (hidden fields with data are added when the sheets' columns arrive)
  SM.f.student = smSplit(s.fields).map(label => ({ label, isNew: false }));
  SM.f.staff = smSplit(document.getElementById("edit_staff_fields").value).filter(l => !SM_STAFF_FIXED.some(x => smNormKey(x) === smNormKey(l))).map(label => ({ label, isNew: false }));
  SM.hid = { student: [], staff: [] };
  smRenderChips("student"); smRenderChips("staff");
  ["smFieldErr", "smStaffErr", "smPermErr", "smNameErr", "smColourErr"].forEach(i => { const el = document.getElementById(i); if (el) el.textContent = ""; });
  document.getElementById("smNameField").classList.remove("is-error");

  smRenderLogo();
  smHead();
  SM.snap = smValues();
  smShowTab("details");
  smRefreshChanges();

  const panel = document.getElementById("editPopup");
  document.getElementById("overlay").hidden = false;
  document.getElementById("overlay").style.display = "block";
  panel.hidden = false;
  panel.style.display = "flex";
  document.getElementById("smPanelBody").scrollTop = 0;
  document.querySelectorAll("#schoolTable tr").forEach(r => r.classList.toggle("is-open", r.dataset.id === String(s.school_id)));
  try { document.getElementById("smPanelClose").focus(); } catch (e) { /* */ }
  smLoadSetup(s);
}

function smHead(titleOnly) {
  const s = SM.open; if (!s) return;
  const name = document.getElementById("edit_school_name").value.trim() || smStr(s.school_name) || smStr(s.school);
  document.getElementById("smPanelTitle").textContent = name;
  document.getElementById("smPanelSub").innerHTML =
    `<span>Code <b>${escHtml(s.school)}</b></span><span>ID ${escHtml(s.school_id)}</span>` +
    (document.body.classList.contains("vendor-mode") ? "" : `<span class="admin-only">${vendorChip(schoolVendorId(s))}</span>`);
  if (titleOnly) return;
  const box = document.getElementById("smPanelLogo");
  const url = SM.logo.mode === "new" ? SM.logo.url : SM.logo.mode === "remove" ? "" : smStr(s.logo).trim();
  box.innerHTML = smLogoOk(url) || /^blob:|^data:/.test(url) ? `<img src="${escHtml(url)}" alt="">` : escHtml(smInitials(name));
}

// GET getSchoolSetupV2: the login (username, on / off, its real permissions) and the sheets' columns
async function smLoadSetup(s) {
  const seq = ++SM.setupSeq;
  let r;
  try { r = typeof apiGet === "function" ? await apiGet({ action: "getSchoolSetupV2", school: s.school }) : null; } catch (e) { r = null; }
  if (seq !== SM.setupSeq || SM.open !== s) return;          // another school was opened meanwhile
  if (!r || r.error || r.auth_error) { SM.setup = { failed: true, error: r && (r.error || r.message) }; smRenderLogin(); return; }
  SM.setup = r;
  if (r.login && !SM.permsTouched) {                        // the real permissions of the login
    smFillPerms(r.login.permissions);
    SM.permBase = r.login.permissions; SM.permFromLogin = true;
    if (SM.snap) SM.snap.perms = smPermList(getEditPermissions()).join(",");   // the boxes as filled (unknown permissions have no box)
  } else if (!r.login) {
    SM.permBase = null;
  }
  // fields that are not in the list but have a column (hidden earlier: their data is still there)
  const addHidden = (kind, cols) => {
    const shown = new Set(SM.f[kind].map(x => smNormKey(x.label)).concat(kind === "staff" ? SM_STAFF_FIXED.map(smNormKey) : []));
    const have = new Set(SM.hid[kind].map(x => smNormKey(x.label)));
    (cols || []).forEach(c => { const k = smNormKey(c); if (!shown.has(k) && !have.has(k)) { SM.hid[kind].push({ label: c, wasShown: false }); have.add(k); } });
  };
  addHidden("student", r.student_columns); addHidden("staff", r.staff_columns);
  smRenderChips("student"); smRenderChips("staff");
  smRenderLogin();
  smRefreshChanges();
}

function smRenderLogin() {
  const box = document.getElementById("smLoginBox"); if (!box || !SM.open) return;
  const st = SM.setup, code = smStr(SM.open.school).toLowerCase();
  const usersLink = (smIsAdmin() || getPermissions().includes("users") || getPermissions().includes("own_users"))
    ? `<a class="md-link" href="manage_users.html">Password or switch off: Users page</a>` : "";
  if (!st) { box.innerHTML = `<div><div class="sm-login__name">${escHtml(code)}</div><div class="sm-login__sub">Loading the login…</div></div>`; }
  else if (st.failed) {
    box.innerHTML = `<div><div class="sm-login__name">${escHtml(code)}</div><div class="sm-login__sub">The login's details could not be loaded${st.error ? " (" + escHtml(st.error) + ")" : ""}. The ticks below are the school's saved permissions.</div></div>${usersLink}`;
  } else if (!st.login) {
    box.innerHTML = `<div><div class="sm-login__name">No login</div><div class="sm-login__sub">This school has no school login. The ticks are saved for the school.</div></div>${usersLink}`;
  } else {
    const l = st.login, badge = l.state === "on" ? `<span class="md-badge md-badge--success">On</span>` : l.state === "archived" ? `<span class="md-badge">Archived</span>` : `<span class="md-badge md-badge--warning">Switched off</span>`;
    box.innerHTML = `<div><div class="sm-login__name">${escHtml(l.username)} ${badge}</div><div class="sm-login__sub">The school's own login. Changes here apply to it at once.</div></div>${usersLink}`;
  }
}

// the permission boxes: what the login holds; a vendor can only change what it holds itself; Export: admins only
function smFillPerms(csv) {
  const cur = smPermList(csv), isVendor = getRole() === "vendor", mine = getPermissions(), admin = smIsAdmin();
  document.querySelectorAll("#editPermGrid label").forEach(l => {
    const cb = l.querySelector("input"); if (!cb) return;
    cb.checked = cur.includes(cb.value);
    let lock = "";
    if (cb.value === "export" && !admin) lock = "only an admin changes it";
    else if (isVendor && !mine.includes(cb.value)) lock = "set by your admin";
    // a vendor doesn't see what it can't give and the school doesn't have
    l.style.display = (isVendor && lock && !cb.checked) ? "none" : "";
    cb.disabled = !!lock;
    l.classList.toggle("is-locked", !!lock);
    if (lock) l.querySelector("small").setAttribute("data-lock", lock); else l.querySelector("small").removeAttribute("data-lock");
  });
  lockExportForNonAdmins();
  smPermNote();
}
function smPermNote() {
  const has = v => { const c = document.querySelector(`#editPermGrid input[value="${v}"]`); return !!(c && c.checked); };
  const note = document.getElementById("smPermNote"); if (!note) return;
  if (has("photos") && !["add", "manage", "bulk", "print", "export", "form", "restore"].some(has)) {
    note.innerHTML = `<b>📸 Photos only</b>: the school can take, upload and replace photos. It sees details read-only, phone numbers hidden and no address.`;
  } else note.textContent = "";
}

/* GET SELECTED PERMS FROM EDIT PANEL */
function getEditPermissions() {
  return [...document.querySelectorAll("#editPermGrid input:checked")]
    .map(cb => cb.value).join(",");
}

/* UPDATE */
// 💾 Export: only an admin gives or removes it (others see it, greyed out; the server keeps it as it was)
function lockExportForNonAdmins() {
  const b = document.getElementById("editExportPermBox"), item = document.getElementById("editExportPermItem");
  if (!b || sessionStorage.getItem("role") === "admin") return;
  b.disabled = true;
  if (item) { item.classList.add("is-locked"); item.title = "Only an admin can give or remove Export"; }
}

// SE1: the school's session settings in the edit box - admins change them, everyone else sees them
function fillSessionSettings(s) {
  const clean = v => String(v === undefined || v === null ? "" : v).replace(/^'/, "").trim();
  const isLabel = v => /^\d{4}-\d{2}$/.test(v);
  const active = isLabel(clean(s.active_session)) ? clean(s.active_session) : "";
  const first = isLabel(clean(s.first_session)) ? clean(s.first_session) : active;
  const startY = Number((active || "2026").slice(0, 4));
  const label = y => `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
  const firstSel = document.getElementById("edit_first_session");
  const years = []; for (let y = startY; y >= startY - 10; y--) years.push(label(y));
  firstSel.innerHTML = years.map(l => `<option value="${l}" ${l === first ? "selected" : ""}>${l}</option>`).join("");
  document.getElementById("edit_session_start_month").value = String(Number(clean(s.session_start_month)) || 3);
  const classes = (typeof CONFIG !== "undefined" && CONFIG.classes) ? CONFIG.classes : [];
  const last = clean(s.last_class);
  document.getElementById("edit_last_class").innerHTML = `<option value="">Default (${escHtml(classes[classes.length - 1] || "12")})</option>` +
    classes.map(c => `<option value="${escHtml(c)}" ${String(c) === last ? "selected" : ""}>${escHtml(c)}</option>`).join("");
  const admin = sessionStorage.getItem("role") === "admin";
  ["edit_session_start_month", "edit_first_session", "edit_last_class"].forEach(id => { document.getElementById(id).disabled = !admin; });
  // P2f.1: the first session is shown as a line (it is set when the school is added); admins can open the year list
  SM.firstWas = firstSel.value;
  const firstNow = first || firstSel.value;
  document.getElementById("smFirstText").innerHTML = firstNow ? `Records start in <b>${escHtml(firstNow)}</b>. This is set when the school is added.` : "Not set yet.";
  document.getElementById("smFirstKeepVal").textContent = firstNow;
  document.getElementById("smFirstChange").hidden = !admin;
  document.getElementById("smFirstEdit").hidden = true;
  const hint = document.getElementById("editSessionHint");
  hint.textContent = (active ? `Active session: ${active}. ` : "") +
    (admin ? "Changing these is recorded in the audit log." : "Only an admin can change session settings.");
  // SE2: promotion to the next session (and its undo) has its own page
  if (smMayRunSessions()) {
    const a = document.createElement("a");
    a.href = "new_session.html?school=" + encodeURIComponent(s.school);
    a.textContent = "🔁 Start the next session / undo →";
    a.className = "md-link";
    a.style.cssText = "margin-left:6px;";
    hint.appendChild(a);
  }
}

// SE3a: admins, and people an admin gave 🔁 Session & promotion
// First session: Change shows the year list (admins); Keep puts the saved session back and closes it
function smFirstEdit(open) {
  const box = document.getElementById("smFirstEdit"), sel = document.getElementById("edit_first_session");
  if (!open && SM.firstWas !== undefined) sel.value = SM.firstWas;
  box.hidden = !open;
  document.getElementById("smFirstChange").hidden = !!open || sessionStorage.getItem("role") !== "admin";
  if (open) { try { sel.focus(); } catch (e) { /* */ } } else { try { document.getElementById("smFirstChange").focus(); } catch (e) { /* */ } }
  smRefreshChanges();
}

function smMayRunSessions() {
  if (sessionStorage.getItem("role") === "admin") return true;
  try { return JSON.parse(sessionStorage.getItem("permissions") || "[]").includes("session"); } catch (err) { return false; }
}

// SE2: 🔁 the New Session page for one school
function goNewSession(code) {
  location.href = "new_session.html?school=" + encodeURIComponent(code);
}

function toggleEditStaff() {
  document.getElementById("editStaffBox").style.display = document.getElementById("edit_staff_enabled").checked ? "" : "none";
}

/* ── FIELD CHIPS ── */
const smInputOf = kind => document.getElementById(kind === "staff" ? "edit_staff_fields" : "edit_fields");
function smSyncInput(kind) {
  const labels = SM.f[kind].map(x => x.label);
  smInputOf(kind).value = labels.join(",");
}
function smRenderChips(kind) {
  const box = document.getElementById(kind === "staff" ? "smStaffChips" : "smFieldChips");
  const list = SM.f[kind], sel = SM.sel[kind];
  const fixed = kind === "staff" ? SM_STAFF_FIXED.map(l => `<span class="sm-chip is-fixed" title="Always included">🔒 ${escHtml(l)}</span>`).join("") : "";
  box.innerHTML = fixed + list.map((x, i) =>
    `<button type="button" class="sm-chip${x.isNew ? " is-new" : ""}" role="option" draggable="true" data-kind="${kind}" data-i="${i}"
       aria-selected="${i === sel ? "true" : "false"}" title="${x.isNew ? "New field (added when you save)" : "Select to move or hide"}"><span class="sm-chip__n">${i + 1}</span>${escHtml(x.label)}</button>`).join("") +
    (list.length ? "" : `<span class="sm-p" style="margin:0">No fields shown.</span>`);
  const bar = document.getElementById(kind === "staff" ? "smStaffBar" : "smFieldBar");
  if (sel >= 0 && list[sel]) {
    const x = list[sel];
    bar.hidden = false;
    bar.innerHTML = `<b>${escHtml(x.label)}</b>
      <button type="button" class="md-btn md-btn--secondary md-btn--sm" data-act="left" ${sel === 0 ? "disabled" : ""}>◀ Move left</button>
      <button type="button" class="md-btn md-btn--secondary md-btn--sm" data-act="right" ${sel === list.length - 1 ? "disabled" : ""}>Move right ▶</button>
      <button type="button" class="md-btn md-btn--ghost md-btn--sm" data-act="hide">${x.isNew ? "Remove" : "Hide"}</button>`;
    bar.querySelectorAll("button").forEach(b => b.onclick = () => smChipAct(kind, b.dataset.act));
  } else { bar.hidden = true; bar.innerHTML = ""; }
  // hidden fields with data
  const hb = document.getElementById(kind === "staff" ? "smStaffHidden" : "smFieldHidden");
  const warn = kind === "student" ? smKeyFieldWarn() : "";
  hb.innerHTML = (SM.hid[kind].length ? `<span class="sm-hidden__lbl">Hidden (data kept):</span>` +
    SM.hid[kind].map((x, i) => `<span class="sm-hid">${escHtml(x.label)} <button type="button" data-show="${i}" aria-label="Show ${escHtml(x.label)} again">Show again</button></span>`).join("") : "") +
    (warn ? `<span class="sm-warn">${escHtml(warn)}</span>` : "");
  hb.querySelectorAll("[data-show]").forEach(b => b.onclick = () => smShowHidden(kind, Number(b.dataset.show)));
  smSyncInput(kind);
}
function smKeyFieldWarn() {
  const shown = new Set(SM.f.student.map(x => smNormKey(x.label)));
  const missing = [];
  [["Name", ["name", "student_name"]], ["Class", ["class"]], ["Section", ["section"]]].forEach(([lbl, keys]) => {
    if (!keys.some(k => shown.has(k)) && SM.hid.student.some(x => keys.includes(smNormKey(x.label)))) missing.push(lbl);
  });
  return missing.length ? `${missing.join(" and ")} ${missing.length === 1 ? "is" : "are"} hidden: new records won't ask for ${missing.length === 1 ? "it" : "them"}, and lists and cards may leave ${missing.length === 1 ? "it" : "them"} out.` : "";
}
function smChipAct(kind, act) {
  const list = SM.f[kind], i = SM.sel[kind]; if (i < 0 || !list[i]) return;
  if (act === "left" && i > 0) { [list[i - 1], list[i]] = [list[i], list[i - 1]]; SM.sel[kind] = i - 1; }
  else if (act === "right" && i < list.length - 1) { [list[i + 1], list[i]] = [list[i], list[i + 1]]; SM.sel[kind] = i + 1; }
  else if (act === "hide") {
    const [x] = list.splice(i, 1);
    if (!x.isNew) SM.hid[kind].push({ label: x.label, wasShown: true });
    SM.sel[kind] = -1;
  }
  smRenderChips(kind); smRefreshChanges();
  const focusI = SM.sel[kind];
  const box = document.getElementById(kind === "staff" ? "smStaffChips" : "smFieldChips");
  const btn = focusI >= 0 ? box.querySelector(`.sm-chip[data-i="${focusI}"]`) : null;
  if (btn && act !== "hide") { /* keep the bar's button focused, so it can be pressed again */
    const bb = document.getElementById(kind === "staff" ? "smStaffBar" : "smFieldBar").querySelector(`[data-act="${act}"]`);
    if (bb && !bb.disabled) bb.focus(); else btn.focus();
  } else if (act === "hide") { const first = box.querySelector(".sm-chip:not(.is-fixed)"); if (first) first.focus(); }
}
function smShowHidden(kind, i) {
  const [x] = SM.hid[kind].splice(i, 1); if (!x) return;
  SM.f[kind].push({ label: x.label, isNew: false });
  smRenderChips(kind); smRefreshChanges();
  smFieldMsg(kind, `"${x.label}" is shown again, with its data.`, true);
}
function smFieldMsg(kind, msg, ok) {
  const el = document.getElementById(kind === "staff" ? "smStaffErr" : "smFieldErr");
  el.textContent = msg || ""; el.style.color = ok ? "var(--md-success)" : "";
}
// the same rules the server uses (schoolFieldsProblem); "" = fine
function smFieldProblem(label, kind) {
  const f = smStr(label).trim(), k = smLooseKey(f);
  if (!f) return "Type the field's name first.";
  if (f.includes(",")) return "A field name can't contain a comma.";
  if (f.length > 40) return "A field name can have 40 letters at most.";
  if (/^[=+\-@]/.test(f)) return "A field name can't start with = + - or @.";
  if (/[<>"\\\t\r\n]/.test(f)) return "A field name can't contain < > \" or \\.";
  if (!/[A-Za-z0-9\u0080-\uFFFF]/.test(f)) return "A field name needs letters or numbers.";
  if (SM_RESERVED.includes(k)) return `"${f}" is the name of one of the sheet's own columns. Please choose another name.`;
  if (kind === "staff" && SM_STAFF_FIXED.some(x => smLooseKey(x) === k)) return `${f} is always included for staff.`;
  const same = SM.f[kind].find(x => smLooseKey(x.label) === k);
  if (same) return `"${same.label}" is already a field.`;
  if (SM.f[kind].length >= 60) return "A school can have at most 60 fields.";
  return "";
}
function smAddField(kind) {
  const inp = document.getElementById(kind === "staff" ? "smStaffNew" : "smFieldNew");
  const label = smCap(inp.value.replace(/\s+/g, " "));
  const k = smLooseKey(label);
  const hi = label ? SM.hid[kind].findIndex(x => smLooseKey(x.label) === k) : -1;
  if (hi !== -1) { inp.value = ""; smShowHidden(kind, hi); inp.focus(); return; }   // it was hidden: bring it back with its data
  const why = smFieldProblem(label, kind);
  if (why) { smFieldMsg(kind, why); inp.focus(); return; }
  SM.f[kind].push({ label, isNew: true });
  inp.value = ""; smFieldMsg(kind, "");
  smRenderChips(kind); smRefreshChanges(); inp.focus();
}
// chips: click = select; keys: ←/→ move the focus, Alt+←/→ move the field, Delete = hide
document.addEventListener("click", e => {
  const c = e.target.closest && e.target.closest(".sm-chip[data-kind]"); if (!c) return;
  const kind = c.dataset.kind, i = Number(c.dataset.i);
  SM.sel[kind] = SM.sel[kind] === i ? -1 : i;
  smRenderChips(kind);
  const again = document.querySelector(`.sm-chip[data-kind="${kind}"][data-i="${i}"]`); if (again) again.focus();
});
document.addEventListener("keydown", e => {
  const c = e.target.closest && e.target.closest(".sm-chip[data-kind]"); if (!c) return;
  const kind = c.dataset.kind, i = Number(c.dataset.i), n = SM.f[kind].length;
  const focusAt = j => { const b = document.querySelector(`.sm-chip[data-kind="${kind}"][data-i="${j}"]`); if (b) b.focus(); };
  if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && e.altKey) {
    e.preventDefault(); SM.sel[kind] = i; smChipAct(kind, e.key === "ArrowLeft" ? "left" : "right"); focusAt(SM.sel[kind]);
  } else if (e.key === "ArrowLeft" && i > 0) { e.preventDefault(); focusAt(i - 1); }
  else if (e.key === "ArrowRight" && i < n - 1) { e.preventDefault(); focusAt(i + 1); }
  else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); SM.sel[kind] = i; smChipAct(kind, "hide"); }
});
// drag a chip before another one (mouse / trackpad)
let smDrag = null;
document.addEventListener("dragstart", e => {
  const c = e.target.closest && e.target.closest(".sm-chip[data-kind]"); if (!c) return;
  smDrag = { kind: c.dataset.kind, i: Number(c.dataset.i) }; c.classList.add("is-drag");
  try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", c.textContent); } catch (err) { /* */ }
});
document.addEventListener("dragover", e => {
  const c = e.target.closest && e.target.closest(".sm-chip[data-kind]"); if (!c || !smDrag || c.dataset.kind !== smDrag.kind) return;
  e.preventDefault();
  document.querySelectorAll(".sm-chip.is-over").forEach(x => x !== c && x.classList.remove("is-over")); c.classList.add("is-over");
});
document.addEventListener("drop", e => {
  const c = e.target.closest && e.target.closest(".sm-chip[data-kind]"); if (!c || !smDrag || c.dataset.kind !== smDrag.kind) return;
  e.preventDefault();
  const kind = smDrag.kind, from = smDrag.i, to = Number(c.dataset.i), list = SM.f[kind];
  if (from !== to) { const [x] = list.splice(from, 1); list.splice(from < to ? to - 1 : to, 0, x); SM.sel[kind] = -1; }
  smDrag = null; smRenderChips(kind); smRefreshChanges();
});
document.addEventListener("dragend", () => { smDrag = null; document.querySelectorAll(".sm-chip.is-drag, .sm-chip.is-over").forEach(x => x.classList.remove("is-drag", "is-over")); });

/* ── LOGO: chosen here, uploaded only when Save is pressed ── */
function smRenderLogo() {
  const box = document.getElementById("smLogoBox"), s = SM.open; if (!box || !s) return;
  const cur = smStr(s.logo).trim();
  const url = SM.logo.mode === "new" ? SM.logo.url : SM.logo.mode === "remove" ? "" : cur;
  box.classList.toggle("is-new", SM.logo.mode === "new");
  box.innerHTML = url && (smLogoOk(url) || /^blob:|^data:/.test(url)) ? `<img src="${escHtml(url)}" alt="School logo">`
    : (url ? "Logo link not shown" : (SM.logo.mode === "remove" ? "Removed" : "No logo"));
  document.getElementById("smLogoPickTxt").textContent = url ? "Change logo" : "Upload logo";
  document.getElementById("smLogoRemove").hidden = !url;
  document.getElementById("smLogoUndo").hidden = SM.logo.mode === "keep";
  const note = document.getElementById("smLogoNote");
  note.textContent = SM.logo.mode === "new" ? (SM.logo.note || "New logo: it is uploaded when you save.")
    : SM.logo.mode === "remove" ? "The logo is removed when you save."
    : (cur && !smLogoOk(cur) ? "The saved logo link isn't a web picture. Upload the logo again." : "PNG, JPG or WEBP, up to 5 MB. It is uploaded when you save.");
  note.style.color = SM.logo.err ? "var(--md-danger)" : "";
  smHead();
}
async function smPickLogo(input) {
  const file = input.files && input.files[0]; input.value = "";
  if (!file) return;
  SM.logo.err = false;
  const okType = /^image\/(png|jpeg|webp)$/i.test(file.type) || /\.(png|jpe?g|webp)$/i.test(file.name || "");
  const fail = msg => { const n = document.getElementById("smLogoNote"); n.textContent = msg; n.style.color = "var(--md-danger)"; };
  if (!okType) return fail("Please choose a PNG, JPG or WEBP picture.");
  if (file.size > 5 * 1024 * 1024) return fail(`This picture is ${(file.size / 1048576).toFixed(1)} MB. Please choose one up to 5 MB.`);
  let out = { blob: file, w: 0, h: 0 };
  try { out = await smShrinkLogo(file); } catch (e) {
    if (e && e.notPicture) return fail("This file can't be read as a picture. Please choose another one.");
    out = { blob: file, w: 0, h: 0 };    // no canvas here: the file goes up as it is
  }
  smRevoke(SM.logo.url);
  let url = "";
  try { url = URL.createObjectURL(out.blob); } catch (e) { url = ""; }
  SM.logo = { mode: "new", blob: out.blob, url, note: out.w && Math.max(out.w, out.h) < 120 ? `This logo is small (${out.w} × ${out.h} px): it may look blurry on cards. It is uploaded when you save.` : "" };
  smRenderLogo(); smRefreshChanges();
}
const smRevoke = u => { try { if (u && String(u).startsWith("blob:")) URL.revokeObjectURL(u); } catch (e) { /* */ } };
// largest side 800 px, PNG (keeps see-through parts). No canvas (very old browser): the file goes up as it is.
function smShrinkLogo(file) {
  return new Promise((resolve, reject) => {
    let url; try { url = URL.createObjectURL(file); } catch (e) { reject(e); return; }
    const img = new Image();
    const stop = setTimeout(() => { img.onload = img.onerror = null; smRevoke(url); reject(new Error("too slow")); }, 8000);
    img.onload = () => {
      clearTimeout(stop);
      try {
        const w0 = img.naturalWidth, h0 = img.naturalHeight;
        if (!w0 || !h0) { smRevoke(url); reject({ notPicture: true }); return; }
        const k = Math.min(1, 800 / Math.max(w0, h0)), w = Math.round(w0 * k), h = Math.round(h0 * k);
        const c = document.createElement("canvas"); c.width = w; c.height = h;
        const ctx = c.getContext("2d"); if (!ctx) { smRevoke(url); resolve({ blob: file, w: w0, h: h0 }); return; }
        ctx.drawImage(img, 0, 0, w, h);
        c.toBlob(b => { smRevoke(url); resolve({ blob: b || file, w: w0, h: h0 }); }, "image/png");
      } catch (e) { smRevoke(url); resolve({ blob: file, w: img.naturalWidth || 0, h: img.naturalHeight || 0 }); }
    };
    img.onerror = () => { clearTimeout(stop); smRevoke(url); reject({ notPicture: true }); };
    img.src = url;
  });
}
function smRemoveLogo() { smRevoke(SM.logo.url); SM.logo = { mode: "remove", blob: null, url: "" }; smRenderLogo(); smRefreshChanges(); }
function smUndoLogo() { smRevoke(SM.logo.url); SM.logo = { mode: "keep", blob: null, url: "" }; smRenderLogo(); smRefreshChanges(); }
async function smUploadLogo(code) {
  const fd = new FormData();
  fd.append("file", SM.logo.blob, "logo.png");
  fd.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  fd.append("public_id", `madhur_digitals/brand/${String(code).replace(/[^A-Za-z0-9_-]+/g, "_")}_logo_${Date.now().toString(36)}`);
  let d;
  try {
    const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, { method: "POST", body: fd });
    d = await res.json();
  } catch (e) { throw new Error("no answer from the picture server. Check the internet connection"); }
  if (!d || !d.secure_url) throw new Error((d && d.error && d.error.message) || "the picture server didn't accept it");
  return d.secure_url;
}

/* colour: the picker and the #RRGGBB box stay the same */
function smColourText() { document.getElementById("smColourHex").value = document.getElementById("edit_color").value.toUpperCase(); document.getElementById("smColourErr").textContent = ""; }
function smColourFromText() {
  let v = document.getElementById("smColourHex").value.trim(); if (v && v[0] !== "#") v = "#" + v;
  const ok = /^#[0-9a-f]{6}$/i.test(v);
  document.getElementById("smColourErr").textContent = ok || v.length < 7 ? "" : "Write it like #1D4ED8.";
  if (ok) document.getElementById("edit_color").value = v.toLowerCase();
  smRefreshChanges();
}

/* ── WHAT CHANGED ── */
function smValues() {
  const g = id => document.getElementById(id).value;
  const v = {
    name: g("edit_school_name"), address: g("edit_address"), contact: g("edit_contact"),
    logo: SM.logo.mode === "keep" ? "keep" : SM.logo.mode + ":" + SM.logo.url,
    colour: g("edit_color").toLowerCase(), sides: g("edit_card_sides"),
    fields: smSplit(g("edit_fields")).join(","),
    staffOn: document.getElementById("edit_staff_enabled").checked,
    staffFields: smSplit(g("edit_staff_fields")).filter(l => !SM_STAFF_FIXED.some(x => smNormKey(x) === smNormKey(l))).join(","),
    perms: smPermList(getEditPermissions()).join(","),
    vendor: document.getElementById("edit_vendor").value,
    session: [g("edit_session_start_month"), g("edit_first_session"), g("edit_last_class")].join("|"),
    designs: (typeof editDesigns !== "undefined" && editDesigns.changes) ? editDesigns.changes().length : 0
  };
  return v;
}
const SM_CHANGE_NAMES = [
  ["name", "School name", "details"], ["address", "Address", "details"], ["contact", "Contact", "details"], ["logo", "Logo", "details"],
  ["colour", "Card colour", "details"], ["vendor", "Vendor", "details"], ["fields", "Student fields", "fields"], ["staffOn", "Staff cards", "fields"],
  ["staffFields", "Staff fields", "fields"], ["sides", "Card sides", "cards"], ["designs", "Card designs", "cards"],
  ["perms", "Login permissions", "login"], ["session", "Session settings", "session"]];
function smChanges() {
  if (!SM.snap || !SM.open) return [];
  const now = smValues(), out = [];
  SM_CHANGE_NAMES.forEach(([k, label, tab]) => {
    if (k === "designs" ? now.designs > 0 : (k === "staffFields" ? (now.staffOn && now.staffFields !== SM.snap.staffFields) : now[k] !== SM.snap[k])) out.push({ k, label, tab });
  });
  return out;
}
function smRefreshChanges() {
  const list = smChanges(), box = document.getElementById("smChanges"); if (!box) return;
  box.innerHTML = list.length ? `<b>${list.length} ${list.length === 1 ? "change" : "changes"}</b>: ${list.map(x => escHtml(x.label)).join(", ")}` : "No changes";
  const tabs = new Set(list.map(x => x.tab));
  document.querySelectorAll(".sm-tab").forEach(t => t.classList.toggle("has-change", tabs.has(t.dataset.tab)));
  const save = document.getElementById("smSaveBtn"); if (save && !SM.saving) { save.textContent = "Save changes"; save.disabled = !list.length; }
  if (SM.open) smHead(true);
}
document.getElementById("editPopup").addEventListener("input", e => {
  if (e.target.closest("#editPermGrid")) SM.permsTouched = true;
  if (e.target.id === "edit_school_name") { document.getElementById("smNameField").classList.remove("is-error"); document.getElementById("smNameErr").textContent = ""; }
  smRefreshChanges();
});
document.getElementById("editPopup").addEventListener("change", e => {
  if (e.target.closest("#editPermGrid")) { SM.permsTouched = true; smPermNote(); }
  smRefreshChanges();
});

/* ── TABS ── */
function smShowTab(name) {
  SM.tab = name;
  document.querySelectorAll(".sm-tab").forEach(t => { const on = t.dataset.tab === name; t.setAttribute("aria-selected", on ? "true" : "false"); t.tabIndex = on ? 0 : -1; });
  document.querySelectorAll(".sm-sec").forEach(s => { s.hidden = s.id !== "smSec-" + name; });
  document.getElementById("smPanelBody").scrollTop = 0;
}
document.querySelectorAll(".sm-tab").forEach(t => {
  t.addEventListener("click", () => smShowTab(t.dataset.tab));
  t.addEventListener("keydown", e => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const tabs = [...document.querySelectorAll(".sm-tab")], i = tabs.indexOf(t);
    const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
    e.preventDefault(); smShowTab(next.dataset.tab); next.focus();
  });
});

/* ── SAVE ── */
function smShowErr(msg, tab) {
  const el = document.getElementById("smSaveErr"); if (!el) return;
  el.textContent = msg || ""; el.hidden = !msg;
  document.querySelectorAll(".sm-tab").forEach(t => t.classList.toggle("has-error", !!msg && t.dataset.tab === tab));
  if (msg && tab) smShowTab(tab);
}
function smBusy(text) {
  SM.saving = !!text;
  const b = document.getElementById("smSaveBtn");
  if (b) { b.disabled = !!text || (!text && !smChanges().length); b.classList.toggle("is-loading", !!text); b.textContent = text || "Save changes"; }
}

async function updateSchoolData() {
  if (SM.saving) return;
  smShowErr("");
  const s0 = schoolsData.find(x => String(x.school_id) === String(document.getElementById("edit_school_id").value));
  if (!SM.snap || SM.open !== s0) { SM.open = s0 || SM.open; SM.snap = SM.snap || smValues(); }
  const now = smValues(), was = SM.snap || {};

  const permissions = getEditPermissions();
  if (!permissions && now.perms !== was.perms) { smShowErr("Select at least one permission for the school login.", "login"); return; }
  if (!document.getElementById("edit_school_name").value.trim()) {
    document.getElementById("smNameField").classList.add("is-error");
    document.getElementById("smNameErr").textContent = "Please type the school's name.";
    smShowErr("The school's name is empty.", "details"); return;
  }
  if (!/^#[0-9a-f]{6}$/i.test(document.getElementById("edit_color").value)) { smShowErr("The card colour must look like #1D4ED8.", "details"); return; }

  const data = {
    school_id:   document.getElementById("edit_school_id").value,
    school:      document.getElementById("edit_school").value
  };
  // P2f.1: only what changed is sent (old pages sent everything; two people editing different things no longer undo each other)
  if (now.name !== was.name)       data.school_name = document.getElementById("edit_school_name").value.trim();
  if (now.address !== was.address) data.address = document.getElementById("edit_address").value.trim();
  if (now.contact !== was.contact) data.contact = document.getElementById("edit_contact").value.trim();
  if (now.fields !== was.fields)   data.fields = now.fields;
  if (now.colour !== was.colour)   data.card_color = document.getElementById("edit_color").value;
  if (now.sides !== was.sides)     data.card_sides = document.getElementById("edit_card_sides").value;   // L1: 1 = front only, 2 = front + back
  if (now.staffOn !== was.staffOn) data.staff_enabled = now.staffOn ? "yes" : "no";
  // switching staff cards on always sends the staff fields (the staff sheet is made with them)
  if (now.staffOn && (now.staffFields !== was.staffFields || now.staffOn !== was.staffOn)) data.staff_fields = now.staffFields;
  if (now.perms !== was.perms) {
    data.permissions = permissions;   // 🔥
    if (SM.permFromLogin && SM.permBase !== null) data.perms_base = smPermList(SM.permBase).join(",");   // refused if someone changed them since
  }
  // SE1: session settings - sent by admins only (the server refuses them from anyone else)
  if (sessionStorage.getItem("role") === "admin") {
    data.session_start_month = document.getElementById("edit_session_start_month").value;
    data.first_session       = document.getElementById("edit_first_session").value;
    data.last_class          = document.getElementById("edit_last_class").value;
  }

  // Owner: only sent when it changes. Unchanged = the school keeps its vendor.
  const vendorSel = document.getElementById("edit_vendor");
  const s         = schoolsData.find(x => String(x.school_id) === String(data.school_id));
  const oldVid    = s ? schoolVendorId(s) : "";
  if (!vendorSel.disabled && vendorSel.value && vendorSel.value !== oldVid) {
    const from = findVendorById(oldVid), to = findVendorById(vendorSel.value);
    const ok = confirm(`Move "${data.school}" from ${from ? from.name : "vendor " + oldVid} to ${to ? to.name : "vendor " + vendorSel.value}?\n\nThis changes who owns the school. It is recorded in the vendor history.`);
    if (!ok) return;
    data.vendor_id = vendorSel.value;
  }

  try {
    // the new logo goes up first; if that fails nothing is saved
    if (SM.logo.mode === "new" && SM.logo.blob) {
      smBusy("Uploading the logo…");
      try { data.logo = await smUploadLogo(data.school); }
      catch (err) { SM.logo.err = true; smShowErr(`The logo was not uploaded: ${err.message}. Nothing was saved. Press Save changes to try again.`, "details"); return; }
    } else if (SM.logo.mode === "remove") data.logo = "";

    smBusy("Saving…");
    // T1c.2: moving to another vendor: card design changes chosen here are saved first (they are the old vendor's designs)
    let problems = [];
    if (data.vendor_id) problems = await editDesigns.apply(data.school);

    let res;
    try { res = await updateSchool(data); } catch (err) { res = { error: "No answer from the server. Check the internet connection, then press Save changes again." }; }
    // T1c.2: the school prints with a design of its old vendor: copy it to the school (its own design), or move without it
    if (res && res.error_code === "designs_to_copy") {
      const to = findVendorById(data.vendor_id), choice = await askMoveDesigns(data.school_name || data.school, res.designs || [], to ? to.name : "vendor " + data.vendor_id);
      if (!choice) { if (problems.length) smShowErr(problems.join(" "), "cards"); editDesigns.load(data.school); return; }
      res = await updateSchool(Object.assign({}, data, choice === "copy" ? { copy_designs: "1" } : { clear_designs: "1" }));
    }

    if (res && res.error) {
      const tab = res.error_code === "bad_field" ? "fields" : res.error_code === "perms_changed" ? "login" : res.error_code === "bad_logo" || res.error_code === "bad_colour" ? "details" : "";
      smShowErr(res.error, tab);
      if (res.error_code === "perms_changed") { smFillPerms(res.permissions_now); SM.permBase = res.permissions_now; SM.permsTouched = false; if (SM.snap) SM.snap.perms = smPermList(getEditPermissions()).join(","); smRefreshChanges(); }
      return;
    }
    // T1c.1: then the card designs (only the ones that changed)
    if (!data.vendor_id) problems = await editDesigns.apply(data.school);
    const name = data.school_name || (s && s.school_name) || data.school;
    if (problems.length) smToast("School saved, but: " + problems.join(" "), "danger");
    else smToast(`${name}: saved`, "success");
    SM.snap = null;                        // saved: closing asks nothing
    smClosePanel();
    sessionStorage.removeItem("schoolsCache"); // clear cache
    loadSchools();
  } finally {
    smBusy("");
  }
}

/* UPDATE SCHOOL via api */
async function updateSchool(data) {
  const params = new URLSearchParams({ action: "updateSchool", ...data });
  const res = await fetch(`${API_URL}?${params.toString()}`);
  return res.json();
}

/* ── CLOSE (asks first when something changed) ── */
function closePopup() {
  if (SM.saving) return;
  if (smChanges().length) { smDiscardBar(true); return; }
  smClosePanel();
}
function smDiscardBar(on) {
  const bar = document.getElementById("smDiscard"), btns = document.getElementById("smFootBtns"); if (!bar) return;
  bar.hidden = !on; btns.hidden = !!on;
  if (on) { const k = bar.querySelector("button"); if (k) k.focus(); }
}
function smKeepEditing() { smDiscardBar(false); const b = document.getElementById("smSaveBtn"); if (b) b.focus(); }
function smDiscardChanges() { SM.snap = null; smClosePanel(); }
function smClosePanel() {
  smDiscardBar(false);
  smRevoke(SM.logo.url);
  SM.open = null; SM.snap = null; SM.setupSeq++;
  document.getElementById("overlay").style.display  = "none";
  document.getElementById("overlay").hidden = true;
  const p = document.getElementById("editPopup"); p.style.display = "none"; p.hidden = true;
  document.querySelectorAll("#schoolTable tr.is-open").forEach(r => r.classList.remove("is-open"));
  const back = SM.opener; SM.opener = null;
  if (back && document.contains(back)) { try { back.focus(); } catch (e) { /* */ } }
}
document.getElementById("overlay").addEventListener("click", () => closePopup());
document.addEventListener("keydown", e => {
  if (e.key === "Escape") {
    if (!document.getElementById("smDelDlg").hidden) { smDelClose(); return; }
    if (!document.getElementById("smAskDlg").hidden) return;      // it closes itself
    if (document.querySelector(".mv-ov, .dp-ov")) return;      // their own dialogs close themselves
    if (!document.getElementById("editPopup").hidden) { e.preventDefault(); if (!document.getElementById("smDiscard").hidden) smKeepEditing(); else closePopup(); }
  }
  if (e.key === "Tab") {                                        // keep the focus inside the open panel / dialog
    const box = !document.getElementById("smAskDlg").hidden ? document.getElementById("smAskDlg") : !document.getElementById("smDelDlg").hidden ? document.getElementById("smDelDlg") : (!document.getElementById("editPopup").hidden && !document.querySelector(".mv-ov, .dp-ov") ? document.getElementById("editPopup") : null);
    if (!box) return;
    const f = [...box.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent !== null);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }
});
window.addEventListener("beforeunload", e => {
  if (SM.saving || (SM.open && smChanges().length)) { e.preventDefault(); e.returnValue = ""; }
});

/* ── DELETE: type the school code (deleted schools can't be brought back yet) ── */
let smDelId = "";
function deleteSchoolData(id) {
  const s = schoolsData.find(x => String(x.school_id) === String(id)); if (!s) return;
  smDelId = String(id);
  document.getElementById("smDelTitle").textContent = `Delete ${smStr(s.school_name) || s.school}?`;
  document.getElementById("smDelText").innerHTML =
    `<p>The school (${escHtml(s.school)}) moves to <b>Deleted schools</b> for ${SM_KEEP_DAYS} days:</p>
     <ul><li>it is hidden everywhere, and nothing can be added, printed or changed in it</li><li>its school login is switched off at once</li>
     <li>it can be <b>restored</b> with everything in it until ${escHtml(smFmtDay(new Date(Date.now() + SM_KEEP_DAYS * 86400000)))}</li></ul>
     <p>After that it is deleted for good: records, staff, past sessions, its login, its own card designs and its photos.</p>`;
  document.getElementById("smDelCodeShow").textContent = smStr(s.school);
  const inp = document.getElementById("smDelCode"); inp.value = "";
  const err = document.getElementById("smDelErr"); err.hidden = true; err.textContent = "";
  document.getElementById("smDelGo").disabled = true;
  document.getElementById("smDelGo").textContent = "Delete school";
  document.getElementById("smDelDlg").hidden = false;
  inp.focus();
}
function smDelCheck() {
  const s = schoolsData.find(x => String(x.school_id) === smDelId);
  document.getElementById("smDelGo").disabled = !s || document.getElementById("smDelCode").value.trim().toLowerCase() !== smStr(s.school).trim().toLowerCase();
}
function smDelClose() {
  document.getElementById("smDelDlg").hidden = true; smDelId = "";
  const back = SM.delOpener; SM.delOpener = null; if (back && document.contains(back)) { try { back.focus(); } catch (e) { /* */ } }
}
async function smDelGo() {
  const s = schoolsData.find(x => String(x.school_id) === smDelId); if (!s) return;
  const go = document.getElementById("smDelGo"), err = document.getElementById("smDelErr");
  go.disabled = true; go.textContent = "Deleting…"; err.hidden = true;   // (moves it to Deleted schools)
  let result;
  try {
    const params = new URLSearchParams({ action: "deleteSchool", school_id: s.school_id, confirm_code: document.getElementById("smDelCode").value.trim() });
    const res = await fetch(`${API_URL}?${params.toString()}`);
    result = await res.json();
  } catch (e) { result = { error: "No answer from the server. Check the internet connection and try again." }; }
  if (!result || result.error) {
    err.textContent = (result && result.error) || "Not deleted."; err.hidden = false;
    go.textContent = "Delete school"; smDelCheck(); return;
  }
  smDelClose();
  smToast(`${smStr(s.school_name) || s.school} moved to Deleted schools. It can be restored until ${smFmtDay(result.purge_after ? new Date(result.purge_after) : null)}.`, "success");
  sessionStorage.removeItem("schoolsCache");
  loadSchools();
  smLoadDeleted();
}
document.getElementById("smDelDlg").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "smDelCode" && !document.getElementById("smDelGo").disabled) smDelGo(); });

/* ══════════════════════ P2f.2: DELETED SCHOOLS ══════════════════════ */
const SM_KEEP_DAYS = 60;
const SM_DEL = { list: [], loaded: false, failed: false, autoOn: true, admin: false, view: "schools" };
function smMayDelete() {
  const p = getPermissions();
  if (getRole() === "vendor") return p.includes("delete_own_schools");
  return smIsAdmin() || p.includes("schools");
}
function smFmtDay(d) { if (!d || isNaN(d.getTime())) return "-"; return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`; }

function smShowView(name) {
  if (name === "deleted" && !smMayDelete()) name = "schools";
  SM_DEL.view = name; smCloseMenu(true);
  document.getElementById("smViewSchools").setAttribute("aria-selected", name === "schools" ? "true" : "false");
  document.getElementById("smViewDeleted").setAttribute("aria-selected", name === "deleted" ? "true" : "false");
  document.getElementById("smSchoolsView").hidden = name !== "schools";
  document.getElementById("smDeletedView").hidden = name !== "deleted";
  if (name === "deleted") document.getElementById("smViews").hidden = false;
  try { history.replaceState(null, "", name === "deleted" ? "#deleted" : location.pathname + location.search); } catch (e) { /* */ }
  if (name === "deleted") smLoadDeleted();
}

async function smLoadDeleted() {
  if (!smMayDelete()) return;
  let r;
  try { r = await apiGet({ action: "listDeletedSchoolsV2" }); } catch (e) { r = null; }
  if (!r || r.error || r.auth_error) { SM_DEL.failed = true; SM_DEL.err = (r && (r.error || r.message)) || ""; }
  else { SM_DEL.failed = false; SM_DEL.list = r.schools || []; SM_DEL.autoOn = !!r.auto_purge_on; SM_DEL.admin = !!r.is_admin; SM_DEL.keep = r.keep_days || SM_KEEP_DAYS; }
  SM_DEL.loaded = true;
  smRenderDeleted();
}

function smRenderDeleted() {
  document.getElementById("smDelCount").textContent = SM_DEL.loaded && !SM_DEL.failed && SM_DEL.list.length ? String(SM_DEL.list.length) : "";
  // P2f.2.1: the Deleted schools tab only while there is a deleted school (when it can't be loaded, the tab stays if open)
  const any = SM_DEL.loaded && !SM_DEL.failed && SM_DEL.list.length > 0;
  document.getElementById("smViews").hidden = !(any || (SM_DEL.failed && SM_DEL.view === "deleted"));
  if (!any && !SM_DEL.failed) document.getElementById("smDeletedTable").innerHTML = "";
  if (!any && !SM_DEL.failed && SM_DEL.view === "deleted") { smShowView("schools"); return; }
  const note = document.getElementById("smDelNote"), tb = document.getElementById("smDeletedTable"), empty = document.getElementById("smDelEmpty");
  const keep = SM_DEL.keep || SM_KEEP_DAYS;
  if (SM_DEL.admin && !SM_DEL.autoOn) {
    note.className = "sm-delnote is-warn";
    note.innerHTML = `Automatic deletion is <b>off</b>: schools stay here after ${keep} days until someone deletes them for good. To switch it on, open Apps Script and run <code>setupDailyJobs</code> once.`;
  } else {
    note.className = "sm-delnote";
    note.textContent = `Schools stay here for ${keep} days and can be restored with everything in them. After that they are deleted for good.`;
  }
  if (SM_DEL.failed) {
    tb.innerHTML = ""; empty.hidden = false;
    empty.innerHTML = `<b>Deleted schools could not be loaded.</b>${escHtml(SM_DEL.err || "Check the internet connection.")}<br><button type="button" class="md-btn md-btn--secondary" onclick="smLoadDeleted()">Try again</button>`;
    return;
  }
  if (!SM_DEL.list.length) { tb.innerHTML = ""; empty.hidden = false; empty.innerHTML = "<b>No deleted schools.</b>A deleted school waits here before it is gone for good."; return; }
  empty.hidden = true;
  const vendorMode = document.body.classList.contains("vendor-mode");
  tb.innerHTML = SM_DEL.list.map(x => {
    const id = escHtml(x.school_id), until = x.purge_after ? new Date(x.purge_after) : null, del = x.deleted_at ? new Date(x.deleted_at) : null;
    const left = x.days_left, soon = left !== null && left <= 7;
    const leftTxt = left === null ? "" : left === 0 ? (SM_DEL.autoOn ? "tonight" : "due now") : `in ${left} day${left === 1 ? "" : "s"}`;
    const who = escHtml(x.deleted_by) + (/vendor/i.test(x.deleted_by_role) ? " (vendor)" : "");
    return `<tr data-did="${id}">
      <td class="sm-school-col"><div class="sm-school"><span class="sm-school__logo" aria-hidden="true">${escHtml(smInitials(x.school_name))}</span>
        <span><span class="sm-school__name">${escHtml(x.school_name) || "-"}</span><span class="sm-school__addr">Code ${escHtml(x.school)} · ID ${id}</span></span></div></td>
      <td class="admin-only sm-vendor-col">${vendorMode ? "" : vendorChip(x.vendor_id)}</td>
      <td class="sm-when">${escHtml(smFmtDay(del))}<small>by ${who}</small></td>
      <td class="sm-when${soon ? " is-soon" : ""}"><b>${escHtml(smFmtDay(until))}</b><small>${escHtml(leftTxt)}</small></td>
      <td class="sm-recs">${Number(x.students || 0).toLocaleString("en-IN")} students · ${Number(x.staff || 0).toLocaleString("en-IN")} staff</td>
      <td class="sm-actcell"><div class="sm-acts">
        <button type="button" class="md-btn md-btn--secondary md-btn--sm" data-restore="${id}"${x.may_restore ? "" : ` aria-disabled="true" title="${escHtml(x.restore_block)}"`}>↩ Restore</button>
        <button type="button" class="sm-more" data-more="d${id}" aria-haspopup="menu" aria-expanded="false" aria-controls="smMenu-d${id}" aria-label="More for ${escHtml(x.school_name || x.school)}" title="More">⋮</button>
        <div class="sm-menu" id="smMenu-d${id}" role="menu" hidden>
          ${SM_DEL.admin ? `<button type="button" role="menuitem" data-copy="${id}">⬇ Download a copy</button><hr>` : ""}
          <button type="button" role="menuitem" class="sm-del-btn${x.may_purge ? "" : " is-locked"}" data-purge="${id}">🗑 Delete for good now</button>
        </div>
      </div></td>
    </tr>`;
  }).join("");
}
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest("#smDeletedTable button, .sm-menu button"); if (!b) return;
  const x = id => SM_DEL.list.find(r => String(r.school_id) === String(id));
  if (b.dataset.restore !== undefined) { smCloseMenu(true); smRestore(x(b.dataset.restore), b); }
  else if (b.dataset.purge !== undefined) { smCloseMenu(true); smPurge(x(b.dataset.purge), b); }
  else if (b.dataset.copy !== undefined) { smCloseMenu(true); smCopy(x(b.dataset.copy), b); }
});

/* one dialog for every question here: resolves true (go) / false (cancel) */
function smAsk(o) {
  return new Promise(resolve => {
    const dlg = document.getElementById("smAskDlg"), go = document.getElementById("smAskGo"), cancel = document.getElementById("smAskCancel");
    const codeBox = document.getElementById("smAskCodeBox"), code = document.getElementById("smAskCode"), err = document.getElementById("smAskErr"), prog = document.getElementById("smAskProgress");
    document.getElementById("smAskTitle").textContent = o.title;
    document.getElementById("smAskBody").innerHTML = o.html || "";
    err.hidden = true; err.textContent = ""; prog.hidden = true; prog.innerHTML = "";
    codeBox.hidden = !o.code; code.value = "";
    if (o.code) document.getElementById("smAskCodeShow").textContent = o.code;
    go.textContent = o.go || "OK"; go.className = "md-btn " + (o.danger ? "md-btn--danger" : "md-btn--primary"); go.hidden = !!o.infoOnly;
    cancel.textContent = o.infoOnly ? "Close" : "Cancel";
    const check = () => { go.disabled = !!o.code && code.value.trim().toLowerCase() !== String(o.code).trim().toLowerCase(); };
    check();
    const done = v => { dlg.hidden = true; go.onclick = cancel.onclick = code.oninput = dlg.onkeydown = null; if (o.back && document.contains(o.back)) { try { o.back.focus(); } catch (e) { /* */ } } resolve(v); };
    code.oninput = check;
    cancel.onclick = () => { if (!dlg.dataset.busy) done(false); };
    go.onclick = async () => {
      if (go.disabled || dlg.dataset.busy) return;
      if (!o.run) return done(true);
      dlg.dataset.busy = "1"; go.disabled = true; cancel.disabled = true; err.hidden = true;
      const label = go.textContent; go.textContent = o.busy || "Working…";
      let res;
      try { res = await o.run({ code: code.value.trim(), progress: (html) => { prog.hidden = false; prog.innerHTML = html; }, box: dlg }); }
      catch (ex) { res = { error: ex && ex.message ? ex.message : "Something went wrong. Please try again." }; }
      delete dlg.dataset.busy; cancel.disabled = false; go.textContent = label; check();
      if (res && res.error) { err.textContent = res.error; err.hidden = false; return; }
      done(res || true);
    };
    dlg.onkeydown = e => { if (e.key === "Escape" && !dlg.dataset.busy) { e.preventDefault(); e.stopPropagation(); done(false); } if (e.key === "Enter" && e.target === code && !go.disabled) go.click(); };
    dlg.hidden = false;
    (o.code ? code : (o.infoOnly ? cancel : go)).focus();
  });
}

async function smRestore(x, back) {
  if (!x) return;
  if (!x.may_restore) { smAsk({ title: "Can't restore", html: `<p>${escHtml(x.restore_block)}</p>`, infoOnly: true, back }); return; }
  const logins = smStr(x.logins_before).split(",").filter(Boolean);
  const ok = await smAsk({ title: `Restore ${smStr(x.school_name) || x.school}?`, go: "↩ Restore", busy: "Restoring…", back,
    html: `<p>The school comes back with all its records, staff, past sessions and card designs, as they were.</p>
      <p>${logins.length ? `The school login <b>${logins.map(escHtml).join(", ")}</b> is switched on again.` : "Its login was already off when it was deleted, so it stays off."}</p>`,
    run: async () => { const r = await apiGet({ action: "restoreSchoolV2", school_id: x.school_id }); return r && !r.error ? r : { error: (r && (r.error || r.message)) || "Not restored." }; } });
  if (!ok) return;
  smToast(`${smStr(x.school_name) || x.school} restored${ok.logins_on && ok.logins_on.length ? "; login switched on: " + ok.logins_on.join(", ") : ""}.`, "success");
  sessionStorage.removeItem("schoolsCache");
  loadSchools(); smLoadDeleted();
}

async function smPurge(x, back) {
  if (!x) return;
  if (!x.may_purge) { smAsk({ title: "Delete for good", html: `<p>You don't have permission to delete a school for good. Please contact your admin.</p><p>Until then it stays in Deleted schools, and is deleted for good on ${escHtml(smFmtDay(x.purge_after ? new Date(x.purge_after) : null))}.</p>`, infoOnly: true, back }); return; }
  SM_DEL.purgeFor = x.school_id;
  const ok = await smAsk({ title: `Delete ${smStr(x.school_name) || x.school} for good?`, go: "Delete for good", danger: true, busy: "Deleting…", code: x.school, back,
    html: `<p><b>This can't be undone.</b> Deleted for good now:</p>
      <ul><li>${Number(x.students || 0).toLocaleString("en-IN")} student and ${Number(x.staff || 0).toLocaleString("en-IN")} staff records, and past sessions</li><li>the school login and the school's own card designs</li><li>its photos on Cloudinary</li></ul>
      <p>Kept: the audit, print and photo logs. ${SM_DEL.admin ? `<button type="button" class="md-btn md-btn--ghost md-btn--sm" id="smPurgeCopy">⬇ Download a copy first</button>` : ""}</p>`,
    run: async ({ code }) => { const r = await apiGet({ action: "purgeSchoolV2", school_id: x.school_id, confirm_code: code }); return r && !r.error ? r : { error: (r && (r.error || r.message)) || "Not deleted." }; } });
  if (!ok) return;
  smToast(`${smStr(x.school_name) || x.school} deleted for good.${typeof ok.photos === "string" && /skipped/.test(ok.photos) ? " Its photos were NOT deleted (no Cloudinary key)." : ""}`, "success");
  smLoadDeleted();
}
document.addEventListener("click", e => {   // "Download a copy first" inside the Delete for good question
  if (!(e.target.closest && e.target.closest("#smPurgeCopy"))) return;
  const id = SM_DEL.purgeFor;
  document.getElementById("smAskCancel").click();
  setTimeout(() => smCopy(SM_DEL.list.find(r => String(r.school_id) === String(id)), null, true), 0);
});

/* Download a copy (admins): one ZIP = Excel (school, students, staff, past sessions, read me) + card designs + photos if asked */
function smLoadLib(test, src) {
  if (test()) return Promise.resolve();
  return new Promise((ok, no) => { const sc = document.createElement("script"); sc.src = src; sc.onload = () => test() ? ok() : no(new Error("not loaded")); sc.onerror = () => no(new Error("not loaded")); document.head.appendChild(sc); });
}
function smPhotoUrl(link) {
  const [publicId, version] = smStr(link).split("|");
  if (!publicId) return "";
  if (/^https:\/\//.test(publicId)) return publicId;
  return `https://res.cloudinary.com/${CLOUDINARY_CLOUD_NAME}/image/upload/${version ? `v${version}/` : ""}${publicId}.jpg`;
}
async function smFetchPhoto(url) {
  for (let t = 0; t < 3; t++) {
    try { const r = await fetch(url, { mode: "cors" }); if (r.ok) { const b = await r.blob(); if (b && b.size > 0) return b; } if (r.status === 404) return null; } catch (e) { /* try again */ }
    await new Promise(res => setTimeout(res, 400 * (t + 1)));
  }
  return null;
}
async function smCopy(x, back, fromPurge) {
  if (!x || !SM_DEL.admin) return;
  const total = Number(x.students || 0) + Number(x.staff || 0);
  const ok = await smAsk({ title: `Download a copy: ${smStr(x.school_name) || x.school}`, go: "⬇ Download", busy: "Preparing…", back,
    html: `<p>One ZIP file with an Excel file (school details, students, staff, past sessions) and the school's card designs. It contains children's personal data: keep it safe, hand it to the school, and delete your copy when done.</p>
      <p>This download is recorded in the audit log.</p>
      <label class="sm-opt"><input type="checkbox" id="smCopyPhotos"><span>Include photos<small>Makes the ZIP much bigger: about 50–100 KB per photo${total ? `, so up to about ${Math.max(1, Math.round(total * 0.08))} MB for ${total.toLocaleString("en-IN")} records` : ""}.</small></span></label>`,
    run: async ({ progress }) => smMakeCopy(x, document.getElementById("smCopyPhotos").checked, progress) });
  if (ok && ok.file) smToast(`Copy downloaded: ${ok.file}${ok.missing ? ` (${ok.missing} photos could not be downloaded, listed in the ZIP)` : ""}.`, ok.missing ? "danger" : "success");
}
async function smMakeCopy(x, withPhotos, progress) {
  const bar = (title, text, pct) => progress(`<b>${escHtml(title)}</b> ${escHtml(text || "")}<div class="sm-bar"><i style="width:${Math.max(2, Math.min(100, pct || 0))}%"></i></div>`);
  bar("Loading the tools…", "", 3);
  try {
    await smLoadLib(() => typeof XLSX !== "undefined", "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js");
    await smLoadLib(() => typeof JSZip === "function", "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js");
  } catch (e) { return { error: "The Excel / ZIP tools could not be loaded. Check the internet connection and try again." }; }
  bar("Getting the school's data…", "", 8);
  const d = await apiGet({ action: "getSchoolCopyV2", school_id: x.school_id, photos: withPhotos ? "1" : "0" });
  if (!d || d.error || d.auth_error) return { error: (d && (d.error || d.message)) || "The data could not be loaded." };
  const wb = XLSX.utils.book_new();
  const asText = rows => (rows || []).map(r => r.map(v => (v === null || v === undefined) ? "" : String(v)));
  const sheet = (name, rows) => { const ws = XLSX.utils.aoa_to_sheet(rows.length ? rows : [["(none)"]]); XLSX.utils.book_append_sheet(wb, ws, name); };
  sheet("Read me", [["Copy of " + (d.school.school_name || d.school.school) + " (" + d.school.school + ")"], ["Made " + d.made_at + " by " + d.made_by + (d.deleted ? " · the school is in Deleted schools" : "")],
    [""], ["School", "The school's details as saved"], ["Students", "Every student record, as in the sheet (all sessions' current data)"], ["Staff", "Every staff record"],
    ["Past sessions", "Class / section / roll / status of each student in earlier sessions"], ["card_designs.json", "The school's own card designs (Template Builder format)"],
    [""], ["Personal data of children: keep this file safe, give it to the school, and delete your copy when done."]]);
  sheet("School", Object.keys(d.school).map(k => [k, d.school[k] === null || d.school[k] === undefined ? "" : String(d.school[k])]));
  sheet("Students", asText(d.students)); sheet("Staff", asText(d.staff)); sheet("Past sessions", asText(d.past_sessions));
  const zip = new JSZip(), base = `${String(d.school.school).replace(/[^A-Za-z0-9_-]+/g, "_")}_copy_${new Date().toISOString().slice(0, 10)}`;
  zip.file(base + ".xlsx", XLSX.write(wb, { bookType: "xlsx", type: "array" }));
  zip.file("card_designs.json", JSON.stringify({ school: d.school.school, made_at: d.made_at, designs: d.designs || [], brand: d.brand || null }, null, 1));
  let missing = [];
  if (withPhotos) {
    const jobs = [];
    [["students", d.students, "Student_ID"], ["staff", d.staff, "Staff_ID"]].forEach(([folder, rows, idKey]) => {
      if (!rows || rows.length < 2) return;
      const h = rows[0].map(c => smNormKey(c)), pc = h.indexOf("photo_link"), ic = h.indexOf(smNormKey(idKey));
      if (pc === -1) return;
      rows.slice(1).forEach(r => { const link = smStr(r[pc]).trim(); if (link) jobs.push({ folder, id: smStr(r[ic] || "row").replace(/[^A-Za-z0-9_-]+/g, "_"), url: smPhotoUrl(link) }); });
    });
    let i = 0, done = 0, bytes = 0;
    const worker = async () => {
      while (i < jobs.length) {
        const j = jobs[i++], blob = await smFetchPhoto(j.url);
        if (blob) { zip.file(`photos/${j.folder}/${j.id}.jpg`, blob, { binary: true }); bytes += blob.size; } else missing.push(`${j.folder}\t${j.id}`);
        done++; bar("Downloading photos…", `${done.toLocaleString("en-IN")} of ${jobs.length.toLocaleString("en-IN")} · ${(bytes / 1048576).toFixed(1)} MB`, 10 + 80 * done / Math.max(1, jobs.length));
      }
    };
    await Promise.all(Array.from({ length: Math.min(6, Math.max(1, jobs.length)) }, worker));
    if (missing.length) zip.file("photos_missing.txt", "These photos could not be downloaded (try again later):\nfolder\tid\n" + missing.join("\n") + "\n");
  }
  bar("Making the ZIP file…", "", 92);
  const blob = await zip.generateAsync({ type: "blob", compression: "STORE" });
  const a = document.createElement("a");
  try { a.href = URL.createObjectURL(blob); } catch (e) { a.href = "#"; }
  a.download = base + ".zip"; document.body.appendChild(a); try { a.click(); } catch (e) { /* */ } a.remove();
  setTimeout(() => smRevoke(a.href), 60000);
  return { file: base + ".zip", missing: missing.length };
}

/* NAV */
function goAddSchool() {
  window.location.href = "add_school.html";
}

/* CARD DESIGNS (T1c.1) */
const editDesigns = mdDesignPicker(document.getElementById("edit_designs"), { isActive: () => !!SM.open });
document.getElementById("edit_designs").addEventListener("change", () => setTimeout(smRefreshChanges, 0));

/* T1c.2: a school moving to another vendor: its print designs that belong to the old vendor (for all its schools)
   are copied to the school as its own designs (the version it prints with), or the school moves without them */
function askMoveDesigns(schoolName, designs, toName) {
  return new Promise(resolve => {
    if (!document.getElementById("mvCss")) {
      const st = document.createElement("style"); st.id = "mvCss";
      st.textContent = `.mv-ov{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:3000;display:flex;align-items:center;justify-content:center;padding:16px}
        .mv-box{background:#fff;border-radius:12px;max-width:520px;width:100%;padding:20px;box-shadow:0 12px 40px rgba(0,0,0,.25);font:15px/1.5 inherit;color:#1f2937}
        .mv-box h3{margin:0 0 8px;font-size:18px}.mv-box ul{margin:8px 0 12px;padding-left:20px}.mv-box p{margin:6px 0}
        .mv-acts{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:14px}.mv-acts button{padding:9px 14px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;font:inherit;font-weight:600;cursor:pointer}
        .mv-acts .mv-go{background:#1d4ed8;border-color:#1d4ed8;color:#fff}`;
      document.head.appendChild(st);
    }
    const esc = v => String(v === undefined || v === null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const label = { student: "Student", staff: "Staff", management: "Management" };
    const ov = document.createElement("div"); ov.className = "mv-ov"; ov.id = "mvDlg";
    ov.innerHTML = `<div class="mv-box" role="dialog" aria-modal="true" aria-labelledby="mvTitle"><h3 id="mvTitle">Card designs</h3>
      <p>${esc(schoolName)} prints with ${designs.length === 1 ? "a design" : "designs"} of its current vendor (for all its schools):</p>
      <ul>${designs.map(d => `<li><b>${esc(label[d.card_type] || d.card_type)} cards:</b> "${esc(d.name)}", version ${esc(d.version)}</li>`).join("")}</ul>
      <p><b>Copy and move</b>: ${designs.length === 1 ? "it is" : "they are"} copied to ${esc(schoolName)} as its own design (the version it prints with), so its cards look the same. ${esc(toName)} will be able to see and edit the copy. The original stays with the current vendor.</p>
      <p><b>Move without the design</b>: no design is set for these cards; they can't be printed until one is set.</p>
      <div class="mv-acts"><button type="button" data-mv="">Cancel</button><button type="button" data-mv="clear">Move without the design</button><button type="button" class="mv-go" data-mv="copy">Copy and move</button></div></div>`;
    const done = v => { ov.remove(); document.removeEventListener("keydown", key); resolve(v); };
    const key = e => { if (e.key === "Escape") done(""); };
    ov.addEventListener("click", e => { const b = e.target.closest("[data-mv]"); if (b) done(b.dataset.mv); else if (e.target === ov) done(""); });
    document.addEventListener("keydown", key);
    document.body.appendChild(ov);
    const go = ov.querySelector(".mv-go"); if (go && go.focus) go.focus();
  });
}

/* INIT */
// Vendor login with "Edit own schools": only its own schools (the server sends only those)
if (getRole() === "vendor") document.body.classList.add("vendor-mode");

loadSchools();
// P2f.2: Deleted schools for logins that may delete; #deleted opens that view (the Dashboard links here)
if (smMayDelete()) {
  if (location.hash === "#deleted") smShowView("deleted"); else smLoadDeleted();   // the tab shows once a deleted school is there
}
