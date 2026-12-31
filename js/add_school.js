/* add_school.js — P2f.3: Add school in 5 steps.
   1 Details · 2 Fields · 3 Cards · 4 School login · 5 Check & create.
   Next checks the step; Back keeps everything; nothing is saved until "➕ Add School" on step 5.
   Kept from the old page (other pages' tests and habits use them): the element IDs, submitSchool, clearForm,
   showLoginCard, showToast, the chip functions, loadVendorOptions, loadDesignChoices, getSelectedPermissions. */

const asStr = v => String(v === undefined || v === null ? "" : v);
function escHtml(v) {
  return asStr(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
const asEl = id => document.getElementById(id);
const asLooseKey = s => asStr(s).toLowerCase().replace(/[^a-z0-9\u0080-\uffff]/g, "");          // = the server's fieldLooseKey
const asNormKey = s => asStr(s).toLowerCase().replace(/[^a-z0-9]/g, "_").replace(/_+/g, "_");    // = the server's normalizeKey
const asCap = f => { f = asStr(f).trim().replace(/\s+/g, " "); return f ? f.charAt(0).toUpperCase() + f.slice(1) : f; };
const asIsAdmin = () => sessionStorage.getItem("role") === "admin";

const AS_TITLES = ["", "Details", "Fields", "Cards", "School login", "Check & create"];
const AS = {
  step: 1, dirty: false, created: false, leaveTo: "",
  codeAuto: true,                                   // the code follows the name until the operator types one
  check: { code: "", state: "", reason: "" },       // live code check: "" | "checking" | "free" | "taken" | "unknown"
  checkTimer: 0,
  logo: { blob: null, url: "", note: "" }           // chosen here, uploaded when the school is created
};
function asDirty() { if (!AS.created) AS.dirty = true; }

/* ── FIELD CHIPS ── */
const DEFAULT_FIELD_CHIPS = ["Name", "Father's Name", "Class", "Section", "DOB", "Phone", "Address"];
const STUDENT_QUICK = ["Mother's Name", "Blood Group", "Admission No.", "Roll No.", "Guardian Name", "Alternate Phone", "Bus Route", "House"];
const STAFF_FIXED_CHIPS   = ["Name", "Category", "Designation"];
const STAFF_DEFAULT_CHIPS = ["Father's/Husband's Name", "DOB", "Phone", "Address", "Blood Group", "Employee ID"];
const STAFF_QUICK = ["Qualification", "Joining Date", "Department", "Email", "Alternate Phone"];
// the sheet's own columns (= the server's SCHOOL_RESERVED_FIELD_NAMES)
const AS_RESERVED = ["Student_ID", "Staff_ID", "Photo_ID", "Photo_Link", "Timestamp", "Added_By", "Added_Via", "Updated_By",
  "Student_Status", "Status_Session", "Status_Changed_At", "Status_Changed_By"].map(asLooseKey);
const AS_MAX_FIELDS = 60;

let fieldChips = [];   // [{ label, active, custom }]
let staffChips = [];

function chipsHtml(kind, list) {
  return list.map((c, i) => `<span class="as-chipwrap"><button type="button" class="as-chip field-chip${c.active ? " active" : ""}${c.custom ? " is-new" : ""}"
      data-chip="${kind}" data-i="${i}" aria-pressed="${c.active ? "true" : "false"}"
      title="${c.active ? "Included - tap to leave it out" : "Left out - tap to include"}"><span class="as-chip__tick" aria-hidden="true">${c.active ? "✓" : "+"}</span>${escHtml(c.label)}</button>${
      c.custom ? `<button type="button" class="as-chip__x remove-x" data-chipx="${kind}" data-i="${i}" aria-label="Remove ${escHtml(c.label)}">✕</button>` : ""}</span>`).join("");
}
function quickHtml(kind, quick, list, fixed) {
  const have = new Set(list.map(c => asLooseKey(c.label)).concat((fixed || []).map(asLooseKey)));
  const left = quick.filter(q => !have.has(asLooseKey(q)));
  return left.length ? `<span class="as-quick__lbl">Quick add:</span>` +
    left.map(q => `<button type="button" class="as-qbtn" data-quick="${kind}" data-label="${escHtml(q)}">+ ${escHtml(q)}</button>`).join("") : "";
}

function resetFieldChips() {
  fieldChips = DEFAULT_FIELD_CHIPS.map(label => ({ label, active: true, custom: false }));
  renderFieldChips();
}
function renderFieldChips() {
  asEl("fieldChipWrap").innerHTML = chipsHtml("student", fieldChips);
  asEl("asStudentQuick").innerHTML = quickHtml("student", STUDENT_QUICK, fieldChips);
  syncFieldsInput();
}
function toggleFieldChip(i) {
  if (!fieldChips[i]) return;
  fieldChips[i].active = !fieldChips[i].active;
  asFieldMsg("student", ""); asDirty(); renderFieldChips(); asFocusChip("student", i);
}
function removeFieldChip(i) { fieldChips.splice(i, 1); asDirty(); renderFieldChips(); }
function addCustomFieldChip() { asAddField("student", asEl("customFieldInput").value); }
function syncFieldsInput() {
  asEl("fields").value = fieldChips.filter(c => c.active).map(c => c.label).join(",");
  asKeyFieldWarn();
}

/* ── STAFF FIELDS ── */
function resetStaffChips() {
  staffChips = STAFF_DEFAULT_CHIPS.map(label => ({ label, active: true, custom: false }));
  asEl("staffEnabled").checked = false;
  toggleStaffSection();
  renderStaffChips();
}
function toggleStaffSection() {
  asEl("staffSection").style.display = asEl("staffEnabled").checked ? "" : "none";
  asDirty();
}
function renderStaffChips() {
  const fixed = STAFF_FIXED_CHIPS.map(l => `<span class="as-chip field-chip active is-fixed" title="Always included">🔒 ${escHtml(l)}</span>`).join("");
  asEl("staffChipWrap").innerHTML = fixed + chipsHtml("staff", staffChips);
  asEl("asStaffQuick").innerHTML = quickHtml("staff", STAFF_QUICK, staffChips, STAFF_FIXED_CHIPS);
  asEl("staff_fields").value = staffChips.filter(c => c.active).map(c => c.label).join(",");
}
function toggleStaffChip(i) {
  if (!staffChips[i]) return;
  staffChips[i].active = !staffChips[i].active;
  asFieldMsg("staff", ""); asDirty(); renderStaffChips(); asFocusChip("staff", i);
}
function removeStaffChip(i) { staffChips.splice(i, 1); asDirty(); renderStaffChips(); }
function addStaffChip() { asAddField("staff", asEl("staffCustomInput").value); }

function asFocusChip(kind, i) {
  const b = document.querySelector(`[data-chip="${kind}"][data-i="${i}"]`); if (b) b.focus();
}
function asFieldMsg(kind, msg) { const e = asEl(kind === "staff" ? "asStaffErr" : "asFieldErr"); if (e) e.textContent = msg || ""; }

// the same rules as the server (schoolFieldsProblem); "" = fine
function asFieldProblem(label, kind) {
  const f = asStr(label).trim(), k = asLooseKey(f);
  const list = kind === "staff" ? staffChips : fieldChips;
  if (!f) return "Type the field's name first.";
  if (f.includes(",")) return "A field name can't contain a comma.";
  if (f.length > 40) return "A field name can have 40 letters at most.";
  if (/^[=+\-@]/.test(f)) return "A field name can't start with = + - or @.";
  if (/[<>"\\\t\r\n]/.test(f)) return "A field name can't contain < > \" or \\.";
  if (!/[A-Za-z0-9\u0080-\uFFFF]/.test(f)) return "A field name needs letters or numbers.";
  if (AS_RESERVED.includes(k)) return `"${f}" is the name of one of the sheet's own columns. Please choose another name.`;
  if (kind === "staff" && STAFF_FIXED_CHIPS.some(x => asLooseKey(x) === k)) return `${f} is always included for staff.`;
  const same = list.find(c => asLooseKey(c.label) === k);
  if (same) return same.active ? `"${same.label}" is already a field.` : "";
  if (list.filter(c => c.active).length >= AS_MAX_FIELDS) return `A school can have at most ${AS_MAX_FIELDS} fields.`;
  return "";
}
function asAddField(kind, raw) {
  const inp = asEl(kind === "staff" ? "staffCustomInput" : "customFieldInput");
  const list = kind === "staff" ? staffChips : fieldChips;
  const label = asCap(raw);
  const why = asFieldProblem(label, kind);
  if (why) {
    asFieldMsg(kind, why);
    if (/already a field/.test(why)) showToast("That field already exists");
    if (inp) inp.focus();
    return false;
  }
  const left = list.find(c => asLooseKey(c.label) === asLooseKey(label));
  if (left) left.active = true;                       // it was left out: put it back
  else list.push({ label, active: true, custom: true });
  if (inp && asLooseKey(inp.value) === asLooseKey(label)) inp.value = "";
  asFieldMsg(kind, ""); asDirty();
  if (kind === "staff") renderStaffChips(); else renderFieldChips();
  return true;
}
// Name is needed; Class / Section only warned about
function asHasStudentName() { return fieldChips.some(c => c.active && ["name", "student_name"].includes(asNormKey(c.label))); }
function asKeyFieldWarn() {
  const el = asEl("asFieldWarn"); if (!el) return;
  const on = new Set(fieldChips.filter(c => c.active).map(c => asNormKey(c.label)));
  const miss = [["Class", "class"], ["Section", "section"]].filter(([, k]) => !on.has(k)).map(([l]) => l);
  el.textContent = miss.length ? `${miss.join(" and ")} ${miss.length === 1 ? "is" : "are"} left out: lists, class-wise printing and promotion use ${miss.length === 1 ? "it" : "them"}.` : "";
}

// one click handler for chips, ✕ and quick-add (labels are never put into onclick code)
document.addEventListener("click", e => {
  const t = e.target.closest ? e.target : null; if (!t) return;
  const x = t.closest("[data-chipx]");
  if (x) { const i = Number(x.dataset.i); if (x.dataset.chipx === "staff") removeStaffChip(i); else removeFieldChip(i); return; }
  const c = t.closest("[data-chip]");
  if (c) { const i = Number(c.dataset.i); if (c.dataset.chip === "staff") toggleStaffChip(i); else toggleFieldChip(i); return; }
  const q = t.closest("[data-quick]");
  if (q) { asAddField(q.dataset.quick, q.dataset.label); return; }
  const g = t.closest("[data-go]");
  if (g) { asGoTo(Number(g.dataset.go)); return; }
});

/* ── VENDOR (owner) ── */
function iCanManageVendors() {
  return getRole() === "admin" && getPermissions().includes("vendors");
}
// New schools can go to any active or suspended vendor - never an archived one, and never
// "Unassigned Schools" (a new school always needs a real owner).
async function loadVendorOptions() {
  if (!iCanManageVendors()) return;             // row stays hidden, server uses Madhur Digitals
  const res = await getVendors();
  if (!res || res.error || !Array.isArray(res.vendors)) return;
  const list = res.vendors.filter(v =>
      String(v.status || "").toLowerCase() !== "archived" &&
      String(v.kind || "").toLowerCase() !== "holding")
    .sort((a, b) => Number(a.vendor_id) - Number(b.vendor_id));
  if (!list.length) return;
  const sel = asEl("vendor_id");
  sel.innerHTML = list.map(v => {
    const tag = String(v.vendor_id) === "1" ? " (your own schools)"
              : String(v.status).toLowerCase() === "suspended" ? " (suspended)" : "";
    return `<option value="${escHtml(v.vendor_id)}">${escHtml(v.name)}${tag}</option>`;
  }).join("");
  sel.value = "1";
  asEl("vendorRow").style.display = "";
}
asEl("vendor_id").addEventListener("change", () => { asDirty(); loadDesignChoices(); });

/* ── CARD DESIGNS (T1c.1): the Template Builder 2.0 design each card type prints with; "None yet" is fine ── */
const designPicker = mdDesignPicker(asEl("designPicker"), {
  schoolInfo: () => ({ school_name: asEl("school_name").value.trim(), address: asEl("address").value.trim(),
    contact: asEl("contact").value.trim(), logo: AS.logo.url || asEl("logo").value.trim(),
    card_color: asEl("card_color").value, card_sides: asEl("card_sides").value }),
  isActive: () => AS.step === 3 && !AS.created     // coming back to this tab refreshes the list only while on Cards
});
function loadDesignChoices() {   // a new school has no own designs yet: the chosen vendor's designs for all its schools
  const vendorShown = asEl("vendorRow").style.display !== "none";
  return designPicker.load("", vendorShown ? (asEl("vendor_id").value || "1") : "");
}
asEl("designPicker").addEventListener("change", () => asDirty());
loadDesignChoices();

/* ── NAME + CODE ── */
const AS_CODE_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{1,19}$/;   // = the server's SCHOOL_CODE_RE
function asCodeProblem(code) {
  code = asStr(code);
  if (!code.trim()) return "Type a school code.";
  if (/\s/.test(code)) return "A school code can't have spaces.";
  if (code.length < 2) return "A school code needs at least 2 letters or numbers.";
  if (code.length > 20) return "A school code can have 20 letters at most.";
  if (!AS_CODE_RE.test(code)) return "A school code can have only letters, numbers, - and _, starting with a letter or number.";
  return "";
}
// "Cosmopolitan Public School" -> "CPS"; "St. Mary's Convent" -> "SMC"; one word -> its first 4 letters
function asSuggestCode(name) {
  const skip = new Set(["of", "the", "and"]);
  const words = asStr(name).replace(/['’]/g, "").split(/[^A-Za-z0-9]+/).filter(w => w && !skip.has(w.toLowerCase()));
  let code = words.length > 1 ? words.map(w => /^\d+$/.test(w) ? w : w[0]).join("") : (words[0] || "").slice(0, 4);
  code = code.toUpperCase().slice(0, 20);
  return code.length >= 2 ? code : "";
}
function asNameTyped() {
  asDirty();
  const f = asEl("asNameField"); f.classList.remove("is-error"); asEl("asNameErr").textContent = "";
  if (AS.codeAuto) { asEl("school").value = asSuggestCode(asEl("school_name").value); asCodeChanged(); }
  asPreview();
}
function asCodeTyped() {
  asDirty();
  AS.codeAuto = asEl("school").value === "";      // cleared: it follows the name again
  asCodeChanged();
}
function asCodeChanged() {
  const code = asEl("school").value.trim();
  const why = code ? asCodeProblem(asEl("school").value) : "";
  asCodeError(why);
  AS.check = { code, state: "", reason: "" };
  asCodeState();
  clearTimeout(AS.checkTimer);
  if (code && !why) { AS.check.state = "checking"; asCodeState(); AS.checkTimer = setTimeout(() => asCheckCode(code), 450); }
  asPreview();
}
function asCodeError(msg) {
  asEl("asCodeErr").textContent = msg || "";
  asEl("asCodeField").classList.toggle("is-error", !!msg);
}
async function asCheckCode(code) {
  let r = null;
  try { r = typeof apiGet === "function" ? await apiGet({ action: "checkSchoolCodeV2", code }) : null; } catch (e) { r = null; }
  if (asEl("school").value.trim() !== code) return;                     // typed on meanwhile
  if (!r || r.error || r.auth_error || r.status !== "ok") { AS.check = { code, state: "unknown", reason: "" }; asCodeState(); return; }
  AS.check = { code, state: r.free ? "free" : "taken", reason: asStr(r.reason) };
  asCodeState();
}
function asCodeState() {
  const s = asEl("asCodeState"), c = AS.check;
  s.className = "as-code__state" + (c.state ? " is-" + c.state : "");
  s.textContent = c.state === "checking" ? "Checking…" : c.state === "free" ? "✓ Free" : c.state === "taken" ? "Taken" : "";
  if (c.state === "taken") {
    const alt = asAltCode(c.code);
    asEl("asCodeErr").innerHTML = escHtml(c.reason) + (alt ? ` <button type="button" class="md-btn md-btn--ghost md-btn--sm" id="asUseAlt">Use ${escHtml(alt)}</button>` : "");
    asEl("asCodeField").classList.add("is-error");
    const b = asEl("asUseAlt"); if (b) b.onclick = () => { asEl("school").value = alt; AS.codeAuto = false; asCodeChanged(); asEl("school").focus(); };
  } else if (c.state === "free") { asCodeError(""); }
}
function asAltCode(code) {
  const m = asStr(code).match(/^(.*?)(\d*)$/), base = m[1] || code, n = m[2] ? Number(m[2]) + 1 : 2;
  const alt = (base + n).slice(0, 20);
  return AS_CODE_RE.test(alt) ? alt : "";
}

/* ── LOGO: chosen here, uploaded only when the school is created ── */
const asRevoke = u => { try { if (u && String(u).startsWith("blob:")) URL.revokeObjectURL(u); } catch (e) { /* */ } };
function asRenderLogo() {
  const url = AS.logo.url;
  asEl("asLogoBox").innerHTML = url ? `<img src="${escHtml(url)}" alt="School logo">` : "No logo";
  asEl("asLogoBox").classList.toggle("is-new", !!url);
  asEl("asLogoPickTxt").textContent = url ? "Change logo" : "Upload logo";
  asEl("asLogoRemove").hidden = !url;
  const n = asEl("asLogoNote");
  n.textContent = AS.logo.note || "PNG, JPG or WEBP, up to 5 MB. It is uploaded when you press Add School.";
  n.style.color = "";
  asPreview();
}
async function asPickLogo(input) {
  const file = input.files && input.files[0]; input.value = "";
  if (!file) return;
  const fail = msg => { const n = asEl("asLogoNote"); n.textContent = msg; n.style.color = "var(--md-danger)"; };
  const okType = /^image\/(png|jpeg|webp)$/i.test(file.type) || /\.(png|jpe?g|webp)$/i.test(file.name || "");
  if (!okType) return fail("Please choose a PNG, JPG or WEBP picture.");
  if (file.size > 5 * 1024 * 1024) return fail(`This picture is ${(file.size / 1048576).toFixed(1)} MB. Please choose one up to 5 MB.`);
  let out = { blob: file, w: 0, h: 0 };
  try { out = await asShrinkLogo(file); } catch (e) {
    if (e && e.notPicture) return fail("This file can't be read as a picture. Please choose another one.");
    out = { blob: file, w: 0, h: 0 };    // no canvas here: the file goes up as it is
  }
  asRevoke(AS.logo.url);
  let url = ""; try { url = URL.createObjectURL(out.blob); } catch (e) { url = ""; }
  AS.logo = { blob: out.blob, url, note: out.w && Math.max(out.w, out.h) < 120
    ? `This logo is small (${out.w} × ${out.h} px): it may look blurry on cards. It is uploaded when you press Add School.` : "" };
  asDirty(); asRenderLogo();
}
// largest side 800 px, PNG (keeps see-through parts). No canvas (very old browser): the file goes up as it is.
function asShrinkLogo(file) {
  return new Promise((resolve, reject) => {
    let url; try { url = URL.createObjectURL(file); } catch (e) { reject(e); return; }
    const img = new Image();
    const stop = setTimeout(() => { img.onload = img.onerror = null; asRevoke(url); reject(new Error("too slow")); }, 8000);
    img.onload = () => {
      clearTimeout(stop);
      try {
        const w0 = img.naturalWidth, h0 = img.naturalHeight;
        if (!w0 || !h0) { asRevoke(url); reject({ notPicture: true }); return; }
        const k = Math.min(1, 800 / Math.max(w0, h0)), w = Math.round(w0 * k), h = Math.round(h0 * k);
        const c = document.createElement("canvas"); c.width = w; c.height = h;
        const ctx = c.getContext("2d"); if (!ctx) { asRevoke(url); resolve({ blob: file, w: w0, h: h0 }); return; }
        ctx.drawImage(img, 0, 0, w, h);
        c.toBlob(b => { asRevoke(url); resolve({ blob: b || file, w: w0, h: h0 }); }, "image/png");
      } catch (e) { asRevoke(url); resolve({ blob: file, w: img.naturalWidth || 0, h: img.naturalHeight || 0 }); }
    };
    img.onerror = () => { clearTimeout(stop); asRevoke(url); reject({ notPicture: true }); };
    img.src = url;
  });
}
function asRemoveLogo() { asRevoke(AS.logo.url); AS.logo = { blob: null, url: "", note: "" }; asEl("logo").value = ""; asDirty(); asRenderLogo(); }
async function asUploadLogo(code) {
  const fd = new FormData();
  fd.append("file", AS.logo.blob, "logo.png");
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

/* ── COLOUR + PREVIEW ── */
function updateColorPreview() {
  const val = asEl("card_color").value;
  asEl("asColourHex").value = val.toUpperCase();
  asEl("asColourErr").textContent = "";
  asDirty(); asPreview();
}
function asColourFromText() {
  let v = asEl("asColourHex").value.trim(); if (v && v[0] !== "#") v = "#" + v;
  if (/^#[0-9a-f]{3}$/i.test(v)) v = "#" + v.slice(1).split("").map(c => c + c).join("");
  const ok = /^#[0-9a-f]{6}$/i.test(v);
  asEl("asColourErr").textContent = ok ? "" : "Type a colour like #1D4ED8.";
  if (ok) { asEl("card_color").value = v.toLowerCase(); asDirty(); asPreview(); }
}
function asInkOn(hex) {             // white or dark text on the card colour
  const m = /^#?([0-9a-f]{6})$/i.exec(asStr(hex)); if (!m) return "#fff";
  const n = parseInt(m[1], 16), ch = [n >> 16, (n >> 8) & 255, n & 255].map(c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
  const L = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  return L > 0.4 ? "#1C2430" : "#FFFFFF";
}
function asPreview() {
  const col = asEl("card_color").value || "#FF5733";
  const band = asEl("colorSwatchDot");
  band.style.background = col; band.style.color = asInkOn(col);
  asEl("colorHexLabel").innerText = col.toUpperCase();
  asEl("asCardName").textContent = asEl("school_name").value.trim() || "School name";
  asEl("asCardCode").textContent = asEl("school").value.trim().toUpperCase() || "CODE";
  asEl("asCardLogo").innerHTML = AS.logo.url ? `<img src="${escHtml(AS.logo.url)}" alt="">` : "";
  asEl("asCardLogo").hidden = !AS.logo.url;
}

/* ── PERMISSIONS ── */
function togglePermPanel() { const f = document.querySelector("#permPanel input:not(:disabled)"); if (f) f.focus(); }   // kept: the list is always open now
document.addEventListener("change", function (e) {
  if (e.target.closest && e.target.closest("#permPanel")) { asDirty(); asEl("asPermErr").textContent = ""; updatePermLabel(); }
});
function updatePermLabel() {
  const n = document.querySelectorAll("#permPanel input:checked").length;
  asEl("permTrigger").innerText = `✅ ${n} permission${n !== 1 ? "s" : ""} selected`;
  const has = v => { const c = document.querySelector(`#permPanel input[value="${v}"]`); return !!(c && c.checked); };
  asEl("asPermNote").innerHTML = has("photos") && !["add", "manage", "bulk", "print", "export", "form", "restore"].some(has)
    ? `<b>📸 Photos only</b>: the school can take, upload and replace photos. It sees details read-only, phone numbers hidden and no address.` : "";
}
function getSelectedPermissions() {
  return [...document.querySelectorAll("#permPanel input:checked")].map(cb => cb.value).join(",");
}
// 💾 Export: only an admin gives it. A vendor gives only what it holds itself (the server checks both).
function asLockPerms() {
  const isVendor = getRole() === "vendor", mine = getPermissions(), admin = asIsAdmin();
  document.querySelectorAll("#permPanel label").forEach(l => {
    const cb = l.querySelector("input"); if (!cb) return;
    let lock = "";
    if (cb.value === "export" && !admin) lock = "Only an admin can give the Export permission";
    else if (isVendor && !mine.includes(cb.value)) lock = "Your login doesn't have this one";
    if (!lock) return;
    cb.checked = false; cb.disabled = true;
    l.classList.add("is-locked"); l.title = lock;
    if (isVendor && cb.value !== "export") l.style.display = "none";
  });
  updatePermLabel();
}

/* ── STEPS ── */
function asShowStep(n, quiet) {
  n = Math.max(1, Math.min(5, n));
  AS.step = n;
  for (let k = 1; k <= 5; k++) asEl("asStep" + k).hidden = k !== n;
  document.querySelectorAll("#asSteps .as-stepbtn").forEach(b => {
    const k = Number(b.dataset.go);
    b.classList.toggle("is-done", k < n);
    b.classList.toggle("is-now", k === n);
    if (k === n) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
  });
  asEl("asStepNo").textContent = `Step ${n} of 5`;
  asEl("asStepPhone").textContent = `Step ${n} of 5 · ${AS_TITLES[n]}`;
  asEl("asBack").hidden = n === 1;
  asEl("asNext").hidden = n === 5;
  asEl("asCreate").hidden = n !== 5;
  if (n === 4) asEl("asLoginName").textContent = asEl("school").value.trim().toLowerCase() || "—";
  if (n === 5) asSummary();
  if (quiet) return;
  const h = asEl("asH" + n);
  if (h) { h.setAttribute("tabindex", "-1"); try { h.focus({ preventScroll: true }); } catch (e) { h.focus(); } }
  const top = asEl("asSteps"); if (top && top.getBoundingClientRect && top.getBoundingClientRect().top < 0 && document.scrollingElement) document.scrollingElement.scrollTop = 0;
}
// "" = the step is fine; otherwise its first problem (shown next to the field)
function asCheckStep(k, quiet) {
  if (k === 1) {
    const name = asEl("school_name").value.trim();
    if (!name) {
      if (!quiet) { asEl("asNameField").classList.add("is-error"); asEl("asNameErr").textContent = "Type the school's name."; }
      return { msg: "Type the school's name.", focus: "school_name" };
    }
    const why = asCodeProblem(asEl("school").value);
    if (why) { if (!quiet) asCodeError(why); return { msg: why, focus: "school" }; }
    if (AS.check.state === "taken" && AS.check.code === asEl("school").value.trim()) {
      if (!quiet) asCodeState();
      return { msg: AS.check.reason || "This school code is taken.", focus: "school" };
    }
    if (asEl("asColourErr").textContent) return { msg: asEl("asColourErr").textContent, focus: "asColourHex" };
  }
  if (k === 2) {
    if (!asHasStudentName()) {
      const m = "Keep the Name field: records and cards need it.";
      if (!quiet) asFieldMsg("student", m);
      return { msg: m, focus: "customFieldInput" };
    }
    if (fieldChips.filter(c => c.active).length > AS_MAX_FIELDS) return { msg: `A school can have at most ${AS_MAX_FIELDS} student fields.`, focus: "customFieldInput" };
    if (staffChips.filter(c => c.active).length > AS_MAX_FIELDS) return { msg: `A school can have at most ${AS_MAX_FIELDS} staff fields.`, focus: "staffCustomInput" };
  }
  if (k === 4) {
    if (!getSelectedPermissions()) {
      if (!quiet) asEl("asPermErr").textContent = "Select at least one permission.";
      return { msg: "Select at least one permission", focus: "" };
    }
  }
  return null;
}
function asNextStep() {
  const bad = asCheckStep(AS.step);
  if (bad) { if (bad.focus && asEl(bad.focus)) asEl(bad.focus).focus(); return; }
  asShowStep(AS.step + 1);
}
function asBackStep() { asShowStep(AS.step - 1); }
// the step bar: back any time; forward only over steps that are fine
function asGoTo(target) {
  if (!target || target === AS.step) return;
  if (target < AS.step) { asShowStep(target); return; }
  for (let k = AS.step; k < target; k++) {
    const bad = asCheckStep(k);
    if (bad) { asShowStep(k); asCheckStep(k); if (bad.focus && asEl(bad.focus)) asEl(bad.focus).focus(); return; }
  }
  asShowStep(target);
}

/* ── STEP 5: SUMMARY ── */
function asSummary() {
  const row = (k, v) => `<div class="as-sum__row"><dt>${escHtml(k)}</dt><dd>${v}</dd></div>`;
  const txt = v => asStr(v).trim() ? escHtml(v) : `<span class="as-muted">—</span>`;
  const list = arr => arr.length ? arr.map(x => `<span class="as-tag">${escHtml(x)}</span>`).join("") : `<span class="as-muted">none</span>`;
  const block = (step, title, rows) => `<section class="as-sum__sec"><header><h3 class="as-h">${escHtml(title)}</h3>
    <button type="button" class="md-btn md-btn--ghost md-btn--sm" data-go="${step}" aria-label="Edit ${escHtml(title)}">Edit</button></header><dl>${rows.join("")}</dl></section>`;
  const vSel = asEl("vendor_id"), vShown = asEl("vendorRow").style.display !== "none";
  const col = asEl("card_color").value.toUpperCase();
  const d = [row("School name", txt(asEl("school_name").value)), row("School code", txt(asEl("school").value.trim()))];
  if (vShown && vSel.selectedIndex >= 0) d.push(row("Vendor", txt(vSel.options[vSel.selectedIndex].text)));
  d.push(row("Address", txt(asEl("address").value)), row("Contact", txt(asEl("contact").value)),
    row("Logo", AS.logo.url ? `<img class="as-sum__logo" src="${escHtml(AS.logo.url)}" alt="Logo"> uploaded when you press Add School` : `<span class="as-muted">none</span>`),
    row("Card colour", `<span class="as-sum__sw" style="background:${escHtml(col)}"></span>${escHtml(col)}`));
  if (asEl("sessionSection").style.display !== "none") { const m = asEl("session_start_month"); d.push(row("Session starts in", txt(m.options[m.selectedIndex].text))); }
  const staffOn = asEl("staffEnabled").checked;
  const f = [row("Student fields", list(fieldChips.filter(c => c.active).map(c => c.label))),
    row("Staff cards", staffOn ? list(STAFF_FIXED_CHIPS.concat(staffChips.filter(c => c.active).map(c => c.label))) : `<span class="as-muted">off</span>`)];
  const sides = asEl("card_sides");
  const c = [row("Card sides", txt(sides.options[sides.selectedIndex].text))];
  asEl("designPicker").querySelectorAll(".dp-row").forEach(r => {
    const l = r.querySelector("label"), s = r.querySelector("select");
    if (l && s && s.selectedIndex >= 0) c.push(row(l.textContent.trim(), txt(s.options[s.selectedIndex].text)));
  });
  const perms = [...document.querySelectorAll("#permPanel input:checked")].map(cb => { const b = cb.closest("label").querySelector("b"); return b ? b.textContent : cb.value; });
  const l = [row("Login name", txt(asEl("school").value.trim().toLowerCase())), row("Password", "made for you, shown once after Add School"), row("Permissions", list(perms))];
  asEl("asSummary").innerHTML = block(1, "Details", d) + block(2, "Fields", f) + block(3, "Cards", c) + block(4, "School login", l);
}

/* ── TOAST ── */
function showToast(msg, kind) {
  const t = asEl("toast");
  t.innerText = msg;
  t.style.display = "block";
  clearTimeout(showToast.tm);
  showToast.tm = setTimeout(() => t.style.display = "none", 4000);
}

/* ── CLEAR (also "Add another school") ── */
function clearForm() {
  ["school", "school_name", "address", "contact", "customFieldInput", "staffCustomInput"].forEach(id => asEl(id).value = "");
  AS.codeAuto = true; AS.check = { code: "", state: "", reason: "" }; clearTimeout(AS.checkTimer);
  asCodeError(""); asCodeState();
  asEl("asNameField").classList.remove("is-error"); asEl("asNameErr").textContent = "";
  resetFieldChips();
  resetStaffChips();
  asFieldMsg("staff", "");
  asRevoke(AS.logo.url); AS.logo = { blob: null, url: "", note: "" }; asEl("logo").value = ""; asRenderLogo();
  asEl("card_color").value = "#FF5733";
  asEl("card_sides").value = "2";
  asEl("session_start_month").value = "3";
  if (asEl("vendor_id").options.length) asEl("vendor_id").value = "1";
  loadDesignChoices();                                   // T1c.3: the card designs follow the vendor
  document.querySelectorAll("#permPanel input").forEach(cb => {
    cb.checked = ["add", "manage", "print", "form"].includes(cb.value);
  });
  asLockPerms();
  updateColorPreview();
  asEl("asPermErr").textContent = "";
  AS.dirty = false; AS.created = false;
  savingSchool = false; const cb = asEl("asCreate"); cb.disabled = false; cb.innerText = "➕ Add School";   // "Add another school"
  asShowStep(1);
}

/* ── CREATE ── */
let savingSchool = false;   // blocks a second click while the first one is still saving

async function submitSchool() {
  if (savingSchool || AS.created) return;

  const school = asEl("school").value.trim();
  if (!school) {
    showToast("School code is required");
    asShowStep(1); asCodeError("Type a school code."); asEl("school").focus();
    return;
  }
  for (const k of [1, 2, 4]) {          // everything is checked again, whichever step Create was pressed on
    const bad = asCheckStep(k);
    if (bad) { showToast(bad.msg); if (AS.step !== k) { asShowStep(k); asCheckStep(k); } if (bad.focus && asEl(bad.focus)) asEl(bad.focus).focus(); return; }
  }
  const permissions = getSelectedPermissions();

  savingSchool = true;
  const btn = asEl("asCreate");
  btn.disabled = true;
  btn.innerText = "Creating…";
  const back = () => { savingSchool = false; btn.disabled = false; btn.innerText = "➕ Add School"; };

  // the logo goes up first; if it can't, nothing is created (the operator retries or removes the logo)
  let logoUrl = asEl("logo").value.trim();
  if (AS.logo.blob) {
    btn.innerText = "Uploading logo…";
    try { logoUrl = await asUploadLogo(school); asEl("logo").value = logoUrl; }
    catch (e) { showToast(`School NOT created - the logo could not be uploaded (${e.message}). Try again, or remove the logo.`); back(); return; }
    btn.innerText = "Creating…";
  }

  const data = {
    school:       school,
    school_name:  asEl("school_name").value.trim(),
    address:      asEl("address").value.trim(),
    contact:      asEl("contact").value.trim(),
    fields:       asEl("fields").value.trim(),
    staff_enabled: asEl("staffEnabled").checked,
    staff_fields:  asEl("staff_fields").value.trim(),
    logo:         logoUrl,
    card_color:   asEl("card_color").value,
    card_sides:   asEl("card_sides").value,   // L1: 1 = front only, 2 = front + back
    permissions:  permissions,
    // blank = Madhur Digitals (vendor 1). Only sent when the vendor row is shown.
    vendor_id:    asEl("vendorRow").style.display === "none" ? "" : asEl("vendor_id").value,
    // the school login gets a strong generated password (shown once below), not the school ID
    new_login_password: "generate"
  };
  // SE1: only an admin sets the session start month (the server ignores it from anyone else)
  if (asIsAdmin()) data.session_start_month = asEl("session_start_month").value;

  const res = await addSchool(data);

  if (!res || res.error) {
    const msg = (res && res.error) || "School NOT created - no answer from the server";
    showToast(msg);
    back();
    const code = res && res.error_code;
    if (code === "code_taken" || code === "bad_code") { asShowStep(1); asCodeError(msg); asEl("school").focus(); }
    else if (code === "bad_field") { asShowStep(2); asFieldMsg(/staff/i.test(msg) ? "staff" : "student", msg); }
    else if (code === "bad_logo" || code === "bad_colour") { asShowStep(1); }
    else if (code === "no_perms") { asShowStep(4); asEl("asPermErr").textContent = msg; }
    return;
  }
  AS.created = true; AS.dirty = false;
  // T1c.1: the chosen card designs are set once the school exists; a problem here doesn't undo the school
  const problems = await designPicker.apply(school);
  if (problems.length) showToast("School created, but the card design was not set: " + problems.join("; ") + " Set it in Schools → Edit.");
  showLoginCard(res, data);
}

/* ── NEW SCHOOL LOGIN (shown once) + what next ── */
function showLoginCard(res, data) {
  const login = (res && res.login) || {};
  data = data || {};
  const code = asStr(res && res.school) || asStr(data.school);
  if (!login.password) {           // older server: nothing to show
    showToast("School Created Successfully");
    setTimeout(() => window.location.href = "school_management.html", 1200);
    return;
  }
  const old = asEl("loginCard"); if (old) old.remove();
  const wrap = document.createElement("div");
  wrap.id = "loginCard";
  wrap.className = "md-overlay as-dlg";
  wrap.innerHTML = `
    <div class="md-modal as-done" role="dialog" aria-modal="true" aria-labelledby="lcTitle">
      <div class="md-modal__body">
        <h2 class="md-h2 as-done__h" id="lcTitle">✅ School created</h2>
        <p class="as-done__who"><b id="lcSchool"></b></p>
        <div class="as-done__login">
          <div>Username: <b id="lcUser"></b></div>
          <div class="as-done__pw">
            <span>Password: <b id="lcPass"></b></span>
            <button type="button" class="md-btn md-btn--secondary md-btn--sm" id="lcCopy">📋 Copy</button>
          </div>
        </div>
        <p class="as-done__warn" id="lcWarn">⚠ Copy it now — it will not be shown again. If it is lost, use Reset password on Manage Users.</p>
        <h3 class="as-h">What next?</h3>
        <div class="as-done__next">
          <button type="button" class="md-btn md-btn--secondary" data-next="records">➕ Add records for it</button>
          <button type="button" class="md-btn md-btn--secondary" data-next="design">🎨 Set up card design</button>
          <button type="button" class="md-btn md-btn--secondary" data-next="schools">🏫 Open in Schools</button>
          <button type="button" class="md-btn md-btn--secondary" data-next="another">Add another school</button>
        </div>
      </div>
      <div class="md-modal__foot"><button type="button" class="md-btn md-btn--primary" id="lcDone">Done</button></div>
    </div>`;
  document.body.appendChild(wrap);
  asEl("lcUser").textContent = login.username || "";
  asEl("lcPass").textContent = login.password;
  asEl("lcSchool").textContent = (asStr(data.school_name) || code) + (code ? " (" + code + ")" : "");
  let copied = false, warned = false;

  asEl("lcCopy").onclick = async function () {
    const text = login.username + " / " + login.password;
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (err) { ok = false; }
    if (!ok) {
      const tmp = document.createElement("textarea");
      tmp.value = text; document.body.appendChild(tmp); tmp.select();
      try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
      tmp.remove();
    }
    if (ok) copied = true;
    this.textContent = ok ? "✅ Copied" : "Select + Ctrl+C";
  };
  // leaving before the password was copied: one reminder first
  const mayLeave = () => {
    if (copied || warned) return true;
    warned = true;
    const w = asEl("lcWarn"); w.classList.add("is-strong");
    w.textContent = "⚠ The password hasn't been copied. It will not be shown again. Copy it, or press again to go on.";
    return false;
  };
  const leave = href => { asEl("lcPass").textContent = ""; window.location.href = href; };
  asEl("lcDone").onclick = function () { if (!mayLeave()) return; leave("school_management.html"); };
  wrap.querySelectorAll("[data-next]").forEach(b => b.onclick = () => {
    if (!mayLeave()) return;
    const what = b.dataset.next;
    if (what === "records") {
      // the same keys the Dashboard sets when a school is chosen
      sessionStorage.setItem("school", code);
      if (res && res.school_id !== undefined) sessionStorage.setItem("school_id", String(res.school_id));
      sessionStorage.setItem("school_name", asStr(data.school_name) || code);
      leave("add_student.html");
    } else if (what === "design") leave("template_builder_v2.html?school=" + encodeURIComponent(code));
    else if (what === "schools") leave("school_management.html");
    else { asEl("lcPass").textContent = ""; wrap.remove(); clearForm(); asEl("school_name").focus(); }
  });
  setTimeout(() => { const c = asEl("lcCopy"); if (c) c.focus(); }, 0);
}

/* ── LEAVING ── */
function goBack() { asLeaveAsk("school_management.html"); }
function asLeaveAsk(href) {
  if (!AS.dirty || AS.created) { window.location.href = href; return; }
  AS.leaveTo = href;
  asEl("asLeaveDlg").hidden = false;
  asEl("asLeaveStay").focus();
}
function asLeave(go) {
  asEl("asLeaveDlg").hidden = true;
  if (go) { AS.dirty = false; window.location.href = AS.leaveTo || "school_management.html"; }
}
document.addEventListener("keydown", e => { if (e.key === "Escape" && !asEl("asLeaveDlg").hidden) asLeave(false); });
window.addEventListener("beforeunload", e => {
  if (AS.dirty && !AS.created) { e.preventDefault(); e.returnValue = ""; }
});

/* ── INIT ── */
asEl("asColourHex").value = asEl("card_color").value.toUpperCase();
asPreview();
resetFieldChips();
resetStaffChips();
asRenderLogo();
loadVendorOptions();
if (asIsAdmin()) asEl("sessionSection").style.display = "";
asLockPerms();
asShowStep(1, true);
AS.dirty = false;
