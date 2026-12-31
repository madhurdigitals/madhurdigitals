/* manage_vendors.js — P2f.5: the Vendors page (was inline in manage_vendors.html).
   Kept: element IDs, function names (openAddPopup, openEditPopup, saveVendor, changeStatus, openLogins, createVendorLogin,
   openArchive, confirmArchive, openRestore, confirmRestore, renderVendors, ...), api.js calls, the server's rules.
   New: app look, side panel with a live brand preview, search + Show filter, logo upload (sent on Save), the vendor's
   logins + login link inside the panel, the list of changes before Save, questions / messages inside the page. */

/* ── STATE ── */
let allVendors    = [];
let schoolCounts  = {};     // vendor_id (string) -> number of schools it owns
let allSchools    = [];     // [{ school_id, school, school_name, vendor_id }]
let allUsers      = null;   // from getUsers(); null = could not load
let dialogVendor  = null;   // vendor shown in the archive / restore dialog
let editingId     = null;   // null = add mode
let saving        = false;  // blocks double clicks on Save

/* ── HELPERS ── */
function esc(v) {
  return String(v === undefined || v === null ? "" : v)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
const vnEl = id => document.getElementById(id);

// Same rule the server uses, so the preview matches what gets saved.
function makeSlug(text) {
  return String(text || "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .substring(0, 40).replace(/-+$/g, "");
}

// a short message at the bottom (app.css toast)
function showToast(msg, isError) {
  const t = vnEl("toast");
  t.innerHTML = '<span class="md-toast__mark"></span><span class="vn-toasttext"></span>';
  t.querySelector(".vn-toasttext").textContent = msg;
  t.className = "md-toast toast " + (isError ? "md-toast--danger toast-error" : "md-toast--success toast-success");
  t.hidden = false; t.style.display = "";
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => { t.hidden = true; }, 3600);
}

/* ── QUESTIONS + MESSAGES INSIDE THE PAGE (same as the Users page) ── */
function muDialog(o) {
  return new Promise(resolve => {
    const dlg = vnEl("muDlg");
    vnEl("muDlgTitle").textContent = o.title || "";
    vnEl("muDlgTitle").hidden = !o.title;
    vnEl("muDlgText").textContent = o.text || "";
    const foot = vnEl("muDlgFoot"); foot.innerHTML = "";
    const back = document.activeElement;
    const onKey = e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(false); } };
    const done = v => { dlg.hidden = true; document.removeEventListener("keydown", onKey, true); if (back && back.focus) try { back.focus(); } catch (e) { /* */ } resolve(v); };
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
  if (vnEl("vendorPopup").style.display === "block") {
    const el = vnEl("vnPanelErr"); el.textContent = text; el.hidden = false;
    if (el.scrollIntoView) try { el.scrollIntoView({ block: "nearest" }); } catch (e) { /* */ }
    return Promise.resolve(true);
  }
  return muDialog({ title: title || "", text, ok: "OK" });
}

// Handles a server reply. Returns true if it was an error (already shown to the user).
function handleError(res, fallback) {
  if (!res) { muSay(fallback); return true; }
  if (!res.error) return false;
  // Session over: api.js shows the "log in again" box on top of this page - no message, no logout here.
  if (["no_token", "invalid_token", "expired_token"].includes(res.auth_error)) return true;
  muSay(res.error);
  return true;
}

// Same meaning as on the server: kind "platform" = Madhur Digitals, "holding" = Unassigned Schools.
function kindOf(v)     { return String(v.kind || "").trim().toLowerCase(); }
function isPlatform(v) { return kindOf(v) === "platform" || String(v.vendor_id) === "1"; }
function isHolding(v)  { return kindOf(v) === "holding"; }
function isArchived(v) { return String(v.status || "").toLowerCase() === "archived"; }
function vendorName(id) {
  const v = allVendors.find(x => String(x.vendor_id) === String(id));
  return v ? v.name : "vendor " + id;
}
function userVendor(u) { return String(u.vendor_id === undefined || u.vendor_id === "" ? "1" : u.vendor_id); }
function vnWhen(d) {
  const p = n => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/* ── INIT ── */
async function init() {
  await Promise.all([loadVendors(), loadSchoolCounts(), loadUsers()]);
  renderVendors();
}

async function loadVendors() {
  const res = await getVendors();
  if (handleError(res, "Failed to load vendors")) {
    allVendors = [];
    return;
  }
  allVendors = (res.vendors || []).slice().sort((a, b) => Number(a.vendor_id) - Number(b.vendor_id));
}

async function loadSchoolCounts() {
  schoolCounts = {};
  allSchools   = [];
  try {
    const raw = await getSchools(true);
    const headers = raw[0] || [];
    const col = name => headers.indexOf(name);
    raw.slice(1).forEach(r => {
      if (String(r[0]).trim() === "") return;
      const vIdx = col("vendor_id");
      const vid  = vIdx === -1 || String(r[vIdx]).trim() === "" ? "1" : String(r[vIdx]).trim();
      schoolCounts[vid] = (schoolCounts[vid] || 0) + 1;
      allSchools.push({ school_id: String(r[col("school_id")]), school: String(r[col("school")]),
                        school_name: String(r[col("school_name")] || ""), vendor_id: vid });
    });
  } catch (err) {
    console.error("School count error:", err);
  }
}

async function loadUsers() {
  const res = await getUsers();
  allUsers = (res && !res.error && Array.isArray(res.users)) ? res.users : null;
}

// Vendor logins + staff of a vendor, active or not - what Max users counts (school logins don't count).
function seatUsersOf(vendorId) {
  if (!allUsers) return [];
  return allUsers.filter(u => userVendor(u) === String(vendorId) &&
    String(u.active || "").toLowerCase() !== "archived" &&          // archived = seat freed (same rule as the server)
    (String(u.role).toLowerCase() === "vendor" || String(u.role).toLowerCase() === "employee"));
}

// P2f.5.1: a vendor has one vendor login (its owner) + staff
function ownersOf(vendorId) { return seatUsersOf(vendorId).filter(u => String(u.role).toLowerCase() === "vendor"); }
function staffOf(vendorId)  { return seatUsersOf(vendorId).filter(u => String(u.role).toLowerCase() !== "vendor"); }
function maxOf(v)           { const m = String(v.max_users === undefined || v.max_users === null ? "" : v.max_users).trim(); return m === "" ? null : Number(m); }
function seatText(v) {
  const used = seatUsersOf(v.vendor_id).length, max = maxOf(v);
  return max === null ? `${used}` : `${used} of ${max}`;
}
function atLimit(v) { const max = maxOf(v); return !!allUsers && max !== null && seatUsersOf(v.vendor_id).length >= max; }
const isNormalVendor = v => !isPlatform(v) && !isHolding(v);

function activeUsersOf(vendorId) {
  if (!allUsers) return [];
  return allUsers.filter(u => userVendor(u) === String(vendorId) &&
                              String(u.active || "").toLowerCase() === "yes");
}

/* ── TABLE ── */
function vnClearFilters() { vnEl("vendorSearch").value = ""; vnEl("vnShow").value = ""; renderVendors(); }

const STATUS_TIPS = {
  active:    "Active: its people and schools can log in and work.",
  suspended: "Suspended: its vendor login, staff and school logins can't log in. Schools and students are kept. ▶ Activate switches the same people back on.",
  archived:  "Archived: the vendor has stopped. Its schools were moved to another vendor and its people can't log in. Nothing is deleted; ↩ Restore brings it back.",
  platform:  "Platform: Madhur Digitals itself - your own schools and staff.",
  holding:   "Holding: schools waiting for a new owner (moved here when a vendor was archived)."
};

function renderVendors() {
  vnCloseMenu(true);
  const archived = allVendors.filter(isArchived);
  const q        = (vnEl("vendorSearch").value || "").trim().toLowerCase();
  const show     = vnEl("vnShow").value;
  vnEl("vnShowArchived").textContent = `Archived (${archived.length})`;
  const base = show === "all" ? allVendors : show === "archived" ? archived : allVendors.filter(v => !isArchived(v));
  const list = base
    .filter(v => !q || [v.name, v.slug, v.contact, v.phone, v.email].join(" ").toLowerCase().includes(q))
    .filter(v => !["active", "suspended"].includes(show) || (isNormalVendor(v) && String(v.status || "active").toLowerCase() === show));

  vnEl("totalVendors").innerText = allVendors.length - archived.length;
  const filtered = !!(q || show);
  vnEl("vnShowing").textContent = filtered ? `Showing ${list.length} of ${base.length}` : "";
  vnEl("vnClear").hidden = !filtered;
  const tbody = vnEl("vendorsTable");

  if (!list.length) {
    tbody.innerHTML = `<tr class="empty-row"><td colspan="8">${filtered ? "No vendors match." : "No vendors to show. If this is the first time, run setupVendorColumns() in Apps Script."}</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(v => {
    const id     = String(v.vendor_id);
    const status = isArchived(v) ? "archived" : isPlatform(v) ? "platform" : isHolding(v) ? "holding"
                 : String(v.status || "active").toLowerCase() === "suspended" ? "suspended" : "active";
    const color  = /^#[0-9a-fA-F]{6}$/.test(String(v.brand_color)) ? v.brand_color : "";
    const logo   = typeof brandSafeLogo === "function" ? brandSafeLogo(v.logo) : (/^https:\/\/[^\s"'<>]+$/i.test(String(v.logo || "").trim()) ? String(v.logo).trim() : "");
    const badgeKind = { active: "success", suspended: "danger", archived: "", platform: "info", holding: "warning" }[status];
    const badgeText = { active: "Active", suspended: "Suspended", archived: "Archived", platform: "Platform", holding: "Holding" }[status];

    // Users: one meaning for everyone - used (of Max users); warnings in words, not only colour
    let users = "?";
    const notes = [];
    if (allUsers) {
      users = isNormalVendor(v) ? seatText(v) : String(activeUsersOf(id).length);
      if (isNormalVendor(v) && !isArchived(v)) {
        const max = maxOf(v), used = seatUsersOf(id).length;
        if (max !== null && used > max) notes.push(`<span class="vn-note vn-note--bad" title="More users than Max users (made before the limit was strict). Nobody can be added until some are deleted or Max users is raised in Edit.">over the limit</span>`);
        else if (max !== null && used === max) notes.push(`<span class="vn-note" title="All places are used. Raise Max users in Edit to add more.">full</span>`);
        const owners = ownersOf(id).length;
        if (owners === 0) notes.push(`<span class="vn-note vn-note--bad" title="This vendor has no vendor login (its owner). An admin can create one: ⋮ → Users → Create vendor login.">⚠ No vendor login</span>`);
        else if (owners > 1) notes.push(`<span class="vn-note vn-note--warn" title="A vendor has one vendor login now. These were made before the rule and keep working.">⚠ ${owners} vendor logins</span>`);
      }
    }
    const usersTitle = isNormalVendor(v) ? "Used of Max users: the vendor login + staff, active or not. School logins are not counted."
                                         : "Active users";

    let actions;
    if (isArchived(v)) {
      actions = `<button type="button" class="btn-restore" onclick="openRestore('${esc(id)}')" title="Bring this vendor back; you choose which schools and users return">↩ Restore</button>`;
    } else if (!isNormalVendor(v)) {
      actions = `<button type="button" class="btn-edit" onclick="openEditPopup('${esc(id)}')" title="Edit name, logo and colour">✏️ Edit</button>`;
    } else {
      actions = `<button type="button" class="btn-edit" onclick="openEditPopup('${esc(id)}')" title="Edit details, logo, colour, branding and Max users">✏️ Edit</button>` +
        `<button type="button" class="vn-more" data-more="${esc(id)}" aria-haspopup="menu" aria-expanded="false" aria-label="More actions for ${esc(v.name)}" title="More: users, login link, suspend, archive">⋮</button>`;
    }

    const contact = [v.contact, v.phone, v.email].filter(x => String(x || "").trim());
    return `
      <tr class="${isArchived(v) ? "row-archived" : ""}${editingId === id ? " is-open" : ""}">
        <td class="vn-id">${esc(id)}</td>
        <td class="vendor-name"><span class="vn-swatch" style="${color ? "background:" + color : ""}" title="Brand colour ${esc(color || "not set")}"></span>${logo ? `<img class="logo-thumb" src="${esc(logo)}" alt="" onerror="this.style.display='none'">` : ""}${esc(v.name)}${String(v.branding || "").toLowerCase() === "white_label"
            ? `<span class="wl-chip" title="White-label: this vendor's people see only the vendor's brand - Madhur Digitals is invisible">🏷 White-label</span>`
            : String(v.branding || "").toLowerCase() === "branded"
            ? `<span class="brand-chip" title="Vendor branded: the vendor's look with 'Powered by Madhur Digitals'">🎨 Branded</span>` : ""}</td>
        <td class="vn-contact" data-label="Contact">${contact.length ? contact.map((x, i) => `<span class="${i ? "vn-sub" : "vn-cmain"}">${esc(x)}</span>`).join("") : "-"}</td>
        <td data-label="Web name"><span class="slug-chip">${esc(v.slug) || "-"}</span></td>
        <td data-label="Schools">${schoolCounts[id] || 0}</td>
        <td class="vn-users" data-label="Users" title="${esc(usersTitle)}"><span class="vn-usedtxt">${users}</span>${notes.length ? `<span class="vn-notes">${notes.join("")}</span>` : ""}</td>
        <td class="vn-status"><span class="md-badge${badgeKind ? " md-badge--" + badgeKind : ""}" title="${esc(STATUS_TIPS[status])}">${badgeText}</span></td>
        <td class="actions-cell vn-actcell"><div class="vn-acts">${actions}</div></td>
      </tr>
    `;
  }).join("");
}

/* ── ⋮ MENU per vendor (same behaviour as the Schools page): opened beside its button, above everything ── */
let vnMenuOpen = null;
function vnMenuItems(v) {
  const suspended = String(v.status || "").toLowerCase() === "suspended";
  const branded = ["branded", "white_label"].includes(String(v.branding || "").toLowerCase());
  return [
    ["users", "👤 Users", "See the vendor login and staff; add staff"],
    ["link",  "🔗 Copy login link", branded ? "The vendor's branded login page (its name, logo and colour)" : "The login link for this vendor's people"],
    suspended
      ? ["activate", "▶ Activate", "Switch the vendor and the users the suspension switched off back on"]
      : ["suspend",  "⏸ Suspend",  "Stop for now: its people can't log in. Schools and students are kept"],
    ["archive", "🗄 Archive", "Close the vendor: schools move to another vendor, people can't log in. Nothing is deleted"]
  ];
}
function vnToggleMenu(btn) {
  if (vnMenuOpen && vnMenuOpen._btn === btn) { vnCloseMenu(); return; }
  vnCloseMenu(true);
  const v = allVendors.find(x => String(x.vendor_id) === String(btn.dataset.more)); if (!v) return;
  const menu = document.createElement("div");
  menu.className = "vn-menu"; menu.id = "vnMenu"; menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", "Actions for " + v.name);
  menu.innerHTML = vnMenuItems(v).map(([act, label, tip]) =>
    `${act === "archive" ? "<hr>" : ""}<button type="button" role="menuitem" data-act="${act}" class="${act === "archive" ? "vn-menu__danger" : ""}"><span>${label}</span><small>${esc(tip)}</small></button>`).join("");
  menu._btn = btn; menu._vid = String(v.vendor_id);
  document.body.appendChild(menu);
  btn.setAttribute("aria-expanded", "true"); vnMenuOpen = menu;
  vnPlaceMenu();
  const first = menu.querySelector('[role="menuitem"]'); if (first) try { first.focus(); } catch (e) { /* */ }
}
function vnPlaceMenu() {
  const menu = vnMenuOpen, btn = menu && menu._btn; if (!menu || !btn) return;
  if (!btn.isConnected) { vnCloseMenu(true); return; }
  const r = btn.getBoundingClientRect();
  if (r.bottom < 0 || r.top > window.innerHeight) { vnCloseMenu(true); return; }
  const mw = menu.offsetWidth || 260, mh = menu.offsetHeight || 220;
  const left = Math.max(8, Math.min(r.right - mw, window.innerWidth - mw - 8));
  const top = (r.bottom + 4 + mh > window.innerHeight - 8 && r.top - 4 - mh > 8) ? r.top - 4 - mh : r.bottom + 4;
  menu.style.left = left + "px"; menu.style.top = top + "px";
}
function vnCloseMenu(quiet) {
  if (!vnMenuOpen) return;
  const menu = vnMenuOpen; vnMenuOpen = null; menu.remove();
  const btn = menu._btn;
  if (btn && btn.isConnected) { btn.setAttribute("aria-expanded", "false"); if (!quiet) try { btn.focus(); } catch (e) { /* */ } }
}
// what a menu item does (the row's ⋮ button shows the busy state)
function vnMenuAct(act, vid, moreBtn) {
  const v = allVendors.find(x => String(x.vendor_id) === String(vid)); if (!v) return;
  if (act === "users") openLogins(vid);
  else if (act === "link") copyVendorLink(v.slug, moreBtn, v.branding);
  else if (act === "suspend") changeStatus(vid, "suspended", moreBtn);
  else if (act === "activate") changeStatus(vid, "active", moreBtn);
  else if (act === "archive") openArchive(vid);
}
document.addEventListener("click", e => {
  const t = e.target && e.target.closest ? e.target : null; if (!t) return;
  const more = t.closest("[data-more]");
  if (more) { vnToggleMenu(more); return; }
  const item = t.closest("#vnMenu [data-act]");
  if (item) { const m = vnMenuOpen; vnCloseMenu(true); vnMenuAct(item.dataset.act, m._vid, m._btn); return; }
  if (vnMenuOpen && !t.closest("#vnMenu")) vnCloseMenu(true);
});
document.addEventListener("keydown", e => {
  if (!vnMenuOpen) return;
  const items = [...vnMenuOpen.querySelectorAll('[role="menuitem"]')];
  const i = items.indexOf(document.activeElement);
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); vnCloseMenu(); }
  else if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  else if (e.key === "Tab") vnCloseMenu(true);
}, true);
window.addEventListener("scroll", () => { if (vnMenuOpen) vnPlaceMenu(); }, true);
window.addEventListener("resize", () => { if (vnMenuOpen) vnPlaceMenu(); });

/* ── LOGO: chosen here, uploaded only when Save is pressed (like Edit school) ── */
const VN = { logo: { blob: null, url: "", note: "", removed: false } };
const vnRevoke = u => { try { if (u && String(u).startsWith("blob:")) URL.revokeObjectURL(u); } catch (e) { /* */ } };
function vnLogoShown() { return VN.logo.url || (VN.logo.removed ? "" : vnEl("pv_logo").value.trim()); }
function vnRenderLogo() {
  const url = vnLogoShown();
  const safe = url && (url.startsWith("blob:") || /^https:\/\/[^\s"'<>]+$/i.test(url)) ? url : "";
  vnEl("vnLogoBox").innerHTML = safe ? `<img src="${esc(safe)}" alt="Vendor logo">` : "No logo";
  vnEl("vnLogoBox").classList.toggle("is-new", !!VN.logo.url);
  vnEl("vnLogoPickTxt").textContent = safe ? "Change logo" : "Upload logo";
  vnEl("vnLogoRemove").hidden = !safe;
  const n = vnEl("vnLogoNote");
  n.textContent = VN.logo.note || (VN.logo.removed ? "The logo is removed when you press Save." : "PNG, JPG or WEBP, up to 5 MB. It is uploaded when you press Save.");
  n.style.color = "";
  vnPreview();
}
async function vnPickLogo(input) {
  const file = input.files && input.files[0]; input.value = "";
  if (!file) return;
  const fail = msg => { const n = vnEl("vnLogoNote"); n.textContent = msg; n.style.color = "var(--md-danger)"; };
  const okType = /^image\/(png|jpeg|webp)$/i.test(file.type) || /\.(png|jpe?g|webp)$/i.test(file.name || "");
  if (!okType) return fail("Please choose a PNG, JPG or WEBP picture.");
  if (file.size > 5 * 1024 * 1024) return fail(`This picture is ${(file.size / 1048576).toFixed(1)} MB. Please choose one up to 5 MB.`);
  let out = { blob: file, w: 0, h: 0 };
  try { out = await vnShrinkLogo(file); } catch (e) {
    if (e && e.notPicture) return fail("This file can't be read as a picture. Please choose another one.");
    out = { blob: file, w: 0, h: 0 };
  }
  vnRevoke(VN.logo.url);
  let url = ""; try { url = URL.createObjectURL(out.blob); } catch (e) { url = ""; }
  VN.logo = { blob: out.blob, url, removed: false, note: out.w && Math.max(out.w, out.h) < 120
    ? `This logo is small (${out.w} × ${out.h} px): it may look blurry. It is uploaded when you press Save.` : "" };
  vnRenderLogo(); vnChanged();
}
function vnShrinkLogo(file) {
  return new Promise((resolve, reject) => {
    let url; try { url = URL.createObjectURL(file); } catch (e) { reject(e); return; }
    const img = new Image();
    const stop = setTimeout(() => { img.onload = img.onerror = null; vnRevoke(url); reject(new Error("too slow")); }, 8000);
    img.onload = () => {
      clearTimeout(stop);
      try {
        const w0 = img.naturalWidth, h0 = img.naturalHeight;
        if (!w0 || !h0) { vnRevoke(url); reject({ notPicture: true }); return; }
        const k = Math.min(1, 800 / Math.max(w0, h0)), w = Math.round(w0 * k), h = Math.round(h0 * k);
        const c = document.createElement("canvas"); c.width = w; c.height = h;
        const ctx = c.getContext("2d"); if (!ctx) { vnRevoke(url); resolve({ blob: file, w: w0, h: h0 }); return; }
        ctx.drawImage(img, 0, 0, w, h);
        c.toBlob(b => { vnRevoke(url); resolve({ blob: b || file, w: w0, h: h0 }); }, "image/png");
      } catch (e) { vnRevoke(url); resolve({ blob: file, w: img.naturalWidth || 0, h: img.naturalHeight || 0 }); }
    };
    img.onerror = () => { clearTimeout(stop); vnRevoke(url); reject({ notPicture: true }); };
    img.src = url;
  });
}
function vnRemoveLogo() {
  vnRevoke(VN.logo.url);
  VN.logo = { blob: null, url: "", note: "", removed: !!vnEl("pv_logo").value.trim() };
  vnRenderLogo(); vnChanged();
}
async function vnUploadLogo(slug) {
  const fd = new FormData();
  fd.append("file", VN.logo.blob, "logo.png");
  fd.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  fd.append("public_id", `madhur_digitals/brand/vendor_${String(slug || "x").replace(/[^a-z0-9-]+/g, "_")}_logo_${Date.now().toString(36)}`);
  let d;
  try {
    const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, { method: "POST", body: fd });
    d = await res.json();
  } catch (e) { throw new Error("no answer from the picture server. Check the internet connection"); }
  if (!d || !d.secure_url) throw new Error((d && d.error && d.error.message) || "the picture server didn't accept it");
  return d.secure_url;
}

/* ── LIVE BRAND PREVIEW ── */
function vnPreview() {
  const box = vnEl("vnBrandPrev"); if (!box) return;
  const c = vnEl("pv_color").value.trim();
  const col = /^#[0-9a-fA-F]{6}$/.test(c) ? c : "#0d6efd";
  const lvl = vnEl("maxUsersRow").style.display === "none" ? "madhur" : vnEl("pv_branding").value;
  box.style.setProperty("--vn-brand", col);
  box.dataset.level = lvl;
  vnEl("vnPrevName").textContent = vnEl("pv_name").value.trim() || "Vendor name";
  vnEl("vnPrevLevel").textContent = lvl === "white_label" ? "White-label: only the vendor's look" : lvl === "branded" ? "Vendor branded · Powered by Madhur Digitals" : "Madhur Digitals look (logo and colour are kept for later)";
  const url = vnLogoShown();
  const safe = url && (url.startsWith("blob:") || /^https:\/\/[^\s"'<>]+$/i.test(url)) ? url : "";
  vnEl("vnPrevLogo").innerHTML = safe ? `<img src="${esc(safe)}" alt="">` : esc((vnEl("pv_name").value.trim()[0] || "V").toUpperCase());
}

/* ── PANEL ── */
let vnSnap = null;   // what the panel showed when it opened (edit)
function vnState() {
  return {
    name: vnEl("pv_name").value.trim(), contact: vnEl("pv_contact").value.trim(), phone: vnEl("pv_phone").value.trim(),
    email: vnEl("pv_email").value.trim(), color: vnEl("pv_color").value.trim().toLowerCase(),
    logo: VN.logo.url ? "new" : VN.logo.removed ? "" : vnEl("pv_logo").value.trim(),
    max: vnEl("maxUsersRow").style.display === "none" ? "" : vnEl("pv_max_users").value.trim(),
    branding: vnEl("maxUsersRow").style.display === "none" ? "" : vnEl("pv_branding").value
  };
}
const VN_FIELD_NAMES = { name: "Name", contact: "Contact person", phone: "Phone", email: "Email", color: "Brand colour", logo: "Logo", max: "Max users", branding: "Branding" };
function vnDiff() {
  if (!vnSnap) return [];
  const now = vnState(), out = [];
  Object.keys(VN_FIELD_NAMES).forEach(k => {
    if (now[k] === vnSnap[k]) return;
    if (k === "logo") out.push(now.logo === "new" ? "Logo: new picture (uploaded on Save)" : now.logo ? "Logo: changed" : "Logo: removed");
    else out.push(`${VN_FIELD_NAMES[k]}: ${vnSnap[k] || "—"} → ${now[k] || "—"}`);
  });
  return out;
}
function vnChanged() {
  const box = vnEl("vnChanges"); if (!box) return;
  vnEl("vnPanelErr").hidden = true;
  if (!editingId || !vnSnap) { box.hidden = true; return; }
  const d = vnDiff();
  box.hidden = false;
  box.innerHTML = d.length ? `<b>Changes (${d.length}):</b><ul>${d.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : `<span class="vn-muted">No changes yet.</span>`;
}

function fillPopup(v) {
  vnEl("pv_id").value      = v ? v.vendor_id : "";
  vnEl("pv_name").value    = v ? (v.name || "") : "";
  vnEl("pv_contact").value = v ? (v.contact || "") : "";
  vnEl("pv_phone").value   = v ? (v.phone || "") : "";
  vnEl("pv_email").value   = v ? (v.email || "") : "";
  vnEl("pv_logo").value    = v ? (v.logo || "") : "";
  vnRevoke(VN.logo.url); VN.logo = { blob: null, url: "", note: "", removed: false };
  vnEl("pv_slug").value    = v ? (v.slug || "") : "";
  // Add: the username/web name is chosen + the first login is created. Edit: it is fixed (links are shared).
  vnEl("pv_slug").disabled = !!v;
  vnEl("slugLabel").innerText = v ? "Username / web name (fixed)" : "Username (also the web name)";
  vnEl("firstLoginBlock").style.display = v ? "none" : "";
  document.querySelectorAll("#flPerms input").forEach(cb => { cb.checked = cb.defaultChecked; });
  const color = v && /^#[0-9a-fA-F]{6}$/.test(String(v.brand_color)) ? String(v.brand_color).toLowerCase() : "#0d6efd";
  vnEl("pv_color").value      = color;
  vnEl("pv_color_pick").value = color;
  // Max users: only for normal vendors (not Madhur Digitals or Unassigned Schools)
  const special = v && (isPlatform(v) || isHolding(v));
  vnEl("maxUsersRow").style.display = special ? "none" : "";
  const lvl = v ? String(v.branding || "").toLowerCase() : "";
  vnEl("pv_branding").value = ["branded", "white_label"].includes(lvl) ? lvl : "madhur";
  updateBrandingHint();
  vnEl("pv_max_users").value = v && String(v.max_users || "") !== "" ? v.max_users : 2;
  vnEl("vnPanelErr").hidden = true;
  updateSlugHint();
  vnRenderLogo();
  vnPanelLogins(v && !special && !isArchived(v) ? v : null);
}

function openAddPopup() {
  editingId = null;
  vnEl("popupTitle").innerText = "Add Vendor";
  vnEl("saveBtn").innerText    = "Add Vendor";
  vnEl("idRow").style.display  = "none";
  fillPopup(null);
  vnSnap = null; vnChanged();
  openPopup();
}

function openEditPopup(id) {
  const v = allVendors.find(x => String(x.vendor_id) === String(id));
  if (!v) return;
  editingId = String(v.vendor_id);
  vnEl("popupTitle").innerText = `Edit Vendor: ${v.name}`;
  vnEl("saveBtn").innerText    = "Save Changes";
  vnEl("idRow").style.display  = "block";
  fillPopup(v);
  vnSnap = vnState(); vnChanged();
  openPopup();
}

function openPopup() {
  ["loginsPopup", "archivePopup", "restorePopup"].forEach(id => { vnEl(id).style.display = "none"; });
  vnEl("overlay").style.display     = "block";
  vnEl("vendorPopup").style.display = "block";
  document.body.classList.add("vn-locked");
  renderVendors();
  try { vnEl("pv_name").focus(); } catch (e) { /* */ }
}

function closePopup() {
  if (saving) return;
  ["overlay", "vendorPopup", "archivePopup", "restorePopup", "loginsPopup"].forEach(id => {
    vnEl(id).style.display = "none";
  });
  document.body.classList.remove("vn-locked");
  vnEl("nlDonePw").innerText = "";        // a shown password doesn't stay in the page
  dialogVendor = null;
  const was = editingId; editingId = null; vnSnap = null;
  if (was) renderVendors();
}
// Cancel / ✕ / outside click: asks first when something was changed in the panel
async function vnTryClose() {
  if (vnEl("vendorPopup").style.display === "block") {
    const changed = editingId ? vnDiff().length > 0 : !!(vnEl("pv_name").value.trim() || VN.logo.url);
    if (changed && !(await muAsk({ title: "Discard changes?", text: "What you changed here is not saved.", ok: "Discard", cancel: "Keep editing", danger: true }))) return;
  }
  closePopup();
}

function syncColorPicker() {
  const val = vnEl("pv_color").value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(val)) vnEl("pv_color_pick").value = val.toLowerCase();
}

function updateSlugHint() {
  const typed = vnEl("pv_slug").value.trim();
  const slug  = typed ? makeSlug(typed) : makeSlug(vnEl("pv_name").value);
  const hint  = vnEl("slugHint");
  if (typed && !slug) {
    hint.innerText = "Use English letters or numbers.";
  } else if (slug && slug.length < 2 && !vnEl("pv_slug").disabled) {
    hint.innerText = `Will be saved as: ${slug} — too short: use at least 2 letters or numbers.`;
  } else if (slug) {
    hint.innerText = `Will be saved as: ${slug}`;
  } else {
    hint.innerText = vnEl("pv_slug").disabled
      ? "Fixed after creation: the vendor's login and its login link use it."
      : "The vendor's first login and its login link use it. English letters, numbers and dashes.";
  }
}

/* ── USERS SUMMARY INSIDE THE PANEL (edit of a normal vendor); the list itself is in the Users box ── */
function vnPanelLogins(v) {
  const sec = vnEl("vnLoginsSec");
  sec.hidden = !v;
  if (!v) return;
  const owners = ownersOf(v.vendor_id), staff = staffOf(v.vendor_id);
  vnEl("vnLoginsCount").textContent = allUsers
    ? `Users: ${seatText(v)} used — vendor login: ${owners.length ? owners.map(u => u.username).join(", ") : "none"} · staff: ${staff.length}.`
    : "Users could not be loaded.";
  const warn = vnEl("vnOwnerWarn");
  warn.hidden = !allUsers || owners.length === 1;
  warn.textContent = !owners.length ? "⚠ No vendor login. Open users → Create vendor login."
                                    : `⚠ ${owners.length} vendor logins (made before the one-per-vendor rule; they keep working).`;
  vnEl("vnLinkText").textContent = portalLinkFor(v.slug, v.branding);
}
function vnOpenLoginsFromPanel() {
  const id = editingId; if (!id) return;
  if (vnDiff().length) { muSay("Save or discard your changes first, then open users."); return; }
  closePopup(); openLogins(id);
}
async function vnCopyPanelLink(btn) {
  const ok = await copyText(vnEl("vnLinkText").textContent);
  btn.textContent = ok ? "✅ Copied" : "Select + Ctrl+C";
  setTimeout(() => { btn.textContent = "🔗 Copy login link"; }, 1500);
}

/* ── SAVE ── */
async function saveVendor() {
  if (saving) return;
  vnEl("vnPanelErr").hidden = true;

  const data = {
    name:        vnEl("pv_name").value.trim(),
    contact:     vnEl("pv_contact").value.trim(),
    phone:       vnEl("pv_phone").value.trim(),
    email:       vnEl("pv_email").value.trim(),
    logo:        VN.logo.removed ? "" : vnEl("pv_logo").value.trim(),
    brand_color: vnEl("pv_color").value.trim().toLowerCase(),
    slug:        vnEl("pv_slug").value.trim()
  };
  if (vnEl("maxUsersRow").style.display !== "none") {
    data.max_users = vnEl("pv_max_users").value.trim();
    data.branding = vnEl("pv_branding").value;
    if (!/^\d+$/.test(data.max_users) || Number(data.max_users) < 1 || Number(data.max_users) > 999) {
      muSay("Max users must be a whole number from 1 to 999"); return;
    }
  }

  if (!data.name) { muSay("Vendor name is required"); return; }
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) { muSay("Enter a valid email address"); return; }
  if (data.brand_color && !/^#[0-9a-f]{6}$/.test(data.brand_color)) { muSay("Brand color must look like #1a2b3c"); return; }
  if (data.phone && !/^[0-9+()\-\s]{6,20}$/.test(data.phone)) { muSay("Phone can have only numbers, spaces, + - ( ), 6 to 20 long."); return; }
  if (data.slug && !makeSlug(data.slug)) { muSay("Web name must use English letters or numbers"); return; }
  if (!data.slug && !makeSlug(data.name)) { muSay("Enter a web name using English letters or numbers"); return; }
  if (!editingId && makeSlug(data.slug || data.name).length < 2) { muSay("The web name needs at least 2 letters or numbers (it is also the first login's username)."); return; }
  // (edit: the web name is fixed and not sent)

  saving = true;
  const btn = vnEl("saveBtn");
  const btnText = btn.innerText;
  btn.disabled = true;
  btn.innerText = "Saving…";

  try {
    // the logo goes up first; if it can't, nothing is saved
    if (VN.logo.blob) {
      btn.innerText = "Uploading logo…";
      const slugForName = editingId ? (allVendors.find(x => String(x.vendor_id) === editingId) || {}).slug : makeSlug(data.slug || data.name);
      try { data.logo = await vnUploadLogo(slugForName); }
      catch (e) { muSay(`Not saved - the logo could not be uploaded (${e.message}). Try again, or remove the logo.`); return; }
      btn.innerText = "Saving…";
    }
    if (!editingId) {
      data.create_login = true;
      data.login_permissions = [...document.querySelectorAll("#flPerms input:checked")].map(cb => cb.value).join(",");
    }
    if (editingId) delete data.slug;          // fixed after creation
    const res = editingId
      ? await updateVendor(Object.assign({ vendor_id: editingId }, data))
      : await addVendor(data);

    if (handleError(res, "Failed to save vendor")) return;

    if (VN.logo.blob) { vnEl("pv_logo").value = data.logo; vnRevoke(VN.logo.url); VN.logo = { blob: null, url: "", note: "", removed: false }; }
    const wasEdit = editingId;
    saving = false;
    closePopup();
    if (wasEdit) {
      showToast(res.changed ? "Vendor saved" : "No changes to save");
    } else {
      showToast(`Vendor added (web name: ${res.slug})`);
    }
    await loadVendors();
    await loadUsers();
    renderVendors();
    if (!wasEdit && res.login) showVendorLoginCard(res.login.username, res.login.password, res.slug, res.branding);

  } finally {
    saving = false;
    btn.disabled = false;
    btn.innerText = btnText;
  }
}

/* ── SUSPEND / ACTIVATE ── */

// Locks a row while its action runs: the clicked button shows what is happening, the row's other
// buttons are disabled. Returns a function that puts everything back (used if the action fails).
function startBusy(btn, label) {
  if (!btn) return () => {};
  const scope = btn.closest("tr") || btn.parentElement;
  const saved = [...scope.querySelectorAll("button")].map(b => [b, b.innerHTML, b.disabled, b.className]);
  saved.forEach(([b]) => { b.disabled = true; });
  btn.className = btn.className + " btn-busy";
  // P2f.5.2: the ⋮ button keeps its size: only ⏳, the words in its tooltip (the toast tells the result)
  if (btn.classList.contains("vn-more")) {
    const oldTitle = btn.title;
    btn.innerHTML = "⏳"; btn.title = String(label).replace(/^⏳\s*/, ""); btn.setAttribute("aria-busy", "true");
    const back = () => saved.forEach(([b, html, dis, cls]) => { b.innerHTML = html; b.disabled = dis; b.className = cls; });
    return () => { back(); btn.title = oldTitle; btn.removeAttribute("aria-busy"); };
  }
  btn.innerHTML = label;
  return () => saved.forEach(([b, html, dis, cls]) => { b.innerHTML = html; b.disabled = dis; b.className = cls; });
}

// Who a suspension would switch off: active vendor logins + staff, and active logins of its schools
function suspendQuestion(v) {
  const id = String(v.vendor_id);
  const codes = allSchools.filter(s => s.vendor_id === id).map(s => String(s.school).toLowerCase());
  const users = allUsers || [];
  const isActive = u => String(u.active || "").toLowerCase() === "yes";
  const people = users.filter(u => isActive(u) && userVendor(u) === id &&
    ["vendor", "employee"].includes(String(u.role).toLowerCase())).length;
  const schoolLogins = users.filter(u => isActive(u) && String(u.role).toLowerCase() === "school" &&
    String(u.school || "").split(",").map(x => x.trim().replace(/\(\d+\)$/, "").toLowerCase()).every(c => c && codes.includes(c))).length;
  return `Suspend "${v.name}"?\n\n` +
    `This deactivates and logs out ${people} vendor login(s) and staff, and ${schoolLogins} school login(s) of its ${codes.length} school(s).\n` +
    `Their schools and students are kept.\n\n` +
    `Activating the vendor later switches exactly these users back on. You can also activate a single user meanwhile on Users.`;
}

function activateQuestion(v) {
  let n = 0;
  try { n = (JSON.parse(v.suspend_note || "{}").users || []).length; } catch (e) { n = 0; }
  return `Activate "${v.name}" again?\n\n${n} user(s) deactivated by the suspension will be switched back on.\n` +
         `Users deactivated or deleted separately stay as they are.`;
}

async function changeStatus(id, status, btn) {
  const v = allVendors.find(x => String(x.vendor_id) === String(id));
  if (!v) return;

  const question = status === "suspended" ? suspendQuestion(v) : activateQuestion(v);
  const parts = question.split("\n\n");          // first line = the question, the rest = what happens
  if (!(await muAsk({ title: parts[0], text: parts.slice(1).join("\n\n"),
                      ok: status === "suspended" ? "⏸ Suspend" : "▶ Activate", danger: status === "suspended" }))) return;

  const undo = startBusy(btn, status === "suspended" ? "⏳ Suspending…" : "⏳ Activating…");
  const res = await setVendorStatus(id, status);
  if (handleError(res, "Failed to change status")) { undo(); return; }

  showToast(status === "suspended"
    ? `Vendor suspended — ${res.deactivated || 0} user(s) deactivated`
    : `Vendor activated — ${res.reactivated || 0} user(s) switched back on`);
  await loadUsers();
  await loadVendors();
  renderVendors();
}

/* ── BRANDING LEVEL ── */
const BRANDING_HINTS = {
  madhur:      "This vendor's people and schools see the normal Madhur Digitals portal.",
  branded:     "They see the vendor's name, logo and colour, with \"Powered by Madhur Digitals\". The login link shows the vendor's branded page.",
  white_label: "They see only the vendor's name, logo and colour — Madhur Digitals is completely invisible (premium)."
};
function updateBrandingHint() {
  const sel = vnEl("pv_branding");
  vnEl("brandingHint").innerText = BRANDING_HINTS[sel.value] || "";
}

/* ── LOGIN LINK (the right one for the vendor's branding) ── */
async function copyVendorLink(slug, btn, branding) {
  const link = branding === undefined ? new URL("login.html?v=" + encodeURIComponent(slug), window.location.href).href
                                      : portalLinkFor(slug, branding);
  const copied = await copyText(link);
  showToast(copied ? "Login link copied: " + link : "Copy this link: " + link);
}

/* ── USERS OF ONE VENDOR: one vendor login (owner) + staff ── */
let loginsVendor = null;
let creatingLogin = false;
let addMode = "";      // "staff" | "vendor" while the add form is open

function openLogins(id) {
  const v = allVendors.find(x => String(x.vendor_id) === String(id));
  if (!v) return;
  loginsVendor = v;
  vnEl("loginsTitle").innerText = `Users of ${v.name}`;
  vnEl("vnManageOnUsers").href = "manage_users.html?q=" + encodeURIComponent(v.name);
  vnCancelAdd();
  vnEl("newLoginResult").style.display = "none";
  renderLogins();
  vnEl("vendorPopup").style.display = "none";
  vnEl("overlay").style.display     = "block";
  vnEl("loginsPopup").style.display = "block";
}

function renderLogins() {
  const v = loginsVendor;
  const owners = ownersOf(v.vendor_id), staff = staffOf(v.vendor_id);
  const max = maxOf(v), used = owners.length + staff.length;
  vnEl("loginsSeats").innerText = allUsers
    ? `${used}${max !== null ? " of " + max : ""} used: ${owners.length} vendor login + ${staff.length} staff. School logins are not counted.`
    : "Users could not be loaded.";
  const schoolName = code => { const s = allSchools.find(x => x.school.toLowerCase() === code.toLowerCase()); return s ? (s.school_name || s.school) : code; };
  const row = (u, isOwner) => {
    const active = String(u.active).toLowerCase() === "yes";
    const last = u.last_login && !isNaN(new Date(u.last_login)) ? vnWhen(new Date(u.last_login)) : "never logged in";
    const raw = String(u.school || "").trim();
    const where = isOwner || raw === "*" || raw === "" ? "all the vendor's schools"
      : raw.split(",").map(x => schoolName(x.trim().replace(/\(\d+\)$/, ""))).join(", ");
    return `<div class="login-row"><span class="vn-who"><b>${esc(u.username)}</b><small>${esc(where)} · ${esc(last)}</small></span>
            <span class="md-badge md-badge--${active ? "success" : "danger"}">${active ? "Active" : "Inactive"}</span></div>`;
  };
  vnEl("loginsList").innerHTML =
    `<p class="vn-group__h">Vendor login <small>owner</small></p>
     <div class="dlg-list">${owners.length ? owners.map(u => row(u, true)).join("") : `<div class="dlg-item vn-muted">No vendor login.</div>`}</div>
     ${owners.length > 1 ? `<p class="vn-warnline">⚠ ${owners.length} vendor logins: made before the one-per-vendor rule; they keep working.</p>` : ""}
     <p class="vn-group__h">Staff</p>
     <div class="dlg-list">${staff.length ? staff.map(u => row(u, false)).join("") : `<div class="dlg-item vn-muted">No staff yet.</div>`}</div>`;

  // never over Max users (the server refuses too); "Create vendor login" only when there is none
  const full = atLimit(v);
  const addBtn = vnEl("vnAddStaffBtn");
  addBtn.disabled = full || !allUsers;
  addBtn.textContent = full ? `Limit reached (${used} of ${max})` : "＋ Add staff";
  addBtn.title = full ? "All places are used. Raise Max users in Edit to add more."
                      : "Add a staff user: only the schools you tick, student work only";
  const ownerBtn = vnEl("vnAddOwnerBtn");
  ownerBtn.hidden = !allUsers || owners.length > 0;
  ownerBtn.disabled = full;
  ownerBtn.title = full ? "All places are used. Raise Max users in Edit first."
                        : "This vendor has no vendor login. Create one (only admins can).";
}

function vnStartAdd(mode) {
  if (!loginsVendor) return;
  addMode = mode;
  const staff = mode === "staff";
  vnEl("nlFormTitle").innerHTML = staff ? "<b>New staff user</b>" : "<b>New vendor login</b> (the vendor's owner)";
  vnEl("nl_username").value = ""; vnEl("nlErr").textContent = "";
  vnEl("nsSchoolsWrap").hidden = !staff;
  vnEl("nsPerms").hidden = !staff;
  vnEl("nlPerms").hidden = staff;
  document.querySelectorAll("#nsPerms input, #nlPerms input").forEach(cb => { cb.checked = cb.defaultChecked; });
  if (staff) {
    const list = allSchools.filter(x => x.vendor_id === String(loginsVendor.vendor_id));
    vnEl("nsSchools").innerHTML = list.length ? list.map(x =>
      `<label><input type="checkbox" value="${esc(x.school)}(${esc(x.school_id)})"> ${esc(x.school_name || x.school)} <small>${esc(x.school)}</small></label>`).join("")
      : `<p class="md-help">This vendor has no schools yet.</p>`;
    vnEl("nsAll").checked = true; vnStaffAllChanged();
  }
  vnEl("nlCreateBtn").textContent = staff ? "Create staff user" : "Create vendor login";
  vnEl("newLoginForm").hidden = false;
  vnEl("vnBoxActs").hidden = true;
  vnEl("newLoginResult").style.display = "none";
  setTimeout(() => { try { vnEl("nl_username").focus(); } catch (e) { /* */ } }, 0);
}
function vnCancelAdd() {
  addMode = "";
  vnEl("newLoginForm").hidden = true;
  vnEl("vnBoxActs").hidden = false;
}
function vnStaffAllChanged() {
  const all = vnEl("nsAll").checked;
  vnEl("nsSchools").querySelectorAll("input").forEach(i => { i.disabled = all; });
  vnEl("nsSchools").classList.toggle("is-off", all);
}

// = the server's USERNAME_RE (P2f.3)
function vnUsernameProblem(u) {
  if (!u) return "Type a username.";
  if (/\s/.test(u)) return "A username can't have spaces.";
  if (!/^[a-z0-9][a-z0-9._-]{1,39}$/.test(u)) return "Username: 2-40 characters - letters, numbers, dot, dash or underscore, starting with a letter or number.";
  if (allUsers && allUsers.some(x => String(x.username).toLowerCase() === u)) return "This username already exists.";
  return "";
}
function vnLoginNameTyped() {
  const v = vnEl("nl_username").value.trim().toLowerCase();
  vnEl("nlErr").textContent = v ? vnUsernameProblem(v) : "";
}

// Creates a staff user (role employee) or the vendor login, as chosen with the box's buttons
async function createVendorLogin() {
  if (creatingLogin || !loginsVendor || !addMode) return;
  const username = vnEl("nl_username").value.trim().toLowerCase();
  const why = vnUsernameProblem(username);
  if (why) { vnEl("nlErr").textContent = why; return; }
  const staff = addMode === "staff";
  const perms = [...document.querySelectorAll(`#${staff ? "nsPerms" : "nlPerms"} input:checked`)].map(cb => cb.value).join(",");
  if (!perms) { vnEl("nlErr").textContent = "Tick at least one permission."; return; }
  let school = "";
  if (staff) {
    school = vnEl("nsAll").checked ? "*" : [...vnEl("nsSchools").querySelectorAll("input:checked")].map(i => i.value).join(",");
    if (!school) { vnEl("nlErr").textContent = "Tick at least one school, or All of this vendor's schools."; return; }
  }

  creatingLogin = true;
  const btn = vnEl("nlCreateBtn");
  const label = btn.textContent;
  btn.disabled = true; btn.innerText = "Creating…";
  try {
    const res = await addUser({ username: username, password: "", generate_password: true, role: staff ? "employee" : "vendor",
                                school: school, permissions: perms, vendor_id: loginsVendor.vendor_id });
    if (res && res.error && !res.auth_error) { vnEl("nlErr").textContent = res.error; return; }
    if (handleError(res, "Failed to create the user")) return;
    vnEl("nlDoneUser").innerText = res.username;
    vnEl("nlDoneKind").innerText = staff ? "staff" : "vendor login";
    vnEl("nlDonePw").innerText   = res.password || "(set by you)";
    vnEl("nlCopy").innerText     = "📋 Copy";
    vnCancelAdd();
    vnEl("newLoginResult").style.display = "";
    await loadUsers();
    renderLogins();
    renderVendors();
  } finally {
    creatingLogin = false;
    btn.disabled = false; btn.innerText = label;
  }
}

// The link a vendor's people log in with: the vendor's branded page, or the normal Madhur Digitals login
function portalLinkFor(slug, branding) {
  const branded = ["branded", "white_label"].includes(String(branding || "").toLowerCase());
  return new URL(branded ? "login.html?v=" + encodeURIComponent(slug) : "login.html", window.location.href).href;
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (err) { /* fall back */ }
  const tmp = document.createElement("textarea");
  tmp.value = text; document.body.appendChild(tmp); tmp.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
  tmp.remove();
  return ok;
}

// After Add Vendor: the first login, shown ONCE, with the right login link
function showVendorLoginCard(username, password, slug, branding) {
  const link = portalLinkFor(slug, branding);
  const wrap = document.createElement("div");
  wrap.id = "vendorLoginCard";
  wrap.className = "md-overlay vn-dlg";
  wrap.innerHTML = `
    <div class="md-modal" role="dialog" aria-modal="true" aria-labelledby="vlcTitle">
      <div class="md-modal__body">
        <h2 class="md-h2 vn-ok" id="vlcTitle">✅ Vendor created — first login</h2>
        <p>Send these to the vendor. The password is shown <b>only now</b>.</p>
        <div class="vn-cardinfo">
          <div><b>Login:</b> <span id="vlcLink"></span></div>
          <div><b>Username:</b> <span id="vlcUser"></span></div>
          <div><b>Password:</b> <code id="vlcPw"></code></div>
        </div>
        <p class="vn-warn" id="vlcWarn">⚠ Copy it now — it will not be shown again. If it is lost, use Reset password on Users.</p>
      </div>
      <div class="md-modal__foot">
        <button type="button" class="md-btn md-btn--secondary" id="vlcCopy">📋 Copy all</button>
        <button type="button" class="md-btn md-btn--primary" id="vlcClose">Done</button>
      </div>
    </div>`;
  document.body.appendChild(wrap);
  wrap.querySelector("#vlcLink").textContent = link;
  wrap.querySelector("#vlcUser").textContent = username;
  wrap.querySelector("#vlcPw").textContent   = password;
  let copied = false;
  wrap.querySelector("#vlcCopy").onclick = async () => {
    const ok = await copyText(`Login: ${link}\nUsername: ${username}\nPassword: ${password}`);
    if (ok) copied = true;
    wrap.querySelector("#vlcCopy").innerText = ok ? "✅ Copied" : "Select the text + Ctrl+C";
  };
  wrap.querySelector("#vlcClose").onclick = async () => {
    if (copied || await muAsk({ title: "Copied the password?", text: "Have you copied the password? It can't be shown again (you can reset it on Users).", ok: "Yes, close", cancel: "Not yet" })) {
      wrap.querySelector("#vlcPw").textContent = "";
      wrap.remove();
    }
  };
  wrap.querySelector("#vlcCopy").focus();
}

async function copyLoginPassword() {
  const link = loginsVendor ? portalLinkFor(loginsVendor.slug, loginsVendor.branding) : "";
  const text = (link ? "Login: " + link + "\n" : "") +
               "Username: " + vnEl("nlDoneUser").innerText + "\n" +
               "Password: " + vnEl("nlDonePw").innerText;
  const copied = await copyText(text);
  vnEl("nlCopy").innerText = copied ? "✅ Copied" : "Select + Ctrl+C";
}

/* ── ARCHIVE ── */
function openArchive(id) {
  const v = allVendors.find(x => String(x.vendor_id) === String(id));
  if (!v) return;
  dialogVendor = v;

  const schools = allSchools.filter(s => s.vendor_id === String(id));
  const users   = activeUsersOf(id);
  const me      = (sessionStorage.getItem("username") || "").toLowerCase();
  const willOff = users.filter(u => String(u.role).toLowerCase() !== "admin" && String(u.username).toLowerCase() !== me);
  const staysOn = users.filter(u => !willOff.includes(u));

  // Where the schools can go: any vendor that isn't archived and isn't this one. Holding first.
  const targets = allVendors
    .filter(x => !isArchived(x) && String(x.vendor_id) !== String(id))
    .sort((a, b) => (isHolding(b) - isHolding(a)) || (isPlatform(b) - isPlatform(a)) || (Number(a.vendor_id) - Number(b.vendor_id)));
  const holding = targets.find(isHolding);
  const optionLabel = x => esc(x.name) + (isHolding(x) ? " (waiting for a new owner)" : isPlatform(x) ? " (your own schools)" : "");

  let html = "";

  html += `<div class="dlg-section">`;
  if (!schools.length) {
    html += `<p>Owns no schools.</p>`;
  } else {
    html += `<p>Owns <b>${schools.length}</b> school(s). They will be moved, never deleted — their students are not touched:</p>
             <div class="dlg-list">${schools.map(s => `<div class="dlg-item">${esc(s.school_name || s.school)} <span class="why">${esc(s.school)}</span></div>`).join("")}</div>
             <label class="md-label vn-moveto" for="archiveMoveTo">Move them to:</label>
             <select id="archiveMoveTo" class="md-select">${targets.map(x => `<option value="${esc(x.vendor_id)}" ${holding && x === holding ? "selected" : ""}>${optionLabel(x)}</option>`).join("")}</select>`;
  }
  html += `</div>`;

  html += `<div class="dlg-section">`;
  if (!allUsers) {
    html += `<p>Users could not be loaded. The server will still deactivate this vendor's users.</p>`;
  } else if (!users.length) {
    html += `<p>Has no active users.</p>`;
  } else {
    if (willOff.length) {
      html += `<p><b>${willOff.length}</b> user(s) will be deactivated and logged out:</p>
               <div class="dlg-list">${willOff.map(u => `<div class="dlg-item">${esc(u.username)} <span class="why">${esc(u.role)}</span></div>`).join("")}</div>`;
    }
    if (staysOn.length) {
      html += `<p>Stay active (admins and you): ${staysOn.map(u => esc(u.username)).join(", ")}</p>`;
    }
  }
  html += `</div>`;


  vnEl("archiveWhat").innerHTML = [
    `Its <b>${schools.length}</b> school(s) move to the vendor you choose below${holding ? ` (normally <b>${esc(holding.name)}</b>)` : ""}. Students are not touched.`,
    `<b>${allUsers ? willOff.length : "Its"}</b> user(s) are switched off and logged out.`,
    `It leaves the lists (Show → Archived finds it).`,
    `<b>Nothing is deleted.</b> ↩ Restore brings it back; you choose which schools and users return.`
  ].map(x => `<li>${x}</li>`).join("");
  vnEl("archiveTitle").innerText = `Archive "${v.name}"?`;
  vnEl("archiveBody").innerHTML  = html;
  vnEl("vendorPopup").style.display  = "none";
  vnEl("overlay").style.display      = "block";
  vnEl("archivePopup").style.display = "block";
}

async function confirmArchive() {
  if (saving || !dialogVendor) return;
  const v      = dialogVendor;
  const sel    = vnEl("archiveMoveTo");
  const moveTo = sel ? sel.value : "";   // blank = Unassigned Schools (server default)

  saving = true;
  const btn = vnEl("archiveBtn");
  btn.disabled = true; btn.innerText = "Archiving…";
  try {
    const res = await archiveVendor(v.vendor_id, moveTo);
    if (handleError(res, "Failed to archive vendor")) return;
    saving = false;
    closePopup();
    showToast(`Archived "${v.name}": ${res.moved_schools} school(s) moved to ${vendorName(res.moved_to)}, ${res.deactivated_users} user(s) deactivated`);
    await Promise.all([loadVendors(), loadSchoolCounts(), loadUsers()]);
    renderVendors();
  } finally {
    saving = false;
    btn.disabled = false; btn.innerText = "Archive vendor";
  }
}

/* ── RESTORE ── */
function openRestore(id) {
  const v = allVendors.find(x => String(x.vendor_id) === String(id));
  if (!v) return;
  dialogVendor = v;

  let note = {};
  try { note = JSON.parse(v.archive_note || "{}") || {}; } catch (e) { note = {}; }
  const noteSchools = note.schools || [];
  const noteUsers   = note.users || [];
  const movedTo     = String(note.moved_to || "");

  let html = `<div class="dlg-note">Restoring makes the vendor active again. Schools that can go back are ticked — untick any that should stay where they are. Users are only reactivated if you tick them.</div>`;

  html += `<div class="dlg-section">`;
  if (!noteSchools.length) {
    html += `<p>No schools were moved when this vendor was archived.</p>`;
  } else {
    html += `<p>When archived, ${noteSchools.length} school(s) were moved to <b>${esc(note.moved_to_name || vendorName(movedTo))}</b>. Ticked ones will be moved back:</p><div class="dlg-list">`;
    noteSchools.forEach(ns => {
      const cur = allSchools.find(s => s.school_id === String(ns.school_id));
      let why = "";
      if (!cur) why = "school was deleted";
      else if (cur.vendor_id !== movedTo) why = "now with " + vendorName(cur.vendor_id) + " — left there";
      html += why
        ? `<label class="dlg-item disabled"><input type="checkbox" disabled> ${esc(ns.school)} <span class="why">${esc(why)}</span></label>`
        : `<label class="dlg-item"><input type="checkbox" class="rs-school" value="${esc(ns.school_id)}" checked> ${esc(cur.school_name || ns.school)} <span class="why">${esc(ns.school)}</span></label>`;
    });
    html += `</div>`;
  }
  html += `</div>`;

  html += `<div class="dlg-section">`;
  if (!noteUsers.length) {
    html += `<p>No users were deactivated when this vendor was archived.</p>`;
  } else {
    html += `<p>Tick the users to reactivate:</p><div class="dlg-list">`;
    noteUsers.forEach(name => {
      const u = allUsers ? allUsers.find(x => String(x.username).toLowerCase() === String(name).toLowerCase()) : null;
      let why = "";
      if (allUsers && !u) why = "user was deleted";
      else if (u && String(u.active).toLowerCase() === "yes") why = "already active";
      html += why
        ? `<label class="dlg-item disabled"><input type="checkbox" disabled> ${esc(name)} <span class="why">${esc(why)}</span></label>`
        : `<label class="dlg-item"><input type="checkbox" class="rs-user" value="${esc(name)}"> ${esc(name)}</label>`;
    });
    html += `</div>`;
  }
  html += `</div>`;

  vnEl("restoreTitle").innerText = `Restore "${v.name}"?`;
  vnEl("restoreBody").innerHTML  = html;
  vnEl("vendorPopup").style.display  = "none";
  vnEl("overlay").style.display      = "block";
  vnEl("restorePopup").style.display = "block";
}

async function confirmRestore() {
  if (saving || !dialogVendor) return;
  const v       = dialogVendor;
  const schools = [...document.querySelectorAll("#restoreBody .rs-school:checked")].map(c => c.value);
  const users   = [...document.querySelectorAll("#restoreBody .rs-user:checked")].map(c => c.value);

  saving = true;
  const btn = vnEl("restoreBtn");
  btn.disabled = true; btn.innerText = "Restoring…";
  try {
    const res = await restoreVendor(v.vendor_id, schools, users);
    if (handleError(res, "Failed to restore vendor")) return;
    saving = false;
    closePopup();
    showToast(`Restored "${v.name}": ${res.moved_back} school(s) moved back, ${res.reactivated} user(s) reactivated`);
    if (res.skipped && res.skipped.length) muSay("Some items were left as they are:\n\n" + res.skipped.join("\n"), "Restored, with notes");
    await Promise.all([loadVendors(), loadSchoolCounts(), loadUsers()]);
    renderVendors();
  } finally {
    saving = false;
    btn.disabled = false; btn.innerText = "Restore vendor";
  }
}

document.addEventListener("keydown", e => {
  if (e.key !== "Escape" || !vnEl("muDlg").hidden || document.getElementById("vendorLoginCard")) return;
  if (vnEl("vendorPopup").style.display === "block") vnTryClose(); else closePopup();
});

// Logged in again through the "Session expired" box -> load the lists that failed
window.addEventListener("sessionrestored", () => { init(); });

init();
