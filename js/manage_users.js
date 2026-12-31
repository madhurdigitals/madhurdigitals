/* manage_users.js — P2f.4: the Users page (was inline in manage_users.html).
   Kept: element IDs, function names (openAddPopup, openEditPopup, saveUser, handleToggle, handleArchive,
   handleUnarchive, handleDelete, handleRoleChange, renderUsers, setUserTab, ...), api.js calls, the server's rules.
   New: app look, side panel, search by school / vendor + Show filter, grouped permissions, a "can do" line,
   the list of changes before Save, the username rule as you type, questions / messages inside the page,
   your own login: password only; a non-admin sees admins locked and can't give what they don't have. */

/* ── STATE ── */
let allUsers   = [];
let allSchools = [];
let editingUsername = null; // null = add mode

const PERM_LABELS = {
  add:"➕ Add", manage:"🧾 Manage", print:"🖨 Print",
  export:"💾 Export", bulk:"📤 Bulk", form:"📄 Forms",
  schools:"🏫 Schools", restore:"♻️ Restore", users:"👥 Users",
  vendors:"🤝 Vendors", own_schools:"🏫 Own schools", own_users:"👥 Own users", delete_own_schools:"🗑 Delete own schools", templates:"🎨 Templates", staff:"👩‍🏫 Staff",
  session:"🔁 Session", photos:"📸 Photos"
};

// everything typed by people is shown as text, never run (usernames, school names, codes)
function muEsc(v) {
  return String(v === undefined || v === null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
const muEl = id => document.getElementById(id);
const muMe = () => String(sessionStorage.getItem("username") || "").trim().toLowerCase();
const muIsMe = u => !!u && String(u).trim().toLowerCase() === muMe();
// a username can come back from the sheet as a number (a school login named after a numeric code, e.g. 224145)
const muSameUser = (a, b) => a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b);
const muUserOf = name => allUsers.find(u => muSameUser(u.username, name));
const muAmAdmin = () => getRole() === "admin";
// Madhur staff with Manage Users (not an admin, not a vendor): gives only what they have (server rule 4)
const muLimitedGiver = () => getRole() === "employee";
const muMySchoolsRaw = () => String(sessionStorage.getItem("schoolRaw") || "*").trim() || "*";

/* ── QUESTIONS + MESSAGES INSIDE THE PAGE ── */
// muAsk({ title, text, ok, cancel, danger }) -> Promise<boolean>; muSay(text[, title]) -> Promise
function muDialog(o) {
  return new Promise(resolve => {
    const dlg = muEl("muDlg");
    muEl("muDlgTitle").textContent = o.title || "";
    muEl("muDlgTitle").hidden = !o.title;
    muEl("muDlgText").textContent = o.text || "";
    const foot = muEl("muDlgFoot"); foot.innerHTML = "";
    const done = v => { dlg.hidden = true; document.removeEventListener("keydown", onKey, true); if (back && back.focus) try { back.focus(); } catch (e) { /* */ } resolve(v); };
    const onKey = e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(false); } };
    const back = document.activeElement;
    if (o.cancel) {
      const c = document.createElement("button"); c.type = "button"; c.className = "md-btn md-btn--secondary"; c.id = "muDlgCancel";
      c.textContent = o.cancel; c.onclick = () => done(false); foot.appendChild(c);
    }
    const b = document.createElement("button"); b.type = "button"; b.id = "muDlgOk";
    b.className = "md-btn " + (o.danger ? "md-btn--danger" : "md-btn--primary"); b.textContent = o.ok || "OK";
    b.onclick = () => done(true); foot.appendChild(b);
    dlg.hidden = false;
    document.addEventListener("keydown", onKey, true);
    setTimeout(() => { try { (o.cancel ? foot.querySelector("#muDlgCancel") : b).focus(); } catch (e) { /* */ } }, 0);
  });
}
function muAsk(o) { return muDialog(Object.assign({ ok: "OK", cancel: "Cancel" }, o)); }
// a message: inside the panel while it is open, otherwise a small dialog
function muSay(text, title) {
  const panelOpen = muEl("userPopup").style.display === "block";
  if (panelOpen) {
    const el = muEl("muPanelErr"); el.textContent = text; el.hidden = false;
    if (el.scrollIntoView) try { el.scrollIntoView({ block: "nearest" }); } catch (e) { /* */ }
    return Promise.resolve(true);
  }
  return muDialog({ title: title || "", text, ok: "OK" });
}

// P2d.6: a short, plain note on what the 📸 Photos permission lets this person do
function photosPermNote() {
  const note = muEl("photosPermNote");
  if (!note) return;
  const box = muEl("photosPermBox");
  const has = v => { const c = document.querySelector(`#permGrid input[value="${v}"]`); return !!(c && c.checked && c.closest(".perm-item").style.display !== "none"); };
  if (!box || !box.checked || box.closest(".perm-item").style.display === "none") { note.hidden = true; return; }
  const full = ["add", "manage", "bulk", "print", "export", "form", "restore"].filter(has);
  note.hidden = false;
  note.innerHTML = full.length
    ? `<b>📸 Photos</b>: can open the Photos page and take, upload and replace photos. ${has("manage") ? "Manage Students already allows this, and more." : "With the other permissions ticked, this person also sees full student details."}`
    : `<b>📸 Photos only</b>: this person can open the <b>Photos</b> page for their schools and <b>take, upload and replace</b> photos (one by one or in bulk).
       They see names, classes and other details <b>read-only</b>: <b>phone numbers are hidden</b> (98•••••123) and <b>no address</b> is shown.
       They <b>can't</b> edit or delete records, remove a photo, print or export. Every photo they save records their name and the time.${has("staff") ? " With Staff data, the same applies to staff." : ""}`;
}
document.addEventListener("change", e => {
  if (!(e.target && e.target.closest && e.target.closest("#permGrid"))) return;
  photosPermNote(); muCanDo(); muChanged();
  const note = muEl("photosPermNote");
  if (e.target.id === "photosPermBox" && note && !note.hidden && note.scrollIntoView) note.scrollIntoView({ block: "nearest" });
});
document.addEventListener("change", e => {
  if (e.target && e.target.closest && e.target.closest("#schoolChecklist")) { muCanDo(); muChanged(); }
});

// SE3a: ticking 🔁 Session & promotion asks first - it changes the class of every student of a school
async function sessionPermWarn(cb) {
  if (!cb.checked) return;
  const yes = await muAsk({ title: "Give 🔁 Session & promotion?",
    text: "🔁 Session & promotion lets this person move whole schools to the next session — the class of every student changes. " +
          "They can only do it for schools they can see, and only once the new session has started. Give it only to someone you trust.",
    ok: "Give it" });
  if (!yes) cb.checked = false;
  muCanDo(); muChanged();
}

// The logged-in person may give / take Manage Vendors (the server checks this too).
function iCanManageVendors() {
  return getRole() === "admin" && getPermissions().includes("vendors");
}

/* ── PASSWORD RULES (same as the server, which has the final say) ── */
const COMMON_PASSWORDS = [
  "password", "password1", "passw0rd", "admin", "admin123", "administrator", "qwerty", "qwerty123",
  "abc123", "abcdef", "abcd1234", "letmein", "welcome", "welcome1", "iloveyou", "monkey", "dragon",
  "school", "school123", "student", "teacher", "india", "india123", "test", "test123", "user", "user123",
  "changeme", "secret", "login", "master", "sunshine", "princess", "football", "cricket"
];
function passwordProblem(p, username) {
  if (p.length < 6) return "Password must be at least 6 characters.";
  if (/^\d+$/.test(p)) return "Password must not be only digits.";
  if (username && p.toLowerCase() === username.toLowerCase()) return "Password must not be the same as the username.";
  if (COMMON_PASSWORDS.includes(p.toLowerCase())) return "This password is too common. Please choose another.";
  return "";
}
// P2f.3/4: = the server's USERNAME_RE (new usernames only)
const MU_USERNAME_RE = /^[a-z0-9][a-z0-9._-]{1,39}$/;
function usernameProblem(u) {
  u = String(u || "");
  if (!u) return "Type a username.";
  if (/\s/.test(u)) return "A username can't have spaces.";
  if (u.length < 2) return "A username needs at least 2 letters or numbers.";
  if (u.length > 40) return "A username can have 40 letters at most.";
  if (!MU_USERNAME_RE.test(u)) return "A username can have only letters, numbers, dots, - and _, starting with a letter or number.";
  return "";
}
function muUsernameTyped() {
  const inp = muEl("pu_username");
  const v = inp.value.trim().toLowerCase();
  const why = v ? usernameProblem(v) : "";
  const taken = !why && v && allUsers.some(u => String(u.username).toLowerCase() === v) ? "This username already exists." : "";
  muEl("muUserErr").textContent = why || taken;
  inp.closest(".md-field").classList.toggle("is-error", !!(why || taken));
  muChanged();
}

function passwordInfoText(u) {
  const parts = [];
  if (u.password_changed_at) {
    const when = new Date(u.password_changed_at);
    parts.push("Password last changed: " + (isNaN(when) ? muEsc(u.password_changed_at) : muWhen(when)) +
               (u.password_changed_by ? " by " + muEsc(u.password_changed_by) : ""));
  } else {
    parts.push("Password last changed: not recorded");
  }
  if (u.password_weak) parts.push("⚠ Weak password (" + muEsc(u.password_weak) + ") — please reset it.");
  return parts.join("<br>");
}
function muWhen(d) {
  const p = n => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/* ── VENDORS (Phase 2) ── */
let allVendorsList = [];
const VENDOR_LOGIN_UI_PERMS = ["add", "manage", "print", "export", "bulk", "form", "restore", "own_schools", "own_users", "templates", "staff", "session", "photos", "delete_own_schools"];
const SCHOOL_LOGIN_UI_PERMS = ["add", "manage", "print", "export", "bulk", "form", "restore", "staff", "photos"];

// The logged-in person is a vendor login managing its OWN people (Manage own users)
function iAmVendor() { return getRole() === "vendor"; }
const VENDOR_STAFF_UI_PERMS = ["add", "manage", "print", "export", "bulk", "form", "templates", "staff", "photos"];
const VENDOR_LOGIN_DEFAULTS = ["add", "manage", "print", "bulk", "form", "templates", "restore", "own_schools", "own_users", "staff"];
const VENDOR_STAFF_DEFAULTS = ["add", "manage", "bulk", "form"];   // Print + Export unticked for staff

function userVendor(u) { return String(u && u.vendor_id !== undefined && u.vendor_id !== "" ? u.vendor_id : "1"); }
function vendorById(id) { return allVendorsList.find(v => String(v.vendor_id) === String(id)); }
// P2f.5.2: the vendor(s) a user belongs to, shown under Role - Madhur Digitals' own people too; a school login by
// the vendor of its school(s). Admins: none. A vendor login (it can't list vendors) sees none, as before.
function muVendorNamesOf(u) {
  const role = String(u && u.role || "").toLowerCase();
  if (role === "admin" || !allVendorsList.length) return [];
  if (role === "school") {
    const ids = [];
    String(u.school || "").split(",").forEach(x => {
      const code = x.trim().replace(/\(\d+\)$/, "").toLowerCase();
      const sc = code && allSchools.find(s => String(s.school).trim().toLowerCase() === code);
      const id = sc ? (String(sc.vendor_id === undefined || sc.vendor_id === null ? "" : sc.vendor_id).trim() || "1") : "";
      if (id && !ids.includes(id)) ids.push(id);
    });
    return ids.map(id => (vendorById(id) || {}).name).filter(Boolean);
  }
  const v = vendorById(userVendor(u));
  return v ? [v.name] : [];
}
function isNormalVendor(v) {
  const kind = String(v.kind || "").toLowerCase();
  return String(v.vendor_id) !== "1" && kind !== "platform" && kind !== "holding" &&
         String(v.status || "").toLowerCase() !== "archived";
}

async function loadVendorsList() {
  if (getRole() === "vendor") { allVendorsList = []; return; }   // a vendor may not list vendors - and doesn't need to
  const res = await getVendors();
  allVendorsList = (res && !res.error && Array.isArray(res.vendors)) ? res.vendors : [];
}

// The vendor the user in the panel belongs to ("1" = Madhur Digitals)
function currentVendorId() {
  if (muEl("vendorFieldRow").style.display !== "none") {
    return muEl("pu_vendor").value || "1";
  }
  if (editingUsername) return userVendor(muUserOf(editingUsername));
  return "1";
}

function isVendorStaffNow() {
  return muEl("pu_role").value === "employee" && currentVendorId() !== "1";
}

function fillVendorSelect(role, wanted) {
  const sel  = muEl("pu_vendor");
  const keep = wanted !== undefined ? String(wanted) : sel.value;
  const list = allVendorsList.filter(isNormalVendor).sort((a, b) => Number(a.vendor_id) - Number(b.vendor_id));
  const opts = (role === "employee" ? [{ vendor_id: "1", name: "Madhur Digitals (your own staff)" }] : []).concat(list);
  sel.innerHTML = opts.map(v => `<option value="${muEsc(v.vendor_id)}">${muEsc(v.name)}</option>`).join("");
  if (opts.some(v => String(v.vendor_id) === keep)) sel.value = keep;
  else if (opts.length) sel.value = String(opts[0].vendor_id);
}

function vendorChanged() {
  const kept = getSelectedSchools(true);
  buildSchoolChecklist(kept === "*" ? "*" : kept.split(",").filter(Boolean));
  handleRoleChange(true);
}

/* ── INIT ── */
async function init() {
  await Promise.all([loadSchoolList(), loadVendorsList()]);
  const vOpt = muEl("roleVendorOpt");
  vOpt.disabled = !iCanManageVendors();     // only an admin with Manage Vendors makes vendor logins
  muEl("roleAdminOpt").disabled = !muAmAdmin();   // P2f.4: only an admin makes admins
  if (iAmVendor()) {
    // A vendor adds staff only; school logins come with schools, vendor logins are made by Madhur Digitals
    [...muEl("pu_role").options].forEach(o => { o.disabled = o.value !== "employee"; });
  }
  // P2f.5.1: "Manage on Users →" from the Vendors page opens with the search filled (?q=vendor name)
  try {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) muEl("userSearch").value = q.slice(0, 80);
  } catch (e) { /* no search in the link */ }
  await loadUsers();
}

init();

/* ── LOAD SCHOOLS ── */
async function loadSchoolList() {
  const raw = await getSchools(true);
  const headers = Array.isArray(raw) && raw.length ? raw[0] : [];
  allSchools = (Array.isArray(raw) ? raw.slice(1) : []).map(r => {
    let obj = {};
    headers.forEach((h, i) => obj[h] = r[i]);
    return obj;
  });
}

/* ── LOAD USERS ── */
async function loadUsers() {
  const res = await getUsers();
  if (!res || res.error) { if (!isSessionError(res)) muSay((res && res.error) || "Users could not be loaded - no answer from the server.", "Users not loaded"); return; }

  allUsers = res.users || [];
  myLimit  = res.limit || null;          // vendors only: { used, max }
  showLimitInfo();
  renderUsers();
}

/* ── VENDOR: user limit (checked BEFORE the Add User panel opens) ── */
let myLimit = null;

function limitReached() {
  return !!(myLimit && myLimit.max !== null && myLimit.max !== undefined && myLimit.used >= myLimit.max);
}

function showLimitInfo() {
  const el = muEl("limitInfo");
  if (!myLimit || myLimit.max === null || myLimit.max === undefined) { el.style.display = "none"; return; }
  el.style.display = "";
  el.className = limitReached() ? "mu-limit is-full" : "mu-limit";
  el.textContent   = `· Your users: ${myLimit.used} of ${myLimit.max}${limitReached() ? " (limit reached)" : ""}`;
}

async function handleAddUserClick(btn) {
  if (!iAmVendor()) { openAddPopup(); return; }          // admins: as before (server asks to confirm if over)
  if (btn.disabled) return;
  const label = btn.innerHTML;
  btn.disabled = true; btn.innerHTML = "⏳ Checking…";
  try {
    await loadUsers();                                    // fresh numbers - someone may have changed them meanwhile
  } finally {
    btn.disabled = false; btn.innerHTML = label;
  }
  if (limitReached()) { showLimitMessage(); return; }
  openAddPopup();
}

function showLimitMessage() {
  const wrap = document.createElement("div");
  wrap.id = "limitBox";
  wrap.className = "md-overlay mu-dlg";
  wrap.innerHTML = `
    <div class="md-modal" role="alertdialog" aria-modal="true" aria-labelledby="limitH">
      <div class="md-modal__body">
        <h2 class="md-h2 mu-danger" id="limitH">🚫 User limit reached</h2>
        <p>You've used all <b>${muEsc(myLimit.used)} of ${muEsc(myLimit.max)}</b> users allowed for your account.
          To add more users, please contact your admin at <b>Madhur Digitals</b>.</p>
      </div>
      <div class="md-modal__foot"><button type="button" class="md-btn md-btn--primary" id="limitOk">OK</button></div>
    </div>`;
  document.body.appendChild(wrap);
  wrap.querySelector("#limitOk").onclick = () => wrap.remove();
  wrap.querySelector("#limitOk").focus();
}

/* ── LIST: tabs, search, Show, sort ── */
let userTab = "all";
const ROLE_ORDER = { admin: 0, employee: 1, vendor: 2, school: 3 };
const isArchivedUser = u => String(u.active || "").toLowerCase() === "archived";

function userTabOf(u) {
  if (isArchivedUser(u)) return "archived";
  const r = String(u.role || "employee").toLowerCase();
  return ROLE_ORDER[r] !== undefined ? r : "employee";
}

function setUserTab(tab) { userTab = tab; renderUsers(); }
function muClearFilters() { muEl("userSearch").value = ""; muEl("userShow").value = ""; renderUsers(); }

// what a user's row is found by: username, vendor name, school codes and names
function muSearchText(u) {
  const parts = [u.username];
  const v = userVendor(u) !== "1" ? vendorById(userVendor(u)) : null; if (v) parts.push(v.name);
  const raw = String(u.school || "");
  raw.split(",").forEach(s => {
    const code = s.trim().replace(/\(\d+\)$/, "");
    if (!code) return;
    parts.push(code);
    const sc = allSchools.find(x => String(x.school).toLowerCase() === code.toLowerCase());
    if (sc) parts.push(sc.school_name);
  });
  return parts.join(" ").toLowerCase();
}
function muShowOk(u, show) {
  const a = String(u.active || "yes").toLowerCase();
  if (show === "on") return a === "yes";
  if (show === "off") return a === "no";
  if (show === "weak") return !!u.password_weak;
  if (show === "never") return !u.last_login;
  return true;
}

function renderUsers() {
  const counts = { all: 0, admin: 0, employee: 0, vendor: 0, school: 0, archived: 0 };
  allUsers.forEach(u => { const t = userTabOf(u); counts[t]++; if (t !== "archived") counts.all++; });
  const tabs = [["all", "All"], ["admin", "Admins"], ["employee", "Employees"], ["vendor", "Vendor logins"], ["school", "Schools"], ["archived", "🗑 Deleted"]];
  muEl("roleTabs").innerHTML = tabs
    .filter(([key]) => key === "all" || key === "archived" || counts[key] > 0 || key === userTab)
    .map(([key, label]) => `<button type="button" role="tab" aria-selected="${userTab === key}" class="role-tab ${userTab === key ? "active" : ""}" onclick="setUserTab('${key}')"
        title="${key === "archived" ? "Deleted users - restore them, or delete them permanently" : "Show " + label.toLowerCase()}">${label}<span class="n">(${counts[key]})</span></button>`)
    .join("");
  muEl("totalUsers").innerText = counts.all;

  const q = (muEl("userSearch").value || "").trim().toLowerCase();
  const show = muEl("userShow").value;
  const inTab = allUsers.filter(u => userTab === "all" ? !isArchivedUser(u) : userTabOf(u) === userTab);
  const list = inTab
    .filter(u => !q || muSearchText(u).includes(q))
    .filter(u => muShowOk(u, show))
    .sort((a, b) => (ROLE_ORDER[String(a.role).toLowerCase()] ?? 9) - (ROLE_ORDER[String(b.role).toLowerCase()] ?? 9) ||
                    String(a.username).localeCompare(String(b.username)));
  const filtered = !!(q || show);
  muEl("muShowing").textContent = filtered ? `Showing ${list.length} of ${inTab.length}` : "";
  muEl("muClear").hidden = !filtered;

  const tbody = muEl("usersTable");
  if (!list.length) {
    tbody.innerHTML = `<tr class="mu-empty"><td colspan="8">${filtered ? "No users match. " : userTab === "archived" ? "No deleted users." : "No users match."}</td></tr>`;
    return;
  }

  const amAdmin = muAmAdmin();
  tbody.innerHTML = list.map((u, idx) => {

    const role      = String(u.role || "employee");
    const roleL     = role.toLowerCase();
    const active    = String(u.active || "yes").toLowerCase();
    const perms = String(u.permissions || "").split(",").map(p => p.trim()).filter(Boolean);
    const schoolStr = String(u.school || "*");
    const lastLogin = u.last_login && !isNaN(new Date(u.last_login)) ? muWhen(new Date(u.last_login)) : "Never";
    const me        = muIsMe(u.username);
    // P2f.4: only an admin changes an admin login (server rule 1)
    const adminLocked = roleL === "admin" && !amAdmin;

    const badgeClass = roleL === "vendor" ? "md-badge--brand badge-vendor"
                     : roleL === "admin" ? "md-badge--info badge-admin"
                     : roleL === "school" ? "md-badge--warning badge-school"
                     : "md-badge--success badge-employee";

    const permChips = perms.map(p =>
      `<span class="perm-chip">${PERM_LABELS[p] || muEsc(p)}</span>`
    ).join("");

    // Vendor logins see their vendor's schools; vendor staff with "*" see all of THEIR vendor's schools (not all schools)
    const vendorScoped = roleL === "vendor" || (roleL === "employee" && userVendor(u) !== "1");
    const schoolDisplay = vendorScoped && (roleL === "vendor" || schoolStr === "*")
      ? '<span class="perm-chip mu-chip--vendor">🤝 All of the vendor’s schools</span>'
      : schoolStr === "*"
      ? '<span class="perm-chip mu-chip--all">⭐ All</span>'
      : schoolStr.split(",").map(s =>
          `<span class="perm-chip mu-chip--school">${muEsc(s.trim())}</span>`
        ).join("");

    const archived    = active === "archived";
    const lockedForVendor = iAmVendor() && active === "no" && String(u.deactivated_by || "").toLowerCase() !== "vendor";
    const statusCell  = archived
      ? `<span class="md-badge md-badge--plain badge badge-archived" title="Deleted: can't log in. Restore it, or delete it permanently.">🗑 Deleted</span>`
      : me
        ? `<span class="btn-toggle btn-active mu-me" title="This is you. Nobody can switch themselves off."><span class="state">✅ Active · you</span></span>`
      : adminLocked
        ? `<button class="btn-toggle ${active === "yes" ? "btn-active" : "btn-inactive"} btn-locked" disabled title="Only an admin can switch an admin on or off."><span class="state">${active === "yes" ? "✅ Active" : "❌ Inactive"}</span></button>`
      : active === "yes"
        ? `<button class="btn-toggle btn-active" data-u="${muEsc(u.username)}" onclick="handleToggle(this.dataset.u, this)"
             title="Active — can log in. Click to deactivate (they are logged out and can't log in until reactivated).">
             <span class="state">✅ Active</span><span class="act">⏸ Deactivate</span></button>`
        : lockedForVendor
        ? `<button class="btn-toggle btn-inactive btn-locked" disabled
             title="Deactivated by Madhur Digitals — please contact them to reactivate."><span class="state">🔒 Inactive</span></button>`
        : `<button class="btn-toggle btn-inactive" data-u="${muEsc(u.username)}" onclick="handleToggle(this.dataset.u, this)"
             title="${String(u.deactivated_by || "").toLowerCase() === "suspension"
               ? "Inactive because its vendor is suspended. Activating the vendor switches it back on - or click to activate just this user now."
               : "Inactive — can't log in. Click to activate."}">
             <span class="state">❌ Inactive</span><span class="act">▶ Activate</span></button>`;
    const actionCell  = archived
      ? (amAdmin ? `<button class="btn-unarchive" data-u="${muEsc(u.username)}" onclick="handleUnarchive(this.dataset.u, this)" title="Bring this user back — you choose active or inactive">↩ Restore</button>
                    <button class="btn-delete" data-u="${muEsc(u.username)}" onclick="handleDelete(this.dataset.u, this)" title="Remove for good — cannot be undone (history stays in the audit log)">🗑 Delete permanently</button>` : "")
      : (adminLocked
          ? `<button class="btn-edit" disabled title="Only an admin can change an admin login.">✏️ Edit</button>`
          : `<button class="btn-edit" data-u="${muEsc(u.username)}" onclick="openEditPopup(this.dataset.u)" title="${me ? "Change your password" : "Edit details, schools, permissions or password"}">✏️ Edit</button>`) +
        (amAdmin && !me ? `<button class="btn-archive-user" data-u="${muEsc(u.username)}" onclick="handleArchive(this.dataset.u, this)" title="Delete: can't log in and moves to the Deleted tab. You can restore it from there, or delete it permanently.">🗑 Delete</button>` : "");

    const vend = muVendorNamesOf(u).map(n => `<span class="vendor-chip" title="${String(u.role).toLowerCase() === "school"
      ? "Its school belongs to this vendor" : "Belongs to this vendor"}">🤝 ${muEsc(n)}</span>`).join("");
    return `
      <tr class="${archived ? "row-archived" : ""}${me ? " is-me" : ""}${muSameUser(editingUsername, u.username) ? " is-open" : ""}">
        <td class="mu-n">${idx + 1}</td>
        <td class="mu-user"><b>${muEsc(u.username)}</b>${me ? ` <span class="mu-you">you</span>` : ""}${u.password_weak ? `<span class="weak-badge" title="${muEsc(u.password_weak)}">⚠ Weak password</span>` : ""}</td>
        <td class="mu-role"><span class="md-badge md-badge--plain badge ${badgeClass}">${muEsc(role)}</span>${vend}</td>
        <td class="mu-schoolscell" data-label="Schools">${schoolDisplay}</td>
        <td class="mu-permscell" data-label="Permissions">${permChips || "-"}</td>
        <td class="mu-status">${statusCell}</td>
        <td class="mu-last" data-label="Last login">${lastLogin}</td>
        <td class="mu-actcell">${actionCell}</td>
      </tr>
    `;
  }).join("");
}

/* ── SCHOOL CHECKLIST ── */
// Schools the user being edited has, but the person editing can't see: kept as they are (server rule 4)
let muKeptSchools = [];

function buildSchoolChecklist(selectedSchools) {
  // selectedSchools: "*" or array of "SchoolName(id)" strings
  const container = muEl("schoolChecklist");
  const vid  = isVendorStaffNow() ? currentVendorId() : null;
  const list = vid ? allSchools.filter(s => String(s.vendor_id === undefined || s.vendor_id === "" ? 1 : s.vendor_id) === vid) : allSchools;
  const codeOf = sel => String(sel).trim().replace(/\(\d+\)$/, "").toLowerCase();
  if (selectedSchools !== "*" && editingUsername) {
    const visible = allSchools.map(s => String(s.school).toLowerCase());
    muKeptSchools = selectedSchools.map(x => String(x).trim()).filter(x => x && !visible.includes(codeOf(x)));
  } else if (selectedSchools === "*" || !editingUsername) {
    muKeptSchools = [];
  }
  container.innerHTML = list.map(s => {
    const entry   = `${s.school}(${s.school_id})`;
    const checked = selectedSchools !== "*" &&
                    selectedSchools.some(sel => codeOf(sel) === String(s.school).toLowerCase());
    return `
      <label class="school-check-item">
        <input type="checkbox" value="${muEsc(entry)}" ${checked ? "checked" : ""}>
        <span>${muEsc(s.school_name)} <small>(${muEsc(s.school)})</small></span>
      </label>
    `;
  }).join("") || `<p class="mu-note">No schools to choose from.</p>`;
  const kept = muEl("muSchoolsKept");
  kept.hidden = !muKeptSchools.length;
  kept.textContent = muKeptSchools.length ? `+ ${muKeptSchools.length} other school${muKeptSchools.length > 1 ? "s" : ""} this user has ${muKeptSchools.length > 1 ? "are" : "is"} kept (you can't see ${muKeptSchools.length > 1 ? "them" : "it"}).` : "";
  muFilterSchools();
}
function muFilterSchools() {
  const q = (muEl("muSchoolFind").value || "").trim().toLowerCase();
  muEl("schoolChecklist").querySelectorAll(".school-check-item").forEach(l => { l.hidden = !!q && !l.textContent.toLowerCase().includes(q); });
}

// raw = true: only what is ticked on the page (used when rebuilding the list)
function getSelectedSchools(raw) {
  const allCheck = muEl("allSchoolsCheck");
  if (allCheck.checked) return "*";

  const checked = [...document.querySelectorAll("#schoolChecklist input:checked")];
  return checked.map(cb => cb.value).concat(raw ? [] : muKeptSchools).join(",");
}

function toggleAllSchools(cb) {
  const list = muEl("schoolChecklist");
  list.classList.toggle("is-off", cb.checked);
  list.style.opacity = cb.checked ? "0.4" : "1";
  list.querySelectorAll("input").forEach(i => i.disabled = cb.checked);
  muEl("muSchoolFind").hidden = cb.checked || allSchools.length < 8;
  muCanDo();
}

/* ── ROLE CHANGE ── */
function handleRoleChange(userChanged) {
  const role    = muEl("pu_role").value;
  const section = muEl("schoolAccessSection");

  // Vendor field: vendor logins and employees, for admins with Manage Vendors
  const vRow       = muEl("vendorFieldRow");
  const showVendor = iCanManageVendors() && (role === "vendor" || role === "employee");
  const wasVendor  = vRow.style.display !== "none" ? muEl("pu_vendor").value : undefined;
  if (showVendor) fillVendorSelect(role, wasVendor);
  vRow.style.display = showVendor ? "" : "none";
  // On a vendor's own screen, every employee it manages is its staff
  const vendorPerson = role === "vendor" || isVendorStaffNow() || (iAmVendor() && role === "employee");

  // Admin always gets * and a vendor login sees its vendor's schools automatically — no school selector
  if (role === "admin" || role === "vendor") {
    section.style.display = "none";
  } else {
    section.style.display = "block";
  }
  muEl("vendorSchoolsNote").style.display = role === "vendor" ? "" : "none";
  muEl("allSchoolsLabel").innerText = isVendorStaffNow() ? "⭐ All of this vendor's schools" : "⭐ All Schools (*)";
  if (userChanged && role === "employee") {
    const kept = getSelectedSchools(true);
    buildSchoolChecklist(kept === "*" ? "*" : kept.split(",").filter(Boolean));
    toggleAllSchools(muEl("allSchoolsCheck"));
  }

  // Vendor people can only hold student-work permissions; school logins never hold global ones;
  // the optional "own" permissions exist only for vendor logins. A vendor (Manage own users) can only
  // give permissions it holds itself.
  const allowed = role === "vendor" ? VENDOR_LOGIN_UI_PERMS
                : role === "school" ? SCHOOL_LOGIN_UI_PERMS
                : vendorPerson ? VENDOR_STAFF_UI_PERMS : null;
  const mine = getPermissions();
  document.querySelectorAll("#permGrid label.perm-item").forEach(item => {
    const cb = item.querySelector("input");
    if (!cb || cb.id === "vendorsPermBox") return;
    const isOwn = cb.value === "own_schools" || cb.value === "own_users" || cb.value === "delete_own_schools";
    let show = isOwn ? role === "vendor" : (!allowed || allowed.includes(cb.value));
    if (iAmVendor() && !mine.includes(cb.value)) show = false;
    item.style.display = show ? "" : "none";
    if (!show) cb.checked = false;
  });
  // Template Builder: admins give/remove it; a vendor only for its own staff (and only if it has it itself)
  const tplBox  = muEl("templatesPermBox");
  const tplItem = muEl("templatesPermItem");
  const mayTpl  = getRole() === "admin" || (iAmVendor() && role === "employee");
  tplBox.disabled = !mayTpl;
  tplItem.classList.toggle("is-locked", !mayTpl);
  tplItem.title = mayTpl ? "Design ID card templates in the Template Builder"
                         : "Only an admin can give or remove Template Builder";
  // 💾 Export (Excel): only an admin gives or removes it - everyone else just sees it
  const expBox  = muEl("exportPermBox");
  const expItem = muEl("exportPermItem");
  if (expBox && expItem) {
    const mayExp = getRole() === "admin";
    expBox.disabled = !mayExp;
    expItem.classList.toggle("is-locked", !mayExp);
    expItem.title = mayExp ? "Download data as Excel (every export is recorded)" : "Only an admin can give or remove Export";
  }
  // 🔁 Session & promotion: only an admin gives or removes it (vendor staff / schools never see it - lists above)
  const sesBox  = muEl("sessionPermBox");
  const sesItem = muEl("sessionPermItem");
  if (sesBox && sesItem) {
    const maySes = getRole() === "admin";
    sesBox.disabled = !maySes;
    sesItem.classList.toggle("is-locked", !maySes);
    sesItem.title = maySes ? "Move whole schools to the next session (promotion) and undo it" : "Only an admin can give or remove Session & promotion";
  }
  // P2f.4 rule 4: Madhur staff with Manage Users give or remove only permissions they hold themselves
  if (muLimitedGiver()) {
    document.querySelectorAll("#permGrid label.perm-item").forEach(item => {
      const cb = item.querySelector("input");
      if (!cb || mine.includes(cb.value) || cb.disabled) return;
      cb.disabled = true;
      item.classList.add("is-locked");
      item.title = "You don't have this permission, so you can't give or remove it";
    });
  }

  if (iAmVendor()) {
    // a school login stays on its school; the vendor's staff choose among the vendor's own schools
    if (role === "school") section.style.display = "none";
    muEl("allSchoolsLabel").innerText = "⭐ All my schools";
  }
  if (!editingUsername && userChanged && vendorPerson) {
    const defaults = role === "vendor" ? VENDOR_LOGIN_DEFAULTS : VENDOR_STAFF_DEFAULTS;
    document.querySelectorAll("#permGrid input").forEach(cb => {
      if (cb.id !== "vendorsPermBox" && !cb.disabled) cb.checked = defaults.includes(cb.value);
    });
  }

  // Manage Vendors exists only for admins
  const vItem = muEl("vendorsPermItem");
  const vBox  = muEl("vendorsPermBox");
  vItem.style.display = role === "admin" ? "" : "none";
  if (role !== "admin") vBox.checked = false;
  vBox.disabled       = !iCanManageVendors();
  vItem.classList.toggle("is-locked", vBox.disabled);
  vItem.title         = vBox.disabled ? "Only an admin with Manage Vendors can change this" : "";

  // P2f.4 rule 4: "All schools" only from someone who has all schools
  const allCb = muEl("allSchoolsCheck");
  const mayAll = muAmAdmin() || iAmVendor() || muMySchoolsRaw() === "*";
  if (!mayAll) {
    allCb.disabled = true;
    allCb.dataset.locked = allCb.checked ? "all" : "";
    allCb.closest("label").title = "Only someone with all schools can give or take away All schools";
    toggleAllSchools(allCb);
  }

  // your own login: password only (server rule 2)
  if (editingUsername && muIsMe(editingUsername)) muLockOwn();

  // group headings only when a box of the group is shown
  document.querySelectorAll("#permGrid .mu-pgroup").forEach(g => {
    g.hidden = ![...g.querySelectorAll("label.perm-item")].some(l => l.style.display !== "none");
  });
  photosPermNote();   // P2d.6
  muCanDo();
}

function muLockOwn() {
  muEl("pu_role").disabled = true;
  muEl("pu_vendor").disabled = true;
  const all = muEl("allSchoolsCheck"); all.disabled = true; all.dataset.locked = all.checked ? "all" : "";
  document.querySelectorAll("#schoolChecklist input, #permGrid input").forEach(cb => { cb.disabled = true; });
  muEl("muSelfNote").hidden = false;
}

// one short line: what this person can do
function muCanDo() {
  const el = muEl("muCanDo"); if (!el) return;
  const role = muEl("pu_role").value;
  const ticked = [...document.querySelectorAll("#permGrid input:checked")]
    .filter(cb => cb.closest(".perm-item").style.display !== "none")
    .map(cb => (PERM_LABELS[cb.value] || cb.value).replace(/^\S+\s/, ""));
  let where;
  if (role === "admin") where = "every school";
  else if (role === "vendor") where = "every school of its vendor";
  else {
    const s = getSelectedSchools();
    where = s === "*" ? (isVendorStaffNow() ? "all of the vendor's schools" : "every school")
          : s ? `${s.split(",").filter(Boolean).length} school${s.split(",").filter(Boolean).length > 1 ? "s" : ""}` : "no school yet";
  }
  el.innerHTML = `<b>Can do:</b> ${ticked.length ? muEsc(ticked.join(", ")) : "nothing yet"} <span class="mu-cando__where">· in ${muEsc(where)}</span>`;
}

/* ── CHANGES BEFORE SAVE ── */
let muSnap = null;    // what the panel showed when it opened (edit mode)
function muState() {
  return {
    role: muEl("pu_role").value,
    vendor: muEl("vendorFieldRow").style.display !== "none" ? currentVendorId() : "",
    school: muEl("pu_role").value === "admin" || muEl("pu_role").value === "vendor" ? "" : getSelectedSchools(),
    perms: [...document.querySelectorAll("#permGrid input:checked")].filter(cb => cb.closest(".perm-item").style.display !== "none").map(cb => cb.value).sort(),
    password: muEl("pu_password").value.trim() !== ""
  };
}
function muDiff() {
  if (!muSnap) return [];
  const now = muState(), out = [];
  if (now.role !== muSnap.role) out.push(`Role: ${muSnap.role} → ${now.role}`);
  if (now.vendor !== muSnap.vendor) {
    const nm = id => id === "1" ? "Madhur Digitals" : ((vendorById(id) || {}).name || id);
    out.push(`Vendor: ${nm(muSnap.vendor)} → ${nm(now.vendor)}`);
  }
  if (now.school !== muSnap.school) {
    const list = s => s === "*" ? ["All"] : s.split(",").filter(Boolean).map(x => x.replace(/\(\d+\)$/, ""));
    const a = list(muSnap.school), b = list(now.school);
    const plus = b.filter(x => !a.includes(x)), minus = a.filter(x => !b.includes(x));
    out.push(`Schools: ${plus.map(x => "+" + x).concat(minus.map(x => "−" + x)).join(", ")}`);
  }
  const addP = now.perms.filter(p => !muSnap.perms.includes(p)), remP = muSnap.perms.filter(p => !now.perms.includes(p));
  if (addP.length || remP.length) out.push(`Permissions: ${addP.map(p => "+" + (PERM_LABELS[p] || p)).concat(remP.map(p => "−" + (PERM_LABELS[p] || p))).join(", ")}`);
  if (now.password) out.push("Password: new one typed");
  return out;
}
function muChanged() {
  const box = muEl("muChanges"); if (!box) return;
  muEl("muPanelErr").hidden = true;
  if (!editingUsername || !muSnap) { box.hidden = true; return; }
  const d = muDiff();
  box.hidden = false;
  box.innerHTML = d.length ? `<b>Changes (${d.length}):</b><ul>${d.map(x => `<li>${muEsc(x)}</li>`).join("")}</ul>` : `<span class="mu-muted">No changes yet.</span>`;
}

/* ── OPEN ADD PANEL ── */
function muResetPanel() {
  muEl("pu_role").disabled = false;
  muEl("pu_vendor").disabled = false;
  const all = muEl("allSchoolsCheck"); all.disabled = false; all.dataset.locked = ""; all.closest("label").title = "";
  document.querySelectorAll("#permGrid input").forEach(cb => { cb.disabled = false; });
  document.querySelectorAll("#permGrid label.perm-item").forEach(l => { l.classList.remove("is-locked"); });
  muEl("muSelfNote").hidden = true;
  muEl("muUserErr").textContent = "";
  muEl("pu_username").closest(".md-field").classList.remove("is-error");
  muEl("muPanelErr").hidden = true;
  muEl("muSchoolFind").value = "";
  muKeptSchools = [];
  muSnap = null;
}

function openAddPopup() {
  editingUsername = null;
  muResetPanel();
  muEl("popupTitle").innerText = "Add User";
  muEl("pu_username").value    = "";
  muEl("pu_username").disabled = false;
  muEl("muUserHelp").hidden    = false;
  muEl("pu_password").value    = "";
  muEl("pu_role").value        = "employee";

  muEl("pu_password").placeholder = "Leave blank to generate a strong password";
  muEl("pwInfo").innerHTML        = "At least 6 characters, not only digits - or leave blank and one is generated.";
  fillVendorSelect("employee", "1");
  muEl("resetPwBtn").style.display = "none";

  // Default perms: none
  document.querySelectorAll("#permGrid input").forEach(cb => cb.checked = false);

  // School: all by default for employee (only if the person adding has all schools)
  const mayAll = muAmAdmin() || iAmVendor() || muMySchoolsRaw() === "*";
  muEl("allSchoolsCheck").checked = mayAll;
  buildSchoolChecklist(mayAll ? "*" : []);
  toggleAllSchools(muEl("allSchoolsCheck"));

  handleRoleChange();
  muChanged();
  openPopup();
  setTimeout(() => { try { muEl("pu_username").focus(); } catch (e) { /* */ } }, 0);
}

/* ── OPEN EDIT PANEL ── */
function openEditPopup(username) {
  const user = muUserOf(username);
  if (!user) return;

  editingUsername = username;
  muResetPanel();
  muEl("popupTitle").innerText = muIsMe(username) ? `Your login: ${username}` : `Edit User: ${username}`;
  muEl("pu_username").value    = username;
  muEl("pu_username").disabled = true;
  muEl("muUserHelp").hidden    = true;
  muEl("pu_password").value    = ""; // blank = no change
  muEl("pu_password").placeholder = "Leave blank to keep the current password";
  muEl("pwInfo").innerHTML        = passwordInfoText(user);
  const resetBtn = muEl("resetPwBtn");
  resetBtn.style.display = "";
  // Only an admin may reset an admin's password (the server checks this too)
  resetBtn.disabled = user.role === "admin" && getRole() !== "admin";
  resetBtn.title    = resetBtn.disabled ? "Only an admin can reset an admin's password" : "";
  muEl("pu_role").value        = user.role || "employee";

  // Vendor (set before the school list, which depends on it)
  fillVendorSelect(user.role === "vendor" ? "vendor" : "employee", userVendor(user));
  muEl("vendorFieldRow").style.display =
    iCanManageVendors() && (user.role === "vendor" || user.role === "employee") ? "" : "none";

  // Permissions
  // "all" = every box ticked (for an admin that includes Manage Vendors)
  const perms = (user.permissions || "").split(",").map(p => p.trim());
  const isAllPerms = perms.includes("all");
  document.querySelectorAll("#permGrid input").forEach(cb => {
    cb.checked = isAllPerms || perms.includes(cb.value);
  });

  // Schools
  const schoolRaw = String(user.school || "*");
  const isAll     = schoolRaw === "*";

  muEl("allSchoolsCheck").checked = isAll;
  const selectedList = isAll ? "*" : schoolRaw.split(",");
  buildSchoolChecklist(selectedList);
  toggleAllSchools(muEl("allSchoolsCheck"));

  handleRoleChange();
  muSnap = muState();
  muChanged();
  openPopup();
}

/* ── SAVE USER ── */
let savingUser = false;   // blocks a second click while saving

async function saveUser() {
  if (savingUser) return;
  const username = muEl("pu_username").value.trim().toLowerCase();
  const password = muEl("pu_password").value.trim();
  const role     = muEl("pu_role").value;
  muEl("muPanelErr").hidden = true;

  if (!username) { muSay("Username is required"); return; }
  if (!editingUsername) {
    const uWhy = usernameProblem(username);
    if (uWhy) { muUsernameTyped(); muSay(uWhy); muEl("pu_username").focus(); return; }
  }

  if (password) {
    const problem = passwordProblem(password, username);
    if (problem) { muSay(problem); return; }
  }

  // your own login: only the password (server rule 2)
  const own = editingUsername && muIsMe(editingUsername);
  if (own && !password) { closePopup(); return; }

  const perms  = [...document.querySelectorAll("#permGrid input:checked")]
                   .map(cb => cb.value)
                   .filter(p => role === "admin" || p !== "vendors")   // Manage Vendors is for admins only
                   .join(",");

  const school = role === "admin" ? "*" : role === "vendor" ? "" : getSelectedSchools();

  if (!own && role !== "vendor" && !school) { muSay("Select at least one school or All Schools"); return; }

  const vendorVisible = muEl("vendorFieldRow").style.display !== "none";
  const vendorPart    = vendorVisible && !own ? { vendor_id: currentVendorId() } : {};

  // P2f.5.1: Max users is strict - no "go ahead anyway"; the server says to raise Max users on the Vendors page
  const send = () => editingUsername
    // Edit mode — password blank means no change; your own login sends the password only
    ? updateUser(own ? { target_username: editingUsername, password: password }
                     : Object.assign({ target_username: editingUsername, password: password, role: role,
                                       school: school, permissions: perms }, vendorPart))
    // Add mode — password blank means "generate one"
    : addUser(Object.assign({ username, password, role, school, permissions: perms,
                              generate_password: !password }, vendorPart));

  savingUser = true;
  const saveBtn = document.querySelector("#userPopup .btn-save");
  const saveTxt = saveBtn.innerHTML;
  saveBtn.disabled = true; saveBtn.innerHTML = "⏳ Saving…";
  let res;
  try {
    res = await send();
  } finally {
    savingUser = false;
    saveBtn.disabled = false; saveBtn.innerHTML = saveTxt;
  }

  if (res && res.error) {
    if (!isSessionError(res)) muSay(res.error);
  } else if (res && res.password) {
    showNewPassword(res.username, res.password);      // generated: shown once
  } else {
    closePopup();
    await loadUsers();
  }
}

// Shows a just-generated password once, in the same box as Reset password
function showNewPassword(username, password) {
  muEl("resetTitle").innerText    = "User created";
  muEl("resetUserName").innerText = username;
  muEl("resetNewPw").innerText    = password;
  muEl("copyPwBtn").innerText     = "📋 Copy";
  muEl("resetForm").style.display   = "none";
  muEl("resetResult").style.display = "";
  muEl("userPopup").style.display   = "none";
  muEl("resetPopup").style.display  = "block";
  muEl("overlay").style.display     = "block";
  document.body.classList.add("mu-locked");
}

/* ── TOGGLE ── */

// Locks a row while its action runs: the clicked button shows what is happening, the row's other
// buttons are disabled. Returns a function that puts everything back (used if the action fails).
function startBusy(btn, label) {
  if (!btn) return () => {};
  const scope = btn.closest("tr") || btn.parentElement;
  const saved = [...scope.querySelectorAll("button")].map(b => [b, b.innerHTML, b.disabled, b.className]);
  saved.forEach(([b]) => { b.disabled = true; });
  btn.className = btn.className + " btn-busy";
  btn.innerHTML = label;
  return () => saved.forEach(([b, html, dis, cls]) => { b.innerHTML = html; b.disabled = dis; b.className = cls; });
}

async function handleToggle(username, btn) {
  const u = muUserOf(username);
  const isActive = u && String(u.active).toLowerCase() === "yes";
  if (isActive && !(await muAsk({ title: `Deactivate "${username}"?`,
      text: `Deactivate "${username}"? They are logged out now and can't log in until someone activates them again.`, ok: "⏸ Deactivate", danger: true }))) return;
  const undo = startBusy(btn, isActive ? "⏳ Deactivating…" : "⏳ Activating…");
  const res = await toggleUser(username);
  if (res && res.error) { undo(); if (!isSessionError(res)) muSay(res.error, "Not changed"); return; }
  await loadUsers();
}

/* ── DELETE ── */
async function handleArchive(username, btn) {
  if (!(await muAsk({ title: `Delete "${username}"?`,
      text: `Delete "${username}"? They can no longer log in and move to the Deleted tab, where you can restore them or delete them permanently.`, ok: "🗑 Delete", danger: true }))) return;
  const undo = startBusy(btn, "⏳ Deleting…");
  const res = await archiveUser(username);
  if (res && res.error) { undo(); if (!isSessionError(res)) muSay(res.error, "Not deleted"); return; }
  await loadUsers();
}

async function handleUnarchive(username, btn) {
  const mode = await askRestoreMode(username);          // "active" | "inactive" | null
  if (!mode) return;
  const activate = mode === "active";
  const undo = startBusy(btn, "⏳ Restoring…");
  const res = await unarchiveUser(username, false, activate);     // never over Max users (P2f.5.1)
  if (res && res.error) { undo(); if (!isSessionError(res)) muSay(res.error, "Not restored"); return; }
  userTab = "all";
  await loadUsers();
}

// Small choice box: restore and activate / restore as inactive / cancel
function askRestoreMode(username) {
  return new Promise(resolve => {
    const wrap = document.createElement("div");
    wrap.className = "md-overlay mu-dlg";
    wrap.innerHTML = `
      <div class="md-modal" role="dialog" aria-modal="true" aria-labelledby="rmTitle">
        <div class="md-modal__body">
          <h2 class="md-h2" id="rmTitle">↩ Restore user</h2>
          <p>How should <b id="rmName"></b> come back from Deleted?</p>
          <div class="mu-rm">
            <button type="button" class="md-btn md-btn--primary" id="rmActive" title="They can log in straight away">▶ Restore and activate</button>
            <button type="button" class="md-btn md-btn--secondary" id="rmInactive" title="Back in the list but can't log in until you activate them">⏸ Restore as inactive</button>
          </div>
        </div>
        <div class="md-modal__foot"><button type="button" class="md-btn md-btn--ghost" id="rmCancel">Cancel</button></div>
      </div>`;
    document.body.appendChild(wrap);
    wrap.querySelector("#rmName").textContent = username;
    const done = v => { wrap.remove(); resolve(v); };
    wrap.querySelector("#rmActive").onclick   = () => done("active");
    wrap.querySelector("#rmInactive").onclick = () => done("inactive");
    wrap.querySelector("#rmCancel").onclick   = () => done(null);
    wrap.querySelector("#rmActive").focus();
  });
}

async function handleDelete(username, btn) {
  if (!(await muAsk({ title: `Delete "${username}" permanently?`,
      text: `Delete "${username}" PERMANENTLY? This cannot be undone. Their history stays in the audit log.`, ok: "Delete permanently", danger: true }))) return;
  const undo = startBusy(btn, "⏳ Deleting…");
  const res = await deleteUser(username);
  if (res && res.error) { undo(); if (!isSessionError(res)) muSay(res.error, "Not deleted"); return; }
  await loadUsers();
}

/* ── PASSWORD TOGGLE ── */
function togglePassVis(inputId, icon) {
  const input = muEl(inputId);
  input.type  = input.type === "password" ? "text" : "password";
  icon.innerText = input.type === "password" ? "👁️" : "🙈";
}

/* ── PANEL HELPERS ── */
function openPopup() {
  muEl("overlay").style.display   = "block";
  muEl("userPopup").style.display = "block";
  document.body.classList.add("mu-locked");
  renderUsers();
}

function closePopup() {
  muEl("overlay").style.display    = "none";
  muEl("userPopup").style.display  = "none";
  muEl("resetPopup").style.display = "none";
  document.body.classList.remove("mu-locked");
  const was = editingUsername;
  editingUsername = null; muSnap = null;
  if (was) renderUsers();
}
// Cancel / ✕ / outside click: asks first when something was changed
async function muTryClose() {
  if (muEl("resetPopup").style.display === "block") { closeResetPopup(); return; }
  const changed = editingUsername ? muDiff().length > 0
    : !!(muEl("pu_username").value.trim() || muEl("pu_password").value.trim());
  if (changed && !(await muAsk({ title: "Discard changes?", text: "What you changed here is not saved.", ok: "Discard", cancel: "Keep editing", danger: true }))) return;
  closePopup();
}
document.addEventListener("keydown", e => {
  if (e.key !== "Escape" || !muEl("muDlg").hidden || document.getElementById("limitBox")) return;
  if (muEl("userPopup").style.display === "block" || muEl("resetPopup").style.display === "block") muTryClose();
});

/* ── RESET PASSWORD ── */
let resetting = false;

function openResetPopup() {
  if (!editingUsername) return;
  muEl("resetTitle").innerText = `Reset password: ${editingUsername}`;
  document.querySelector('input[name="resetMode"][value="generate"]').checked = true;
  muEl("reset_pw").value = "";
  resetModeChanged();
  muEl("resetForm").style.display   = "";
  muEl("resetResult").style.display = "none";
  muEl("userPopup").style.display   = "none";
  muEl("resetPopup").style.display  = "block";
  muEl("overlay").style.display     = "block";
}

function resetModeChanged() {
  const own = document.querySelector('input[name="resetMode"]:checked').value === "own";
  muEl("ownPwWrap").style.display = own ? "" : "none";
}

async function doReset() {
  if (resetting || !editingUsername) return;
  const own = document.querySelector('input[name="resetMode"]:checked').value === "own";
  const typed = muEl("reset_pw").value.trim();
  if (own) {
    const problem = passwordProblem(typed, editingUsername);
    if (problem) { muSay(problem); return; }
  }

  resetting = true;
  const btn = muEl("resetGoBtn");
  btn.disabled = true; btn.innerText = "Resetting…";
  try {
    const res = await resetUserPassword(editingUsername, own ? typed : "");
    if (!res || res.error) { if (!isSessionError(res)) muSay((res && res.error) || "Password NOT reset - no answer from the server"); return; }
    muEl("resetUserName").innerText = res.username;
    muEl("resetNewPw").innerText    = res.password;
    muEl("copyPwBtn").innerText     = "📋 Copy";
    muEl("resetForm").style.display   = "none";
    muEl("resetResult").style.display = "";
  } finally {
    resetting = false;
    btn.disabled = false; btn.innerText = "Reset password";
  }
}

async function copyNewPassword() {
  const text = muEl("resetNewPw").innerText;
  let copied = false;
  try { await navigator.clipboard.writeText(text); copied = true; } catch (err) { copied = false; }
  if (!copied) {   // older browsers / file:// pages
    const tmp = document.createElement("textarea");
    tmp.value = text; document.body.appendChild(tmp); tmp.select();
    try { copied = document.execCommand("copy"); } catch (err) { copied = false; }
    tmp.remove();
  }
  muEl("copyPwBtn").innerText = copied ? "✅ Copied" : "Select it and press Ctrl+C";
}

// Logged in again through the "Session expired" box -> load the lists again
window.addEventListener("sessionrestored", () => { init(); });

function closeResetPopup() {
  muEl("resetNewPw").innerText = "";   // don't leave it on the page
  closePopup();
  loadUsers();
}
