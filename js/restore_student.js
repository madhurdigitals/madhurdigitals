/* =============================================
   restore_student.js - Restore Records (P2f.7: app look)
   🎓 Students (P2f.6: Deleted_At on their row) | 👩‍🏫 Staff (Status = Deleted in each staff sheet).
   Each tab loads only when it is opened. Newest deleted first. ↩ Restore + ⋮ (👁 View details, 🗑 Delete
   permanently for admins) per row; a bar when records are ticked; questions inside the page (muAsk / muSay);
   honest per-record results; a match with a current record is refused unless "Restore anyway".
   ============================================= */
const RS_IS_ADMIN = sessionStorage.getItem("role") === "admin";
let rsPerms = [];
try { rsPerms = JSON.parse(sessionStorage.getItem("permissions") || "[]") || []; } catch (err) { rsPerms = []; }
const RS_CAN_STAFF = RS_IS_ADMIN || rsPerms.includes("staff");

let rsType = (sessionStorage.getItem("restoreType") === "staff" && RS_CAN_STAFF) ? "staff" : "students";
let rsItems = [];             // { key, id, name, g1, g2, school, schoolName, deletedOn, deletedBy, photo, fields }
let rsSelected = new Set();
let rsSchoolNames = {};
let rsBusy = false;
let rsPanelKey = "";
let rsSchool = sessionStorage.getItem("school") || "";       // P2f.7.1: one school at a time (shared with the other pages)
let rsSchoolList = null;                                     // [{ school, school_id, school_name }] this login may open

const rsEl = id => document.getElementById(id);
const rsEsc = v => String(v === undefined || v === null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// a short message at the bottom (app.css toast)
function showToast(msg, type) {
  const t = rsEl("toast");
  if (!t) return;
  t.innerHTML = '<span class="md-toast__mark"></span><span class="rs-toasttext"></span>';
  t.querySelector(".rs-toasttext").textContent = msg;
  t.className = "md-toast toast " + (type === "error" ? "md-toast--danger toast-error" : "md-toast--success toast-success");
  t.hidden = false; t.style.display = "";
  clearTimeout(t._h);
  t._h = setTimeout(() => { t.hidden = true; }, 4000);
}

function fmtDate(v) {
  if (!v) return "";
  const d = new Date(v);
  return isNaN(d) ? String(v) : d.toLocaleString([], { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/* ── QUESTIONS + MESSAGES INSIDE THE PAGE (same names as Users / Vendors) ── */
// muAsk({ title, text, what: [..], ok, cancel, danger }) -> Promise<boolean>; muSay(text[, title]) -> Promise
function muDialog(o) {
  return new Promise(resolve => {
    const dlg = rsEl("muDlg");
    rsEl("muDlgTitle").textContent = o.title || "";
    rsEl("muDlgTitle").hidden = !o.title;
    rsEl("muDlgText").textContent = o.text || "";
    const what = rsEl("muDlgWhat");
    what.hidden = !(o.what && o.what.length);
    what.innerHTML = (o.what || []).map(x => `<li>${x}</li>`).join("");
    const foot = rsEl("muDlgFoot"); foot.innerHTML = "";
    const back = document.activeElement;
    const done = v => { dlg.hidden = true; document.removeEventListener("keydown", onKey, true); if (back && back.focus) try { back.focus(); } catch (e) { /* */ } resolve(v); };
    const onKey = e => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(false); }
      else if (e.key === "Tab") {           // keep the keyboard inside the dialog
        const f = [...foot.querySelectorAll("button")];
        if (!f.length) return;
        const i = f.indexOf(document.activeElement);
        e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      }
    };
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
function muSay(text, title) { return muDialog({ title: title || "", text, ok: "OK" }); }

// what Restore does, said once for both kinds
function rsRestoreWhat(n) {
  const staff = rsType === "staff";
  return [
    `${n === 1 ? "It comes" : "They come"} back to ${staff ? "the school's staff list" : "the school's lists"} exactly as when deleted` +
      (staff ? " (category, designation, photo)." : " (class, section, photo; a student who had <b>left</b> or <b>passed out</b> comes back that way)."),
    `If ${staff ? "a current staff member" : "a student in school"} looks like the same person, nothing is restored and you are asked first.`,
    `Who restored it and when is recorded.`
  ];
}

/* ── LOAD (only the open tab) ── */
async function rsLoad() {
  rsSelected.clear();
  await rsLoadSchools();
  const nameOf = code => rsSchoolNames[String(code).toLowerCase()] || code;
  const mine = code => String(code).trim().toLowerCase() === String(rsSchool).trim().toLowerCase();
  rsShowSchool();
  if (!rsSchool || !rsSchoolList.some(x => mine(x.school))) {     // none chosen yet (or not one of this login's): choose first
    rsItems = [];
    rsEl("rsBody").innerHTML = `<tr class="rs-emptyrow"><td class="rs-empty" colspan="8">Choose a school to see its deleted records.</td></tr>`;
    rsEl("rsShowing").textContent = "";
    rsUpdateCount();
    if (rsSchoolList.length) changeSchool();
    return;
  }
  rsEl("rsBody").innerHTML = `<tr class="rs-emptyrow"><td class="rs-empty" colspan="8">⏳ Loading…</td></tr>`;

  if (rsType === "staff") {
    const res = await getDeletedStaffList();
    if (!res || res.error) { rsShowLoadError(res); return; }
    rsItems = (res.staff || []).map(s => ({
      key: `${s.school}|${s.staff_id}`, id: s.staff_id, name: s.name, g1: s.category, g2: s.designation,
      school: s.school, schoolName: s.school_name || nameOf(s.school), deletedOn: s.deleted_at, deletedBy: s.deleted_by, photo: s.photo_link || "", fields: null
    })).filter(x => mine(x.school));
  } else {
    const raw = await getDeletedStudentsRaw();
    if (!Array.isArray(raw)) { rsShowLoadError(raw); return; }
    rsItems = raw.slice(1).map(r => {
      let hs = [], row = [];
      try { hs = JSON.parse(r[4] || "[]"); row = JSON.parse(r[5] || "[]"); } catch (err) { /* old rows */ }
      const o = {};
      hs.forEach((h, i) => { o[String(h).toLowerCase()] = row[i]; });
      return { key: String(r[0]), id: String(r[0]), name: o.name || "", g1: o.class || "", g2: o.section || "",
               school: String(r[1]), schoolName: nameOf(r[1]), deletedOn: r[3], deletedBy: r[6] || "", photo: o.photo_link || "",
               fields: hs.map((h, i) => [String(h), row[i]]) };
    }).filter(x => mine(x.school));
  }
  // newest deleted first
  const at = x => { const d = new Date(x.deletedOn); return isNaN(d) ? 0 : d.getTime(); };
  rsItems.reverse();                 // the lists come oldest first; same time = later one first
  rsItems.sort((a, b) => at(b) - at(a));
  rsFillFilters();
  rsRender();
}

function rsShowLoadError(res) {
  rsItems = [];
  rsEl("rsBody").innerHTML = `<tr class="rs-emptyrow"><td class="rs-empty rs-bad" colspan="8">Could not load: ${rsEsc((res && res.error) || "no answer from the server")}</td></tr>`;
  rsEl("rsShowing").textContent = "";
  rsUpdateCount();
}

/* ── LABELS + FILTERS ── */
function rsApplyLabels() {
  const staff = rsType === "staff";
  rsEl("rsHeading").textContent = staff ? "♻️ Restore Staff" : "♻️ Restore Students";
  document.querySelectorAll("#rsTabs button").forEach(b => { const on = b.dataset.type === rsType; b.classList.toggle("on", on); b.setAttribute("aria-selected", on ? "true" : "false"); });
  rsEl("btnPurgeSel").style.display = RS_IS_ADMIN ? "" : "none";
  rsEl("filterGroup1").title = staff ? "Only this category" : "Only this class";
  rsEl("filterGroup2").title = staff ? "Only this designation" : "Only this section";
}

function rsFillFilters() {
  const uniq = arr => [...new Set(arr.filter(v => v !== "" && v !== undefined && v !== null).map(String))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const staff = rsType === "staff";
  const fill = (id, label, values) => {
    const el = rsEl(id), keep = el.value;
    el.innerHTML = `<option value="">${label}</option>` + values.map(v => `<option value="${rsEsc(v)}">${rsEsc(v)}</option>`).join("");
    if (values.includes(keep)) el.value = keep;
  };
  fill("filterGroup1", staff ? "All categories" : "All classes", uniq(rsItems.map(x => x.g1)));
  fill("filterGroup2", staff ? "All designations" : "All sections", uniq(rsItems.map(x => x.g2)));
}

function rsShown() {
  const q  = (rsEl("searchName").value || "").trim().toLowerCase();
  const g1 = rsEl("filterGroup1").value;
  const g2 = rsEl("filterGroup2").value;
  return rsItems.filter(x =>
    (!q || String(x.name).toLowerCase().includes(q) || String(x.id).toLowerCase().includes(q)) &&
    (!g1 || String(x.g1) === g1) && (!g2 || String(x.g2) === g2));
}
function rsFiltered() { return !!((rsEl("searchName").value || "").trim() || rsEl("filterGroup1").value || rsEl("filterGroup2").value); }
function rsClearFilters() { ["searchName", "filterGroup1", "filterGroup2"].forEach(id => { rsEl(id).value = ""; }); rsRender(); }

const rsPhotoUrl = (link, size) => { try { return link && typeof getPhotoUrl === "function" ? getPhotoUrl(link, `w_${size},h_${size},c_fill`) : ""; } catch (e) { return ""; } };
const rsInitials = n => String(n || "?").trim().split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join("").toUpperCase() || "?";
function rsAvatar(x, size) {
  const u = rsPhotoUrl(x.photo, size * 2);
  return u ? `<img class="rs-ava" src="${rsEsc(u)}" alt="" width="${size}" height="${size}" loading="lazy" onerror="this.classList.add('is-broken')">`
           : `<span class="rs-ava rs-ava--none" aria-hidden="true">${rsEsc(rsInitials(x.name))}</span>`;
}

/* ── TABLE ── */
function rsRender() {
  rsCloseMenu(true);
  rsApplyLabels();
  const staff = rsType === "staff";
  rsEl("rsHead").innerHTML = `<tr>
    <th scope="col" class="rs-chk"><input type="checkbox" id="selectAllShown" aria-label="Select every record shown" title="Select every record shown"></th>
    <th scope="col">${staff ? "Staff ID" : "Student ID"}</th><th scope="col">Name</th>
    <th scope="col">${staff ? "Category · Designation" : "Class · Section"}</th>
    <th scope="col">Deleted</th><th scope="col"><span class="md-sr">Actions</span></th></tr>`;
  rsEl("selectAllShown").addEventListener("change", e => {
    rsShown().forEach(x => e.target.checked ? rsSelected.add(x.key) : rsSelected.delete(x.key));
    rsRender();
  });
  const list = rsShown();
  const filtered = rsFiltered();
  rsEl("rsShowing").textContent = rsItems.length ? (filtered ? `Showing ${list.length} of ${rsItems.length}` : `${rsItems.length} deleted`) : "";
  rsEl("rsClear").hidden = !filtered;
  const body = rsEl("rsBody");
  if (!list.length) {
    body.innerHTML = `<tr class="rs-emptyrow"><td colspan="8" class="rs-empty">${rsItems.length ? "No records match the filters." : (staff ? "No deleted staff. Deleted staff show here until they are restored or deleted permanently." : "No deleted students. Deleted students show here until they are restored or deleted permanently.")}</td></tr>`;
  } else {
    body.innerHTML = list.map(x => `<tr data-key="${rsEsc(x.key)}" class="${rsSelected.has(x.key) ? "is-sel" : ""}">
      <td class="rs-chk"><input type="checkbox" class="rsCheck" ${rsSelected.has(x.key) ? "checked" : ""} aria-label="Select ${rsEsc(x.name || x.id)}" title="Select"></td>
      <td class="rs-id">${rsEsc(x.id)}</td>
      <td class="rs-name">${rsAvatar(x, 32)}<span>${rsEsc(x.name) || "<i>no name</i>"}</span></td>
      <td data-label="${staff ? "Category · Designation" : "Class · Section"}">${rsEsc([x.g1, x.g2].filter(v => String(v || "") !== "").join(" · ")) || "-"}</td>
      <td class="rs-del" data-label="Deleted"><span>${rsEsc(fmtDate(x.deletedOn)) || "-"}</span><small>${x.deletedBy ? "by " + rsEsc(x.deletedBy) : ""}</small></td>
      <td class="rs-acts">
        <button type="button" class="md-btn md-btn--secondary md-btn--sm rs-row-btn restore" data-act="restore" title="Put this record back where it was">↩ Restore</button>
        <button type="button" class="md-btn md-btn--ghost md-btn--sm rs-more" data-more="1" aria-haspopup="menu" aria-expanded="false" aria-label="More for ${rsEsc(x.name || x.id)}" title="More: view details${RS_IS_ADMIN ? ", delete permanently" : ""}">⋮</button>
        <div class="rs-menu" role="menu" hidden>
          <button type="button" role="menuitem" data-act="view"><span>👁 View details</span><small>Every field and the photo, before you restore</small></button>
          ${RS_IS_ADMIN ? `<hr><button type="button" role="menuitem" class="rs-menu__danger" data-act="purge"><span>🗑 Delete permanently</span><small>Removes the record and its photo for good</small></button>` : ""}
        </div>
      </td></tr>`).join("");
  }
  rsUpdateCount();
}

function rsUpdateCount() {
  const shownKeys = rsShown().map(x => x.key);
  [...rsSelected].forEach(k => { if (!rsItems.some(x => x.key === k)) rsSelected.delete(k); });
  rsEl("rsCount").textContent = `Selected: ${rsSelected.size}`;
  rsEl("rsSelBar").hidden = !rsSelected.size;
  document.body.classList.toggle("rs-has-sel", rsSelected.size > 0);
  const all = rsEl("selectAllShown");
  if (all) {
    all.checked = shownKeys.length > 0 && shownKeys.every(k => rsSelected.has(k));
    all.indeterminate = !all.checked && shownKeys.some(k => rsSelected.has(k));
  }
  rsEl("btnRestoreSel").disabled = rsBusy || !rsSelected.size;
  rsEl("btnPurgeSel").disabled = rsBusy || !rsSelected.size;
  rsEl("btnRestoreSel").textContent = rsSelected.size > 1 ? `↩ Restore ${rsSelected.size}` : "↩ Restore";
}

/* ── ⋮ MENU (stays in its row; placed beside its button, above everything) ── */
let rsMenuOpen = null;
function rsToggleMenu(btn) {
  const menu = btn.parentElement.querySelector(".rs-menu");
  if (rsMenuOpen === menu) { rsCloseMenu(); return; }
  rsCloseMenu(true);
  menu.hidden = false; btn.setAttribute("aria-expanded", "true"); rsMenuOpen = menu; menu._btn = btn;
  rsPlaceMenu();
  const first = menu.querySelector('[role="menuitem"]'); if (first) try { first.focus(); } catch (e) { /* */ }
}
function rsPlaceMenu() {
  const menu = rsMenuOpen, btn = menu && menu._btn; if (!menu || !btn || !btn.getBoundingClientRect) return;
  const r = btn.getBoundingClientRect();
  if (r.bottom < 0 || r.top > window.innerHeight) { rsCloseMenu(true); return; }
  const mw = menu.offsetWidth || 260, mh = menu.offsetHeight || 140;
  menu.style.left = Math.max(8, Math.min(r.right - mw, window.innerWidth - mw - 8)) + "px";
  menu.style.top = ((r.bottom + 4 + mh > window.innerHeight - 8 && r.top - 4 - mh > 8) ? r.top - 4 - mh : r.bottom + 4) + "px";
}
function rsCloseMenu(quiet) {
  if (!rsMenuOpen) return;
  const menu = rsMenuOpen, btn = menu._btn; rsMenuOpen = null; menu.hidden = true;
  if (btn) { btn.setAttribute("aria-expanded", "false"); if (!quiet) try { btn.focus(); } catch (e) { /* */ } }
}
window.addEventListener("scroll", () => { if (rsMenuOpen) rsPlaceMenu(); }, true);
window.addEventListener("resize", () => { if (rsMenuOpen) rsPlaceMenu(); });

/* ── ACTIONS (chunks of 25, honest per-record results) ── */
async function rsRun(keys, purge, force) {
  if (rsBusy || !keys.length) return;
  rsBusy = true; rsUpdateCount();
  const staff = rsType === "staff";
  const prog = rsEl("rsProgress"), result = rsEl("rsResult");
  result.style.display = "none"; prog.style.display = "block";
  const ok = [], failed = [];
  for (let i = 0; i < keys.length; i += 25) {
    const chunk = keys.slice(i, i + 25);
    prog.textContent = `⏳ ${purge ? "Deleting" : "Restoring"} ${Math.min(i + chunk.length, keys.length)} of ${keys.length}…`;
    let res;
    if (staff) res = purge ? await purgeStaffMany(chunk) : await restoreStaffMany(chunk, force);
    else       res = purge ? await purgeStudentsMany(chunk) : await restoreStudentsMany(chunk, force);
    if (!res || res.error || !Array.isArray(res.results)) {
      chunk.forEach(k => failed.push({ k, why: (res && res.error) || "no answer from the server" }));
      continue;
    }
    res.results.forEach((r, j) => {
      const k = chunk[j];
      if (r.ok) {
        ok.push(k);
        if (purge && r.photo_link) { try { deleteCloudinaryPhoto(String(r.photo_link).split("|")[0]); } catch (err) { /* best effort */ } }
      } else failed.push({ k, why: r.error || "failed", dup: r.error_code === "possible_duplicate" });
    });
  }
  prog.style.display = "none";
  rsBusy = false;
  const label = k => { const x = rsItems.find(y => y.key === k); return x ? `${x.id} ${x.name}` : k; };
  const verb = purge ? "Deleted permanently" : "Restored";
  result.className = "rs-result " + (failed.length ? "bad" : "ok");
  result.innerHTML = `<b>✓ ${verb}: ${ok.length}</b>` + (failed.length ? ` · <b>❌ Not done: ${failed.length}</b><ul>` +
    failed.map(f => `<li>${rsEsc(label(f.k))} — ${rsEsc(f.why)}</li>`).join("") + "</ul>" : "");
  // P2f.6 / P2f.6.2: records that match a current one were not restored; the person may restore them anyway
  const dupKeys = failed.filter(f => f.dup).map(f => f.k);
  if (dupKeys.length && !purge) {
    result.innerHTML += `<div class="rs-dup">⚠ ${dupKeys.length} not restored because ${staff ? "a current staff member" : "a student in school"} looks like the same person.
      Delete that record first, or restore anyway (both will stay).
      <button type="button" class="md-btn md-btn--secondary md-btn--sm" id="rsForce">↩ Restore anyway (${dupKeys.length})</button></div>`;
    rsEl("rsForce").onclick = async () => {
      if (!await muAsk({ title: `Restore ${dupKeys.length} anyway?`, text: "Both records will stay in the school's list. You can delete one of them later.", ok: "Restore anyway" })) return;
      rsRun(dupKeys, false, true);
    };
  }
  result.style.display = "block";
  showToast(`${verb}: ${ok.length}` + (failed.length ? ` · ${failed.length} not done` : ""), failed.length ? "error" : "success");
  ok.forEach(k => rsSelected.delete(k));
  if (ok.length && rsPanelKey && ok.includes(rsPanelKey)) rsClosePanel();
  await rsLoad();
}

async function rsAskRestore(keys) {
  if (!keys.length || rsBusy) return;
  const one = keys.length === 1 && rsItems.find(x => x.key === keys[0]);
  const ok = await muAsk({ title: one ? `Restore ${one.id} — ${one.name}?` : `Restore ${keys.length} selected record(s)?`,
                           what: rsRestoreWhat(keys.length), ok: "↩ Restore" });
  if (ok) rsRun(keys, false);
}

function rsConfirmPurge(keys) {
  if (!RS_IS_ADMIN || !keys.length) return;
  const list = keys.map(k => rsItems.find(x => x.key === k)).filter(Boolean);
  rsEl("rsConfirmText").textContent =
    `You are about to delete ${list.length} ${rsType === "staff" ? "staff record(s)" : "student record(s)"} permanently:`;
  rsEl("rsConfirmList").innerHTML = list.slice(0, 15).map(x => `<li>${rsEsc(x.id)} — ${rsEsc(x.name)} (${rsEsc(x.schoolName)})</li>`).join("")
    + (list.length > 15 ? `<li>… and ${list.length - 15} more</li>` : "");
  const dlg = rsEl("rsConfirm"), input = rsEl("rsConfirmInput"), go = rsEl("rsConfirmGo");
  const back = document.activeElement;
  input.value = ""; go.disabled = true;
  const close = () => { dlg.hidden = true; document.removeEventListener("keydown", onKey, true); if (back && back.focus) try { back.focus(); } catch (e) { /* */ } };
  const onKey = e => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === "Tab") {
      const f = [input, rsEl("rsConfirmCancel"), go].filter(x => !x.disabled);
      const i = f.indexOf(document.activeElement);
      e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  };
  input.oninput = () => { go.disabled = input.value.trim() !== "DELETE"; };
  go.onclick = () => { close(); rsRun(keys, true); };
  rsEl("rsConfirmCancel").onclick = close;
  dlg.hidden = false;
  document.addEventListener("keydown", onKey, true);
  try { input.focus(); } catch (e) { /* */ }
}

/* ── DETAILS (read-only side panel) ── */
const RS_SKIP_FIELDS = ["photo_id", "photo_link", "updated_by"];
function rsNice(v) {
  if (v === undefined || v === null || v === "") return "";
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) { const d = new Date(s); if (!isNaN(d)) return d.toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" }); }
  return s;
}
const RS_LABELS = { timestamp: "Added on", added_by: "Added by", added_via: "Added via" };
const rsLabel = k => RS_LABELS[String(k).trim().toLowerCase().replace(/\s+/g, "_")] || String(k).replace(/_/g, " ");
async function rsOpenPanel(key) {
  const x = rsItems.find(y => y.key === key); if (!x) return;
  rsPanelKey = key;
  rsEl("rsPanelTitle").textContent = `${x.id} — ${x.name || "no name"}`;
  const head = `<div class="rs-panel__top">${rsAvatar(x, 96)}<div><b>${rsEsc(x.name)}</b><span>${rsEsc(x.schoolName)}</span>
     <span class="rs-panel__del">Deleted ${rsEsc(fmtDate(x.deletedOn))}${x.deletedBy ? " by " + rsEsc(x.deletedBy) : ""}</span></div></div>`;
  rsEl("rsPanelBody").innerHTML = head + `<p class="rs-muted">⏳ Loading details…</p>`;
  rsEl("rsPanelRestore").disabled = rsBusy;
  rsEl("rsScrim").hidden = false; rsEl("rsPanel").hidden = false;
  document.body.classList.add("rs-locked");
  setTimeout(() => { try { rsEl("rsPanelClose").focus(); } catch (e) { /* */ } }, 0);

  let fields = x.fields;
  if (!fields && rsType === "staff") {      // staff: the full row from the school's staff sheet (deleted ones included)
    try {
      const raw = await getStaff(x.school, true);
      if (Array.isArray(raw)) {
        const h = raw[0], row = raw.slice(1).find(r => String(r[0]) === String(x.id));
        if (row) fields = h.map((k, i) => [String(k), row[i]]);
      }
    } catch (e) { /* shown below */ }
  }
  if (rsPanelKey !== key) return;
  const skip = k => RS_SKIP_FIELDS.includes(String(k).trim().toLowerCase().replace(/\s+/g, "_")) ||
                    /^(status|deleted_at|deleted_by|restored_at|restored_by)$/i.test(String(k).trim().replace(/\s+/g, "_"));
  const rows = (fields || []).filter(([k]) => !skip(k));
  rsEl("rsPanelBody").innerHTML = head + (rows.length
    ? `<dl class="rs-fields">${rows.map(([k, v]) => `<dt>${rsEsc(rsLabel(k))}</dt><dd>${rsEsc(rsNice(v)) || '<span class="rs-muted">Missing</span>'}</dd>`).join("")}</dl>`
    : `<p class="rs-muted">The other details could not be loaded.</p>`) +
    `<ul class="rs-what">${rsRestoreWhat(1).map(t => `<li>${t}</li>`).join("")}</ul>`;
}
function rsClosePanel() {
  rsPanelKey = "";
  rsEl("rsPanel").hidden = true; rsEl("rsScrim").hidden = true;
  document.body.classList.remove("rs-locked");
}

/* ── SCHOOL (P2f.7.1, like Records / Photos): only the schools this login may open (getSchools is scoped) ── */
async function rsLoadSchools() {
  if (rsSchoolList) return;
  rsSchoolList = [];
  try {
    const raw = await getSchools();
    if (Array.isArray(raw) && raw.length) {
      const h = raw[0];
      raw.slice(1).forEach(r => {
        const o = {}; h.forEach((k, i) => o[k] = r[i]);
        if (String(o.school || "").trim() === "") return;
        rsSchoolNames[String(o.school).toLowerCase()] = o.school_name || o.school;
        rsSchoolList.push({ school: String(o.school), school_id: o.school_id, school_name: o.school_name || o.school });
      });
    }
  } catch (err) { /* the chooser says so */ }
  rsSchoolList.sort((a, b) => String(a.school_name).localeCompare(String(b.school_name)));
  const dd = rsEl("schoolSelect");
  dd.innerHTML = rsSchoolList.length
    ? `<option value="">Select School</option>` + rsSchoolList.map(x => `<option value="${rsEsc(x.school)}" data-id="${rsEsc(x.school_id)}">${rsEsc(x.school_name)}</option>`).join("")
    : `<option value="">No schools found</option>`;
}
function rsShowSchool() {
  const x = (rsSchoolList || []).find(y => y.school.toLowerCase() === String(rsSchool).toLowerCase());
  const name = x ? x.school_name : (rsSchool ? (sessionStorage.getItem("school_name") || rsSchool) : "not chosen");
  rsEl("schoolName").textContent = name;
  rsEl("schoolNameTop").textContent = name;
  const dd = rsEl("schoolSelect");
  if (x) dd.value = x.school;
}
function changeSchool(ev) {
  if (ev && ev.stopPropagation) ev.stopPropagation();
  rsEl("rsSchoolErr").textContent = "";
  rsEl("schoolBox").classList.add("active");
  setTimeout(() => { try { rsEl("schoolSelect").focus(); } catch (e) { /* */ } }, 0);
}
function hideSchoolSelector() { rsEl("schoolBox").classList.remove("active"); }
function applySchoolChange() {
  const dd = rsEl("schoolSelect"), opt = dd.options[dd.selectedIndex];
  const code = opt ? opt.value : "";
  if (!code) { rsEl("rsSchoolErr").textContent = "Please select a school."; return; }
  if (rsBusy) return;
  sessionStorage.setItem("school", code);
  sessionStorage.setItem("school_name", opt.textContent.trim());
  sessionStorage.setItem("school_id", opt.getAttribute("data-id") || "");
  rsSchool = code;
  hideSchoolSelector();
  ["searchName", "filterGroup1", "filterGroup2"].forEach(id => { rsEl(id).value = ""; });
  rsEl("rsResult").style.display = "none";
  rsClosePanel();
  rsLoad();
}
// the chooser also closes with a click outside it, or Esc
document.addEventListener("click", e => {
  const box = rsEl("schoolBox");
  if (!box.classList.contains("active")) return;
  if (box.querySelector(".md-modal").contains(e.target) || (e.target.closest && e.target.closest("[onclick*='changeSchool']"))) return;
  hideSchoolSelector();
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && rsEl("schoolBox").classList.contains("active")) { e.stopPropagation(); hideSchoolSelector(); }
}, true);

/* ── EVENTS ── */
rsEl("rsBody").addEventListener("click", e => {
  const tr = e.target.closest("tr[data-key]");
  if (!tr) return;
  const key = tr.getAttribute("data-key");
  if (e.target.classList.contains("rsCheck")) {
    e.target.checked ? rsSelected.add(key) : rsSelected.delete(key);
    tr.classList.toggle("is-sel", e.target.checked);
    rsUpdateCount();
    return;
  }
  const more = e.target.closest("[data-more]");
  if (more) { rsToggleMenu(more); return; }
  const b = e.target.closest("button[data-act]");
  if (!b || rsBusy) return;
  rsCloseMenu(true);
  if (b.dataset.act === "restore") rsAskRestore([key]);
  else if (b.dataset.act === "view") rsOpenPanel(key);
  else if (b.dataset.act === "purge") rsConfirmPurge([key]);
});
document.addEventListener("click", e => {
  if (rsMenuOpen && !(e.target.closest && (e.target.closest(".rs-menu") || e.target.closest("[data-more]")))) rsCloseMenu(true);
});
document.addEventListener("keydown", e => {
  if (rsMenuOpen) {
    const items = [...rsMenuOpen.querySelectorAll('[role="menuitem"]')];
    const i = items.indexOf(document.activeElement);
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); rsCloseMenu(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (e.key === "Tab") rsCloseMenu(true);
    return;
  }
  if (e.key === "Escape" && !rsEl("rsPanel").hidden && rsEl("muDlg").hidden && rsEl("rsConfirm").hidden) rsClosePanel();
});
rsEl("btnRestoreSel").addEventListener("click", () => rsAskRestore([...rsSelected]));
rsEl("btnPurgeSel").addEventListener("click", () => rsConfirmPurge([...rsSelected]));
rsEl("rsSelClear").addEventListener("click", () => { rsSelected.clear(); rsRender(); });
rsEl("rsClear").addEventListener("click", rsClearFilters);
rsEl("searchName").addEventListener("input", rsRender);
["filterGroup1", "filterGroup2"].forEach(id => rsEl(id).addEventListener("change", rsRender));
rsEl("rsPanelClose").addEventListener("click", rsClosePanel);
rsEl("rsPanelCancel").addEventListener("click", rsClosePanel);
rsEl("rsScrim").addEventListener("click", rsClosePanel);
rsEl("rsPanelRestore").addEventListener("click", () => { if (rsPanelKey) rsAskRestore([rsPanelKey]); });
rsEl("rsTabs").addEventListener("click", e => {
  const b = e.target.closest("button[data-type]");
  if (!b || b.dataset.type === rsType || rsBusy) return;
  rsType = b.dataset.type;
  sessionStorage.setItem("restoreType", rsType);
  ["searchName", "filterGroup1", "filterGroup2"].forEach(id => { rsEl(id).value = ""; });
  rsEl("rsResult").style.display = "none";
  rsClosePanel();
  rsLoad();
});

rsEl("rsTabs").style.display = RS_CAN_STAFF ? "flex" : "none";
rsApplyLabels();
rsLoad();
