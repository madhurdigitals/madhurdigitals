/* T1c.1: choose the 2.0 card design a school prints with (Add school / Edit school).
   Needs api.js (apiGet, postToApi) and js/tb2_engine.js (window.TB2) for the preview.
   The choice is stored per card type as "d2_N@version" by the server action setPrintDesignV2; saving a design in
   Template Builder never changes it. Nothing here is saved until the school form itself is saved. */
(function () {
  "use strict";
  const TYPES = [["student", "Student card design"], ["staff", "Staff card design"], ["management", "Management card design"]];
  const FONTS = "https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Poppins:wght@400;500;600;700&family=Arimo:wght@400;700&family=Tinos:ital,wght@1,700&family=Noto+Sans+Devanagari:wght@400;600&display=swap";
  const esc = s => String(s === undefined || s === null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const hex6 = v => /^#[0-9a-f]{6}$/i.test(String(v || "").trim()) ? String(v).trim() : "";
  let styled = false;
  function style() {
    if (styled) return; styled = true;
    const s = document.createElement("style");
    s.textContent = `.dp-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 8px;align-items:center;margin:6px 0 10px}
.dp-row label{grid-column:1/-1;font-weight:600;font-size:13px;margin:0}
.dp-row select{min-width:0;width:100%}
.dp-note{grid-column:1/-1;font-size:12.5px;color:#5b616b;margin:0;line-height:1.45}
.dp-note.dp-warn{color:#8a5a00}
.dp-err{color:#c92a2a;font-size:13px;margin:4px 0}
.dp-prev{white-space:nowrap}
.dp-ov{position:fixed;inset:0;background:rgba(15,20,30,.55);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px}
.dp-box{background:#fff;border-radius:12px;max-width:min(760px,100%);max-height:100%;overflow:auto;padding:18px 18px 14px;box-shadow:0 10px 40px rgba(0,0,0,.3)}
.dp-box h3{margin:0 0 4px;font-size:17px}
.dp-cards{display:flex;gap:14px;flex-wrap:wrap;justify-content:center;margin:12px 0}
.dp-cards figure{margin:0;text-align:center}
.dp-cards figcaption{font-size:12px;color:#5b616b;margin-top:4px}
.dp-cards svg{max-width:100%;height:auto;border-radius:6px;box-shadow:0 1px 4px rgba(0,0,0,.25)}
.dp-acts{display:flex;justify-content:flex-end}
.dp-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 6px}
.dp-tools .dp-stamp{font-size:12px;color:#5b616b}`;
    document.head.appendChild(s);
    if (!document.querySelector('link[data-dp-fonts]')) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = FONTS; l.setAttribute("data-dp-fonts", "1"); document.head.appendChild(l); }
  }
  const valueOf = c => c && c.design_id ? c.design_id + "@" + c.version : "";

  // box: the element to fill. opts.schoolInfo(): details typed in the form (name, address, contact, logo, card_color, card_sides) for the preview of a new school.
  // opts.isActive(): false while the form is closed (then coming back to the tab doesn't refresh the list).
  function mdDesignPicker(box, opts) {
    opts = opts || {}; style();
    const st = { list: [], current: {}, school: "", vendor: "", error: "", loading: false, brand: null, loaded: false, refreshing: false, lastAt: 0, note: "" };
    async function load(school, vendor) {
      st.school = school || ""; st.vendor = vendor || ""; st.loading = true; st.error = ""; st.brand = null; st.note = ""; st.seq = (st.seq || 0) + 1; render();
      const q = { action: "listPrintDesignsV2" }; if (st.school) q.school = st.school; else if (st.vendor) q.vendor_id = st.vendor;
      let r; try { r = await apiGet(q); } catch (e) { r = null; }
      st.loading = false; st.lastAt = Date.now();
      if (!r || r.error || r.auth_error) { st.error = (r && (r.error || r.message)) || "Couldn't load the card designs. Check the internet and try again."; st.list = []; st.current = {}; st.loaded = false; render(); return; }
      st.list = r.designs || []; st.current = r.current || {}; st.loaded = true; render();
    }
    // P2f.1: load the list again (a design made in Template Builder meanwhile). A design picked here but not saved stays
    // picked; if it was removed meanwhile, the box goes back to the saved choice and says so.
    async function refresh(quiet) {
      if (st.loading || st.refreshing || !st.loaded) return;
      const picked = {}; box.querySelectorAll("[data-dp-ct]").forEach(sel => { picked[sel.dataset.dpCt] = sel.value; });
      const seq = st.seq; st.refreshing = true; setToolState();
      const q = { action: "listPrintDesignsV2" }; if (st.school) q.school = st.school; else if (st.vendor) q.vendor_id = st.vendor;
      let r; try { r = await apiGet(q); } catch (e) { r = null; }
      st.refreshing = false; st.lastAt = Date.now();
      if (seq !== st.seq) return;                                     // another school was opened meanwhile
      if (!r || r.error || r.auth_error) { st.note = "The list could not be refreshed. Check the internet and press ↻ Refresh list again."; setToolState(); return; }
      st.list = r.designs || []; st.current = r.current || {}; st.brand = null;
      const lost = [];
      render();
      Object.keys(picked).forEach(ct => {
        const sel = box.querySelector(`[data-dp-ct="${ct}"]`); if (!sel) return;
        const want = picked[ct];
        if ([...sel.options].some(o => o.value === want)) sel.value = want;
        else if (want) lost.push(ct === "student" ? "Student" : ct === "staff" ? "Staff" : "Management");
      });
      const n = st.list.length;
      st.note = lost.length ? `The design you picked for ${lost.join(" and ")} cards is no longer available, so the saved choice is shown.` : (quiet ? "" : `List refreshed: ${n} design${n === 1 ? "" : "s"}.`);
      syncPreviewButtons(); setToolState();
      box.dispatchEvent(new Event("change", { bubbles: true }));    // pages that count changes look again
    }
    function setToolState() {
      const b = box.querySelector("[data-dp-refresh]"); if (b) { b.disabled = st.refreshing; b.textContent = st.refreshing ? "Refreshing…" : "↻ Refresh list"; }
      const n = box.querySelector(".dp-stamp"); if (n) n.textContent = st.note || "";
    }
    // coming back to this tab (e.g. from Template Builder): refresh by itself, at most every 3 seconds
    const autoRefresh = () => {
      if (document.visibilityState === "hidden" || !box.isConnected) return;
      if (opts.isActive && !opts.isActive()) return;
      if (Date.now() - st.lastAt < 3000) return;
      refresh(true);
    };
    document.addEventListener("visibilitychange", autoRefresh);
    window.addEventListener("focus", autoRefresh);
    function designsOf(ct) { return st.list.filter(d => (d.card_type || "student") === ct); }
    function optionsHtml(ct) {
      const cur = st.current[ct] || null, chosen = valueOf(cur), opts2 = [];
      opts2.push(["", cur ? "None (no card design set)" : "None yet (set it later)"]);
      designsOf(ct).forEach(d => {
        const tag = d.owner_school ? "" : " · all schools";
        if (cur && cur.design_id === d.design_id && cur.version !== d.version) {
          opts2.push([d.design_id + "@" + cur.version, `${d.name} · version ${cur.version} (printing now)${tag}`]);
          opts2.push([d.design_id + "@" + d.version, `${d.name} · version ${d.version} (latest)${tag}`]);
        } else opts2.push([d.design_id + "@" + d.version, `${d.name} · version ${d.version}${cur && cur.design_id === d.design_id ? " (printing now)" : ""}${tag}`]);
      });
      if (cur && !designsOf(ct).some(d => d.design_id === cur.design_id)) opts2.push([chosen, `${cur.design_id} · version ${cur.version} (not available any more)`]);
      return opts2.map(([v, l]) => `<option value="${esc(v)}"${v === chosen ? " selected" : ""}>${esc(l)}</option>`).join("");
    }
    function render() {
      if (st.loading) { box.innerHTML = `<p class="dp-note">Loading card designs…</p>`; return; }
      if (st.error) { box.innerHTML = `<p class="dp-err" role="alert">${esc(st.error)}</p><button type="button" class="md-btn md-btn--secondary md-btn--sm" data-dp-retry>Try again</button>`; return; }
      const tb = "template_builder_v2.html" + (st.school ? "?school=" + encodeURIComponent(st.school) : "");
      box.innerHTML = `<div class="dp-tools"><button type="button" class="md-btn md-btn--secondary md-btn--sm" data-dp-refresh title="Show designs made in Template Builder since this was opened">↻ Refresh list</button><span class="dp-stamp" role="status" aria-live="polite"></span></div>` + TYPES.filter(([ct]) => ct === "student" || designsOf(ct).length || st.current[ct]).map(([ct, label]) => {
        const none = !designsOf(ct).length;
        return `<div class="dp-row" data-ct="${ct}"><label for="dp_${ct}">${label}</label>
          <select id="dp_${ct}" data-dp-ct="${ct}">${optionsHtml(ct)}</select>
          <button type="button" class="md-btn md-btn--secondary md-btn--sm dp-prev" data-dp-prev="${ct}">Preview</button>
          <p class="dp-note${none ? " dp-warn" : ""}" data-dp-note="${ct}">${none
            ? `No ${ct === "student" ? "" : ct + " "}card design yet. You can <a href="${tb}" target="_blank" rel="noopener">create one in Template Builder</a> now, or later. Cards can't be printed until a design is set.`
            : `Cards print with the design and version chosen here. Saving a design in Template Builder doesn't change it. <a href="${tb}" target="_blank" rel="noopener">Template Builder</a>`}</p></div>`;
      }).join("");
      syncPreviewButtons(); setToolState();
    }
    function syncPreviewButtons() { box.querySelectorAll("[data-dp-prev]").forEach(b => { const s = box.querySelector(`[data-dp-ct="${b.dataset.dpPrev}"]`); b.disabled = !s || !s.value; }); }
    box.addEventListener("change", e => { if (e.target.matches("[data-dp-ct]")) syncPreviewButtons(); });
    box.addEventListener("click", e => {
      if (e.target.closest("[data-dp-retry]")) { load(st.school, st.vendor); return; }
      if (e.target.closest("[data-dp-refresh]")) { refresh(false); return; }
      const b = e.target.closest("[data-dp-prev]"); if (b) preview(b.dataset.dpPrev);
    });
    async function schoolForPreview(ct) {
      let b = null;
      if (st.school) {
        if (!st.brand) { try { st.brand = await apiGet({ action: "getSchoolBrandV2", school: st.school }); } catch (e) { st.brand = null; } }
        if (st.brand && !st.brand.error && !st.brand.auth_error) b = st.brand;
      }
      const f = (opts.schoolInfo && opts.schoolInfo()) || {};
      const E = window.TB2, c1 = hex6(b ? b.card_color : f.card_color) || "#1b3a8c", br = (b && b.brand) || {};
      const name = br.card_name || (b ? b.school_name : f.school_name) || "School name";
      return { id: st.school || "NEW", real: !!b, name, short: br.short_name || String(name).split(/\s+/).map(w => w[0] || "").join("").slice(0, 4).toUpperCase(),
        addr: br.card_addr || (b ? b.address : f.address) || "", tel: br.card_tel || (b ? b.contact : f.contact) || "", mail: br.card_mail || "", web: br.card_web || "",   // Q1
        c1, c2: hex6(br.c2) || E.shade(c1, 45), c3: hex6(br.c3) || E.shade(c1, -45), session: (b && b.session) || "",
        logo: (b ? b.logo : f.logo) || "", signUrl: br.sign || "", sign: !!br.sign,
        fields: ((b ? (ct === "student" ? b.fields : b.staff_fields) : null) || []).slice(), map: Object.assign({}, (br.field_map || {})[ct] || {}),
        sides: Number(b ? b.card_sides : f.card_sides) === 1 ? 1 : 2 };
    }
    async function preview(ct) {
      const sel = box.querySelector(`[data-dp-ct="${ct}"]`); if (!sel || !sel.value || !window.TB2) return;
      const [id, v] = sel.value.split("@"), d0 = st.list.find(x => x.design_id === id); if (!d0) return;
      const text = Number(v) === Number(d0.version) ? d0.design : (d0.print_versions || {})[v];
      let d = null; try { d = JSON.parse(text); } catch (e) { d = null; }
      const E = window.TB2;
      const ov = document.createElement("div"); ov.className = "dp-ov"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Card design preview");
      if (!d) { ov.innerHTML = `<div class="dp-box"><h3>Preview</h3><p class="dp-err">This version can't be shown here. Open it in Template Builder.</p><div class="dp-acts"><button type="button" class="md-btn md-btn--secondary" data-dp-close>Close</button></div></div>`; }
      else {
        if (E.loadFonts) { try { await E.loadFonts(E.fontsUsed(d), 6000); } catch (e) { /* draw anyway */ } }   // I2a: the design's own fonts first
        const s0 = await schoolForPreview(ct), s = d.palette ? Object.assign({}, s0, { c1: d.palette.c1, c2: d.palette.c2, c3: d.palette.c3 }) : s0;
        const who = ct === "student" ? E.SAMPLES[0] : (E.SAMPLES_STAFF || E.SAMPLES)[0], px = d.w > d.h ? 330 : 230, k = "dp" + Math.random().toString(36).slice(2, 7);
        const two = s.sides !== 1 && d.back && d.back.length > 1;
        ov.innerHTML = `<div class="dp-box"><h3>${esc(d0.name)} · version ${esc(v)}</h3><p class="dp-note">With ${esc(s.name)}'s details and a made-up ${ct === "student" ? "student" : "person"}. ${s.sides === 1 ? "This school's cards are front only." : ""}</p>
          <div class="dp-cards"><figure>${E.cardSVG({ w: d.w, h: d.h, objs: d.front }, s, who, px, k + "f")}<figcaption>Front</figcaption></figure>${two ? `<figure>${E.cardSVG({ w: d.w, h: d.h, objs: d.back }, s, who, px, k + "b")}<figcaption>Back</figcaption></figure>` : ""}</div>
          <div class="dp-acts"><button type="button" class="md-btn md-btn--secondary" data-dp-close>Close</button></div></div>`;
      }
      const close = () => { ov.remove(); document.removeEventListener("keydown", onKey, true); b0 && b0.focus(); };
      const onKey = e => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
      const b0 = box.querySelector(`[data-dp-prev="${ct}"]`);
      ov.addEventListener("click", e => { if (e.target === ov || e.target.closest("[data-dp-close]")) close(); });
      document.addEventListener("keydown", onKey, true);
      document.body.appendChild(ov); const cb = ov.querySelector("[data-dp-close]"); if (cb) cb.focus();
    }
    // the choices that differ from what the school prints with now
    function changes() {
      return [...box.querySelectorAll("[data-dp-ct]")].map(sel => ({ ct: sel.dataset.dpCt, value: sel.value }))
        .filter(x => x.value !== valueOf(st.current[x.ct]))
        .map(x => { const [id, v] = x.value.split("@"); return { card_type: x.ct, design_id: id || "", version: v ? Number(v) : "" }; });
    }
    // save the changed choices for a school (after the school itself was saved): [] = all fine, else the problems
    async function apply(school) {
      const out = [];
      for (const c of changes()) {
        let r; try { r = await postToApi(Object.assign({ action: "setPrintDesignV2", school }, c)); } catch (e) { r = { error: "no answer from the server" }; }
        if (!r || r.error || r.auth_error) out.push(`${c.card_type === "student" ? "Student" : c.card_type === "staff" ? "Staff" : "Management"} card design: ${(r && (r.error || r.message)) || "not saved"}`);
        else st.current[c.card_type] = r.value ? { design_id: r.design_id, version: r.version } : null;
      }
      return out;
    }
    return { load, refresh, changes, apply, get state() { return st; } };
  }
  window.mdDesignPicker = mdDesignPicker;
})();
