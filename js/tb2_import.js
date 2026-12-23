/* Madhur Digitals — Template Builder: import a card from a PDF (I2b).
   Loaded only when "Import from PDF" is used. Reads the PDF with pdf.js, finds the card(s) on the page,
   and turns them into a Template Builder design two ways — Editable (shapes, pictures and texts you can change)
   and Exact look (the shapes as one picture, pictures and texts on top) — so the user can choose.
   Nothing is uploaded or saved until the user has chosen. window.TB2I */
(function () {
"use strict";
const PDFJS_V = "4.10.38";
const CDNS = [`https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_V}/`, `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_V}/`];
const MAX_BYTES = 60 * 1024 * 1024, MAX_PAGES = 4, MAX_OBJS = 400, MAX_D = 18000, MAX_CHARS = 450000;
const MM = 25.4 / 72;                     // one PDF point in mm
const CARD = { w: 54, h: 85.6 };          // CR80
let lib = null, libBase = "";

/* ---------- pdf.js ---------- */
async function pdfjs() {
  if (lib) return lib;
  let last = null;
  for (const base of CDNS) {
    try {
      const m = await import(base + (base.includes("jsdelivr") ? "build/" : "") + "pdf.min.mjs");
      m.GlobalWorkerOptions.workerSrc = base + (base.includes("jsdelivr") ? "build/" : "") + "pdf.worker.min.mjs";
      lib = m; libBase = base.includes("jsdelivr") ? base : ""; return lib;
    } catch (e) { last = e; }
  }
  throw new Error("The PDF reader could not be loaded (check the internet and try again).");
}
function setPdfjs(m, base) { lib = m; libBase = base || ""; }   // tests (node)

// open a PDF; errors in plain words
async function openPdf(bytes, password) {
  if (!bytes || !bytes.byteLength) throw new Error("The file is empty.");
  if (bytes.byteLength > MAX_BYTES) throw new Error(`The file is too big (${Math.round(bytes.byteLength / 1048576)} MB, 60 MB at most).`);
  const head = new Uint8Array(bytes.slice ? bytes.slice(0, 1024) : bytes).subarray(0, 1024);
  if (!/%PDF-/.test(String.fromCharCode.apply(null, Array.from(head)))) throw new Error("This is not a PDF file.");
  const L = await pdfjs();
  const opt = { data: new Uint8Array(bytes), isEvalSupported: false, disableFontFace: true, fontExtraProperties: true, isOffscreenCanvasSupported: false, useSystemFonts: false, password: password || undefined };
  if (libBase) { opt.standardFontDataUrl = libBase + "standard_fonts/"; opt.cMapUrl = libBase + "cmaps/"; opt.cMapPacked = true; }
  try { return await L.getDocument(opt).promise; }
  catch (e) {
    const n = e && e.name;
    if (n === "PasswordException") { const err = new Error(password ? "That password is not right." : "This PDF is locked with a password."); err.password = true; throw err; }
    if (n === "InvalidPDFException") throw new Error("This PDF is damaged and can't be read.");
    throw new Error("The PDF could not be read: " + String((e && e.message) || e).slice(0, 120));
  }
}

/* ---------- small geometry ---------- */
const mul = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];   // m then n
const ap = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const inv = m => { const d = m[0] * m[3] - m[1] * m[2]; if (!d) return null; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; };
const det = m => m[0] * m[3] - m[1] * m[2];
const scl = m => Math.sqrt(Math.abs(det(m))) || 0;
const BB0 = () => [Infinity, Infinity, -Infinity, -Infinity];
const bbAdd = (b, x, y) => { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; };
const bbOk = b => b && isFinite(b[0]) && isFinite(b[3]);
const bbI = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
const bbArea = b => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
const hex2 = n => ("0" + Math.max(0, Math.min(255, Math.round(n))).toString(16)).slice(-2);
const rgbHex = c => "#" + hex2(c[0]) + hex2(c[1]) + hex2(c[2]);
const r2 = n => Math.round(n * 100) / 100;

// a path in page space: list of [op, ...points] with M L C Z (absolute)
function pathBB(segs) { const b = BB0(); for (const s of segs) for (let i = 1; i < s.length; i += 2) bbAdd(b, s[i], s[i + 1]); return b; }
function segsFromOps(ops, co, m) {
  const out = []; let j = 0, sx = 0, sy = 0;
  for (const op of ops) {
    if (op === 13) { const p = ap(m, co[j], co[j + 1]); j += 2; out.push(["M", p[0], p[1]]); sx = p[0]; sy = p[1]; }
    else if (op === 14) { const p = ap(m, co[j], co[j + 1]); j += 2; out.push(["L", p[0], p[1]]); }
    else if (op === 15) { const a = ap(m, co[j], co[j + 1]), b = ap(m, co[j + 2], co[j + 3]), c = ap(m, co[j + 4], co[j + 5]); j += 6; out.push(["C", a[0], a[1], b[0], b[1], c[0], c[1]]); }
    else if (op === 16) { // curveTo2 (v): first control = current point
      const last = out.length ? out[out.length - 1] : ["M", 0, 0], cx = last[last.length - 2], cy = last[last.length - 1];
      const b = ap(m, co[j], co[j + 1]), c = ap(m, co[j + 2], co[j + 3]); j += 4; out.push(["C", cx, cy, b[0], b[1], c[0], c[1]]); }
    else if (op === 17) { const a = ap(m, co[j], co[j + 1]), c = ap(m, co[j + 2], co[j + 3]); j += 4; out.push(["C", a[0], a[1], c[0], c[1], c[0], c[1]]); }   // curveTo3 (y)
    else if (op === 18) { out.push(["Z"]); }
    else if (op === 19) { const x = co[j], y = co[j + 1], w = co[j + 2], h = co[j + 3]; j += 4;
      const a = ap(m, x, y), b = ap(m, x + w, y), c = ap(m, x + w, y + h), d = ap(m, x, y + h);
      out.push(["M", a[0], a[1]], ["L", b[0], b[1]], ["L", c[0], c[1]], ["L", d[0], d[1]], ["Z"]); sx = a[0]; sy = a[1]; }
  }
  void sx; void sy; return out;
}
// glyph outline from pdf.js ("M x y L x y C ... Z", em units, y up) to page segs
function glyphSegs(str, m) {
  const out = [], t = String(str || "").match(/[MLCQZ]|-?[\d.]+(?:e-?\d+)?/gi) || [];
  let i = 0, cur = [0, 0];
  const num = () => +t[i++];
  while (i < t.length) {
    const c = t[i++].toUpperCase();
    if (c === "M" || c === "L") { const x = num(), y = num(); cur = [x, y]; const p = ap(m, x, y); out.push([c, p[0], p[1]]); }
    else if (c === "C") { const a = ap(m, num(), num()), b = ap(m, num(), num()), x = num(), y = num(), p = ap(m, x, y); cur = [x, y]; out.push(["C", a[0], a[1], b[0], b[1], p[0], p[1]]); }
    else if (c === "Q") { const qx = num(), qy = num(), x = num(), y = num();
      const c1 = ap(m, cur[0] + 2 / 3 * (qx - cur[0]), cur[1] + 2 / 3 * (qy - cur[1])), c2 = ap(m, x + 2 / 3 * (qx - x), y + 2 / 3 * (qy - y)), p = ap(m, x, y); cur = [x, y]; out.push(["C", c1[0], c1[1], c2[0], c2[1], p[0], p[1]]); }
    else if (c === "Z") out.push(["Z"]);
    else break;
  }
  // drop moves that are not followed by drawing (pdf.js starts each glyph with "M x 0")
  return out.filter((s, k) => s[0] !== "M" || (out[k + 1] && out[k + 1][0] !== "M"));
}

/* ---------- read one page into a display list (page points, y down, after the page's own rotation) ---------- */
const FONT_RE = { bold: /bold|heavy|black|demi|semibold|extrabold|ultra/i, black: /black|heavy|ultra|extrabold/i, semi: /semibold|demibold|demi\b/i, medium: /medium/i, light: /light|thin/i, italic: /italic|oblique|ital\b|-it\b|kursiv/i };
async function readPage(doc, n) {
  const L = lib, OPS = L.OPS, page = await doc.getPage(n);
  const vp = page.getViewport({ scale: 1 });
  const base = vp.transform.slice();
  const ol = await page.getOperatorList({ annotationMode: L.AnnotationMode ? L.AnnotationMode.ENABLE : undefined });
  let ocCfg = null; try { ocCfg = await doc.getOptionalContentConfig(); } catch (e) { ocCfg = null; }
  // pictures and colour blends arrive from the reader a little after the drawing list: wait for each (20 s at most)
  const need = new Set();
  for (let i = 0; i < ol.fnArray.length; i++) { const fn = ol.fnArray[i], a = ol.argsArray[i];
    if ((fn === OPS.paintImageXObject || fn === OPS.paintImageXObjectRepeat || fn === OPS.shadingFill) && typeof a[0] === "string") need.add(a[0]);
    else if ((fn === OPS.setFillColorN || fn === OPS.setStrokeColorN) && a[0] === "Shading" && typeof a[1] === "string") need.add(a[1]); }
  await Promise.all([...need].map(id => new Promise(res => { const t = setTimeout(res, 20000); try { (id.startsWith("g_") ? page.commonObjs : page.objs).get(id, () => { clearTimeout(t); res(); }); } catch (e) { clearTimeout(t); res(); } })));
  const items = [], notes = { hiddenText: 0, unsupported: [], softMask: 0, blend: 0, tiling: 0, mesh: 0, type3: 0 };
  const W = vp.width, H = vp.height;
  let gs = { ctm: base, fill: { c: "#000000" }, stroke: { c: "#000000" }, lw: 1, cap: 0, join: 0, dash: null, fa: 1, sa: 1, clip: null, font: null, size: 0, hs: 1, cs: 0, ws: 0, lead: 0, rise: 0, mode: 0, smask: false, bm: "" };
  const stack = []; let path = null, pendClip = null, tm = [1, 0, 0, 1, 0, 0], tlm = [1, 0, 0, 1, 0, 0], tx = 0, ocHide = 0; const ocStack = [];
  const fonts = {}, fontOf = id => { if (fonts[id]) return fonts[id]; let f = null; try { f = page.commonObjs.get(id); } catch (e) { f = null; } fonts[id] = f; return f; };
  const objOf = id => { try { return (String(id).startsWith("g_") ? page.commonObjs : page.objs).get(id); } catch (e) { return null; } };
  const paintOf = (p, alpha) => {
    if (p.pat) { const ir = objOf(p.pat); if (!ir) return { none: 1 }; if (ir[0] !== "RadialAxial") { notes.mesh++; return { unsup: "mesh" }; }
      return { grad: gradFrom(ir, p.mat ? mul(p.mat, base) : base) , a: alpha }; }
    if (p.tiling) { notes.tiling++; return { unsup: "tiling" }; }
    if (p.none) return { none: 1 };
    return { c: p.c, a: alpha };
  };
  const push = it => { if (ocHide) return; it.clip = gs.clip; if (gs.smask) { it.unsup = "soft mask"; notes.softMask++; } if (gs.bm && gs.bm !== "Normal") { it.unsup = it.unsup || "blend"; notes.blend++; } items.push(it); };
  const applyClip = () => { if (pendClip) { const b = pathBB(pendClip.segs); gs.clip = (gs.clip || []).concat([{ segs: pendClip.segs, eo: pendClip.eo, bb: b }]); pendClip = null; } };
  const paintPath = (fill, stroke, eo, close) => {
    if (!path) return; let segs = path; if (close) segs = segs.concat([["Z"]]);
    const bb = pathBB(segs);
    if (bbOk(bb)) {
      const it = { k: "path", segs, bb, eo: !!eo };
      if (fill) it.fill = paintOf(gs.fill, gs.fa);
      if (stroke) { const s = scl(gs.ctm), lw = Math.max(gs.lw * s, 0.25 * s || 0.1);   // a zero-width line is the thinnest the printer can do
        it.stroke = paintOf(gs.stroke, gs.sa); it.lw = lw; it.cap = gs.cap; it.join = gs.join; it.dash = gs.dash ? gs.dash.map(v => v * s) : null;
        const h = lw / 2; it.bb = [bb[0] - h, bb[1] - h, bb[2] + h, bb[3] + h]; }
      if ((it.fill && !it.fill.none) || (it.stroke && !it.stroke.none)) push(it);
    }
    applyClip(); path = null;
  };
  for (let i = 0; i < ol.fnArray.length; i++) {
    const fn = ol.fnArray[i], a = ol.argsArray[i];
    switch (fn) {
      case OPS.save: stack.push(gs); gs = Object.assign({}, gs); break;
      case OPS.restore: if (stack.length) gs = stack.pop(); break;
      case OPS.transform: gs.ctm = mul(a, gs.ctm); break;
      case OPS.setLineWidth: gs.lw = a[0]; break;
      case OPS.setLineCap: gs.cap = a[0]; break;
      case OPS.setLineJoin: gs.join = a[0]; break;
      case OPS.setDash: gs.dash = a[0] && a[0].length ? Array.from(a[0]) : null; break;
      case OPS.setGState:
        for (const [k, v] of a[0]) {
          if (k === "LW") gs.lw = v; else if (k === "LC") gs.cap = v; else if (k === "LJ") gs.join = v; else if (k === "D") gs.dash = v && v[0] && v[0].length ? Array.from(v[0]) : null;
          else if (k === "CA") gs.sa = v; else if (k === "ca") gs.fa = v; else if (k === "SMask") gs.smask = !!v; else if (k === "BM") gs.bm = String(v || "");
          else if (k === "Font") { gs.font = v[0]; gs.size = v[1]; }
        }
        break;
      case OPS.setFillRGBColor: gs.fill = { c: rgbHex(a) }; break;
      case OPS.setStrokeRGBColor: gs.stroke = { c: rgbHex(a) }; break;
      case OPS.setFillTransparent: gs.fill = { none: 1 }; break;
      case OPS.setStrokeTransparent: gs.stroke = { none: 1 }; break;
      case OPS.setFillColorN: case OPS.setStrokeColorN: {
        const p = a[0] === "Shading" ? { pat: a[1], mat: a[2] || null } : a[0] === "TilingPattern" ? { tiling: 1 } : { none: 1 };
        if (fn === OPS.setFillColorN) gs.fill = p; else gs.stroke = p; break; }
      case OPS.constructPath: {
        const segs = segsFromOps(a[0], a[1], gs.ctm); path = path ? path.concat(segs) : segs; break; }
      case OPS.closePath: if (path) path.push(["Z"]); break;
      case OPS.fill: paintPath(1, 0, 0); break;
      case OPS.eoFill: paintPath(1, 0, 1); break;
      case OPS.stroke: paintPath(0, 1, 0); break;
      case OPS.closeStroke: paintPath(0, 1, 0, 1); break;
      case OPS.fillStroke: paintPath(1, 1, 0); break;
      case OPS.eoFillStroke: paintPath(1, 1, 1); break;
      case OPS.closeFillStroke: paintPath(1, 1, 0, 1); break;
      case OPS.closeEOFillStroke: paintPath(1, 1, 1, 1); break;
      case OPS.endPath: applyClip(); path = null; break;
      case OPS.clip: if (path) pendClip = { segs: path, eo: false }; break;
      case OPS.eoClip: if (path) pendClip = { segs: path, eo: true }; break;
      case OPS.shadingFill: {
        const ir = objOf(a[0]);
        if (!ir || ir[0] !== "RadialAxial") { notes.mesh++; const bb = gs.clip ? gs.clip.reduce((b, c) => bbI(b, c.bb), [0, 0, W, H]) : [0, 0, W, H]; push({ k: "shade", unsup: "mesh", bb, irId: a[0], ctm: gs.ctm }); break; }
        const bb = gs.clip ? gs.clip.reduce((b, c) => bbI(b, c.bb), [-1e5, -1e5, 1e5, 1e5]) : [0, 0, W, H];
        push({ k: "shade", grad: gradFrom(ir, gs.ctm), bb, a: gs.fa }); break; }
      case OPS.paintFormXObjectBegin: {
        stack.push(gs); gs = Object.assign({}, gs);
        if (a[0]) gs.ctm = mul(a[0], gs.ctm);
        if (a[1]) { const b = a[1]; const segs = segsFromOps([19], [b[0], b[1], b[2] - b[0], b[3] - b[1]], gs.ctm); gs.clip = (gs.clip || []).concat([{ segs, eo: false, bb: pathBB(segs), form: 1 }]); }
        break; }
      case OPS.paintFormXObjectEnd: if (stack.length) gs = stack.pop(); break;
      case OPS.beginGroup: { const g = a[0] || {}; stack.push(gs); gs = Object.assign({}, gs); if (g.matrix) gs.ctm = mul(g.matrix, gs.ctm);
        if (g.bbox) { const b = g.bbox, segs = segsFromOps([19], [b[0], b[1], b[2] - b[0], b[3] - b[1]], gs.ctm); gs.clip = (gs.clip || []).concat([{ segs, eo: false, bb: pathBB(segs), form: 1 }]); }
        if (g.smask) gs.smask = true; break; }
      case OPS.endGroup: if (stack.length) gs = stack.pop(); break;
      case OPS.beginAnnotation: { stack.push(gs); gs = Object.assign({}, gs); const [, rect, t, m] = a;
        if (rect && t && m) { const bb2 = (() => { const b = BB0(); [[rect[0], rect[1]], [rect[2], rect[3]]].forEach(p => bbAdd(b, p[0], p[1])); return b; })(); void bb2;
          gs.ctm = mul(mul(m, t), gs.ctm); }
        break; }
      case OPS.endAnnotation: if (stack.length) gs = stack.pop(); break;
      case OPS.paintImageXObject: case OPS.paintInlineImageXObject: case OPS.paintImageMaskXObject: case OPS.paintSolidColorImageMask: {
        const m = gs.ctm, b = BB0(); [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([x, y]) => { const p = ap(m, x, y); bbAdd(b, p[0], p[1]); });
        const it = { k: "img", m: m.slice(), bb: b, a: gs.fa };
        if (fn === OPS.paintImageXObject) { it.id = a[0]; it.iw = a[1]; it.ih = a[2]; }
        else if (fn === OPS.paintInlineImageXObject) { it.inline = a[0]; it.iw = a[0] && a[0].width; it.ih = a[0] && a[0].height; }
        else if (fn === OPS.paintImageMaskXObject) { it.mask = a[0]; it.iw = a[0] && a[0].width; it.ih = a[0] && a[0].height; it.color = gs.fill.c || "#000000"; }
        else { it.solid = gs.fill.c || "#000000"; }
        push(it); break; }
      case OPS.paintImageXObjectRepeat: case OPS.paintImageMaskXObjectGroup: case OPS.paintImageMaskXObjectRepeat: {
        notes.unsupported.push("repeated pictures"); break; }
      case OPS.beginText: tm = [1, 0, 0, 1, 0, 0]; tlm = tm.slice(); tx = 0; break;
      case OPS.endText: break;
      case OPS.setCharSpacing: gs.cs = a[0]; break;
      case OPS.setWordSpacing: gs.ws = a[0]; break;
      case OPS.setHScale: gs.hs = a[0] / 100; break;
      case OPS.setLeading: gs.lead = a[0]; break;
      case OPS.setFont: gs.font = a[0]; gs.size = a[1]; break;
      case OPS.setTextRise: gs.rise = a[0]; break;
      case OPS.setTextRenderingMode: gs.mode = a[0]; break;
      case OPS.setTextMatrix: tm = Array.from(a.length === 6 ? a : a[0] || a); tlm = tm.slice(); tx = 0; break;
      case OPS.moveText: tlm = mul([1, 0, 0, 1, a[0], a[1]], tlm); tm = tlm.slice(); tx = 0; break;
      case OPS.setLeadingMoveText: gs.lead = -a[1]; tlm = mul([1, 0, 0, 1, a[0], a[1]], tlm); tm = tlm.slice(); tx = 0; break;
      case OPS.nextLine: tlm = mul([1, 0, 0, 1, 0, -gs.lead], tlm); tm = tlm.slice(); tx = 0; break;
      case OPS.showText: case OPS.showSpacedText: case OPS.nextLineShowText: case OPS.nextLineSetSpacingShowText: {
        let glyphs = a[0];
        if (fn === OPS.nextLineSetSpacingShowText) { gs.ws = a[0]; gs.cs = a[1]; glyphs = a[2]; }
        if (fn === OPS.nextLineShowText || fn === OPS.nextLineSetSpacingShowText) { tlm = mul([1, 0, 0, 1, 0, -gs.lead], tlm); tm = tlm.slice(); tx = 0; }
        tx += textRun(glyphs, tm, tx);
        break; }
      case OPS.beginMarkedContentProps: { let vis = true; if (a[0] === "OC" && ocCfg && a[1]) { try { vis = ocCfg.isVisible(a[1]); } catch (e) { vis = true; } } ocStack.push(!vis); if (!vis) ocHide++; break; }
      case OPS.beginMarkedContent: ocStack.push(false); break;
      case OPS.endMarkedContent: if (ocStack.pop()) ocHide = Math.max(0, ocHide - 1); break;
      default: break;
    }
  }
  // one showText: the glyphs, where each starts (page space), the run's own matrix
  function textRun(glyphs, tmNow, x0) {
    const f = fontOf(gs.font), fs = gs.size; if (!f || !glyphs) return 0;
    if (f.isType3Font) notes.type3++;
    const fm = f.fontMatrix || [0.001, 0, 0, 0.001, 0, 0], dir = fs < 0 ? -1 : 1, size = Math.abs(fs), h = gs.hs * dir;
    const trm0 = mul(tmNow, gs.ctm);   // text space -> page
    const out = []; let x = 0;
    for (const g of glyphs) {
      if (typeof g === "number") { x -= g * size / 1000; continue; }
      const sp = (g.isSpace ? gs.ws : 0) + gs.cs, w = (g.width || 0) * size * fm[0];
      out.push({ u: g.unicode || "", ch: g.fontChar, x: x0 + h * x, adv: h * w, sp: h * sp, inFont: g.isInFont !== false, space: !!g.isSpace });
      x += w + sp;
    }
    const adv = x * h;
    if (gs.mode === 3 || gs.mode === 7) { if (out.some(q => q.u.trim())) notes.hiddenText++; return adv; }
    if (!out.length) return adv;
    // the run's matrix: text space (with size, h scale and rise) -> page
    const mrun = mul([size, 0, 0, size, 0, gs.rise], trm0);   // glyph em space (before h scale) at x = 0
    const fill = paintOf(gs.fill, gs.fa), stroke = (gs.mode === 1 || gs.mode === 2 || gs.mode === 5 || gs.mode === 6) ? paintOf(gs.stroke, gs.sa) : null;
    const b = BB0(); const asc = 0.9, desc = -0.25;
    for (const q of out) { [[q.x, desc * size], [q.x + q.adv, desc * size], [q.x, asc * size], [q.x + q.adv, asc * size]].forEach(([px, py]) => { const p = ap(trm0, px, py + gs.rise); bbAdd(b, p[0], p[1]); }); }
    push({ k: "text", font: f, fid: gs.font, size, h: gs.hs, dir, tm: trm0, rise: gs.rise, glyphs: out, fill: gs.mode === 1 || gs.mode === 5 ? null : fill, stroke, lw: gs.lw * scl(trm0), mode: gs.mode, bb: b, mrun, fm });
    return adv;
  }
  return { n, w: W, h: H, items, notes, page, vp };
}

// pdf.js shading IR ("RadialAxial") -> our gradient in page space
function gradFrom(ir, m) {
  const [, type, , stops, p0, p1, r0, r1] = ir;
  const st = (stops || []).map(s => [+s[0], String(s[1]).length === 7 ? String(s[1]).toLowerCase() : "#000000"]);
  const A = ap(m, p0[0], p0[1]), B = ap(m, p1[0], p1[1]), s = scl(m);
  const uni = Math.abs(Math.hypot(m[0], m[1]) - Math.hypot(m[2], m[3])) < 0.02 * Math.max(Math.hypot(m[0], m[1]), 1e-9) && Math.abs(m[0] * m[2] + m[1] * m[3]) < 1e-3 * (Math.hypot(m[0], m[1]) * Math.hypot(m[2], m[3]) || 1);
  return { type: type === "radial" ? "radial" : "axial", stops: st, p0: A, p1: B, r0: (r0 || 0) * s, r1: (r1 || 0) * s, round: uni };
}
function colorAt(stops, t) {
  if (!stops.length) return [0, 0, 0];
  const h = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  if (t <= stops[0][0]) return h(stops[0][1]);
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) { const [o0, c0] = stops[i - 1], [o1, c1] = stops[i], k = o1 > o0 ? (t - o0) / (o1 - o0) : 0, a = h(c0), b = h(c1); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
  return h(stops[stops.length - 1][1]);
}
// at most n stops, chosen so the colours between them stay within a few levels of the original
function fewerStops(stops, n) {
  if (stops.length <= n) return stops.slice();
  const keep = [0, stops.length - 1];
  const err = (i0, i1) => { let worst = -1, at = -1; for (let k = i0 + 1; k < i1; k++) { const t = stops[k][0], c = colorAt([stops[i0], stops[i1]], t), o = colorAt([stops[k]], t); const e = Math.max(Math.abs(c[0] - o[0]), Math.abs(c[1] - o[1]), Math.abs(c[2] - o[2])); if (e > worst) { worst = e; at = k; } } return [worst, at]; };
  while (keep.length < n) {
    keep.sort((a, b) => a - b); let best = [-1, -1];
    for (let j = 0; j + 1 < keep.length; j++) { const e = err(keep[j], keep[j + 1]); if (e[0] > best[0]) best = e; }
    if (best[0] < 2 || best[1] < 0) break; keep.push(best[1]);
  }
  return keep.sort((a, b) => a - b).map(i => stops[i]);
}

/* ---------- fonts: the PDF's font -> one of ours, or "kept as drawn" ---------- */
const FONT_MAP = [
  [/arial|helvetica|liberation ?sans|arimo|nimbus ?sans|verdana|tahoma|segoe|microsoft ?sans|sans-?serif$/i, "Arimo"],
  [/calibri|carlito/i, "Carlito"], [/cambria|caladea/i, "Caladea"],
  [/times|liberation ?serif|tinos|nimbus ?rom|georgia|book ?antiqua|palatino|minion/i, "Caladea"],
  [/courier|liberation ?mono|cousine|consolas|monospace/i, "Cousine"],
  [/impact|anton/i, "Anton"], [/bebas/i, "Bebas Neue"], [/oswald/i, "Oswald"], [/poppins/i, "Poppins"], [/plus ?jakarta/i, "Plus Jakarta Sans"],
  [/century ?gothic|questrial/i, "Questrial"], [/futura|jost|product ?sans/i, "Jost"], [/stencil/i, "Big Shoulders Stencil"],
  [/great ?vibes/i, "Great Vibes"], [/corsiva|dancing/i, "Dancing Script"], [/baskerville|bookman/i, "Libre Baskerville"], [/garamond/i, "EB Garamond"],
  [/cooper|bree/i, "Bree Serif"], [/rockwell|roboto ?slab/i, "Roboto Slab"], [/\bhind\b/i, "Hind"], [/tiro/i, "Tiro Devanagari Hindi"],
  [/noto ?sans ?devanagari|mangal|nirmala|aparajita|kokila|utsaah/i, "Noto Sans Devanagari"], [/nastaliq|jameel/i, "Noto Nastaliq Urdu"], [/naskh|arabic|traditional ?arabic/i, "Noto Naskh Arabic"]];
const LEGACY_HINDI = /kruti|devlys|chanakya|walkman|shusha|agra|aman|kundli|DV-?TT|akshar/i;   // old Hindi fonts: the letters inside are English codes
const STD_HINT = { "sans-serif": "Arimo", serif: "Caladea", monospace: "Cousine" };
function cleanFontName(f) { return String((f && f.name) || "").replace(/^[A-Z]{6}\+/, "").replace(/[-,_]?(PS)?MT$/i, "").replace(/[-_,]/g, " ").trim(); }
function fontInfo(f, E) {
  const raw = cleanFontName(f), name = raw || String((f && f.fallbackName) || "");
  const bold = !!(f && (f.bold || f.black)) || FONT_RE.bold.test(raw), italic = !!(f && f.italic) || FONT_RE.italic.test(raw);
  let weight = 400; if (f && f.black || FONT_RE.black.test(raw)) weight = 800; else if (FONT_RE.semi.test(raw)) weight = 600; else if (bold) weight = 700; else if (FONT_RE.medium.test(raw)) weight = 500; else if (FONT_RE.light.test(raw)) weight = 300;
  let ours = "";
  if (!LEGACY_HINDI.test(raw) && !(f && f.isType3Font)) { for (const [re, fam] of FONT_MAP) if (re.test(raw)) { ours = fam; break; } if (!ours && !raw && f && f.fallbackName) ours = STD_HINT[f.fallbackName] || ""; }
  if (ours === "Caladea" && weight >= 700 && italic) ours = "Tinos";
  if (ours && E && E.FONTS && !E.FONTS.includes(ours)) ours = "";
  return { pdf: raw || "(no name)", ours, weight, italic, legacy: LEGACY_HINDI.test(raw) };
}
// the weights a font of ours really has (from its Google spec), nearest to w
function nearWeight(E, fam, w) {
  const spec = (E && E.FONT_SPEC && E.FONT_SPEC[fam]) || ""; const ws = (spec.match(/\b[1-9]00\b/g) || ["400"]).map(Number);
  return ws.reduce((b, x) => Math.abs(x - w) < Math.abs(b - w) ? x : b, ws[0]);
}


/* ---------- tight bounds of a path (curves by their real extremes, not their handles) ---------- */
function tightBB(segs) {
  const b = BB0(); let px = 0, py = 0;
  const ext = (p0, p1, p2, p3) => { const r = [], a = -p0 + 3 * p1 - 3 * p2 + p3, bq = 2 * (p0 - 2 * p1 + p2), c = p1 - p0;
    if (Math.abs(a) < 1e-12) { if (Math.abs(bq) > 1e-12) r.push(-c / bq); } else { const D = bq * bq - 4 * a * c; if (D >= 0) { const q = Math.sqrt(D); r.push((-bq + q) / (2 * a), (-bq - q) / (2 * a)); } }
    return r.filter(t => t > 0 && t < 1); };
  const at = (p0, p1, p2, p3, t) => { const u = 1 - t; return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3; };
  for (const s of segs) {
    if (s[0] === "M" || s[0] === "L") { bbAdd(b, s[1], s[2]); px = s[1]; py = s[2]; }
    else if (s[0] === "C") { bbAdd(b, s[5], s[6]);
      for (const t of ext(px, s[1], s[3], s[5])) bbAdd(b, at(px, s[1], s[3], s[5], t), at(py, s[2], s[4], s[6], t));
      for (const t of ext(py, s[2], s[4], s[6])) bbAdd(b, at(px, s[1], s[3], s[5], t), at(py, s[2], s[4], s[6], t));
      px = s[5]; py = s[6]; }
  }
  return b;
}
// a path as polygons (curves cut into short lines) for inside tests
function flatten(segs) {
  const polys = []; let cur = null, px = 0, py = 0;
  for (const s of segs) {
    if (s[0] === "M") { cur = [[s[1], s[2]]]; polys.push(cur); px = s[1]; py = s[2]; }
    else if (s[0] === "L") { if (!cur) { cur = [[px, py]]; polys.push(cur); } cur.push([s[1], s[2]]); px = s[1]; py = s[2]; }
    else if (s[0] === "C") { if (!cur) { cur = [[px, py]]; polys.push(cur); } for (let k = 1; k <= 8; k++) { const t = k / 8, u = 1 - t; cur.push([u * u * u * px + 3 * u * u * t * s[1] + 3 * u * t * t * s[3] + t * t * t * s[5], u * u * u * py + 3 * u * u * t * s[2] + 3 * u * t * t * s[4] + t * t * t * s[6]]); } px = s[5]; py = s[6]; }
    else if (s[0] === "Z") { if (cur && cur.length) { px = cur[0][0]; py = cur[0][1]; } cur = null; }
  }
  return polys;
}
function inside(polys, eo, x, y) {
  let wn = 0, cross = 0;
  for (const p of polys) for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length];
    if (a[1] <= y) { if (b[1] > y && (b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1]) > 0) { wn++; cross++; } }
    else if (b[1] <= y && (b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1]) < 0) { wn--; cross++; } }
  return eo ? cross % 2 === 1 : wn !== 0;
}
// does a clip leave the whole box untouched? (corners, edge middles and the centre all inside)
function clipCovers(c, bb) {
  if (bb[0] >= c.bb[0] - .01 && bb[1] >= c.bb[1] - .01 && bb[2] <= c.bb[2] + .01 && bb[3] <= c.bb[3] + .01 && c.segs.length <= 6 && c.segs.filter(s => s[0] === "L").length === 3 && !c.segs.some(s => s[0] === "C")) {
    const xs = c.segs.filter(s => s[0] !== "Z").map(s => s[1]), ys = c.segs.filter(s => s[0] !== "Z").map(s => s[2]);
    if (xs.every(v => Math.abs(v - c.bb[0]) < .01 || Math.abs(v - c.bb[2]) < .01) && ys.every(v => Math.abs(v - c.bb[1]) < .01 || Math.abs(v - c.bb[3]) < .01)) return true;   // a plain rectangle
  }
  const P = c.poly || (c.poly = flatten(c.segs)), e = .02, xm = (bb[0] + bb[2]) / 2, ym = (bb[1] + bb[3]) / 2;
  return [[bb[0] + e, bb[1] + e], [bb[2] - e, bb[1] + e], [bb[2] - e, bb[3] - e], [bb[0] + e, bb[3] - e], [xm, bb[1] + e], [xm, bb[3] - e], [bb[0] + e, ym], [bb[2] - e, ym], [xm, ym]].every(([x, y]) => inside(P, c.eo, x, y));
}

/* ---------- find the card(s) on a page ---------- */
function cardLike(w, h) { const a = Math.min(w, h) * MM, b = Math.max(w, h) * MM; return a >= 40 && a <= 75 && b >= 65 && b <= 115 && b / a >= 1.3 && b / a <= 1.95; }
function findCards(pg) {
  const W = pg.w, H = pg.h, out = [];
  if (cardLike(W, H)) return [{ bb: [0, 0, W, H], why: "page" }];
  const cand = [];
  const add = (bb, why) => { if (!bbOk(bb)) return; const w = bb[2] - bb[0], h = bb[3] - bb[1]; if (!cardLike(w, h)) return;
    if (bbArea(bbI(bb, [0, 0, W, H])) < .9 * bbArea(bb)) return; cand.push({ bb: bb.slice(), why }); };
  for (const it of pg.items) {
    if (it.k === "path" && it.fill && !it.fill.none) add(it.bb, "shape");
    else if (it.k === "img" || it.k === "shade") add(it.bb, it.k === "img" ? "picture" : "shade");
    if (it.clip) for (const c of it.clip) add(c.bb, "clip");
  }
  // the same card found several ways -> one; a card inside another card (a frame) -> the outer one
  const same = (a, b) => Math.abs(a[0] - b[0]) < 4.3 && Math.abs(a[1] - b[1]) < 4.3 && Math.abs(a[2] - b[2]) < 4.3 && Math.abs(a[3] - b[3]) < 4.3;   // 1.5 mm
  for (const c of cand) { const o = out.find(x => same(x.bb, c.bb)); if (o) { o.bb = [Math.min(o.bb[0], c.bb[0]), Math.min(o.bb[1], c.bb[1]), Math.max(o.bb[2], c.bb[2]), Math.max(o.bb[3], c.bb[3])]; o.n++; } else out.push({ bb: c.bb, why: c.why, n: 1 }); }
  const kept = out.filter(c => !out.some(o => o !== c && bbArea(bbI(o.bb, c.bb)) > .6 * bbArea(c.bb) && bbArea(o.bb) > bbArea(c.bb) * 1.02));
  kept.forEach(c => { c.items = itemsIn(pg, c.bb).length; });
  const real = kept.filter(c => c.items > 0);
  real.sort((a, b) => Math.abs(a.bb[1] - b.bb[1]) > 28 ? a.bb[1] - b.bb[1] : a.bb[0] - b.bb[0]);
  if (real.length) return real.slice(0, 40).map(c => ({ bb: c.bb, why: c.why }));
  // nothing card-shaped: everything drawn on the page
  const b = BB0(); for (const it of pg.items) { const x = bbI(it.bb, [0, 0, W, H]); if (bbArea(x) > 0) { bbAdd(b, x[0], x[1]); bbAdd(b, x[2], x[3]); } }
  return bbOk(b) && bbArea(b) > 0 ? [{ bb: b, why: "content" }] : [];
}
// what belongs to a card: drawn over it, and either centred on it or covering a good part of it
function itemsIn(pg, bb) {
  const A = bbArea(bb);
  return pg.items.filter(it => { const x = bbI(it.bb, bb); if (!(x[2] > x[0] && x[3] > x[1]) && !(it.k === "path" && it.stroke && x[2] >= x[0] && x[3] >= x[1])) return false;
    const cx = (it.bb[0] + it.bb[2]) / 2, cy = (it.bb[1] + it.bb[3]) / 2;
    return (cx >= bb[0] - 1.5 && cx <= bb[2] + 1.5 && cy >= bb[1] - 1.5 && cy <= bb[3] + 1.5) || bbArea(x) >= .3 * A; });
}
// I2b.2: cards that are the same design (same shapes and pictures in the same places; only the texts differ, as in print-merge) -> one
function cardSig(pg, c) {
  const set = new Set(), q = v => Math.round(v * 2 + 1e-6) / 2;   // half-mm grid
  for (const it of itemsIn(pg, c.bb)) {
    if (it.k === "text") { set.add("t|" + q((it.bb[1] + it.bb[3]) / 2 * MM - c.bb[1] * MM)); continue; }   // which text rows there are (not what they say)
    let k = it.k + "|" + [it.bb[0] - c.bb[0], it.bb[1] - c.bb[1], it.bb[2] - c.bb[0], it.bb[3] - c.bb[1]].map(v => q(v * MM)).join(",");
    if (it.k === "path") k += "|" + ((it.fill && (it.fill.c || (it.fill.grad ? "blend" : ""))) || "") + "|" + ((it.stroke && it.stroke.c) || "");
    set.add(k);
  }
  return { set, w: (c.bb[2] - c.bb[0]) * MM, h: (c.bb[3] - c.bb[1]) * MM };
}
function sameDesign(a, b) {
  if (Math.abs(a.w - b.w) > 1 || Math.abs(a.h - b.h) > 1) return false;
  if (!a.set.size && !b.set.size) return true;
  let both = 0; for (const k of a.set) if (b.set.has(k)) both++;
  return both / (a.set.size + b.set.size - both) >= .8;
}
// all cards -> one per design (the first of each), with how many and on which pages
function groupCards(cards, pages) {
  const out = [];
  for (const c of cards) {
    const sig = cardSig(pages[c.page], c), g = out.find(x => sameDesign(x.sig, sig));
    if (g) { g.count++; if (!g.pages.includes(c.page)) g.pages.push(c.page); }
    else out.push(Object.assign(c, { sig, count: 1, pages: [c.page] }));
  }
  out.forEach(g => { delete g.sig; });
  return out;
}
// the default front / back from what was found
function pickSides(cards) {
  if (!cards.length) return { front: -1, back: -1 };
  if (cards.length === 1) return { front: 0, back: -1 };
  if (cards.length === 2) return { front: 0, back: 1 };
  const pages = [...new Set(cards.map(c => c.page))];
  if (pages.length >= 2) { const f = cards.findIndex(c => c.page === pages[0]), b = cards.findIndex(c => c.page === pages[1]); return { front: f, back: b }; }
  return { front: 0, back: -1 };
}


/* ===================== I2d: an SVG file read into the same display list as a PDF page (page points, y down) ===================== */
// The file is parsed as XML (nothing in it runs), cleaned (scripts, outside links, event handlers removed), then walked:
// shapes, texts, pictures, groups, cuts, colour blends and styles become the same items readPage makes, so the card finder,
// both versions, the comparison and the data recognition work unchanged. What can't be read exactly (effects, masks, patterns,
// text on a curve, fonts that are not ours but are on this computer) is drawn by the browser into a picture, so it still looks the same.
const SVG_NS = "http://www.w3.org/2000/svg", XLINK_NS = "http://www.w3.org/1999/xlink";
const PX = .75;                             // one CSS pixel (an SVG user unit at 1:1) in points
const SVG_MAX_EL = 40000, SVG_MAX_PICS = 40;
const CSS_COLORS = "aliceblue:f0f8ff,antiquewhite:faebd7,aqua:00ffff,aquamarine:7fffd4,azure:f0ffff,beige:f5f5dc,bisque:ffe4c4,black:000000,blanchedalmond:ffebcd,blue:0000ff,blueviolet:8a2be2,brown:a52a2a,burlywood:deb887,cadetblue:5f9ea0,chartreuse:7fff00,chocolate:d2691e,coral:ff7f50,cornflowerblue:6495ed,cornsilk:fff8dc,crimson:dc143c,cyan:00ffff,darkblue:00008b,darkcyan:008b8b,darkgoldenrod:b8860b,darkgray:a9a9a9,darkgreen:006400,darkgrey:a9a9a9,darkkhaki:bdb76b,darkmagenta:8b008b,darkolivegreen:556b2f,darkorange:ff8c00,darkorchid:9932cc,darkred:8b0000,darksalmon:e9967a,darkseagreen:8fbc8f,darkslateblue:483d8b,darkslategray:2f4f4f,darkslategrey:2f4f4f,darkturquoise:00ced1,darkviolet:9400d3,deeppink:ff1493,deepskyblue:00bfff,dimgray:696969,dimgrey:696969,dodgerblue:1e90ff,firebrick:b22222,floralwhite:fffaf0,forestgreen:228b22,fuchsia:ff00ff,gainsboro:dcdcdc,ghostwhite:f8f8ff,gold:ffd700,goldenrod:daa520,gray:808080,green:008000,greenyellow:adff2f,grey:808080,honeydew:f0fff0,hotpink:ff69b4,indianred:cd5c5c,indigo:4b0082,ivory:fffff0,khaki:f0e68c,lavender:e6e6fa,lavenderblush:fff0f5,lawngreen:7cfc00,lemonchiffon:fffacd,lightblue:add8e6,lightcoral:f08080,lightcyan:e0ffff,lightgoldenrodyellow:fafad2,lightgray:d3d3d3,lightgreen:90ee90,lightgrey:d3d3d3,lightpink:ffb6c1,lightsalmon:ffa07a,lightseagreen:20b2aa,lightskyblue:87cefa,lightslategray:778899,lightslategrey:778899,lightsteelblue:b0c4de,lightyellow:ffffe0,lime:00ff00,limegreen:32cd32,linen:faf0e6,magenta:ff00ff,maroon:800000,mediumaquamarine:66cdaa,mediumblue:0000cd,mediumorchid:ba55d3,mediumpurple:9370db,mediumseagreen:3cb371,mediumslateblue:7b68ee,mediumspringgreen:00fa9a,mediumturquoise:48d1cc,mediumvioletred:c71585,midnightblue:191970,mintcream:f5fffa,mistyrose:ffe4e1,moccasin:ffe4b5,navajowhite:ffdead,navy:000080,oldlace:fdf5e6,olive:808000,olivedrab:6b8e23,orange:ffa500,orangered:ff4500,orchid:da70d6,palegoldenrod:eee8aa,palegreen:98fb98,paleturquoise:afeeee,palevioletred:db7093,papayawhip:ffefd5,peachpuff:ffdab9,peru:cd853f,pink:ffc0cb,plum:dda0dd,powderblue:b0e0e6,purple:800080,rebeccapurple:663399,red:ff0000,rosybrown:bc8f8f,royalblue:4169e1,saddlebrown:8b4513,salmon:fa8072,sandybrown:f4a460,seagreen:2e8b57,seashell:fff5ee,sienna:a0522d,silver:c0c0c0,skyblue:87ceeb,slateblue:6a5acd,slategray:708090,slategrey:708090,snow:fffafa,springgreen:00ff7f,steelblue:4682b4,tan:d2b48c,teal:008080,thistle:d8bfd8,tomato:ff6347,turquoise:40e0d0,violet:ee82ee,wheat:f5deb3,white:ffffff,whitesmoke:f5f5f5,yellow:ffff00,yellowgreen:9acd32"
  .split(",").reduce((m, p) => { const [k, v] = p.split(":"); m[k] = "#" + v; return m; }, {});
// a colour: { c: "#rrggbb", a } · { none: 1 } · { url: "id" } · { current: 1 } · null (not understood)
function svgColor(v) {
  v = String(v == null ? "" : v).trim(); if (!v) return null;
  const lo = v.toLowerCase();
  if (lo === "none" || lo === "transparent") return { none: 1 };
  if (lo === "currentcolor") return { current: 1 };
  const u = /^url\(\s*["']?#([^"')\s]+)["']?\s*\)\s*(.*)$/i.exec(v); if (u) return { url: u[1], fallback: u[2] ? svgColor(u[2]) : null };
  if (CSS_COLORS[lo]) return { c: CSS_COLORS[lo], a: 1 };
  let m = /^#([0-9a-f]{3,8})$/i.exec(v);
  if (m) { let h = m[1].toLowerCase(); if (h.length === 3 || h.length === 4) h = h.split("").map(c => c + c).join(""); if (h.length !== 6 && h.length !== 8) return null;
    return { c: "#" + h.slice(0, 6), a: h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1 }; }
  m = /^rgba?\(\s*([^)]*)\)$/i.exec(v);
  if (m) { const p = m[1].split(/[\s,\/]+/).filter(Boolean); if (p.length < 3) return null;
    const ch = s => /%$/.test(s) ? parseFloat(s) * 2.55 : parseFloat(s), al = p[3] == null ? 1 : /%$/.test(p[3]) ? parseFloat(p[3]) / 100 : parseFloat(p[3]);
    return { c: rgbHex([ch(p[0]), ch(p[1]), ch(p[2])]), a: isFinite(al) ? Math.max(0, Math.min(1, al)) : 1 }; }
  m = /^hsla?\(\s*([^)]*)\)$/i.exec(v);
  if (m) { const p = m[1].split(/[\s,\/]+/).filter(Boolean); if (p.length < 3) return null;
    const H = ((parseFloat(p[0]) % 360) + 360) % 360 / 360, Sx = parseFloat(p[1]) / 100, Lx = parseFloat(p[2]) / 100, al = p[3] == null ? 1 : /%$/.test(p[3]) ? parseFloat(p[3]) / 100 : parseFloat(p[3]);
    const q = Lx < .5 ? Lx * (1 + Sx) : Lx + Sx - Lx * Sx, pp = 2 * Lx - q, f = t => { t = (t + 1) % 1; return t < 1 / 6 ? pp + (q - pp) * 6 * t : t < .5 ? q : t < 2 / 3 ? pp + (q - pp) * (2 / 3 - t) * 6 : pp; };
    return { c: rgbHex([f(H + 1 / 3) * 255, f(H) * 255, f(H - 1 / 3) * 255]), a: isFinite(al) ? al : 1 }; }
  return null;
}
// transform="…" -> matrix (point -> parent)
function svgTransform(v) {
  let acc = [1, 0, 0, 1, 0, 0]; const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/gi; let m;
  while ((m = re.exec(String(v || "")))) {
    const a = (m[2].match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi) || []).map(Number), k = m[1].toLowerCase(), D = Math.PI / 180; let T = null;
    if (k === "matrix" && a.length >= 6) T = a.slice(0, 6);
    else if (k === "translate") T = [1, 0, 0, 1, a[0] || 0, a[1] || 0];
    else if (k === "scale") T = [a[0] == null ? 1 : a[0], 0, 0, a[1] == null ? (a[0] == null ? 1 : a[0]) : a[1], 0, 0];
    else if (k === "rotate") { const c = Math.cos((a[0] || 0) * D), s = Math.sin((a[0] || 0) * D), R = [c, s, -s, c, 0, 0];
      T = a.length >= 3 ? mul(mul([1, 0, 0, 1, -a[1], -a[2]], R), [1, 0, 0, 1, a[1], a[2]]) : R; }
    else if (k === "skewx") T = [1, 0, Math.tan((a[0] || 0) * D), 1, 0, 0];
    else if (k === "skewy") T = [1, Math.tan((a[0] || 0) * D), 0, 1, 0, 0];
    if (T && T.every(isFinite)) acc = mul(T, acc);
  }
  return acc;
}
// path data -> absolute M L C Z (user space); arcs become curves; a broken part ends the path there (as browsers do)
function svgPathSegs(d) {
  const s = String(d || ""), n = s.length, out = []; let i = 0, cmd = "", cx = 0, cy = 0, sx = 0, sy = 0, lc = null, lq = null;
  const ws = () => { while (i < n && /[\s,]/.test(s[i])) i++; };
  const NR = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
  const num = () => { ws(); NR.lastIndex = i; const m = NR.exec(s); if (!m) return null; i = NR.lastIndex; return +m[0]; };
  const flag = () => { ws(); const c = s[i]; if (c === "0" || c === "1") { i++; return +c; } return null; };
  const C = (x1, y1, x2, y2, x, y) => { out.push(["C", x1, y1, x2, y2, x, y]); cx = x; cy = y; };
  while (true) {
    ws(); if (i >= n) break;
    const ch = s[i];
    if (/[A-Za-z]/.test(ch)) { cmd = ch; i++; } else if (!cmd || /[Zz]/.test(cmd)) break;
    const rel = cmd === cmd.toLowerCase(), K = cmd.toUpperCase(), ox = rel ? cx : 0, oy = rel ? cy : 0;
    if (K === "Z") { out.push(["Z"]); cx = sx; cy = sy; lc = lq = null; continue; }
    if (K === "M") { const x = num(), y = num(); if (x == null || y == null) break; cx = ox + x; cy = oy + y; sx = cx; sy = cy; out.push(["M", cx, cy]); cmd = rel ? "l" : "L"; lc = lq = null; continue; }
    if (K === "L") { const x = num(), y = num(); if (x == null || y == null) break; cx = ox + x; cy = oy + y; out.push(["L", cx, cy]); lc = lq = null; continue; }
    if (K === "H") { const x = num(); if (x == null) break; cx = ox + x; out.push(["L", cx, cy]); lc = lq = null; continue; }
    if (K === "V") { const y = num(); if (y == null) break; cy = oy + y; out.push(["L", cx, cy]); lc = lq = null; continue; }
    if (K === "C") { const a = [num(), num(), num(), num(), num(), num()]; if (a.some(v => v == null)) break; C(ox + a[0], oy + a[1], ox + a[2], oy + a[3], ox + a[4], oy + a[5]); lc = [ox + a[2], oy + a[3]]; lq = null; continue; }
    if (K === "S") { const a = [num(), num(), num(), num()]; if (a.some(v => v == null)) break; const r = lc ? [2 * cx - lc[0], 2 * cy - lc[1]] : [cx, cy];
      C(r[0], r[1], ox + a[0], oy + a[1], ox + a[2], oy + a[3]); lc = [ox + a[0], oy + a[1]]; lq = null; continue; }
    if (K === "Q" || K === "T") { let q; if (K === "Q") { const a = [num(), num()]; if (a.some(v => v == null)) break; q = [ox + a[0], oy + a[1]]; } else q = lq ? [2 * cx - lq[0], 2 * cy - lq[1]] : [cx, cy];
      const x = num(), y = num(); if (x == null || y == null) break; const X = ox + x, Y = oy + y;
      C(cx + 2 / 3 * (q[0] - cx), cy + 2 / 3 * (q[1] - cy), X + 2 / 3 * (q[0] - X), Y + 2 / 3 * (q[1] - Y), X, Y); lq = q; lc = null; continue; }
    if (K === "A") { const rx = num(), ry = num(), rot = num(), la = flag(), sw = flag(), x = num(), y = num();
      if ([rx, ry, rot, la, sw, x, y].some(v => v == null)) break; arcTo(cx, cy, rx, ry, rot, la, sw, ox + x, oy + y, C); cx = ox + x; cy = oy + y; lc = lq = null; continue; }
    break;
  }
  return out;
}
// an elliptical arc as cubic curves (SVG endpoint form)
function arcTo(x1, y1, rx, ry, phi, fa, fs, x2, y2, C) {
  if (x1 === x2 && y1 === y2) return;
  rx = Math.abs(rx); ry = Math.abs(ry); if (!rx || !ry) { C(x1, y1, x2, y2, x2, y2); return; }
  const p = phi * Math.PI / 180, cp = Math.cos(p), sp = Math.sin(p), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy; let L = x1p * x1p / (rx * rx) + y1p * y1p / (ry * ry); if (L > 1) { rx *= Math.sqrt(L); ry *= Math.sqrt(L); }
  const num0 = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p, den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  let co = Math.sqrt(Math.max(0, num0 / den)); if (fa === fs) co = -co;
  const cxp = co * rx * y1p / ry, cyp = -co * ry * x1p / rx, cx = cp * cxp - sp * cyp + (x1 + x2) / 2, cy = sp * cxp + cp * cyp + (y1 + y2) / 2;
  const ang = (ux, uy, vx, vy) => { const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy); return a; };
  const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry); let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!fs && dt > 0) dt -= 2 * Math.PI; else if (fs && dt < 0) dt += 2 * Math.PI;
  const segs = Math.max(1, Math.ceil(Math.abs(dt) / (Math.PI / 2) - 1e-9)), d = dt / segs, k = 4 / 3 * Math.tan(d / 4);
  const P = (t) => [cx + rx * Math.cos(t) * cp - ry * Math.sin(t) * sp, cy + rx * Math.cos(t) * sp + ry * Math.sin(t) * cp];
  const D1 = (t) => [-rx * Math.sin(t) * cp - ry * Math.cos(t) * sp, -rx * Math.sin(t) * sp + ry * Math.cos(t) * cp];
  for (let j = 0; j < segs; j++) { const a = t1 + j * d, b = a + d, pa = P(a), pb = P(b), da = D1(a), db = D1(b);
    C(pa[0] + k * da[0], pa[1] + k * da[1], pb[0] - k * db[0], pb[1] - k * db[1], pb[0], pb[1]); }
}
const KAPPA = .5522847498;
function ellipseSegs(cx, cy, rx, ry) {
  const kx = rx * KAPPA, ky = ry * KAPPA;
  return [["M", cx + rx, cy], ["C", cx + rx, cy + ky, cx + kx, cy + ry, cx, cy + ry], ["C", cx - kx, cy + ry, cx - rx, cy + ky, cx - rx, cy], ["C", cx - rx, cy - ky, cx - kx, cy - ry, cx, cy - ry], ["C", cx + kx, cy - ry, cx + rx, cy - ky, cx + rx, cy], ["Z"]];
}
function rectSegs(x, y, w, h, rx, ry) {
  if (!(w > 0 && h > 0)) return [];
  rx = Math.min(Math.max(0, rx), w / 2); ry = Math.min(Math.max(0, ry), h / 2);
  if (!rx || !ry) return [["M", x, y], ["L", x + w, y], ["L", x + w, y + h], ["L", x, y + h], ["Z"]];
  const kx = rx * (1 - KAPPA), ky = ry * (1 - KAPPA);
  return [["M", x + rx, y], ["L", x + w - rx, y], ["C", x + w - kx, y, x + w, y + ky, x + w, y + ry], ["L", x + w, y + h - ry], ["C", x + w, y + h - ky, x + w - kx, y + h, x + w - rx, y + h],
    ["L", x + rx, y + h], ["C", x + kx, y + h, x, y + h - ky, x, y + h - ry], ["L", x, y + ry], ["C", x, y + ky, x + kx, y, x + rx, y], ["Z"]];
}
const segsBy = (segs, m) => segs.map(s => { if (s[0] === "Z") return s; const o = [s[0]]; for (let k = 1; k < s.length; k += 2) { const p = ap(m, s[k], s[k + 1]); o.push(p[0], p[1]); } return o; });
// the parts of a <style> we understand: plain selectors (tag, .class, #id and their combinations), in order
function svgCss(text, notes) {
  const rules = []; let order = 0;
  const t = String(text || "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/<!\[CDATA\[|\]\]>/g, "");
  const re = /([^{}@]+)\{([^{}]*)\}|@[^{;]*(?:\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}|;)/g; let m;
  while ((m = re.exec(t))) {
    if (!m[1]) continue;   // @font-face, @media … : not used here (the browser's picture keeps them)
    const decl = svgDecls(m[2]);
    for (let sel of m[1].split(",")) { sel = sel.trim(); if (!sel) continue;
      const sm = /^([a-zA-Z][\w-]*|\*)?((?:[.#][\w-]+)*)$/.exec(sel);
      if (!sm) { notes.cssSkipped++; continue; }
      const parts = (sm[2].match(/[.#][\w-]+/g) || []), ids = parts.filter(p => p[0] === "#").map(p => p.slice(1)), cls = parts.filter(p => p[0] === ".").map(p => p.slice(1));
      rules.push({ tag: sm[1] && sm[1] !== "*" ? sm[1].toLowerCase() : "", ids, cls, spec: ids.length * 100 + cls.length * 10 + (sm[1] && sm[1] !== "*" ? 1 : 0), order: order++, decl });
    }
  }
  return rules;   // sorted by weight where all the file's <style>s are put together
}
function svgDecls(text) {
  const o = {};
  for (const part of String(text || "").split(";")) { const k = part.indexOf(":"); if (k < 0) continue;
    const name = part.slice(0, k).trim().toLowerCase(), val = part.slice(k + 1).replace(/!important/i, "").trim(); if (name && val) o[name] = val; }
  return o;
}
const SVG_PROPS = ["fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "opacity", "display", "visibility",
  "font-family", "font-size", "font-weight", "font-style", "text-anchor", "letter-spacing", "color", "clip-path", "clip-rule", "mask", "filter", "stop-color", "stop-opacity", "marker-start", "marker-mid", "marker-end", "marker"];
const SVG_INHERIT = new Set(["fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "visibility",
  "font-family", "font-size", "font-weight", "font-style", "text-anchor", "letter-spacing", "color", "clip-rule", "marker-start", "marker-mid", "marker-end"]);
const SVG_SKIP = new Set(["defs", "clippath", "mask", "pattern", "marker", "lineargradient", "radialgradient", "filter", "style", "title", "desc", "metadata", "symbol", "script", "font", "font-face", "glyph", "missing-glyph", "view", "cursor"]);
// the clean copy: nothing in it can run or reach outside the file
const SVG_DROP = /^(script|foreignobject|iframe|object|embed|audio|video|canvas|animate|animatemotion|animatetransform|animatecolor|set|handler|listener|discard)$/i;
function svgClean(root, notes) {
  const all = [root, ...root.getElementsByTagName("*")];
  for (const el of all) {
    if (!el.parentNode) continue;
    const ln = String(el.localName || "");
    if ((el.namespaceURI && el.namespaceURI !== SVG_NS) && el !== root) { if (/^(html|xhtml)/i.test(el.namespaceURI) || /xhtml/i.test(el.namespaceURI)) { el.parentNode.removeChild(el); notes.removed++; } continue; }
    if (SVG_DROP.test(ln)) { el.parentNode.removeChild(el); notes.removed++; continue; }
    for (const at of Array.from(el.attributes || [])) {
      const nm = at.name.toLowerCase(), v = String(at.value || "");
      if (/^on/.test(nm)) { el.removeAttribute(at.name); notes.removed++; continue; }
      if (/(^|:)href$/.test(nm)) {
        if (/^#/.test(v.trim())) continue;
        if ((ln === "image" || ln === "feimage") && /^data:image\/(png|jpe?g|gif|webp|bmp|svg\+xml)[;,]/i.test(v.trim())) continue;
        el.removeAttribute(at.name); if (ln === "image" || ln === "feimage" || ln === "use") notes.external++; else notes.removed++; continue;
      }
      if (/javascript:|vbscript:/i.test(v)) { el.removeAttribute(at.name); notes.removed++; continue; }
      if (/url\(/i.test(v) && /url\(\s*["']?(?!#|data:)/i.test(v)) { el.setAttribute(at.name, v.replace(/url\(\s*["']?(?!#|data:)[^)]*\)/gi, "none")); notes.external++; }
    }
    if (ln === "style") { const t = el.textContent || ""; const t2 = t.replace(/@import[^;]*;?/gi, "").replace(/url\(\s*["']?(?!#|data:)[^)]*\)/gi, "none"); if (t2 !== t) { el.textContent = t2; notes.external++; } }
  }
}
// font in the SVG -> an object fontInfo understands
function svgFont(st) {
  const fams = String(st["font-family"] || "").split(",").map(s => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
  const GEN = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui)$/i;
  const fam = fams.find(f => !GEN.test(f)) || "", gen = (fams.find(f => GEN.test(f)) || (fam ? "" : "serif")).toLowerCase();
  let w = String(st["font-weight"] || "400").toLowerCase(); w = w === "bold" || w === "bolder" ? 700 : w === "normal" || w === "lighter" ? 400 : parseInt(w, 10) || 400;
  const italic = /italic|oblique/i.test(st["font-style"] || "");
  const wname = w >= 800 ? " Black" : w >= 700 ? " Bold" : w >= 600 ? " SemiBold" : w >= 500 ? " Medium" : w <= 300 ? " Light" : "";
  return { name: fam ? fam + wname + (italic ? " Italic" : "") : "", fallbackName: gen === "sans-serif" || gen === "system-ui" ? "sans-serif" : gen === "monospace" ? "monospace" : gen ? "serif" : "", bold: w >= 700, black: w >= 800, italic, svg: true, family: fam, weight: w };
}
// is a font on this computer? (the browser draws the SVG with it)
const fontHereMemo = {};
function fontHere(fam, env) {
  if (!fam) return false; if (env && env.fontHere) return env.fontHere(fam);
  if (fam in fontHereMemo) return fontHereMemo[fam]; let r = false;
  try { const c = document.createElement("canvas").getContext("2d");
    if (c) { const t = "mmmmmmmmmmlli1WQ@#ग"; r = ["monospace", "serif", "sans-serif"].some(g => { c.font = `40px ${g}`; const a = c.measureText(t).width; c.font = `40px "${fam}", ${g}`; return Math.abs(c.measureText(t).width - a) > .01; }); } } catch (e) { r = false; }
  return (fontHereMemo[fam] = r);
}
// an SVG as text -> picture (browser: through an <img>, so nothing in it runs or loads)
async function svgImage(text, env) {
  if (env && env.svgImage) return env.svgImage(text);
  const url = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" }));
  try { const im = new Image(); await new Promise((ok, no) => { const t = setTimeout(() => no(new Error("The SVG took too long to draw.")), 30000); im.onload = () => { clearTimeout(t); ok(); }; im.onerror = () => { clearTimeout(t); no(new Error("The SVG could not be drawn.")); }; im.src = url; });
    if (im.decode) { try { await im.decode(); } catch (e) { /* drawn anyway */ } } return im; }
  finally { setTimeout(() => URL.revokeObjectURL(url), 0); }
}
async function dataImage(href, env) {
  if (env && env.loadImage) return env.loadImage(href);
  const im = new Image(); await new Promise((ok, no) => { const t = setTimeout(() => no(new Error("slow picture")), 20000); im.onload = () => { clearTimeout(t); ok(); }; im.onerror = () => { clearTimeout(t); no(new Error("bad picture")); }; im.src = href; });
  if (im.decode) { try { await im.decode(); } catch (e) { /* drawn anyway */ } } return im;
}
// part of the (clean) SVG drawn by the browser: bb in page points, w × h pixels; only = the one element to show (the rest hidden)
async function svgRaster(P, bb, w, h, only, env) {
  const root = P.root.cloneNode(true);
  const R = inv(P.rootM), a = ap(R, bb[0], bb[1]), b = ap(R, bb[2], bb[3]);
  root.setAttribute("viewBox", `${a[0]} ${a[1]} ${b[0] - a[0]} ${b[1] - a[1]}`); root.setAttribute("width", w); root.setAttribute("height", h); root.setAttribute("preserveAspectRatio", "none");
  root.removeAttribute("x"); root.removeAttribute("y"); root.removeAttribute("transform");
  if (only != null) {   // everything drawn beside the element (on every level up to the root) hidden; what it uses (blends, cuts, patterns, masks) stays
    const t = root.querySelector(`[data-imp-i="${only}"]`);
    for (let nd = t; nd && nd !== root; nd = nd.parentNode) for (const sib of Array.from((nd.parentNode && nd.parentNode.children) || [])) {
      if (sib === nd || SVG_SKIP.has(String(sib.localName || "").toLowerCase())) continue; const st0 = String(sib.getAttribute("style") || "").trim(); sib.setAttribute("style", (st0 ? st0.replace(/;?\s*$/, ";") : "") + "visibility:hidden"); }
  }
  const txt = new XMLSerializer().serializeToString(root);
  const im = await svgImage(txt, env), cv = newCanvas(w, h, env); cv.getContext("2d").drawImage(im, 0, 0, w, h); return cv;
}
// the reference picture of an SVG page (the card as the browser draws the file), like pdfPicture
async function svgPicture(pg, bb, k, env) {
  const sc = k / (1 / MM), w = Math.max(1, Math.round((bb[2] - bb[0]) * sc)), h = Math.max(1, Math.round((bb[3] - bb[1]) * sc));
  const pic = await svgRaster(pg.svg, bb, w, h, null, env || pg.env);
  const cv = newCanvas(w, h, env || pg.env), x = cv.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.drawImage(pic, 0, 0); return cv;
}

async function readSvg(text, opt) {
  const E = opt && opt.E, env = opt && opt.env, PXU = (opt && opt.px) || PX;   // PXU: points per px (96 dpi; some programs mean 72 dpi)
  const notes = { hiddenText: 0, unsupported: [], softMask: 0, blend: 0, tiling: 0, mesh: 0, type3: 0, svg: true, removed: 0, external: 0, effects: 0, shadows: 0, cssSkipped: 0, fontPics: 0 };
  const src = String(text || "");
  const ents = (src.match(/<!ENTITY/gi) || []).length;
  if (ents > 30 || /<!ENTITY[^>]*["'][^"']*&[^"']*["']/i.test(src)) throw new Error("This SVG uses features that are not read here (entities inside entities). Save it again as plain SVG.");
  const P0 = opt && opt.DOMParser ? new opt.DOMParser() : new DOMParser();
  const doc = P0.parseFromString(src, "image/svg+xml"), root = doc.documentElement;
  if (!root || root.localName !== "svg" || doc.getElementsByTagName("parsererror").length) throw new Error("This SVG is damaged and can't be read.");
  const count = root.getElementsByTagName("*").length; if (count > SVG_MAX_EL) throw new Error(`This SVG has too many parts to import (${count}). Save only the card, or as PDF.`);
  svgClean(root, notes);
  let idx = 0; for (const el of [root, ...root.getElementsByTagName("*")]) el.setAttribute("data-imp-i", String(idx++));
  // ids, styles
  const byId = {}; for (const el of root.getElementsByTagName("*")) { const i = el.getAttribute("id"); if (i && !byId[i]) byId[i] = el; }
  const rules = []; for (const s of root.getElementsByTagName("style")) rules.push(...svgCss(s.textContent, notes));
  rules.sort((a, b) => a.spec - b.spec || a.order - b.order);
  const declsOf = el => {
    const o = {};
    for (const p of SVG_PROPS) { const v = el.getAttribute(p); if (v != null && v !== "") o[p] = v; }   // presentation attributes: lowest
    const cls = String(el.getAttribute("class") || "").split(/\s+/).filter(Boolean), id = el.getAttribute("id"), tag = String(el.localName || "").toLowerCase();
    for (const r of rules) if ((!r.tag || r.tag === tag) && r.ids.every(x => x === id) && r.cls.every(c => cls.includes(c))) Object.assign(o, r.decl);
    Object.assign(o, svgDecls(el.getAttribute("style")));
    if (o.font) { const f = String(o.font); const m = /(?:(italic|oblique)\s+)?(?:(bold|bolder|[1-9]00)\s+)?([\d.]+(?:px|pt|mm|em)?)(?:\/[\d.]+\S*)?\s+(.+)$/i.exec(f); if (m) { if (m[1]) o["font-style"] = m[1]; if (m[2]) o["font-weight"] = m[2]; o["font-size"] = m[3]; o["font-family"] = m[4]; } }
    return o;
  };
  const styleOf = (el, parent) => {
    const own = declsOf(el), st = {};
    for (const k of SVG_INHERIT) if (parent[k] != null) st[k] = parent[k];
    for (const k in own) { const v = own[k]; if (v === "inherit") { if (parent[k] != null) st[k] = parent[k]; } else st[k] = v; }
    // sizes in em / % are taken against the parent's font size
    if (own["font-size"]) st._fs = lenFont(own["font-size"], parent._fs || 16); else st._fs = parent._fs || 16;
    return st;
  };
  const lenFont = (v, pfs) => { const m = /^([+-]?[\d.]+(?:e[+-]?\d+)?)\s*([a-z%]*)$/i.exec(String(v).trim()); if (!m) { const K = { small: 13, medium: 16, large: 18, "x-large": 24, "xx-large": 32, "x-small": 10, "xx-small": 9 }; return K[String(v).trim()] || pfs; }
    const n = +m[1], u = m[2].toLowerCase(); return u === "em" ? n * pfs : u === "%" ? n / 100 * pfs : n * (UNIT[u] || 1); };
  const UNIT = { "": 1, px: 1, pt: 4 / 3, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96, q: 96 / 101.6 };
  // the page: width / height (points) and the root's user space -> points
  const ptOf = (v, def) => { const m = /^([+-]?[\d.]+(?:e[+-]?\d+)?)\s*([a-z%]*)$/i.exec(String(v == null ? "" : v).trim()); if (!m || m[2] === "%") return def; const n = +m[1], u = m[2].toLowerCase(); if (!(n > 0)) return def;
    return u === "pt" ? n : u === "mm" ? n * 72 / 25.4 : u === "cm" ? n * 720 / 25.4 : u === "in" ? n * 72 : u === "pc" ? n * 12 : u === "em" ? n * 12 : n * PXU; };
  const pxUnits = ["width", "height"].every(k => { const v = String(root.getAttribute(k) == null ? "" : root.getAttribute(k)).trim(); return !v || /^[\d.]+(e[+-]?\d+)?(px)?$/i.test(v) || /%$/.test(v); });
  const vb = String(root.getAttribute("viewBox") || "").split(/[\s,]+/).map(Number), hasVB = vb.length === 4 && vb.every(isFinite) && vb[2] > 0 && vb[3] > 0;
  let W = ptOf(root.getAttribute("width"), hasVB ? vb[2] * PXU : 0), H = ptOf(root.getAttribute("height"), hasVB ? vb[3] * PXU : 0);
  if (hasVB && W && !H) H = W * vb[3] / vb[2]; if (hasVB && H && !W) W = H * vb[2] / vb[3];
  if (!W || !H) { W = W || 300 * PXU; H = H || 150 * PXU; }
  const viewBoxM = (vbx, w, h, par) => {   // viewBox -> a box w × h (preserveAspectRatio)
    const p = String(par || "xMidYMid meet").trim().split(/\s+/), al = p[0] || "xMidYMid", slice = p[1] === "slice";
    if (al === "none") return [w / vbx[2], 0, 0, h / vbx[3], -vbx[0] * w / vbx[2], -vbx[1] * h / vbx[3]];
    const s = slice ? Math.max(w / vbx[2], h / vbx[3]) : Math.min(w / vbx[2], h / vbx[3]);
    const fx = /xMid/.test(al) ? .5 : /xMax/.test(al) ? 1 : 0, fy = /YMid/.test(al) ? .5 : /YMax/.test(al) ? 1 : 0;
    return [s, 0, 0, s, (w - vbx[2] * s) * fx - vbx[0] * s, (h - vbx[3] * s) * fy - vbx[1] * s];
  };
  const rootM = hasVB ? viewBoxM(vb, W, H, root.getAttribute("preserveAspectRatio")) : [PXU, 0, 0, PXU, 0, 0];
  const vpW = hasVB ? vb[2] : W / PXU, vpH = hasVB ? vb[3] : H / PXU;
  const items = [], jobs = [];
  const L = (v, axis, fs) => {   // a length in user units
    const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([a-z%]*)$/i.exec(String(v == null ? "" : v).trim()); if (!m) return 0; const n = +m[1], u = m[2].toLowerCase();
    if (u === "%") return n / 100 * (axis === "x" ? vpW : axis === "y" ? vpH : Math.sqrt((vpW * vpW + vpH * vpH) / 2));
    if (u === "em") return n * (fs || 16); if (u === "ex") return n * (fs || 16) / 2; return n * (UNIT[u] || 1);
  };
  const A = (el, k, axis, fs, def) => { const v = el.getAttribute(k); return v == null || v === "" ? (def || 0) : L(v, axis, fs); };
  const LIST = (el, k, axis, fs) => { const v = el.getAttribute(k); return v == null ? null : String(v).trim().split(/[\s,]+/).filter(Boolean).map(x => L(x, axis, fs)); };
  const fnum = (v, d) => { const n = parseFloat(v); return isFinite(n) ? n : d; };
  const opac = v => { if (v == null) return 1; const s = String(v).trim(); const n = /%$/.test(s) ? parseFloat(s) / 100 : parseFloat(s); return isFinite(n) ? Math.max(0, Math.min(1, n)) : 1; };
  const urlId = v => { const m = /url\(\s*["']?#([^"')\s]+)/i.exec(String(v || "")); return m ? m[1] : ""; };
  const hrefOf = el => el.getAttribute("href") || el.getAttributeNS(XLINK_NS, "href") || el.getAttribute("xlink:href") || "";
  // geometry of a basic element, in its own user space
  const geom = (el, tag, fs) => {
    if (tag === "path") return svgPathSegs(el.getAttribute("d"));
    if (tag === "rect") { const w = A(el, "width", "x", fs), h = A(el, "height", "y", fs); let rx = el.getAttribute("rx"), ry = el.getAttribute("ry");
      rx = rx == null || rx === "auto" ? null : L(rx, "x", fs); ry = ry == null || ry === "auto" ? null : L(ry, "y", fs); if (rx == null) rx = ry || 0; if (ry == null) ry = rx || 0;
      return rectSegs(A(el, "x", "x", fs), A(el, "y", "y", fs), w, h, rx, ry); }
    if (tag === "circle") { const r = A(el, "r", "", fs); return r > 0 ? ellipseSegs(A(el, "cx", "x", fs), A(el, "cy", "y", fs), r, r) : []; }
    if (tag === "ellipse") { let rx = el.getAttribute("rx"), ry = el.getAttribute("ry"); rx = rx == null || rx === "auto" ? null : L(rx, "x", fs); ry = ry == null || ry === "auto" ? null : L(ry, "y", fs); if (rx == null) rx = ry; if (ry == null) ry = rx;
      return rx > 0 && ry > 0 ? ellipseSegs(A(el, "cx", "x", fs), A(el, "cy", "y", fs), rx, ry) : []; }
    if (tag === "line") return [["M", A(el, "x1", "x", fs), A(el, "y1", "y", fs)], ["L", A(el, "x2", "x", fs), A(el, "y2", "y", fs)]];
    if (tag === "polyline" || tag === "polygon") { const p = (String(el.getAttribute("points") || "").match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi) || []).map(Number); const out = [];
      for (let k = 0; k + 1 < p.length; k += 2) out.push([k ? "L" : "M", p[k], p[k + 1]]); if (tag === "polygon" && out.length) out.push(["Z"]); return out; }
    return null;
  };
  // colour blends: <linearGradient> / <radialGradient> (and what they take from the ones they point to)
  const gradOf = (id, userBB, ctm, seen) => {
    const g0 = byId[id]; if (!g0) return null; const tag0 = String(g0.localName).toLowerCase(); if (tag0 !== "lineargradient" && tag0 !== "radialgradient") return { pattern: tag0 === "pattern" };
    const chain = []; let g = g0, guard = 0; while (g && guard++ < 10) { chain.push(g); const h = hrefOf(g); g = h && h[0] === "#" ? byId[h.slice(1)] : null; if (g && seen && seen.has(g)) break; }
    const at = k => { for (const x of chain) { const v = x.getAttribute(k); if (v != null && v !== "") return v; } return null; };
    const stopsEl = chain.map(x => Array.from(x.children || x.childNodes).filter(c => c.localName === "stop")).find(s => s.length) || [];
    let last = 0; const stops = stopsEl.map(s => { const d = declsOf(s); let o = String(s.getAttribute("offset") || "0").trim(); o = /%$/.test(o) ? parseFloat(o) / 100 : parseFloat(o); o = Math.max(last, Math.max(0, Math.min(1, isFinite(o) ? o : 0))); last = o;
      const c = svgColor(d["stop-color"] || "black"); return [o, c && c.c ? c.c : "#000000"]; });
    if (!stops.length) return { none: 1 };
    if (stops.length === 1) return { c: stops[0][1], a: 1 };
    const obb = (at("gradientUnits") || "objectBoundingBox") !== "userSpaceOnUse";
    if (obb && !(userBB && userBB[2] - userBB[0] > 0 && userBB[3] - userBB[1] > 0)) return { c: stops[stops.length - 1][1], a: 1 };
    const unitM = obb ? [userBB[2] - userBB[0], 0, 0, userBB[3] - userBB[1], userBB[0], userBB[1]] : [1, 0, 0, 1, 0, 0];
    const full = mul(mul(svgTransform(at("gradientTransform")), unitM), ctm);
    const v = (k, def, axis) => { const s = at(k); if (s == null) return def; return obb ? (/%$/.test(s) ? parseFloat(s) / 100 : parseFloat(s)) : L(s, axis); };
    if (String(g0.localName).toLowerCase() === "lineargradient") {
      const ir = [null, "axial", null, stops, [v("x1", 0, "x"), v("y1", 0, "y")], [v("x2", obb ? 1 : vpW, "x"), v("y2", 0, "y")], 0, 0];
      return { grad: gradFrom(ir, full) };
    }
    const cx = v("cx", .5 * (obb ? 1 : vpW), "x"), cy = v("cy", .5 * (obb ? 1 : vpH), "y"), r = v("r", .5 * (obb ? 1 : Math.sqrt((vpW * vpW + vpH * vpH) / 2)), ""), fx = at("fx") != null ? v("fx", cx, "x") : cx, fy = at("fy") != null ? v("fy", cy, "y") : cy, fr = at("fr") != null ? v("fr", 0, "") : 0;
    return { grad: gradFrom([null, "radial", null, stops, [fx, fy], [cx, cy], fr, r], full) };
  };
  const paintOf = (v, st, opacity, userBB, ctm) => {
    let c = svgColor(v); if (!c) return null;
    if (c.current) c = svgColor(st.color || "black") || { c: "#000000", a: 1 };
    if (c.none) return { none: 1 };
    if (c.url) { const g = gradOf(c.url, userBB, ctm); if (!g || g.none) return c.fallback && c.fallback.c ? { c: c.fallback.c, a: (c.fallback.a == null ? 1 : c.fallback.a) * opacity } : g && g.none ? { none: 1 } : null;
      if (g.pattern) return { unsup: "pattern" }; if (g.c) return { c: g.c, a: opacity }; return { grad: g.grad, a: opacity }; }
    return { c: c.c, a: (c.a == null ? 1 : c.a) * opacity };
  };
  // a cut (<clipPath>) in the element's space -> { segs, eo, bb } in page points; null = can't be read
  const clipOf = (id, userBB, ctm) => {
    const cp = byId[id]; if (!cp || String(cp.localName).toLowerCase() !== "clippath") return null;
    const obb = cp.getAttribute("clipPathUnits") === "objectBoundingBox"; if (obb && !(userBB && userBB[2] > userBB[0] && userBB[3] > userBB[1])) return null;
    const base = mul(mul(svgTransform(cp.getAttribute("transform")), obb ? [userBB[2] - userBB[0], 0, 0, userBB[3] - userBB[1], userBB[0], userBB[1]] : [1, 0, 0, 1, 0, 0]), ctm);
    let segs = [], eo = false, n = 0;
    const one = (c, m, depth) => { const tag = String(c.localName || "").toLowerCase(); const d = declsOf(c); if (d.display === "none") return true;
      const mm = mul(svgTransform(c.getAttribute("transform")), m);
      if (tag === "use" && depth < 4) { const h = hrefOf(c), t = h[0] === "#" ? byId[h.slice(1)] : null; if (!t) return true; return one(t, mul([1, 0, 0, 1, A(c, "x", "x"), A(c, "y", "y")], mm), depth + 1); }
      const g = geom(c, tag, 16); if (g == null) return tag === "title" || tag === "desc";
      if (g.length) { segs = segs.concat(segsBy(g, mm)); if (!n) eo = String(d["clip-rule"] || "").trim() === "evenodd"; n++; } return true; };
    for (const c of Array.from(cp.children || [])) if (!one(c, base, 0)) return null;
    if (!segs.length) return { segs: [["M", 0, 0], ["Z"]], eo: false, bb: [0, 0, 0, 0] };
    return { segs, eo, bb: pathBB(segs) };
  };
  // a drop shadow we can keep as our own shadow: <feDropShadow>, or blur + offset (+ colour) merged under the graphic
  const shadowOf = (id, ctm) => {
    const f = byId[id]; if (!f || String(f.localName).toLowerCase() !== "filter") return null;
    const kids = Array.from(f.children || []).map(c => [String(c.localName).toLowerCase(), c]); const s = scl(ctm) || 1;
    const col = (c, op) => { const k = svgColor(c || "black") || { c: "#000000", a: 1 }; return { c: k.c || "#000000", a: (k.a == null ? 1 : k.a) * opac(op) }; };
    if (kids.length === 1 && kids[0][0] === "fedropshadow") { const e = kids[0][1], d = declsOf(e), sd = String(e.getAttribute("stdDeviation") || "2").split(/[\s,]+/).map(Number);
      const cc = col(e.getAttribute("flood-color") || d["flood-color"], e.getAttribute("flood-opacity") || d["flood-opacity"]);
      const dv = ap([ctm[0], ctm[1], ctm[2], ctm[3], 0, 0], fnum(e.getAttribute("dx"), 2), fnum(e.getAttribute("dy"), 2));
      return { dx: dv[0], dy: dv[1], sd: (sd[0] || 0) * s, c: cc.c, a: cc.a }; }
    const by = t => kids.filter(k => k[0] === t).map(k => k[1]);
    const blur = by("fegaussianblur")[0], off = by("feoffset")[0], merge = by("femerge")[0];
    if (!blur || !off || !merge || kids.some(k => !/^(fegaussianblur|feoffset|feflood|fecomposite|femerge|fecolormatrix|fecomponenttransfer|feblend)$/.test(k[0]))) return null;
    if (!/^(SourceAlpha|SourceGraphic)?$/.test(blur.getAttribute("in") || "")) return null;
    const nodes = Array.from(merge.children || []).map(nd => nd.getAttribute("in") || ""); if (nodes[nodes.length - 1] !== "SourceGraphic" || nodes.length !== 2) return null;
    const fl = by("feflood")[0], ct = by("fecomponenttransfer")[0], fa = ct && Array.from(ct.children || []).find(c => String(c.localName).toLowerCase() === "fefunca");
    let a = 1; if (fl) a *= opac(fl.getAttribute("flood-opacity") || declsOf(fl)["flood-opacity"]); if (fa && fa.getAttribute("type") === "linear") a *= fnum(fa.getAttribute("slope"), 1);
    const cc = fl ? col(fl.getAttribute("flood-color") || declsOf(fl)["flood-color"], 1) : { c: "#000000", a: 1 };
    const dv = ap([ctm[0], ctm[1], ctm[2], ctm[3], 0, 0], fnum(off.getAttribute("dx"), 0), fnum(off.getAttribute("dy"), 0)), sd = String(blur.getAttribute("stdDeviation") || "0").split(/[\s,]+/).map(Number);
    return { dx: dv[0], dy: dv[1], sd: (sd[0] || 0) * s, c: cc.c, a: Math.max(0, Math.min(1, a * cc.a)) };
  };
  const push = (out, it, clip) => { it.clip = clip; out.push(it); };
  // walk the tree. out: where items go; dry: only sizes are wanted (no pictures made)
  const walk = (el, ctm, pst, clip, alpha, out, dry, depth, useChain) => {
    const tag = String(el.localName || "").toLowerCase();
    if (el.namespaceURI && el.namespaceURI !== SVG_NS) return;
    if (SVG_SKIP.has(tag) || depth > 60) return;
    const st = styleOf(el, pst);
    if (String(st.display || "").trim() === "none") return;
    let M = mul(svgTransform(el.getAttribute("transform") || st.transform), ctm);
    if (tag === "svg" && el !== root) { const x = A(el, "x", "x"), y = A(el, "y", "y"), w = A(el, "width", "x", 0, vpW), h = A(el, "height", "y", 0, vpH);
      const v2 = String(el.getAttribute("viewBox") || "").split(/[\s,]+/).map(Number);
      M = mul(v2.length === 4 && v2.every(isFinite) && v2[2] > 0 && v2[3] > 0 ? mul(viewBoxM(v2, w, h, el.getAttribute("preserveAspectRatio")), [1, 0, 0, 1, x, y]) : [1, 0, 0, 1, x, y], M);
      if (!/visible|auto/.test(String(st.overflow || el.getAttribute("overflow") || ""))) { const segs = segsBy(rectSegs(x, y, w, h, 0, 0), ctm); clip = (clip || []).concat([{ segs, eo: false, bb: pathBB(segs), form: 1 }]); } }
    const a2 = alpha * opac(st.opacity);
    if (a2 <= 0) return;
    // the element's own size (for blends and cuts given in its box)
    const fs = st._fs || 16;
    const userBB = () => { if (el._ubb) return el._ubb; const tmp = []; walkKids(el, tag, [1, 0, 0, 1, 0, 0], st, null, 1, tmp, true, depth, useChain, true); const b = BB0(); tmp.forEach(t => { bbAdd(b, t.bb[0], t.bb[1]); bbAdd(b, t.bb[2], t.bb[3]); }); el._ubb = bbOk(b) ? b : null; return el._ubb; };
    // effects, masks: the browser draws this element into a picture (exact look); a plain drop shadow becomes our shadow
    const filt = urlId(st.filter), mask = urlId(st.mask);
    let shadow = null;
    if (filt) { shadow = shadowOf(filt, M); if (!shadow || !(/^(path|rect|circle|ellipse|line|polyline|polygon|text|image)$/.test(tag))) { shadow = null; return picture(el, M, clip, out, dry, depth, useChain, "effect", pst); } }
    if (mask) return picture(el, M, clip, out, dry, depth, useChain, "mask", pst);
    if (st["clip-path"] && urlId(st["clip-path"])) { const c = clipOf(urlId(st["clip-path"]), userBB(), M); if (!c) return picture(el, M, clip, out, dry, depth, useChain, "cut", pst);
      clip = (clip || []).concat([c]); }
    const before = out.length;
    if (tag === "text") textEl(el, M, st, clip, a2, out, dry);
    else if (tag === "image") imageEl(el, M, st, clip, a2, out, dry);
    else if (tag === "use") { const h = hrefOf(el), t = h[0] === "#" ? byId[h.slice(1)] : null;
      if (t && !(useChain || []).includes(t) && (useChain || []).length < 12) { const tl = String(t.localName).toLowerCase(), x = A(el, "x", "x"), y = A(el, "y", "y"); const M2 = mul([1, 0, 0, 1, x, y], M);
        if (tl === "symbol" || tl === "svg") { const w = A(el, "width", "x", 0, A(t, "width", "x", 0, vpW)), h2 = A(el, "height", "y", 0, A(t, "height", "y", 0, vpH)), v2 = String(t.getAttribute("viewBox") || "").split(/[\s,]+/).map(Number);
          const M3 = v2.length === 4 && v2.every(isFinite) && v2[2] > 0 && v2[3] > 0 ? mul(viewBoxM(v2, w, h2, t.getAttribute("preserveAspectRatio")), M2) : M2;
          const st2 = styleOf(t, st); for (const c of Array.from(t.children || [])) walk(c, M3, st2, clip, a2, out, dry, depth + 1, (useChain || []).concat([t])); }
        else walk(t, M2, st, clip, a2, out, dry, depth + 1, (useChain || []).concat([t])); } }
    else if (/^(g|svg|a|switch)$/.test(tag)) walkKids(el, tag, M, st, clip, a2, out, dry, depth, useChain);
    else {
      const g = geom(el, tag, fs);
      if (g && g.length && !/hidden|collapse/.test(String(st.visibility || ""))) {
        if (["marker-start", "marker-mid", "marker-end", "marker"].some(k => urlId(st[k])) && tag !== "rect" && tag !== "circle" && tag !== "ellipse") return picture(el, M, clip, out, dry, depth, useChain, "arrow ends", pst);
        const segs = segsBy(g, M), ub = tightBB(g), bb = pathBB(segs);
        if (bbOk(bb)) {
          const fill = paintOf(st.fill == null ? "black" : st.fill, st, a2 * opac(st["fill-opacity"]), ub, M);
          const sw = st.stroke && !/^none$/i.test(String(st.stroke).trim()) ? L(st["stroke-width"] == null ? "1" : st["stroke-width"], "", fs) : 0;
          const stroke = sw > 0 ? paintOf(st.stroke, st, a2 * opac(st["stroke-opacity"]), ub, M) : null;
          if ((fill && fill.unsup) || (stroke && stroke.unsup)) return picture(el, M, clip, out, dry, depth, useChain, "pattern", pst);
          const it = { k: "path", segs, bb, eo: String(st["fill-rule"] || "").trim() === "evenodd" };
          if (tag !== "line" && tag !== "polyline" || (fill && !fill.none)) { if (fill && !fill.none) it.fill = fill; }
          if (tag === "line") delete it.fill;
          if (stroke && !stroke.none) { const lw = sw * (scl(M) || 1); it.stroke = stroke; it.lw = lw; it.cap = { round: 1, square: 2 }[String(st["stroke-linecap"] || "").trim()] || 0; it.join = { round: 1, bevel: 2 }[String(st["stroke-linejoin"] || "").trim()] || 0;
            const da = String(st["stroke-dasharray"] || "").trim(); if (da && da !== "none") { const dl = da.split(/[\s,]+/).map(x => L(x, "", fs) * (scl(M) || 1)).filter(x => x >= 0); if (dl.some(x => x > 0)) it.dash = dl.length % 2 ? dl.concat(dl) : dl; }
            const h2 = lw / 2; it.bb = [bb[0] - h2, bb[1] - h2, bb[2] + h2, bb[3] + h2]; }
          if (it.fill || it.stroke) push(out, it, clip);
        }
      }
    }
    if (shadow) for (let k = before; k < out.length; k++) if (!out[k].shadow) { out[k].shadow = shadow; notes.shadows++; }
  };
  const walkKids = (el, tag, M, st, clip, a2, out, dry, depth, useChain, noTf) => {
    if (noTf && tag !== "g" && tag !== "svg" && tag !== "a" && tag !== "switch") {   // the element's own size: itself without its transform
      const fs = st._fs || 16, g = geom(el, tag, fs); if (g && g.length) { out.push({ k: "path", segs: g, bb: tightBB(g) }); return; }
      if (tag === "text" || tag === "image") { const tmp = []; (tag === "text" ? textEl : imageEl)(el, [1, 0, 0, 1, 0, 0], st, null, 1, tmp, true); out.push(...tmp); return; }
      return;
    }
    const kids = Array.from(el.children || []);
    if (tag === "switch") { const k = kids.find(c => !c.getAttribute("requiredFeatures") && !c.getAttribute("requiredExtensions") && !c.getAttribute("systemLanguage")) || kids[0]; if (k) walk(k, M, st, clip, a2, out, dry, depth + 1, useChain); return; }
    for (const c of kids) walk(c, M, st, clip, a2, out, dry, depth + 1, useChain);
  };
  // the browser draws one element into a picture, placed where it is (size from a dry walk, with room for effects)
  const picture = (el, M, clip, out, dry, depth, useChain, why, pst) => {
    const tmp = [], tag = String(el.localName || "").toLowerCase(), st = Object.assign(styleOf(el, pst || { _fs: 16 }), { filter: "", mask: "", "clip-path": "" });
    if (/^(g|svg|a|switch)$/.test(tag)) walkKids(el, tag === "svg" ? "g" : tag, M, st, null, 1, tmp, true, depth, useChain);
    else if (tag === "text") textEl(el, M, st, null, 1, tmp, true);
    else if (tag === "image") imageEl(el, M, st, null, 1, tmp, true);
    else if (tag === "use") { const h = hrefOf(el), t = h[0] === "#" ? byId[h.slice(1)] : null; if (t) walk(t, mul([1, 0, 0, 1, A(el, "x", "x"), A(el, "y", "y")], M), st, null, 1, tmp, true, depth + 1, (useChain || []).concat([t])); }
    else { const g = geom(el, tag, st._fs || 16); if (g && g.length) tmp.push({ bb: pathBB(segsBy(g, M)) }); }
    let bb = BB0(); tmp.forEach(t => { if (t.bb) { bbAdd(bb, t.bb[0], t.bb[1]); bbAdd(bb, t.bb[2], t.bb[3]); } });
    if (!bbOk(bb)) return;
    const pad = why === "effect" ? Math.max(.15 * Math.max(bb[2] - bb[0], bb[3] - bb[1]), 8.5) : why === "arrow ends" ? 6 : 1;
    bb = bbI([bb[0] - pad, bb[1] - pad, bb[2] + pad, bb[3] + pad], [-2 * W, -2 * H, 3 * W, 3 * H]);
    const it = { k: "img", m: [bb[2] - bb[0], 0, 0, -(bb[3] - bb[1]), bb[0], bb[3]], bb, a: 1, svgWhy: why, ref: el.getAttribute("data-imp-i") };
    if (why === "effect") notes.effects++; else notes.unsupported.push(why);
    if (!dry) { jobs.push({ it, el }); }
    push(out, it, null);
  };
  // <image>: pictures inside the file only (data: addresses); outside ones were removed when cleaning
  const imageEl = (el, M, st, clip, a2, out, dry) => {
    const href = hrefOf(el).replace(/\s+/g, ""); if (!/^data:image\//i.test(href)) return;
    const x = A(el, "x", "x"), y = A(el, "y", "y"); let w = A(el, "width", "x"), h = A(el, "height", "y");
    const it = { k: "img", bb: null, a: a2, m: null, clip };
    const place = (iw, ih) => {
      if (!w && !h) { w = iw; h = ih; } else if (!w) w = h * iw / ih; else if (!h) h = w * ih / iw;
      if (!(w > 0 && h > 0)) return false;
      const par = String(el.getAttribute("preserveAspectRatio") || "xMidYMid meet").trim(); let dx = x, dy = y, dw = w, dh = h;
      if (!/^none/.test(par) && iw > 0 && ih > 0) { const slice = /slice/.test(par), s = slice ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih); dw = iw * s; dh = ih * s;
        const fx = /xMid/.test(par) || !/x(Min|Max)/.test(par) ? .5 : /xMax/.test(par) ? 1 : 0, fy = /YMid/.test(par) || !/Y(Min|Max)/.test(par) ? .5 : /YMax/.test(par) ? 1 : 0;
        dx = x + (w - dw) * fx; dy = y + (h - dh) * fy;
        if (slice) { const segs = segsBy(rectSegs(x, y, w, h, 0, 0), M); it.clip = (clip || []).concat([{ segs, eo: false, bb: pathBB(segs) }]); } }
      it.m = mul([dw, 0, 0, -dh, dx, dy + dh], M); const b = BB0(); [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, v]) => { const p = ap(it.m, u, v); bbAdd(b, p[0], p[1]); }); it.bb = b; return true;
    };
    if (dry) { if (place(w || 1, h || 1)) out.push(it); return; }
    jobs.push({ it, href, place, img: true, keep: /^none/.test(String(el.getAttribute("preserveAspectRatio") || "").trim()) });
    if (!(w > 0 && h > 0)) { it.pending = true; out.push(it); return; }   // natural size: placed when the picture is read
    place(w, h); out.push(it);   // its box for now; its own shape is kept inside the box once the picture is read
  };
  // <text>: characters with their places (x / y / dx / dy lists, tspans), anchored, cut into runs of one style
  let textCount = 0;
  const textEl = (el, M, st, clip, a2, out, dry) => {
    const textN = ++textCount;
    const chars = [], ranges = [];
    const pres = String(el.getAttribute("xml:space") || el.getAttributeNS("http://www.w3.org/XML/1998/namespace", "space") || "") === "preserve";
    let picWhy = "";
    const visit = (node, nst) => {
      if (node.nodeType === 3 || node.nodeType === 4) { let t = String(node.nodeValue || "");
        t = pres ? t.replace(/[\r\n\t]/g, " ") : t.replace(/[\r\n]/g, "").replace(/\t/g, " ");
        for (const ch of t) { if (!pres && ch === " " && (!chars.length || chars[chars.length - 1].c === " ")) continue; chars.push({ c: ch, st: nst }); } return; }
      if (node.nodeType !== 1) return; const tg = String(node.localName || "").toLowerCase();
      if (tg === "textpath") { picWhy = "text on a curve"; const h = hrefOf(node), t = h[0] === "#" ? byId[h.slice(1)] : null, g = t ? geom(t, String(t.localName).toLowerCase(), 16) : null;
        if (g && g.length) { const b = pathBB(segsBy(g, mul(svgTransform(t.getAttribute("transform")), M))), e = (nst._fs || 16) * (scl(M) || 1) * 1.2; tpBB = [b[0] - e, b[1] - e, b[2] + e, b[3] + e]; } return; }
      if (tg !== "tspan" && tg !== "text" && tg !== "a") return;
      const s2 = node === el ? nst : styleOf(node, nst); if (String(s2.display || "").trim() === "none") return;
      if (node !== el && (urlId(s2.filter) || urlId(s2.mask))) picWhy = "effect on part of a text";
      const r = { el: node, s: chars.length, st: s2 }; ranges.push(r);
      for (const c of Array.from(node.childNodes)) visit(c, s2);
      r.e = chars.length;
    };
    let tpBB = null;
    visit(el, st);
    if (tpBB) { notes.unsupported.push("text on a curve"); const it = { k: "img", m: [tpBB[2] - tpBB[0], 0, 0, -(tpBB[3] - tpBB[1]), tpBB[0], tpBB[3]], bb: tpBB, a: 1, svgWhy: "text on a curve" }; if (!dry) jobs.push({ it, el }); push(out, it, null); return; }
    if (!pres) while (chars.length && chars[chars.length - 1].c === " ") chars.pop();
    if (!chars.length) return;
    if (el.getAttribute("rotate") || ranges.some(r => r.el.getAttribute("rotate"))) picWhy = picWhy || "turned letters";
    if (el.getAttribute("textLength") || ranges.some(r => r.el.getAttribute("textLength"))) picWhy = picWhy || "stretched text";
    // positions
    const X = [], Y = [], DX = [], DY = [];
    for (const r of ranges) { const fsr = r.st._fs || 16;
      const lx = LIST(r.el, "x", "x", fsr), ly = LIST(r.el, "y", "y", fsr), ldx = LIST(r.el, "dx", "x", fsr), ldy = LIST(r.el, "dy", "y", fsr);
      for (let k = 0; k < r.e - r.s; k++) { if (lx && k < lx.length) X[r.s + k] = lx[k]; if (ly && k < ly.length) Y[r.s + k] = ly[k]; if (ldx && k < ldx.length) DX[r.s + k] = ldx[k]; if (ldy && k < ldy.length) DY[r.s + k] = ldy[k]; } }
    const fontOf = s => { const f = svgFont(s); f.size = s._fs || 16; return f; };
    const measFont = f => { const fi = fontInfo(f, E); return fi.ours || (f.fallbackName === "serif" || (!f.family && !f.fallbackName) ? "Caladea" : f.fallbackName === "monospace" ? "Cousine" : "Arimo"); };
    const adv = (c, f) => E && E.tw ? E.tw(c, measFont(f), f.size, f.weight, 0) : f.size * (c === " " ? .28 : .55);
    let px = 0, py = 0; const chunks = []; let cur = null;
    chars.forEach((q, i) => { const f = fontOf(q.st);
      if (X[i] != null || Y[i] != null || !cur) { if (X[i] != null) px = X[i]; if (Y[i] != null) py = Y[i]; cur = { list: [], anchor: String(q.st["text-anchor"] || "start").trim() }; chunks.push(cur); }
      px += DX[i] || 0; py += DY[i] || 0;
      const ls = q.st["letter-spacing"] && q.st["letter-spacing"] !== "normal" ? L(q.st["letter-spacing"], "x", f.size) : 0;
      const a = adv(q.c, f); q.x = px; q.y = py; q.adv = a; q.ls = ls; q.f = f; cur.list.push(q); px += a + ls; });
    for (const ch of chunks) { const l = ch.list; if (!l.length) continue; const w0 = l[l.length - 1].x + l[l.length - 1].adv - l[0].x, sh = ch.anchor === "middle" ? -w0 / 2 : ch.anchor === "end" ? -w0 : 0;
      if (sh) l.forEach(q => { q.x += sh; }); }
    const all = chunks.flatMap(c => c.list);
    // a font that isn't ours but is on this computer, a colour blend inside the letters, turned letters: the browser's own picture (exact), the text kept beside it
    const f0 = all[0].f, fi0 = fontInfo(f0, E);
    const fillP = s => paintOf(s.fill == null ? "black" : s.fill, s, a2 * opac(s["fill-opacity"]), null, M);
    if (!picWhy) { const odd = all.find(q => { const fi = fontInfo(q.f, E); return !fi.ours && q.f.family && fontHere(q.f.family, env) && q.c.trim(); }); if (odd) { picWhy = "font " + odd.f.family + " is not one of ours"; notes.fontPics++; } }
    if (!picWhy && all.some(q => { const s = q.st; const c = svgColor(s.fill); return c && c.url; })) picWhy = "colour blend inside the letters";
    const runs = []; let run = null;
    const key = q => [q.f.name, q.f.fallbackName, q.f.size, q.st.fill, q.st["fill-opacity"], q.st.stroke, q.st["stroke-width"], q.ls, q.y].join("|");
    for (const ch of chunks) { run = null; for (const q of ch.list) { if (!run || run.key !== key(q)) { run = { key: key(q), list: [] }; runs.push(run); } run.list.push(q); } }
    const made = [];
    for (const r of runs) { const q0 = r.list[0], s = q0.st, f = q0.f, x0 = q0.x, y0 = q0.y;
      if (/hidden|collapse/.test(String(s.visibility || ""))) continue;
      const tm = mul([1, 0, 0, -1, x0, y0], M);
      const glyphs = r.list.map(q => ({ u: q.c, ch: "", x: q.x - x0, adv: q.adv, sp: q.ls, inFont: true, space: q.c === " " }));
      const fill = fillP(s), swv = s.stroke && !/^none$/i.test(String(s.stroke).trim()) ? L(s["stroke-width"] == null ? "1" : s["stroke-width"], "", f.size) : 0;
      const stroke = swv > 0 ? paintOf(s.stroke, s, a2 * opac(s["stroke-opacity"]), null, M) : null;
      const hasFill = fill && !fill.none, hasStroke = stroke && !stroke.none && !stroke.unsup;
      if (!hasFill && !hasStroke) { notes.hiddenText++; continue; }
      const b = BB0(); for (const g of glyphs) [[g.x, -.25 * f.size], [g.x + g.adv, -.25 * f.size], [g.x, .9 * f.size], [g.x + g.adv, .9 * f.size]].forEach(([u, v]) => { const p = ap(tm, u, v); bbAdd(b, p[0], p[1]); });
      const it = { k: "text", svg: true, tel: textN, font: f, fid: [f.name, f.fallbackName, f.weight, f.italic].join("|"), size: f.size, h: 1, dir: 1, tm, rise: 0, glyphs, fill: hasFill && fill.c ? fill : hasFill && !fill.grad ? fill : hasFill ? { c: (fill.grad.stops[0] || [0, "#000000"])[1], a: fill.a } : null,
        stroke: hasStroke ? stroke : null, lw: swv * (scl(tm) || 1), mode: hasFill && hasStroke ? 2 : hasStroke ? 1 : 0, bb: b, mrun: mul([f.size, 0, 0, f.size, 0, 0], tm), fm: [.001, 0, 0, .001, 0, 0] };
      made.push(it);
    }
    if (!made.length) return;
    if (picWhy) {   // one picture for the whole text; its words kept for the data review
      let bb = BB0(); made.forEach(t => { bbAdd(bb, t.bb[0], t.bb[1]); bbAdd(bb, t.bb[2], t.bb[3]); });
      const pad = Math.max(1.5, .15 * (bb[3] - bb[1])); bb = [bb[0] - pad, bb[1] - pad, bb[2] + pad, bb[3] + pad];
      const host = Object.assign({}, made[0], { bb, glyphs: made[0].glyphs.slice() });
      if (made.length > 1) { const g0 = made[0].glyphs; let x = g0[g0.length - 1].x + g0[g0.length - 1].adv;   // the words of the other lines follow (for the data review only)
        for (const t of made.slice(1)) for (const g of [{ u: " ", ch: "", adv: 0, sp: 0, inFont: true, space: true, added: true }].concat(t.glyphs)) { host.glyphs.push(Object.assign({}, g, { x })); x += g.adv + (g.sp || 0); } }
      host.pic = { k: "img", m: [bb[2] - bb[0], 0, 0, -(bb[3] - bb[1]), bb[0], bb[3]], bb, a: 1 }; host.picWhy = picWhy;
      if (!dry) jobs.push({ it: host.pic, el });
      push(out, host, clip); return;
    }
    made.forEach(t => push(out, t, clip));
  };
  const rst = styleOf(root, { _fs: 16 });
  walkKids(root, "svg", rootM, rst, null, opac(rst.opacity), items, false, 0, []);
  const pg = { n: 1, w: W, h: H, items, notes, page: null, vp: null, svg: { root, rootM }, env, jobs, pxUnits };
  if (jobs.filter(j => !j.img).length > SVG_MAX_PICS) throw new Error("This SVG has too many effects to import here. Save it as PDF and import that.");
  if (!(opt && opt.noPics)) await svgPictures(pg);
  return pg;
}
// pictures of an SVG page: the file's own, and what the browser draws (effects, cuts, fonts of this computer)
async function svgPictures(pg) {
  const env = pg.env, jobs = pg.jobs || [], items = pg.items; pg.jobs = [];
  for (const j of jobs) {
    try {
      if (j.img) { const im = await dataImage(j.href, env); const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height; if (!(iw > 0 && ih > 0)) throw new Error("bad");
        if (j.it.pending) { delete j.it.pending; if (!j.place(iw, ih)) { j.it.bad = true; continue; } } else if (!j.keep) j.place(iw, ih);
        j.it.inline = { width: iw, height: ih, bitmap: im }; continue; }
      const bb = j.it.bb, wmm = (bb[2] - bb[0]) * MM, hmm = (bb[3] - bb[1]) * MM; let k = 600 / 25.4; if (Math.max(wmm, hmm) * k > 2600) k = 2600 / Math.max(wmm, hmm);
      const w = Math.max(1, Math.round(wmm * k)), h = Math.max(1, Math.round(hmm * k));
      const cv = await svgRaster(pg.svg, bb, w, h, j.el.getAttribute("data-imp-i"), env);
      let seen = true; try { const d = cv.getContext("2d").getImageData(0, 0, w, h).data; seen = false; for (let i = 3; i < d.length; i += 16) if (d[i] > 3) { seen = true; break; } } catch (e) { seen = true; }
      if (!seen) { j.it.bad = true; continue; }   // nothing to see (a mask that hides it all): no empty picture
      j.it.inline = { width: w, height: h, bitmap: cv };
    } catch (e) { j.it.bad = true; }
  }
  items.forEach(it => { if (it.pic && (it.pic.bad || !it.pic.inline)) delete it.pic; });
  pg.items = items.filter(it => !(it.k === "img" && (it.bad || it.pending || !it.bb || !it.inline)));
  return pg;
}


/* ---------- pictures: the PDF's own pixels, and our drawing of shapes into a picture ---------- */
function newCanvas(w, h, env) { w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); if (env && env.canvas) return env.canvas(w, h); const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
function imageSource(pg, it, env) {
  let im = it.inline || it.mask || null;
  if (!im && it.id) { try { im = (String(it.id).startsWith("g_") ? pg.page.commonObjs : pg.page.objs).get(it.id); } catch (e) { im = null; } }
  if (!im) return null;
  const w = im.width, h = im.height; if (!(w > 0 && h > 0)) return null;
  const c = newCanvas(w, h, env), x = c.getContext("2d");
  if (im.bitmap) { x.drawImage(im.bitmap, 0, 0); }
  else if (im.data) {
    const out = x.createImageData(w, h), d = out.data, src = im.data;
    if (it.mask) { const rb = (w + 7) >> 3; const col = hexRgb(it.color || "#000000");
      for (let y = 0; y < h; y++) for (let k = 0; k < w; k++) { const bit = (src[y * rb + (k >> 3)] >> (7 - (k & 7))) & 1, o = (y * w + k) * 4; d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = bit ? 0 : 255; } }
    else if (im.kind === 3 || src.length >= w * h * 4) d.set(src.subarray ? src.subarray(0, w * h * 4) : src.slice(0, w * h * 4));
    else if (im.kind === 2 || src.length >= w * h * 3) { for (let i = 0, j = 0; i < w * h; i++, j += 3) { d[i * 4] = src[j]; d[i * 4 + 1] = src[j + 1]; d[i * 4 + 2] = src[j + 2]; d[i * 4 + 3] = 255; } }
    else { const rb = (w + 7) >> 3; for (let y = 0; y < h; y++) for (let k = 0; k < w; k++) { const v = ((src[y * rb + (k >> 3)] >> (7 - (k & 7))) & 1) ? 255 : 0, o = (y * w + k) * 4; d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = 255; } }
    x.putImageData(out, 0, 0);
  } else return null;
  return c;
}
const hexRgb = c => [parseInt(c.slice(1, 3), 16) || 0, parseInt(c.slice(3, 5), 16) || 0, parseInt(c.slice(5, 7), 16) || 0];
function segPath(segs, env, m) {
  const P = env && env.Path2D ? new env.Path2D() : new Path2D(); const t = m ? (x, y) => ap(m, x, y) : (x, y) => [x, y];
  for (const s of segs) { if (s[0] === "M") P.moveTo(...t(s[1], s[2])); else if (s[0] === "L") P.lineTo(...t(s[1], s[2])); else if (s[0] === "C") P.bezierCurveTo(...t(s[1], s[2]), ...t(s[3], s[4]), ...t(s[5], s[6])); else if (s[0] === "Z") P.closePath(); }
  return P;
}
// paint for canvas (page space)
function canvasPaint(x, p, m) {
  if (!p || p.none) return null;
  if (p.c) return p.c;
  if (p.grad) { const g = p.grad, A = ap(m, g.p0[0], g.p0[1]), B = ap(m, g.p1[0], g.p1[1]), s = scl(m);
    const cg = g.type === "radial" ? x.createRadialGradient(A[0], A[1], g.r0 * s, B[0], B[1], g.r1 * s) : x.createLinearGradient(A[0], A[1], B[0], B[1]);
    g.stops.forEach(([o, c]) => { try { cg.addColorStop(Math.max(0, Math.min(1, o)), c); } catch (e) { /* ignore */ } }); return cg; }
  if (p.unsup) return "#c8c8c8";
  return null;
}
// draw display-list items into a picture; m = page -> picture pixels
function drawItems(pg, items, m, cv, env) {
  const x = cv.getContext("2d");
  for (const it of items) {
    x.save();
    try {
      for (const c of it.clip || []) { x.clip(segPath(c.segs, env, m), c.eo ? "evenodd" : "nonzero"); }
      if (it.shadow) { const s = it.shadow, rgb = hexRgb(s.c || "#000000"); x.shadowColor = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${s.a == null ? .3 : s.a})`; x.shadowOffsetX = s.dx * m[0]; x.shadowOffsetY = s.dy * m[3]; x.shadowBlur = 2 * s.sd * scl(m); }   // I2d
      if (it.k === "path") {
        const P = segPath(it.segs, env, m);
        const f = canvasPaint(x, it.fill, m); if (f) { x.globalAlpha = it.fill.a == null ? 1 : it.fill.a; x.fillStyle = f; x.fill(P, it.eo ? "evenodd" : "nonzero"); }
        const st = canvasPaint(x, it.stroke, m); if (st) { const s = scl(m); x.globalAlpha = it.stroke.a == null ? 1 : it.stroke.a; x.strokeStyle = st; x.lineWidth = it.lw * s; x.lineCap = ["butt", "round", "square"][it.cap] || "butt"; x.lineJoin = ["miter", "round", "bevel"][it.join] || "miter"; if (it.dash) x.setLineDash(it.dash.map(v => v * s)); x.stroke(P); }
      } else if (it.k === "shade") {
        const f = it.grad ? canvasPaint(x, { grad: it.grad }, m) : "#c8c8c8"; x.globalAlpha = it.a == null ? 1 : it.a; x.fillStyle = f; const b = it.bb; const p0 = ap(m, b[0], b[1]), p1 = ap(m, b[2], b[3]);
        x.fillRect(Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1]), Math.abs(p1[0] - p0[0]), Math.abs(p1[1] - p0[1]));
      } else if (it.k === "img") {
        x.globalAlpha = it.a == null ? 1 : it.a;
        const T = mul([1, 0, 0, -1, 0, 1], mul(it.m, m));   // the picture's top row is at the top of its square
        x.setTransform(T[0], T[1], T[2], T[3], T[4], T[5]);
        if (it.solid) { x.fillStyle = it.solid; x.fillRect(0, 0, 1, 1); }
        else { const src = imageSource(pg, it, env); if (src) { x.imageSmoothingEnabled = true; if ("imageSmoothingQuality" in x) x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, src.width, src.height, 0, 0, 1, 1); } }
      } else if (it.k === "text" && it.curves) {
        const P = segPath(it.curves, env, m), f = canvasPaint(x, it.fill, m); if (f) { x.globalAlpha = it.fill.a == null ? 1 : it.fill.a; x.fillStyle = f; x.fill(P); }
        const st = canvasPaint(x, it.stroke, m); if (st) { x.globalAlpha = it.stroke.a == null ? 1 : it.stroke.a; x.strokeStyle = st; x.lineWidth = it.lw * scl(m); x.stroke(P); }
      }
    } catch (e) { /* one bad item never stops the picture */ }
    x.restore();
  }
}
// a picture of some items over a box of the page, at about dpi
function rasterOf(pg, items, bb, dpi, env, maxSide, white) {
  let k = dpi / 72; const w = bb[2] - bb[0], h = bb[3] - bb[1], lim = maxSide || 2600;
  if (Math.max(w, h) * k > lim) k = lim / Math.max(w, h);
  const cv = newCanvas(w * k, h * k, env);
  if (white) { const x = cv.getContext("2d"); x.fillStyle = "#ffffff"; x.fillRect(0, 0, cv.width, cv.height); }   // a JPEG has no see-through parts: white card
  drawItems(pg, items, [cv.width / w, 0, 0, cv.height / h, -bb[0] * cv.width / w, -bb[1] * cv.height / h], cv, env);
  return cv;
}
// glyph outlines of a text run (page space); null when the PDF did not give them
function textCurves(pg, it) {
  const out = [];
  for (const q of it.glyphs) {
    if (!q.ch || !q.inFont) { if (q.u && q.u.trim()) return null; continue; }
    let d = null; try { d = pg.page.commonObjs.get(it.fid + "_path_" + q.ch); } catch (e) { d = null; }
    if (d == null) { if (q.u && q.u.trim()) return null; continue; }
    const gm = mul([it.size * it.h, 0, 0, it.size, q.x, it.rise], it.tm);
    out.push(...glyphSegs(d, gm));
  }
  return out;
}


/* ---------- one card -> Template Builder objects ---------- */
const PH_RE = /^https:\/\/res\.cloudinary\.com\/ybh8palr\/image\/upload\/madhur_digitals\/import\/p(\d+)\.png$/;
const PH = n => `https://res.cloudinary.com/ybh8palr/image/upload/madhur_digitals/import/p${n}.png`;   // stands for a picture until it is uploaded
const num = v => { const r = Math.round(v * 100) / 100; return Object.is(r, -0) ? 0 : r; };
// path d in the object's own box: whole hundredths of a mm (small and exact enough)
function localD(segs, M, x0, y0) {
  const q = (X, Y) => { const p = ap(M, X, Y); return Math.round((p[0] - x0) * 100) + " " + Math.round((p[1] - y0) * 100); };
  let d = "", last = "";
  for (const s of segs) { let t;
    if (s[0] === "M") t = "M" + q(s[1], s[2]); else if (s[0] === "L") t = "L" + q(s[1], s[2]); else if (s[0] === "C") t = "C" + q(s[1], s[2]) + " " + q(s[3], s[4]) + " " + q(s[5], s[6]); else t = "Z";
    if (t === "Z" && last === "Z") continue; d += t; last = t[0]; }
  return d.replace(/ -/g, "-");
}
// gradient (page space) -> mlin / mrad for an object whose box is bb (card mm), M = page -> card mm
function gradPaint(g, M, bb) {
  const A = ap(M, g.p0[0], g.p0[1]), B = ap(M, g.p1[0], g.p1[1]), W = Math.max(bb[2] - bb[0], 1e-6), H = Math.max(bb[3] - bb[1], 1e-6);
  // our gradient runs t = 0..1 over the box; f(t) = the PDF's own position there (colours beyond the ends carry on)
  const sample = f => { const pts = []; for (let i = 0; i <= 48; i++) { const t = i / 48; pts.push([t, rgbHex(colorAt(g.stops, Math.max(0, Math.min(1, f(t)))))]); } return pts; };
  const f3 = v => String(+Math.max(0, Math.min(9.999, v)).toFixed(3));
  let head, f;
  if (g.type === "axial") {
    const dx = B[0] - A[0], dy = B[1] - A[1], L2 = dx * dx + dy * dy || 1e-9, a = W * dx / L2, b = H * dy / L2, k = Math.hypot(a, b) || 1e-9;
    const ang = Math.round(Math.atan2(b, a) * 180 / Math.PI), c = Math.cos(ang * Math.PI / 180), sn = Math.sin(ang * Math.PI / 180);
    const C0 = .5 - .5 * c - .5 * sn, C1 = ((bb[0] - A[0]) * dx + (bb[1] - A[1]) * dy) / L2;
    f = t => C1 + k * (t - C0); head = "mlin:" + ang;
  } else {
    const k = scl(M), r1 = g.r1 * k, r0 = g.r0 * k, r = Math.max(1e-6, r1) / Math.sqrt((W * W + H * H) / 2), d = r1 - r0;   // radii in mm, like the box
    f = t => d > 1e-9 ? (t * r1 - r0) / d : t;
    head = "mrad:" + f3((B[0] - bb[0]) / W) + ":" + f3((B[1] - bb[1]) / H) + ":" + f3(Math.max(.001, r));
  }
  return head + ":" + fewerStops(sample(f), 8).map(([o, c]) => c + "~" + Math.round(o * 1000) / 10).join(":");
}
function plainPaint(p) { return p && p.c ? p.c : ""; }
// is a text run safe to keep as real text in one of our fonts?
function textPlan(it, E) {
  const fi = fontInfo(it.font, E), str = it.glyphs.map(q => q.u).join("");
  const why = [];
  if (it.svg) {   // I2d: an SVG's texts are real letters: Hindi / Urdu go into one of our fonts that has them
    const sc = E && E.textScripts ? E.textScripts(str) : [];
    if (sc.length && !(fi.ours && sc.every(c => ((E.FONT_SCRIPTS && E.FONT_SCRIPTS[fi.ours]) || "l").includes(c)))) fi.ours = sc.includes("a") ? "Noto Naskh Arabic" : "Noto Sans Devanagari";
    if (!fi.ours) why.push("font " + fi.pdf + " is not one of ours");
    if (det(it.tm) > 0) why.push("mirrored");
    return { fi, str, why };
  }
  if (!fi.ours) why.push(fi.legacy ? "an old Hindi font (its letters are English codes inside)" : "font " + fi.pdf + " is not one of ours");
  if (/[\uE000-\uF8FF\uFFFD]/.test(str) || it.glyphs.some(q => !q.u && q.ch)) why.push("letters the PDF doesn't name");
  if (E && E.textScripts && E.textScripts(str).length) why.push("Hindi / Urdu letters (kept exactly as drawn)");
  if (det(it.tm) > 0) why.push("mirrored");
  if (it.fill && (it.fill.grad || it.fill.unsup)) why.push("colour blend inside the letters");
  if (it.mode === 1 || it.mode === 5) why.push("outline-only letters");
  return { fi, str, why };
}


// texts drawn twice in the same place (CorelDRAW does this) -> once; runs that continue one line -> one run
function tidyTexts(items) {
  const out = [], seen = new Set();
  for (const it of items) {
    if (it.k === "text") {
      const o = ap(it.tm, it.glyphs[0].x, it.rise), key = [it.fid, it.glyphs.map(q => q.u).join(""), Math.round(o[0] * 5), Math.round(o[1] * 5), it.fill && it.fill.c, it.mode].join("|");
      if (seen.has(key) && (!it.fill || it.fill.a == null || it.fill.a >= 1)) continue; seen.add(key);
      const prev = out[out.length - 1];
      if (prev && prev.k === "text" && joinable(prev, it)) { joinRuns(prev, it); continue; }
      out.push(Object.assign({}, it, { glyphs: it.glyphs.slice() }));
    } else out.push(it);
  }
  return out.flatMap(it => it.k === "text" ? splitWide(it) : [it]);
}
// a run with a wide gap inside ("Class : 5-A   Roll 12") -> parts, so each keeps its place (spaces are not kept twice in a text)
function splitWide(it) {
  const parts = []; let cur = [], lastEnd = null;
  for (const q of it.glyphs) {
    if (!q.u.trim()) { cur.push(q); continue; }
    if (lastEnd != null && q.x - lastEnd > .75 * it.size * Math.abs(it.h)) { while (cur.length && !cur[cur.length - 1].u.trim()) cur.pop(); parts.push(cur); cur = []; }
    cur.push(q); lastEnd = q.x + q.adv;
  }
  if (cur.length) parts.push(cur);
  return parts.length < 2 ? [it] : parts.map(p => Object.assign({}, it, { glyphs: p }));
}
function sameOrient(a, b) { const s = Math.hypot(a[0], a[1]) || 1, t = Math.hypot(b[0], b[1]) || 1; return [0, 1, 2, 3].every(i => Math.abs(a[i] / s - b[i] / t) < 1e-3); }
function joinable(a, b) {
  if (a.svg && a.tel !== b.tel) return false;   // I2d: separate <text>s were placed by their author: never one text
  if (a.fid !== b.fid || Math.abs(a.size - b.size) > a.size * .01 || Math.abs(a.h - b.h) > .001 || a.mode !== b.mode || a.clip !== b.clip || !sameOrient(a.tm, b.tm)) return false;
  if ((a.fill && a.fill.c) !== (b.fill && b.fill.c) || (a.fill && a.fill.a) !== (b.fill && b.fill.a) || !!a.fill !== !!b.fill || !!a.stroke !== !!b.stroke) return false;
  if (a.fill && a.fill.grad) return false;
  const iv = inv(a.tm); if (!iv) return false;
  const o = ap(iv, ...ap(b.tm, b.glyphs[0].x, b.rise)), last = a.glyphs[a.glyphs.length - 1], end = last.x + last.adv;
  return Math.abs(o[1] - a.rise) < .15 * a.size && o[0] - end > -.3 * a.size && o[0] - end < 1.2 * a.size;
}
function joinRuns(a, b) {
  const iv = inv(a.tm), last = a.glyphs[a.glyphs.length - 1], end = last.x + last.adv;
  const moved = b.glyphs.map(q => { const p = ap(iv, ...ap(b.tm, q.x, b.rise)); return Object.assign({}, q, { x: p[0] }); });
  const gap = moved[0].x - end;
  if (gap > .18 * a.size * a.h && !last.space && !(moved[0].space)) a.glyphs.push({ u: " ", ch: "", x: end, adv: gap, sp: 0, inFont: true, space: true, added: true });
  a.glyphs.push(...moved);
  const b2 = a.bb.slice(); bbAdd(b2, b.bb[0], b.bb[1]); bbAdd(b2, b.bb[2], b.bb[3]); a.bb = b2;
}

/* the card as Template Builder objects. mode "editable" or "exact"; size {w,h} in mm; returns { objs, pics, notes } */
function convertCard(pg, card, opt) {
  const E = opt.E, env = opt.env, side = opt.side === "back" ? "b" : "f";
  const cw = (card.bb[2] - card.bb[0]) * MM, ch = (card.bb[3] - card.bb[1]) * MM;
  const tw = opt.size ? opt.size.w : cw, th = opt.size ? opt.size.h : ch, sx = tw / cw, sy = th / ch;
  const M = [MM * sx, 0, 0, MM * sy, -card.bb[0] * MM * sx, -card.bb[1] * MM * sy];
  const cardBox = card.bb, dpi = opt.dpi || 600;
  const notes = { fonts: {}, asDrawn: [], approx: [], left: [], pictures: 0 };
  const objs = [], pics = []; let n = 0;
  const from = {}, meta = {}, alt = {};   // I2c: object -> the PDF item it came from; pictures' cut / see-through; a text version of letters kept as drawn
  const id = () => side + (++n);
  const items = tidyTexts(itemsIn(pg, card.bb));
  // I2d: a drop shadow from an SVG -> our own shadow (distance, direction, blur in mm; colour; strength)
  const withShadow = (o, it) => { const s = it && it.shadow; if (!o || !s) return o; const dx = s.dx * MM * sx, dy = s.dy * MM * sy;
    o.shadow = 1; o.shadowDist = num(Math.min(20, Math.hypot(dx, dy))); o.shadowAngle = Math.round(Math.atan2(dy, dx) * 180 / Math.PI); o.shadowBlur = num(Math.min(20, s.sd * MM * Math.sqrt(sx * sy))); o.shadowOp = num(Math.max(0, Math.min(1, s.a))); o.shadowColor = s.c || "#000000"; return o; };
  const cardLikeClip = c => Math.abs(c.bb[0] - cardBox[0]) < 4.3 && Math.abs(c.bb[1] - cardBox[1]) < 4.3 && Math.abs(c.bb[2] - cardBox[2]) < 4.3 && Math.abs(c.bb[3] - cardBox[3]) < 4.3;
  const clipsOf = (it, bb) => (it.clip || []).filter(c => !cardLikeClip(c) && !clipCovers(c, bb));
  const toCard = bb => { const a = ap(M, bb[0], bb[1]), b = ap(M, bb[2], bb[3]); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; };
  const clipFor = (o, c) => { const k = [1000 / Math.max(o.w, .01), 1000 / Math.max(o.h, .01)];
    o.clipD = localD(c.segs, [M[0] * k[0], 0, 0, M[3] * k[1], (M[4] - o.x) * k[0], (M[5] - o.y) * k[1]], 0, 0).replace(/(-?\d+)/g, v => String(Math.round(+v / 100))); if (c.eo) o.clipEO = true; };
  const pic = (cv, kind) => { const k = pics.length + 1; pics.push({ n: k, canvas: cv, kind: kind || "png" }); notes.pictures++; return PH(k); };
  // bake: items drawn into one picture over their box (cut to the card)
  const bake = (list, name, full) => {
    let bb = BB0(); for (const it of list) { bbAdd(bb, it.bb[0], it.bb[1]); bbAdd(bb, it.bb[2], it.bb[3]); }
    bb = full ? cardBox.slice() : bbI(bb, cardBox); if (!(bb[2] - bb[0] > .1 && bb[3] - bb[1] > .1)) return null;
    const cv = rasterOf(pg, list, bb, dpi, env, 0, full); const cb = toCard(bb);
    return { type: "image", id: id(), name, src: pic(cv, full ? "jpg" : "png"), x: num(cb[0]), y: num(cb[1]), w: num(cb[2] - cb[0]), h: num(cb[3] - cb[1]), imgFit: "stretch" };
  };
  // a path (page segs) as a framed curve
  const pathObj = (segs, fill, stroke, it, extra) => {
    const g = tightBB(segs); if (!bbOk(g)) return null; const cb = toCard(g);
    const o = { type: "path", id: id(), x: num(cb[0]), y: num(cb[1]), w: Math.max(.01, num(cb[2] - cb[0])), h: Math.max(.01, num(cb[3] - cb[1])) };
    o.vw = Math.max(1, Math.round(o.w * 100)); o.vh = Math.max(1, Math.round(o.h * 100));
    o.d = localD(segs, M, o.x, o.y); if (o.d.length > MAX_D) return null;
    if (fill && fill.grad) o.fill = gradPaint(fill.grad, M, [o.x, o.y, o.x + o.w, o.y + o.h]); else o.fill = plainPaint(fill);
    if (stroke && stroke.c && it.lw) { o.stroke = stroke.c; o.strokeW = Math.max(.05, num(it.lw * MM * Math.sqrt(sx * sy))); if (it.dash && it.dash.length) o.dashed = true; }
    const a = fill && fill.a != null && fill.a < 1 ? fill.a : stroke && stroke.a != null && stroke.a < 1 ? stroke.a : 1; if (a < 1) o.op = num(Math.max(0, a));
    if (it.eo) o.evenOdd = true;
    return Object.assign(o, extra || {});
  };
  const imgObj = (it, c) => {
    const m = it.m, ax = Math.abs(m[1]) < 1e-6 * Math.abs(m[0]) + 1e-9 && Math.abs(m[2]) < 1e-6 * Math.abs(m[3]) + 1e-9;
    if (!ax || it.mask || it.solid || it.unsup) return null;
    const src = imageSource(pg, it, env); if (!src) return null;
    const cb = toCard(it.bb), wmm = cb[2] - cb[0], hmm = cb[3] - cb[1]; if (!(wmm > .05 && hmm > .05)) return null;
    // no more pixels than 600 dpi needs; turned the right way up
    const maxW = Math.max(8, Math.ceil(wmm / 25.4 * dpi)), maxH = Math.max(8, Math.ceil(hmm / 25.4 * dpi));
    const W2 = Math.min(src.width, maxW), H2 = Math.min(src.height, maxH), cv = newCanvas(W2, H2, env), x = cv.getContext("2d");
    const fx = m[0] < 0, fy = m[3] > 0; x.setTransform(fx ? -1 : 1, 0, 0, fy ? -1 : 1, fx ? W2 : 0, fy ? H2 : 0);
    if ("imageSmoothingQuality" in x) x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, src.width, src.height, 0, 0, W2, H2);
    const o = { type: "image", id: id(), name: "Picture", src: pic(cv, "png"), x: num(cb[0]), y: num(cb[1]), w: num(wmm), h: num(hmm), imgFit: "stretch" };
    if (it.a != null && it.a < 1) o.op = num(it.a);
    if (c) clipFor(o, c);
    // I2c: what the picture looks like to the recogniser: the box it is cut to, how round that cut is, see-through parts
    const mt = { px: [src.width, src.height], alpha: false, box: [o.x, o.y, o.w, o.h], ratio: 1 };
    try { const d = x.getImageData(0, 0, W2, H2).data; for (let i = 3; i < d.length; i += 4 * 7) if (d[i] < 240) { mt.alpha = true; break; } } catch (e) { /* no pixels to look at */ }
    if (c) { const bx = toCard(bbI(c.bb, it.bb)), P = flatten(c.segs); let A = 0; for (const pl of P) for (let i = 0; i < pl.length; i++) { const a = pl[i], b = pl[(i + 1) % pl.length]; A += a[0] * b[1] - b[0] * a[1]; }
      const cbb = c.bb; mt.ratio = Math.min(1, Math.abs(A / 2) / Math.max(1e-9, bbArea(cbb))); mt.box = [num(bx[0]), num(bx[1]), num(bx[2] - bx[0]), num(bx[3] - bx[1])]; }
    meta[o.id] = mt;
    return o;
  };
  const textObj = (it, plan) => {
    const g = it.glyphs; let a = 0, b = g.length - 1; while (a <= b && !g[a].u.trim()) a++; while (b >= a && !g[b].u.trim()) b--;
    if (a > b) return { skip: 1 };
    const str = g.slice(a, b + 1).map(q => q.u).join("").replace(/\s+/g, " ");
    const O = ap(M, ...ap(it.tm, g[a].x, it.rise)), Ee = ap(M, ...ap(it.tm, g[b].x + g[b].adv, it.rise)), U = ap(M, ...ap(it.tm, g[a].x, it.rise + 1));
    const ex = [Ee[0] - O[0], Ee[1] - O[1]], Wt = Math.hypot(ex[0], ex[1]);
    const X1 = ap(M, ...ap(it.tm, g[a].x + 1, it.rise)), ux = [X1[0] - O[0], X1[1] - O[1]];
    const th = Math.atan2(Wt > .05 ? ex[1] : ux[1], Wt > .05 ? ex[0] : ux[0]), c = Math.cos(th), sn = Math.sin(th);
    const Up = [U[0] - O[0], U[1] - O[1]], Ur = [c * Up[0] + sn * Up[1], -sn * Up[0] + c * Up[1]];   // up, in the text's own direction
    if (!(Ur[1] < 0)) return null;                                                                      // upside down / mirrored
    const size = -Ur[1] * it.size, skew = Math.atan(Ur[0] / Ur[1]) * 180 / Math.PI;
    if (Math.abs(skew) > 40 || !(size > .3)) return null;
    const fi = plan.fi, font = fi.ours, weight = nearWeight(E, font, fi.weight);
    // letter spacing (all the same) and the width the PDF gave -> stretch
    const sps = g.slice(a, b).map(q => q.sp), cs = sps.length && sps.every(v => Math.abs(v - sps[0]) < 1e-6) ? sps[0] : 0, unit = Math.hypot(ux[0], ux[1]);
    let st = 1, ls = 0; const meas = (l) => E.tw ? E.tw(str, font, size, weight, l) : str.length * size * .55 + l * (str.length - 1);
    for (let k = 0; k < 4; k++) { ls = cs * unit / st; const m0 = meas(ls); st = m0 > 0 ? Wt / m0 : 1; }
    if (!(st > .3 && st < 3)) return null;
    const cardMidOk = Math.abs(th) < .005 && Math.abs((O[0] + Ee[0]) / 2 - tw / 2) < .8 && Wt < tw * .97 && !sharesLine(it);   // centred on the card, alone on its line
    const align = cardMidOk ? "c" : "l", w = num(Wt + .2), h = num(size);   // a box just round the text: neighbours don't overlap
    const k = Math.tan(-skew * Math.PI / 180) * 0 + Math.tan(skew * Math.PI / 180);
    const prel = [(align === "c" ? -Wt / 2 : -w / 2) + .35 * size * k, .35 * size];
    const C = [O[0] - (c * prel[0] - sn * prel[1]), O[1] - (sn * prel[0] + c * prel[1])];
    const o = { type: "text", id: id(), text: str.slice(0, 300), x: num(C[0] - w / 2), y: num(C[1] - h / 2), w, h, font, size: +(size.toFixed(3)), weight, align, color: it.fill && it.fill.c ? it.fill.c : "#000000" };
    if (fi.italic) o.italic = true;
    if (Math.abs(st - 1) > .005) o.stretch = +(st * 100).toFixed(1);
    if (Math.abs(ls) > .001) o.ls = +ls.toFixed(3);
    const rot = th * 180 / Math.PI; if (Math.abs(rot) > .3) o.rot = num(rot);
    if (Math.abs(skew) > 2) o.skew = num(skew);
    if (it.fill && it.fill.a != null && it.fill.a < 1) o.op = num(it.fill.a);
    if (it.mode === 2 && it.stroke && it.stroke.c) { o.outline = Math.max(.05, num(it.lw * MM * Math.sqrt(sx * sy))); o.outlineColor = it.stroke.c; }
    if (str.length > 300) return null;
    return o;
  };
  const txtItems = items.filter(q => q.k === "text");
  const sharesLine = it => { const iv = inv(it.tm); if (!iv) return false; const g = it.glyphs, x0 = g[0].x, x1 = g[g.length - 1].x + g[g.length - 1].adv;
    return txtItems.some(q => { if (q === it || !q.glyphs.some(x => x.u.trim())) return false; const a = ap(iv, ...ap(q.tm, q.glyphs[0].x, q.rise)), b = ap(iv, ...ap(q.tm, q.glyphs[q.glyphs.length - 1].x + q.glyphs[q.glyphs.length - 1].adv, q.rise));
      return Math.abs(a[1] - it.rise) < .3 * it.size && Math.abs(b[1] - it.rise) < .3 * it.size && (Math.min(a[0], b[0]) > x1 - .1 || Math.max(a[0], b[0]) < x0 + .1); }); };
  const nearFont = it => it.font && it.font.svg && it.font.fallbackName === "monospace" ? "Cousine" : /serif/i.test(String(it.font && it.font.fallbackName)) && !/sans/i.test(String(it.font && it.font.fallbackName)) ? "Caladea" : "Arimo";
  const fontNote = (fi, how) => { const k = fi.pdf; if (!notes.fonts[k]) notes.fonts[k] = { pdf: fi.pdf, ours: how === "text" ? fi.ours : "", how }; else if (how !== "text") notes.fonts[k].how = how; };
  // texts: real text when safe, otherwise the letters as drawn (curves)
  const textOut = (it, c) => {
    const plan = textPlan(it, E);
    if (it.pic && it.pic.inline) {   // I2d: drawn by the browser (a font of this computer, a blend in the letters…): a picture, its words kept beside it
      const o = imgObj(it.pic, c);
      if (o) { delete meta[o.id]; o.name = ("Text (as drawn): " + plan.str.trim()).slice(0, 80); fontNote(plan.fi, "drawn"); if (plan.str.trim()) notes.asDrawn.push({ text: plan.str.trim().slice(0, 60), why: it.picWhy || "drawn as in the file" });
        if (plan.str.trim()) { const fi2 = Object.assign({}, plan.fi, { ours: plan.fi.ours || nearFont(it) }), t = textObj(it, { fi: fi2 }); if (t && !t.skip) { t.id = o.id; alt[o.id] = t; } }
        return [o]; }
    }
    if (!plan.why.length && !c) { const o = textObj(it, plan); if (o && o.skip) return []; if (o) { fontNote(plan.fi, "text"); return [o]; } }
    const curves = textCurves(pg, it);
    if (curves && curves.length) {
      const o = pathObj(curves, it.fill, it.mode === 1 || it.mode === 2 || it.mode === 5 || it.mode === 6 ? it.stroke : null, { lw: it.lw }, { name: ("Text (as drawn): " + plan.str.trim()).slice(0, 80) });
      if (o) { if (c) clipFor(o, c); fontNote(plan.fi, "drawn"); if (plan.str.trim()) notes.asDrawn.push({ text: plan.str.trim().slice(0, 60), why: plan.why[0] || "cut to a shape" });
        // I2c: should it turn out to be a student's detail, it can only be live text: our nearest font, same place and size
        if (!plan.fi.legacy && plan.str.trim()) { const fi2 = Object.assign({}, plan.fi, { ours: plan.fi.ours || nearFont(it) }), t = textObj(it, { fi: fi2 }); if (t && !t.skip) { t.id = o.id; alt[o.id] = t; } }
        return [o]; }
    }
    if (plan.fi.ours || plan.str.trim()) {   // no outlines in the PDF: our nearest font, as text
      const fi2 = Object.assign({}, plan.fi, { ours: plan.fi.ours || nearFont(it) });
      const o = textObj(it, { fi: fi2 }); if (o && o.skip) return []; if (o) { fontNote(plan.fi, "near"); notes.approx.push(it.svg ? `"${plan.str.trim().slice(0, 40)}" is in ${o.font} (the file's font ${plan.fi.pdf} is not one of ours, and not on this computer)` : `"${plan.str.trim().slice(0, 40)}" is in ${o.font} (the PDF's font ${plan.fi.pdf} had no outlines)`); return [o]; }
    }
    return null;
  };
  // walk the card bottom to top
  let layer = [], layers = 0;
  const flush = () => { if (!layer.length) return; const first = !objs.length && layers === 0; const full = first && layer.some(it => bbArea(bbI(it.bb, cardBox)) > .6 * bbArea(cardBox));
    if (layers >= 8 && objs.length) { // too many layers: these go into the last picture's place (order may differ a little)
      notes.approx.push("Some shapes were put together in one picture"); }
    const o = bake(layer, full ? "Background (picture)" : "Shapes (picture)", full); if (o) { from[o.id] = -1; objs.push(o); layers++; } layer = []; };   // a layer belongs to no one item
  for (let ii = 0; ii < items.length; ii++) {
    const it = items[ii], before = objs.length;
    try { step(it); } finally { for (let q = before; q < objs.length; q++) if (from[objs[q].id] == null) from[objs[q].id] = ii; }
  }
  function step(it) {
    const tb = it.k === "path" ? tightBB(it.segs) : it.bb, cl = clipsOf(it, tb);
    if (it.k === "text") {
      if (opt.mode === "exact") flush();
      const r = cl.length > 1 ? null : textOut(it, cl[0]);
      if (r) { objs.push(...r.map(o => withShadow(o, it))); return; }
      if (opt.mode === "exact") { layer.push(Object.assign({}, it, { curves: textCurves(pg, it) || [] })); return; }
      const o = bake([Object.assign({}, it, { curves: textCurves(pg, it) || [] })], "Text (picture)"); if (o) { objs.push(o); notes.approx.push("A text could only be kept as a picture"); } return;
    }
    if (it.k === "img") {
      const o = cl.length > 1 ? null : withShadow(imgObj(it, cl[0]), it);
      if (o) { if (opt.mode === "exact") flush(); objs.push(o); return; }
      if (opt.mode === "exact") { layer.push(it); return; }
      const b = bake([it], "Picture"); if (b) objs.push(b); return;
    }
    if (opt.mode === "exact") { layer.push(it); return; }
    // editable shapes
    let o = null;
    if (!it.unsup && cl.length <= 1) {
      if (it.k === "path" && !(it.fill && it.fill.unsup) && !(it.stroke && (it.stroke.grad || it.stroke.unsup))) o = pathObj(it.segs, it.fill, it.stroke, it);
      else if (it.k === "shade" && it.grad) { const segs = cl[0] ? cl[0].segs : segsFromOps([19], [it.bb[0], it.bb[1], it.bb[2] - it.bb[0], it.bb[3] - it.bb[1]], [1, 0, 0, 1, 0, 0]);
        o = pathObj(segs, { grad: it.grad, a: it.a }, null, { eo: cl[0] && cl[0].eo }); if (o && cl[0]) { o.name = "Colour blend"; } }
      if (o && cl[0] && it.k === "path") clipFor(o, cl[0]);
      withShadow(o, it);
    }
    if (o) objs.push(o);
    else { const b = bake([it], it.k === "shade" ? "Colour blend (picture)" : "Shape (picture)"); if (b) { objs.push(b); notes.approx.push("Some shapes were kept as pictures (can't be changed)"); } }
  }
  flush();
  // what could not be copied is said, whichever version is chosen
  if (items.some(it => (it.fill && it.fill.unsup) || (it.stroke && it.stroke.unsup) || (it.k === "shade" && !it.grad))) notes.approx.push("A pattern or complex colour blend could not be copied: it is shown grey (the % and Show differences show where)");
  if (items.some(it => it.unsup === "soft mask")) notes.approx.push("A soft fade (soft mask) is drawn without the fade");
  if (items.some(it => it.unsup === "blend")) notes.approx.push("A blend mode (multiply, screen…) is drawn as a normal colour");
  notes.approx = [...new Set(notes.approx)];
  return { objs, pics, notes, w: num(tw), h: num(th), from, meta, alt, items };
}


/* ---------- sizes on offer for a found card ---------- */
function sizeChoices(card) {
  const w = (card.bb[2] - card.bb[0]) * MM, h = (card.bb[3] - card.bb[1]) * MM, land = w > h, T = land ? { w: CARD.h, h: CARD.w } : { w: CARD.w, h: CARD.h };
  const out = [];
  if (w >= 20 && w <= 250 && h >= 20 && h <= 250) out.push({ k: "drawn", w: num(w), h: num(h), label: `As drawn: ${num(w)} × ${num(h)} mm` });
  if (Math.abs(w - T.w) > .05 || Math.abs(h - T.h) > .05) out.push({ k: "fit", w: T.w, h: T.h, label: `Fit to ${T.w} × ${T.h} mm (the standard card)` });
  const dw = w - T.w, dh = h - T.h;
  if (dw >= .4 && dh >= .4 && dw <= 8 && dh <= 8) out.push({ k: "cut", w: T.w, h: T.h, label: `Cut to ${T.w} × ${T.h} mm from the middle (it was drawn with an extra edge)` });
  return out;
}
// the card's box for a size choice (cut = a centred box)
function boxFor(card, ch) {
  if (!ch || ch.k !== "cut") return card.bb;
  const cx = (card.bb[0] + card.bb[2]) / 2, cy = (card.bb[1] + card.bb[3]) / 2, hw = ch.w / MM / 2, hh = ch.h / MM / 2;
  return [cx - hw, cy - hh, cx + hw, cy + hh];
}
/* ---------- finishing a side: shapes put together when there are too many; the background marked ---------- */
const MERGEABLE = o => o.type === "path" && /^#[0-9a-fA-F]{3,8}$|^$/.test(o.fill || "") && !o.shadow && !o.clipD && !o.rot && !o.skew && !o.name && /^[MLCZ0-9\s-]*$/.test(o.d);
function sameLook(a, b) { return a.fill === b.fill && !!a.evenOdd === !!b.evenOdd && (a.stroke || "") === (b.stroke || "") && (a.strokeW || 0) === (b.strokeW || 0) && !!a.dashed === !!b.dashed && (a.op == null ? 1 : a.op) === (b.op == null ? 1 : b.op); }
function joinPaths(list) {
  const x0 = Math.min(...list.map(o => o.x)), y0 = Math.min(...list.map(o => o.y)), x1 = Math.max(...list.map(o => o.x + o.w)), y1 = Math.max(...list.map(o => o.y + o.h));
  let d = "";
  for (const o of list) { const dx = Math.round((o.x - x0) * 100), dy = Math.round((o.y - y0) * 100); let k = 0;
    d += o.d.replace(/-?\d+/g, v => String(+v + ((k++ % 2) ? dy : dx))).replace(/ -/g, "-"); }
  const w = num(x1 - x0), h = num(y1 - y0);
  return Object.assign({}, list[0], { x: num(x0), y: num(y0), w, h, vw: Math.max(1, Math.round(w * 100)), vh: Math.max(1, Math.round(h * 100)), d, name: `Shapes (${list.length} together)` });
}
function mergeRuns(objs, minRun) {
  const out = []; let run = [];
  const over = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > .02 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > .02;
  // I2d fix: the joined curve gets longer than its parts (every point moves by the part's place), so the real joined length is checked
  const end = () => { if (run.length >= minRun) { let part = [], len = 0; for (const o of run) { if (part.length && (len + o.d.length > MAX_D || (len + o.d.length > MAX_D / 2 && joinPaths(part.concat([o])).d.length > MAX_D))) { out.push(part.length > 1 ? joinPaths(part) : part[0]); part = []; len = 0; } part.push(o); len += o.d.length; } if (part.length) out.push(part.length > 1 ? joinPaths(part) : part[0]); } else out.push(...run); run = []; };
  for (const o of objs) {
    if (MERGEABLE(o) && run.length && sameLook(run[0], o) && !run.some(r => over(r, o))) { run.push(o); continue; }
    end(); if (MERGEABLE(o)) run.push(o); else out.push(o);
  }
  end(); return out;
}
function finishSide(objs, w, h) {
  let list = mergeRuns(objs, 12);                    // dot patterns, QR codes: one shape
  if (list.length > MAX_OBJS) list = mergeRuns(list, 2);
  // the background: plain shapes and big pictures at the bottom, up to the first text or small picture
  const A = w * h;
  for (const o of list) {
    const big = o.w * o.h >= .5 * A;
    if (o.type === "text" || (o.type === "path" && /^Text/.test(o.name || "")) || (o.type === "image" && !big)) break;
    if (o.w * o.h >= .12 * A) { o.bg = true; o.locked = true; }   // small shapes down there stay free to move
  }
  return list;
}
function buildDesign(front, back, E) {
  const d = { format: "md-card-design", fv: 1, w: front.w, h: front.h, front: finishSide(front.objs, front.w, front.h), back: back ? finishSide(back.objs, front.w, front.h) : [] };
  const err = E.validate(d);
  if (err) return { error: /Too many objects/.test(err) ? "This card has too many separate parts to keep editable. Choose Exact look." : "The card could not be turned into a design: " + err };
  const chars = JSON.stringify(d).length;
  if (chars > MAX_CHARS) return { error: `This card is too detailed to keep editable (${Math.round(chars / 1000)} KB). Choose Exact look.` };
  return { design: d, chars };
}


/* ===================== I2c: what the texts and pictures on the card are (data fields, school details, photo, logo, signature, QR) ===================== */
// Everything here is a suggestion shown in the review ("Please check" when guessed); nothing is applied that the user can't see and change.
const normT = t => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
function similar(a, b) {   // 0..1, letters in pairs (Dice)
  a = normT(a); b = normT(b); if (!a || !b) return 0; if (a === b) return 1;
  const pairs = t => { const m = new Map(); for (let i = 0; i < t.length - 1; i++) { const k = t.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); } return m; };
  const A = pairs(a), B = pairs(b); let hit = 0; for (const [k, v] of A) hit += Math.min(v, B.get(k) || 0);
  return 2 * hit / Math.max(1, a.length - 1 + b.length - 1);
}
const DATE_RE = /^\d{1,2}\s*[\/.\-]\s*\d{1,2}\s*[\/.\-]\s*(\d{2}|\d{4})$/, SESSION_RE = /\b(20\d\d)\s*[-–\/]\s*((?:20)?\d\d)\b/, CLASS_RE = /^(class|std\.?|standard)\s*[-:.]?\s*(?=\S)/i;
const phoneDigits = t => { let d = String(t || "").replace(/\D+/g, ""); if (d.length === 12 && d.startsWith("91")) d = d.slice(2); if (d.length === 11 && d.startsWith("0")) d = d.slice(1); return d; };
// a label's meaning: "FATHER,S NAME :" -> father_name; "" when it is not a label we know
function labelMeaning(str, E, cardType) {
  const s = String(str || "").toLowerCase().replace(/,s\b/g, "'s").replace(/[\s:\-–.]+$/, "").replace(/^[\s:\-–.]+/, "").trim();
  if (!s || s.length > 30 || /\d{3,}/.test(s)) return "";
  if (/^(student'?s?\s*|employee'?s?\s*|staff\s*)?name$/.test(s)) return "name";
  if (/^(class|std\.?|standard)(\s*[&\/-]?\s*sec(tion)?)?$/.test(s)) return "class_section";
  if (/^session$/.test(s)) return "brand:session";
  if (/^((student|employee|staff|emp\.?)\s*)?i\.?\s*d\.?(\s*(no\.?|number|card no\.?))?$/.test(s)) return cardType === "staff" ? "staff_id" : "student_id";
  const means = (E.MEANINGS[cardType] || E.MEANINGS.student).filter(m => !["name", "class_section", "student_id", "staff_id"].includes(m));
  const s2 = s.replace(/\./g, "").replace(/\s+/g, " ").trim();   // "d.o.b" -> "dob", "mob. no" -> "mob no"
  for (const m of means) if ((E.SYN[m] || []).some(x => x === s || x.replace(/\./g, "") === s2) || E.guessField([s], m) || E.guessField([s2], m)) return m;
  return "";
}
// the card's texts with the box their letters sit in (curves kept as drawn: their text version's box)
function textRecords(objs, R) {
  const out = [];
  for (const o of objs) {
    const t = o.type === "text" ? o : ((o.type === "path" || o.type === "image") && /^Text \(as drawn\)/.test(o.name || "") && R.alt[o.id]) ? R.alt[o.id] : null;
    if (!t || R.from[o.id] == null || R.from[o.id] < 0) continue;
    const size = t.size || 2, base = t.y + t.h / 2 + .35 * size;
    out.push({ key: R.from[o.id], id: o.id, str: String(t.text || "").trim(), x: t.x, y: t.y, w: t.w, h: t.h, size, base, bold: (t.weight || 400) >= 600, rot: t.rot || 0, curves: o.type === "path", t });
  }
  return out;
}
/* recognise one side: R = convertCard's result (editable), objs = the finished side. -> list of parts */
function recognise(objs, R, ctx, sideName, cardW, cardH) {
  const E = ctx.E, school = ctx.school || {}, ct = ctx.cardType === "staff" ? "staff" : "student", parts = [];
  const T = textRecords(objs, R).filter(r => r.str && !r.rot), used = new Set();
  const fieldOf = m => m.startsWith("brand:") ? m : (E.fieldFor(school, m) || E.guessField(school.fields || [], m) ? m : "");
  const add = (r, choice, sure, why, prefix) => { if (used.has(r.key)) return; used.add(r.key);
    parts.push({ side: sideName, kind: "text", key: r.key, text: r.str, choice, sure, why, prefix: prefix || "", def: choice }); };
  const isLabel = new Map(); for (const r of T) { const m = labelMeaning(r.str, E, ct); if (m) isLabel.set(r, m); }
  // 1 label + value (to the right on the line, else just below)
  for (const [L, m] of isLabel) {
    const same = T.filter(v => v !== L && !isLabel.has(v) && !/^[\s:.\-–]*$/.test(v.str) && Math.abs(v.base - L.base) < .45 * Math.max(v.size, L.size) && v.x >= L.x + L.w - .6 && v.x - (L.x + L.w) < 30);
    let V = same.sort((a, b) => a.x - b.x)[0];
    if (!V) V = T.filter(v => v !== L && !isLabel.has(v) && !/^[\s:.\-–]*$/.test(v.str) && Math.abs(v.x - L.x) < 3 && v.y > L.y + L.h * .6 && v.y - (L.y + L.h) < 2.5 * L.size).sort((a, b) => a.y - b.y)[0];
    if (V && !used.has(V.key)) { const f = fieldOf(m); add(V, f ? (m.startsWith("brand:") ? m : "bind:" + m) : "", !!f, f ? `beside the label "${L.str}"` : `label "${L.str}": this school has no ${E.MEAN[m] || m} field`, (V.str.match(/^[\s:.\-–]+/) || [""])[0]); }   // I2d: a value written ": 5-A" keeps its ": " in front
  }
  // an address on two lines: the line under it joins it (one data field drawn on up to 2 lines)
  for (const p of parts.slice()) { if (p.choice !== "bind:address") continue; const V = T.find(r => r.key === p.key);
    const C = T.filter(c => !used.has(c.key) && !isLabel.has(c) && Math.abs(c.x - V.x) < 1.5 && c.y > V.y + V.h * .5 && c.y - (V.y + V.h) < 1.2 * V.size && Math.abs(c.size - V.size) < .25 * V.size).sort((a, b) => a.y - b.y)[0];
    if (C) { used.add(C.key); parts.push({ side: sideName, kind: "text", key: C.key, text: C.str, choice: "join:" + p.key, def: "join:" + p.key, sure: false, why: "the address's second line", prefix: "", join: p.key }); } }
  // label and value in one text: "FATHER'S NAME : RAJESH GUPTA"
  for (const r of T) { if (used.has(r.key) || isLabel.has(r)) continue; const k = r.str.indexOf(":"); if (k < 2 || k > 32) continue;
    const m = labelMeaning(r.str.slice(0, k), E, ct), rest = r.str.slice(k + 1).trim(); if (!m || !rest) continue;
    const pre = r.str.slice(0, r.str.length - rest.length); const f = fieldOf(m);
    if (f) add(r, m.startsWith("brand:") ? m : "bind:" + m, true, `label inside the text`, pre); }
  // school details (kept as designed unless chosen; the session is offered linked)
  for (const r of T) { if (used.has(r.key) || isLabel.has(r)) continue;
    if (school.name && similar(r.str, school.name) >= .85) { add(r, "", false, "the school's name (offered: link it to the school)", ""); parts[parts.length - 1].offer = "brand:name"; continue; }
    if (school.addr && similar(r.str, school.addr) >= .75) { add(r, "", false, "the school's address (offered: link it to the school)", ""); parts[parts.length - 1].offer = "brand:addr"; continue; }
    const pd = phoneDigits(r.str), sd = phoneDigits(school.tel || "");
    if (pd.length >= 10 && sd.length >= 10 && (sd.includes(pd.slice(-10)) || pd.includes(sd.slice(0, 10)))) { const pre = (r.str.match(/^[^\d+]*/) || [""])[0]; add(r, "", false, "the school's phone (offered: link it to the school)", pre); parts[parts.length - 1].offer = "brand:tel"; continue; }
    const ses = SESSION_RE.exec(r.str); if (ses && r.str.replace(SESSION_RE, "").replace(/session|:|-|\s/gi, "").length === 0) { add(r, "brand:session", false, "a session: linked, so next year's cards show the new session", r.str.slice(0, ses.index)); }
  }
  // values without a label: class, date of birth, mobile
  for (const r of T) { if (used.has(r.key) || isLabel.has(r)) continue;
    const c = CLASS_RE.exec(r.str); if (c && r.str.length < 24) { const f = fieldOf("class_section"); add(r, f ? "bind:class_section" : "", false, "looks like a class", c[0]); continue; }
    if (DATE_RE.test(r.str)) { const f = fieldOf("dob"); add(r, f ? "bind:dob" : "", false, "looks like a date of birth"); continue; }
    const pd = phoneDigits(r.str); if (/^[6-9]\d{9}$/.test(pd) && r.str.replace(/[\d\s+\-()]/g, "").length <= 3) { const f = fieldOf("phone"); add(r, f ? "bind:phone" : "", false, "looks like a mobile number"); }
  }
  // the name: the biggest plain-letter text in the middle of the card that is nothing else
  if (!parts.some(p => p.choice === "bind:name")) {
    const sizes = T.map(r => r.size).sort((a, b) => a - b), med = sizes[Math.floor(sizes.length / 2)] || 2;
    const cand = T.filter(r => !used.has(r.key) && !isLabel.has(r) && /^[A-Za-z][A-Za-z .']{2,60}$/.test(r.str) && /[A-Za-z]{2,}/.test(r.str) && r.size >= med && r.y > cardH * .2 && r.y < cardH * .8 &&
      !(school.name && similar(r.str, school.name) > .6) && !/identity|card|principal|signature|session|instructions|school|college|academy|address|valid/i.test(r.str));
    cand.sort((a, b) => b.size - a.size || (b.bold - a.bold));
    if (cand[0] && sideName === "front") add(cand[0], "bind:name", false, "the biggest name-like text");
  }
  // pictures: the photo (cut to a shape, face-sized), the logo (top, square-ish), a signature (see-through, near "Principal")
  const imgs = objs.filter(o => o.type === "image" && R.meta[o.id]);
  const nameP = parts.find(p => p.choice === "bind:name"), nameR = nameP && T.find(r => r.key === nameP.key);
  const scorePhoto = o => { const m = R.meta[o.id], b = m.box, asp = b[3] / Math.max(.01, b[2]); if (b[2] < 9 || b[2] > 40 || b[3] < 9 || b[3] > 45 || asp < .75 || asp > 1.7 || b[2] * b[3] > .4 * cardW * cardH) return -1;
    return (o.clipD ? 2 : 0) + (nameR && Math.abs(nameR.y - (b[1] + b[3])) < 12 ? 1 : 0) + (b[1] > cardH * .12 && b[1] < cardH * .6 ? 1 : 0) + (m.alpha ? -1 : 0); };
  if (sideName === "front") {
    const ph = imgs.map(o => [o, scorePhoto(o)]).filter(x => x[1] >= 1).sort((a, b) => b[1] - a[1])[0];
    if (ph) { const o = ph[0], m = R.meta[o.id], r = m.ratio; const sq = Math.abs(m.box[2] - m.box[3]) < .06 * Math.max(m.box[2], m.box[3]);
      const shape = !o.clipD || r > .985 ? "rect" : r > .88 ? "rounded" : r > .72 ? (sq ? "circle" : "oval") : "rounded";
      parts.push({ side: sideName, kind: "photo", key: R.from[o.id], choice: "photo", def: "photo", sure: ph[1] >= 3, why: `a ${shape === "rect" ? "" : shape + " "}picture the size of a photo`, box: m.box, shape, text: "Photo" }); used.add(R.from[o.id]); }
  }
  const signWords = T.filter(r => /principal|sign|authori[sz]ed|head\s*master|director|manager/i.test(r.str));
  for (const o of imgs) { const k = R.from[o.id]; if (used.has(k)) continue; const m = R.meta[o.id], b = m.box, asp = b[3] / Math.max(.01, b[2]);
    if (m.alpha && signWords.some(r => Math.abs((r.x + r.w / 2) - (b[0] + b[2] / 2)) < 15 && Math.abs(r.y - (b[1] + b[3])) < 8) && b[2] < 35) { parts.push({ side: sideName, kind: "sign", key: k, choice: "", def: "", sure: false, why: "a see-through picture next to the signature words", box: b, text: "Signature" }); used.add(k); continue; }
    if (b[1] < cardH * .35 && asp > .7 && asp < 1.45 && b[2] >= 5 && b[2] <= 26) { parts.push({ side: sideName, kind: "logo", key: k, choice: "", def: "", sure: false, why: "a square-ish picture at the top", box: b, text: "Logo" }); used.add(k); }
  }
  // a QR code: many squares put together (a square box), kept exactly; what it says is read later
  for (const o of objs) { const mq = /^Shapes \((\d+) together\)$/.exec(o.name || ""); if (!mq || +mq[1] < 40) continue; const asp = o.h / Math.max(.01, o.w);
    if (asp > .85 && asp < 1.18 && o.w >= 7 && o.w <= 32) parts.push({ side: sideName, kind: "qr", key: R.from[o.id], id: o.id, choice: "", def: "", sure: true, why: "a QR code (kept exactly)", box: [o.x, o.y, o.w, o.h], text: "QR code" }); }
  return parts;
}
// the choices put into one version of the side (R = that version's convertCard result)
function applyParts(objs, R, parts, ctx) {
  const out = objs.map(o => Object.assign({}, o)), byKey = new Map();
  for (const o of out) { const k = R.from[o.id]; if (k != null && k >= 0 && !byKey.has(k)) byKey.set(k, o); }
  const W = ctx.cardW || 54;
  for (const p of parts) {
    const o = byKey.get(p.key); if (!o) continue; const i = out.indexOf(o);
    if (p.kind === "text") {
      const c = p.choice || ""; if (!c) continue;
      if (c.startsWith("join:")) continue;   // done with the line it joins (below)
      let t = o.type === "text" ? o : R.alt[o.id] ? Object.assign({}, R.alt[o.id]) : null; if (!t) continue;
      t = Object.assign({}, t, { id: o.id }); delete t.text;
      t.bind = c.startsWith("bind:") ? c.slice(5) : c; t.name = (ctx.E.MEAN[t.bind] || ({ "brand:name": "School name", "brand:addr": "School address", "brand:tel": "School phone", "brand:session": "Session" })[t.bind] || ctx.E.meanLabel(t.bind, ctx.school || {})).slice(0, 80);
      if (p.prefix) t.prefix = p.prefix.slice(0, 300); else delete t.prefix;
      if (t.bind === "name") t.upper = true; else delete t.upper;   // decision 17 Dec: values as typed, only the name in capitals
      // room for longer values: to the safe edge (left texts), both ways (centred ones); long ones shrink (fit)
      if (t.align === "c") { const cx = t.x + t.w / 2, half = Math.max(t.w / 2, Math.min(cx - 2, W - 2 - cx)); t.x = +(cx - half).toFixed(2); t.w = +(half * 2).toFixed(2); }
      else if (t.align === "l") { const right = Math.max(t.x + t.w, W - 2); const nb = out.filter(q => q !== o && q.type === "text" && Math.abs((q.y + q.h / 2) - (t.y + t.h / 2)) < t.h * .6 && q.x > t.x + 1).map(q => q.x - .5); t.w = +(Math.max(t.w, Math.min(right, ...nb) - t.x)).toFixed(2); }
      t.fit = .6;
      const joins = parts.filter(q => q.kind === "text" && q.choice === "join:" + p.key).map(q => byKey.get(q.key)).filter(Boolean);
      if (joins.length) { const bottom = Math.max(...joins.map(q => q.y + q.h)); t.h = +(bottom - t.y).toFixed(2); t.lines = 1 + joins.length; delete t.fit; t.fit = .7; joins.forEach(q => { q.__drop = 1; }); }
      out[i] = t;
    } else if (p.kind === "photo" && p.choice === "photo") {
      out[i] = { type: "photo", id: o.id, name: "Photo frame", x: p.box[0], y: p.box[1], w: p.box[2], h: p.box[3], shape: p.shape, ring: 0 };
    } else if (p.kind === "logo" && p.choice === "logo") {
      out[i] = { type: "logo", id: o.id, name: "School logo", x: o.x, y: o.y, w: o.w, h: o.h };
    } else if (p.kind === "sign" && p.choice === "sign") {
      out[i] = { type: "sign", id: o.id, name: "Signature", x: o.x, y: o.y, w: o.w, h: o.h, label: "" };
    }
  }
  return out.filter(o => !o.__drop);
}
// what a QR code on the card says (jsQR, loaded on demand); "" when it can't be read
let jsqrP = null;
function loadJsQR() {
  if (window.jsQR) return Promise.resolve(window.jsQR);
  return jsqrP || (jsqrP = new Promise((ok, no) => { const sc = document.createElement("script"); sc.src = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js"; sc.onload = () => window.jsQR ? ok(window.jsQR) : no(new Error("not loaded")); sc.onerror = () => { jsqrP = null; no(new Error("not loaded")); }; document.head.appendChild(sc); }));
}
async function readQR(pg, bbPage, reader, env) {
  const cv = await pdfPicture(pg, [bbPage[0] - 6, bbPage[1] - 6, bbPage[2] + 6, bbPage[3] + 6], 14, env), x = cv.getContext("2d"), d = x.getImageData(0, 0, cv.width, cv.height);
  const r = reader(d.data, cv.width, cv.height); return r && r.data ? String(r.data) : "";
}

/* ===================== in the browser: pictures of the PDF and of our versions, how close they are ===================== */
// I2c: the stand-in addresses drawn from given copies (data: or blob: addresses) while fn runs; the engine draws them through setSrcAlias
function withAlias(E, urls, fn) {
  const keys = Object.keys(urls || {}); keys.forEach(n => E.setSrcAlias(PH(+n), urls[n]));
  try { return fn(); } finally { keys.forEach(n => E.setSrcAlias(PH(+n), null)); }
}
const blobOf = (cv, kind) => new Promise((ok, no) => { try { cv.toBlob(b => b ? ok(b) : no(new Error("The picture could not be made.")), kind === "jpg" ? "image/jpeg" : "image/png", .92); } catch (e) { no(e); } });
const dataOf = blob => new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result)); fr.onerror = () => no(new Error("The picture could not be read.")); fr.readAsDataURL(blob); });
// the PDF itself, cut to the card, k pixels per mm
async function pdfPicture(pg, bb, k, env) {
  if (pg.svg) return svgPicture(pg, bb, k, env);
  const sc = k / (1 / MM), w = Math.max(1, Math.round((bb[2] - bb[0]) * sc)), h = Math.max(1, Math.round((bb[3] - bb[1]) * sc));
  const cv = newCanvas(w, h, env), x = cv.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h);
  await pg.page.render({ canvasContext: x, viewport: pg.page.getViewport({ scale: sc }), transform: [1, 0, 0, 1, -bb[0] * sc, -bb[1] * sc] }).promise;
  return cv;
}
// one side of our version as a picture (fonts and pictures inside), k pixels per mm
async function designPicture(E, scene, urls, k, fontCss) {
  const r = withAlias(E, urls, () => E.render(scene, E.SAMPLE_SCHOOLS[0], E.SAMPLES[0], { k: "imp" + Math.random().toString(36).slice(2, 6), final: true }));
  const svg = r.svg;
  const w = Math.round(scene.w * k), h = Math.round(scene.h * k);
  const doc = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${scene.w} ${scene.h}" width="${w}" height="${h}"><style>${fontCss || ""}</style><rect width="100%" height="100%" fill="#fff"/>${svg}</svg>`;
  const url = URL.createObjectURL(new Blob([doc], { type: "image/svg+xml" }));
  try {
    const im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error("The preview could not be drawn.")); im.src = url; });
    if (im.decode) { try { await im.decode(); } catch (e) { /* drawn anyway */ } }
    const cv = newCanvas(w, h); cv.getContext("2d").drawImage(im, 0, 0, w, h); return cv;
  } finally { URL.revokeObjectURL(url); }
}
// how much of b looks like a (a pixel counts when one of its close neighbours in b matches); red where not
function compare(a, b, env) {
  const w = Math.min(a.width, b.width), h = Math.min(a.height, b.height);
  const A = a.getContext("2d").getImageData(0, 0, w, h).data, B = b.getContext("2d").getImageData(0, 0, w, h).data;
  const heat = newCanvas(w, h, env), hx = heat.getContext("2d"), H = hx.createImageData(w, h), D = H.data; let ok = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; let best = 999;
    for (let dy = -1; dy <= 1 && best >= 48; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy, xx = x + dx; if (yy < 0 || xx < 0 || yy >= h || xx >= w) continue; const j = (yy * w + xx) * 4;
      const d = Math.max(Math.abs(A[i] - B[j]), Math.abs(A[i + 1] - B[j + 1]), Math.abs(A[i + 2] - B[j + 2])); if (d < best) best = d; }
    if (best < 48) ok++; else { D[i] = 230; D[i + 1] = 20; D[i + 2] = 60; D[i + 3] = 200; }
  }
  hx.putImageData(H, 0, 0);
  return { pct: Math.floor(ok / (w * h) * 1000) / 10, heat };
}


/* ===================== the Import dialog ===================== */
const esc = t => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const S = { busy: false };    // the one import going on
function open(ctx) {
  const dlg = document.getElementById("tb2ImpDlg"), body = document.getElementById("tb2ImpBody");
  if (!dlg || !body) return;
  // I2b.2: the PDF read last stays at hand, so another design from it is one click ("Continue with …")
  const last = S.doc && S.cards && S.cards.length ? { doc: S.doc, file: S.file, pages: S.pages, cards: S.cards, bytes: S.bytes, bytesOf: S.bytesOf, opened: S.opened || new Set(), more: S.more, kind: S.kind } : S.last || null;
  if (S.last && S.last !== last && S.last.doc && (!last || S.last.doc !== last.doc)) { try { S.last.doc.destroy(); } catch (e) { /* gone anyway */ } }
  Object.assign(S, { ctx, dlg, body, doc: null, file: null, pages: [], cards: [], front: -1, back: -1, size: null, res: null, pick: "", up: {}, run: (S.run || 0) + 1, busy: false, last, opened: new Set() });
  dlg.hidden = false; stepFile();
}
const alive = run => S.run === run && S.dlg && !S.dlg.hidden;
const acts = html => `<div class="tb2-dlgacts">${html}</div>`;
function say(t, err) { const el = S.body.querySelector("#tb2ImpSay"); if (el) { el.textContent = t || ""; el.classList.toggle("tb2-err", !!err); el.hidden = !t; } }

// 1 · the file
function stepFile(msg) {
  S.busy = false;
  S.body.innerHTML = `<div class="tb2-steps"><span class="on">1 · File</span><span>2 · Card</span><span>3 · Compare</span></div>
    <h2 class="tb2-h2" id="tb2ImpTitle">Import a card from a PDF or SVG</h2>
    <p class="tb2-hint">Choose the PDF or SVG of a card, for example one made in CorelDRAW, Illustrator, Inkscape or Canva. Nothing is saved or uploaded until you have compared and chosen.</p>
    ${S.last ? `<div class="tb2-impagain"><p>Last file: <b>${esc(S.last.file.name)}</b> · ${S.last.cards.length} design${S.last.cards.length > 1 ? "s" : ""}${S.last.opened.size ? `, ${S.last.opened.size} opened already` : ""}</p><button type="button" class="md-btn md-btn--primary" id="tb2ImpCont">Choose another design from it</button><p class="tb2-hint">or choose a different file:</p></div>` : ""}
    <label class="tb2-impdrop" id="tb2ImpDrop"><input type="file" id="tb2ImpFile" accept="application/pdf,.pdf,image/svg+xml,.svg"><span class="tb2-impdropin"><b>Choose a PDF or SVG</b><small>or drop it here · 60 MB at most</small></span></label>
    <div id="tb2ImpPw" hidden><label class="tb2-lab">Password of the PDF<input type="password" id="tb2ImpPwIn" autocomplete="off"></label><button type="button" class="md-btn md-btn--primary md-btn--sm" id="tb2ImpPwGo">Open</button></div>
    <p class="tb2-hint" id="tb2ImpSay" role="status" aria-live="polite" hidden></p>
    ${acts(`<button type="button" class="md-btn md-btn--secondary" data-close>Cancel</button>`)}`;
  const inp = S.body.querySelector("#tb2ImpFile"), drop = S.body.querySelector("#tb2ImpDrop");
  inp.onchange = () => { if (inp.files && inp.files[0]) readFile(inp.files[0]); };
  drop.ondragover = e => { e.preventDefault(); drop.classList.add("is-over"); };
  drop.ondragleave = () => drop.classList.remove("is-over");
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove("is-over"); const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) readFile(f); };
  const cont = S.body.querySelector("#tb2ImpCont");
  if (cont) cont.onclick = () => { const L = S.last; Object.assign(S, { doc: L.doc, file: L.file, pages: L.pages, cards: L.cards, bytes: L.bytes, bytesOf: L.bytesOf, opened: L.opened, more: L.more, kind: L.kind || "pdf", size: null });
    const free = L.cards.map((c, i) => i).filter(i => !L.opened.has(i)); S.front = free.length ? free[0] : 0; S.back = -1; stepCard(); };
  if (msg) say(msg, true);
  setTimeout(() => { try { (cont || inp).focus(); } catch (e) { /* ignore */ } }, 30);
}
// I2d: an SVG file? (by its name, its type, or what it starts with)
const isSvgName = f => /\.svgz?$/i.test(f.name || "") || /image\/svg/i.test(f.type || "");
function svgText(bytes) {
  const u = new Uint8Array(bytes.slice ? bytes.slice(0, 4) : bytes);
  if (u[0] === 0x1f && u[1] === 0x8b) throw new Error("This is a compressed SVG (.svgz). Save it as a plain .svg and import that.");
  const enc = u[0] === 0xff && u[1] === 0xfe ? "utf-16le" : u[0] === 0xfe && u[1] === 0xff ? "utf-16be" : "utf-8";
  return new TextDecoder(enc).decode(bytes);
}
const looksSvg = t => /<svg[\s>]/i.test(String(t).slice(0, 8000));
const F = () => S.kind === "svg" ? "SVG" : "PDF";   // the file's kind, in the words shown
async function readFile(file, password) {
  const run = S.run; S.file = file; S.busy = true;
  const svg = isSvgName(file); say(svg ? "Opening the SVG…" : "Opening the PDF…");
  if (!svg && !/\.pdf$/i.test(file.name || "") && file.type !== "application/pdf") { S.busy = false; return say("That is not a PDF or SVG file. Choose a file ending in .pdf or .svg.", true); }
  if (file.size > MAX_BYTES) { S.busy = false; return say(`The file is too big (${Math.round(file.size / 1048576)} MB, 60 MB at most).`, true); }
  if (svg) return readSvgFile(file, run);
  try {
    const bytes = S.bytes && S.bytesOf === file ? S.bytes : await file.arrayBuffer(); S.bytes = bytes; S.bytesOf = file;
    const prev = S.doc; S.doc = await openPdf(bytes.slice(0), password); S.kind = "pdf";
    if (prev && prev !== S.doc && !(S.last && S.last.doc === prev)) { try { prev.destroy(); } catch (e) { /* gone anyway */ } }
  } catch (e) {
    S.busy = false; if (!alive(run)) return;
    if (e.password) { const pw = S.body.querySelector("#tb2ImpPw"); pw.hidden = false; const pin = S.body.querySelector("#tb2ImpPwIn"); pin.value = ""; pin.focus();
      S.body.querySelector("#tb2ImpPwGo").onclick = () => readFile(file, pin.value); pin.onkeydown = ev => { if (ev.key === "Enter") { ev.preventDefault(); readFile(file, pin.value); } }; }
    return say(e.message, true);
  }
  if (!alive(run)) return;
  if (S.last && S.last.doc && S.last.doc !== S.doc) { try { S.last.doc.destroy(); } catch (e) { /* gone anyway */ } S.last = null; }
  // I2b.2: card designs are looked for on pages 1-4 only (they are almost always there; big print-merge files stay quick)
  S.pages = []; S.opened = new Set(); const all = []; let thin = false;   // thin: only a line of text or so on a page, never a card
  const N = Math.min(S.doc.numPages, MAX_PAGES);
  for (let n = 1; n <= N; n++) {
    say(`Reading page ${n} of ${N}…`);
    try { const pg = await readPage(S.doc, n); S.pages[n] = pg; findCards(pg).forEach(c => { if (c.why === "content" && Math.min(c.bb[2] - c.bb[0], c.bb[3] - c.bb[1]) * MM < 15) { thin = true; return; } all.push(Object.assign(c, { page: n })); }); }
    catch (e) { if (!alive(run)) return; S.busy = false; return say(`Page ${n} could not be read: ${String(e.message || e).slice(0, 120)}`, true); }
    if (!alive(run)) return;
  }
  S.busy = false; S.more = S.doc.numPages > N ? S.doc.numPages : 0;
  if (!all.length) return say(S.more ? `No card was found on pages 1–${N}. Save the page with the card as its own PDF and import that.` : thin ? "No card was found in this PDF." : "Nothing was found to bring in: the PDF's pages are empty (or only text the PDF hides).", true);
  S.cards = groupCards(all, S.pages);
  const sd = pickSides(S.cards); S.front = sd.front; S.back = sd.back;
  stepCard();
}
// I2d: an SVG is one page: read it (cleaned first), then the same card step
async function readSvgFile(file, run) {
  let pg;
  try {
    const bytes = S.bytes && S.bytesOf === file ? S.bytes : await file.arrayBuffer(); S.bytes = bytes; S.bytesOf = file;
    const text = svgText(bytes); if (!looksSvg(text)) throw new Error("This is not an SVG file.");
    say("Reading the SVG…");
    pg = await readSvg(text, { E: S.ctx.E, env: S.ctx.env, noPics: true });
    // sizes in px: 96 per inch for most programs; Illustrator and PDF converters mean 72. The one that gives a card-shaped card wins.
    if (pg.pxUnits && !findCards(pg).some(c => c.why !== "content")) { const p2 = await readSvg(text, { E: S.ctx.E, env: S.ctx.env, noPics: true, px: 1 }); if (findCards(p2).some(c => c.why !== "content")) { pg = p2; pg.notes.dpi72 = true; } }
    if (pg.jobs.length) say("Drawing the pictures of the SVG…");
    await svgPictures(pg);
  } catch (e) { S.busy = false; if (!alive(run)) return; return say(String(e.message || e).slice(0, 200), true); }
  if (!alive(run)) return;
  const prev = S.doc; if (prev && !(S.last && S.last.doc === prev)) { try { prev.destroy(); } catch (e) { /* gone anyway */ } }
  S.doc = { numPages: 1, svg: true, destroy() { /* nothing held */ } }; S.kind = "svg";
  if (S.last && S.last.doc && S.last.doc !== S.doc) { try { S.last.doc.destroy(); } catch (e) { /* gone anyway */ } S.last = null; }
  S.pages = [, pg]; S.opened = new Set(); S.more = 0; S.busy = false;
  const all = findCards(pg).filter(c => !(c.why === "content" && Math.min(c.bb[2] - c.bb[0], c.bb[3] - c.bb[1]) * MM < 15)).map(c => Object.assign(c, { page: 1 }));
  if (!all.length) return say(pg.items.length ? "No card was found in this SVG." : "Nothing was found to bring in: the SVG is empty.", true);
  S.cards = groupCards(all, S.pages);
  const sd = pickSides(S.cards); S.front = sd.front; S.back = sd.back;
  stepCard();
}
// 2 · which card is the front / back, and its size
async function stepCard() {
  const run = S.run, cards = S.cards;
  S.body.innerHTML = `<div class="tb2-steps"><span>1 · File</span><span class="on">2 · Card</span><span>3 · Compare</span></div>
    <h2 class="tb2-h2" id="tb2ImpTitle">Which card is it?</h2>
    <p class="tb2-hint">${cards.length === 1 ? "One card design was found." : `${cards.length} card designs were found.`} Choose the front, and the back if there is one. <b>${esc(S.file.name)}</b></p>
    ${S.more ? `<p class="tb2-hint">This PDF has ${S.more} pages. Card designs are looked for on pages 1–${MAX_PAGES} only.</p>` : ""}
    <div class="tb2-impcards" id="tb2ImpCards">${cards.map((c, i) => `<div class="tb2-impcard" data-i="${i}"><span class="tb2-impthumb" id="tb2ImpTh${i}"><span class="tb2-spin" aria-hidden="true"></span></span>
      <small>${c.count > 1 ? `${c.count} cards like this · page${c.pages.length > 1 ? "s" : ""} ${c.pages.join(", ")}` : `Page ${c.page}`} · ${num((c.bb[2] - c.bb[0]) * MM)} × ${num((c.bb[3] - c.bb[1]) * MM)} mm</small>${S.opened.has(i) ? `<span class="tb2-impdone">✓ Opened before</span>` : ""}
      <span class="tb2-row"><button type="button" class="tb2-btn" data-side="front" data-i="${i}" aria-pressed="false">Front</button><button type="button" class="tb2-btn" data-side="back" data-i="${i}" aria-pressed="false">Back</button></span></div>`).join("")}</div>
    <fieldset class="tb2-impsize" id="tb2ImpSize"><legend>Card size</legend></fieldset>
    <p class="tb2-hint" id="tb2ImpSay" role="status" aria-live="polite" hidden></p>
    ${acts(`<button type="button" class="md-btn md-btn--secondary" id="tb2ImpBack">Choose another file</button><button type="button" class="md-btn md-btn--secondary" data-close>Cancel</button><button type="button" class="md-btn md-btn--primary" id="tb2ImpNext">Compare</button>`)}`;
  const paint = () => {
    S.body.querySelectorAll("[data-side]").forEach(b => { const i = +b.dataset.i, on = b.dataset.side === "front" ? S.front === i : S.back === i; b.setAttribute("aria-pressed", on); b.classList.toggle("is-on", on); });
    S.body.querySelectorAll(".tb2-impcard").forEach(t => { const i = +t.dataset.i; t.classList.toggle("is-front", S.front === i); t.classList.toggle("is-back", S.back === i); });
    const fs = S.body.querySelector("#tb2ImpSize"), ch = S.front >= 0 ? sizeChoices(cards[S.front]) : [];
    if (!ch.find(c => S.size && c.k === S.size.k)) S.size = ch[0] || null;
    fs.innerHTML = `<legend>Card size</legend>` + (ch.length ? ch.map(c => `<label class="tb2-radio"><input type="radio" name="tb2ImpSz" value="${c.k}"${S.size && S.size.k === c.k ? " checked" : ""}> ${esc(c.label)}</label>`).join("") : `<p class="tb2-hint">Choose the front first.</p>`) +
      (S.back >= 0 && S.front >= 0 ? `<p class="tb2-hint">The back is made the same size as the front.</p>` : "");
    fs.querySelectorAll("input").forEach(r => { r.onchange = () => { S.size = ch.find(c => c.k === r.value); }; });
    S.body.querySelector("#tb2ImpNext").disabled = S.front < 0 || !S.size;
  };
  S.body.querySelector("#tb2ImpCards").onclick = e => { const b = e.target.closest("[data-side]"); if (!b) return; const i = +b.dataset.i;
    if (b.dataset.side === "front") { S.front = S.front === i ? -1 : i; if (S.back === i) S.back = -1; } else { S.back = S.back === i ? -1 : i; if (S.front === i) S.front = -1; } paint(); };
  S.body.querySelector("#tb2ImpBack").onclick = () => stepFile();
  S.body.querySelector("#tb2ImpNext").onclick = () => stepCompare();
  paint();
  for (let i = 0; i < cards.length; i++) {   // small pictures, one after another
    if (!alive(run)) return;
    try { const c = cards[i], pc = await pdfPicture(S.pages[c.page], c.bb, 2.2); const el = S.body.querySelector("#tb2ImpTh" + i); if (el) { el.innerHTML = ""; pc.setAttribute("aria-hidden", "true"); el.appendChild(pc); } }
    catch (e) { const el = S.body.querySelector("#tb2ImpTh" + i); if (el) el.textContent = "No picture"; }
  }
}
// 3 · both versions side by side with the PDF; the user chooses
async function stepCompare() {
  const run = S.run, E = S.ctx.E, ch = S.size, fc = S.cards[S.front], bc = S.back >= 0 ? S.cards[S.back] : null;
  S.busy = true; S.pick = ""; S.orig = {};
  S.body.innerHTML = `<div class="tb2-steps"><span>1 · File</span><span>2 · Card</span><span class="on">3 · Compare</span></div>
    <h2 class="tb2-h2" id="tb2ImpTitle">Compare and choose</h2>
    <p class="tb2-hint" id="tb2ImpSay" role="status" aria-live="polite">Preparing…</p>`;
  try {
    // our fonts first (text widths are measured with them)
    const want = new Set(); for (const c of [fc, bc].filter(Boolean)) for (const it of itemsIn(S.pages[c.page], boxFor(c, ch))) if (it.k === "text") { const f = fontInfo(it.font, E).ours; if (f) want.add(f); }
    say("Loading fonts…"); const list = [...want]; if (list.length) { await E.loadFonts(list, 10000); const bad = E.fontsFailed ? E.fontsFailed(list) : []; if (bad.length) throw new Error(`The font ${bad.join(", ")} couldn't be loaded (check the internet), so texts can't be measured. Try again.`); }
    if (!alive(run)) return;
    const size = { w: ch.w, h: ch.h }, out = {};
    for (const mode of ["editable", "exact"]) {
      say(mode === "editable" ? "Making the editable version…" : "Making the exact look…");
      await new Promise(r => setTimeout(r, 20));
      const F = convertCard(S.pages[fc.page], { bb: boxFor(fc, ch) }, { E, mode, side: "front", size });
      const B = bc ? convertCard(S.pages[bc.page], { bb: boxFor(bc, ch) }, { E, mode, side: "back", size }) : null;
      const built = buildDesign(F, B, E);
      out[mode] = { F, B, built, pics: F.pics.concat(B ? B.pics.map(p => Object.assign({}, p, { side: "b" })) : []) };
      if (!alive(run)) return;
    }
    // pictures: blobs (to upload) and data (to compare); the back's pictures are numbered after the front's
    say(`Comparing with the ${F()}…`);
    const css = E.fontCssReport ? (await E.fontCssReport(E.fontsUsed ? E.fontsUsed(Object.assign({ front: [], back: [] }, out.editable.built.design || out.exact.built.design || {})) : [])).css : "";
    for (const mode of ["editable", "exact"]) {
      const o = out[mode]; if (!o.built.design) continue;
      renumber(o); o.blobs = {}; o.data = {}; o.urls = {};
      for (const p of o.allPics) { o.blobs[p.key] = await blobOf(p.canvas, p.kind); o.data[p.key] = await dataOf(o.blobs[p.key]); o.urls[p.key] = URL.createObjectURL(o.blobs[p.key]); }
      o.score = {};
      for (const sd of ["front", "back"]) { const c = sd === "front" ? fc : bc; if (!c || !o.built.design[sd].length) continue;
        const bb = boxFor(c, ch), orig = S.orig[sd] || (S.orig[sd] = await pdfPicture(S.pages[c.page], bb, 5 * ch.w / ((bb[2] - bb[0]) * MM)));   // 5 pixels per mm of the card
        const ours = await designPicture(E, { w: o.built.design.w, h: o.built.design.h, objs: o.built.design[sd] }, o.data, orig.width / o.built.design.w, css);
        o.score[sd] = compare(orig, ours); if (!alive(run)) return; }
    }
    // I2c: what the parts are (from the editable version; the same PDF items exist in the exact look)
    say("Finding the data on the card…");
    S.parts = []; const ctxR = { E, school: S.ctx.school || E.SAMPLE_SCHOOLS[0], cardType: S.ctx.cardType };
    const ed = out.editable.built.design || out.exact.built.design, edR = out.editable.built.design ? out.editable : out.exact;
    for (const [sd, R] of [["front", edR.F], ["back", edR.B]]) {
      if (!R) continue; const objs = ed[sd], rec = recognise(objs, R, ctxR, sd, ed.w, ed.h), got = new Set(rec.filter(q => q.kind === "text").map(q => q.key));
      const rest = textRecords(objs, R).filter(r => r.str && !got.has(r.key) && !/^[\s:.\-–_…|]*$/.test(r.str) && !labelMeaning(r.str, E, S.ctx.cardType === "staff" ? "staff" : "student"))   // not the labels or the dots.sort((a, b) => a.y - b.y || a.x - b.x)
        .map(r => ({ side: sd, kind: "text", key: r.key, text: r.str, choice: "", def: "", sure: true, why: "", prefix: "", plain: true }));
      S.parts.push(...rec, ...rest);
      // what a QR code says (kept exactly either way)
      for (const q of rec.filter(x => x.kind === "qr")) { try { const reader = await loadJsQR(), c = sd === "front" ? fc : bc, bb = boxFor(c, ch), kx = (bb[2] - bb[0]) / ed.w, ky = (bb[3] - bb[1]) / ed.h;
        q.reads = await readQR(S.pages[c.page], [bb[0] + q.box[0] * kx, bb[1] + q.box[1] * ky, bb[0] + (q.box[0] + q.box[2]) * kx, bb[1] + (q.box[1] + q.box[3]) * ky], reader); } catch (e) { q.reads = null; } }
    }
    S.replace = false;
    S.res = out; S.busy = false; showCompare("front");
  } catch (e) {
    S.busy = false; if (!alive(run)) return;
    S.body.innerHTML += acts(`<button type="button" class="md-btn md-btn--secondary" id="tb2ImpBack">Back</button><button type="button" class="md-btn md-btn--primary" id="tb2ImpAgain">Try again</button>`);
    say(String(e.message || e), true);
    S.body.querySelector("#tb2ImpBack").onclick = () => stepCard(); S.body.querySelector("#tb2ImpAgain").onclick = () => stepCompare();
  }
}
// pictures numbered 1… across both sides, and the objects pointing at them
function renumber(o) {
  const d = o.built.design; o.allPics = []; let k = 0;
  for (const [sd, R] of [["front", o.F], ["back", o.B]]) { if (!R) continue; const map = {};
    for (const p of R.pics) { k++; map[p.n] = k; o.allPics.push({ key: k, canvas: p.canvas, kind: p.kind }); }
    for (const ob of d[sd]) if (ob.type === "image") { const m = PH_RE.exec(ob.src || ""); if (m) ob.src = PH(map[+m[1]]); } }
}
// I2c: the chosen version with the data choices put in (both sides)
function applied(mode) {
  const o = S.res[mode], d = o.built.design; if (!d) return null;
  const ctx = { E: S.ctx.E, school: S.ctx.school || S.ctx.E.SAMPLE_SCHOOLS[0], cardW: d.w };
  const out = JSON.parse(JSON.stringify(d));
  for (const [sd, R] of [["front", o.F], ["back", o.B]]) if (R) out[sd] = applyParts(d[sd], R, S.parts.filter(p => p.side === sd), ctx);
  return out;
}
const MEAN_BRAND = { "brand:name": "School name", "brand:addr": "School address", "brand:tel": "School phone", "brand:session": "Session" };
function partOptions(p) {
  const E = S.ctx.E, sc = S.ctx.school || E.SAMPLE_SCHOOLS[0], ct = S.ctx.cardType === "staff" ? "staff" : "student", seen = new Set();
  const o = (v, label) => `<option value="${esc(v)}"${p.choice === v ? " selected" : ""}>${esc(label)}</option>`;
  let h = o("", `Fixed text (as in the ${F()})`) + (p.join != null ? o("join:" + p.join, "Part of the address above (joined to it)") : "") + `<optgroup label="${ct === "staff" ? "Staff" : "Student"} details">`;
  for (const m of E.MEANINGS[ct]) { const f = E.fieldFor(sc, m) || E.guessField(sc.fields || [], m); if (f) seen.add(f); h += o("bind:" + m, `${E.MEAN[m] || m}${f && f !== E.MEAN[m] ? " → " + f : ""}${f ? "" : " (not in this school)"}`); }
  for (const f of sc.fields || []) if (!seen.has(f) && !/^(name|class|section|photo.*)$/i.test(f)) h += o("bind:f_" + E.normF(f), f);
  h += `</optgroup><optgroup label="School details">` + Object.entries(MEAN_BRAND).map(([v, l]) => o(v, l + (p.offer === v ? " (matches)" : ""))).join("") + "</optgroup>";
  return h;
}
function partsTable() {
  const sc = S.ctx.school || {}, rows = side => S.parts.map((p, i) => [p, i]).filter(([p]) => p.side === side);
  const row = ([p, i]) => {
    const chk = !p.sure && p.choice ? ` <span class="tb2-impchk">Please check</span>` : "";
    if (p.kind === "text") return `<tr><td>“${esc(p.text.slice(0, 60))}”</td><td><select data-part="${i}" aria-label="What “${esc(p.text.slice(0, 40))}” is">${partOptions(p)}</select>${chk}${p.why ? `<small>${esc(p.why)}</small>` : ""}</td></tr>`;
    if (p.kind === "photo") return `<tr><td>A ${({ rect: "rectangular", rounded: "rounded", circle: "round", oval: "oval" })[p.shape] || ""} picture (the sample photo)</td><td><label class="tb2-tog"><input type="checkbox" data-part="${i}" data-val="photo"${p.choice ? " checked" : ""}> Make it the photo frame: each card shows its own student's photo (the sample photo is not kept)</label>${chk}</td></tr>`;
    if (p.kind === "logo") return `<tr><td>A picture at the top</td><td><label class="tb2-tog"><input type="checkbox" data-part="${i}" data-val="logo"${p.choice ? " checked" : ""}> Use the school's logo here${sc.logo ? "" : " (this school has no logo yet)"}</label><small>Unticked: the ${F()}'s own picture</small></td></tr>`;
    if (p.kind === "sign") return `<tr><td>A signature</td><td><label class="tb2-tog"><input type="checkbox" data-part="${i}" data-val="sign"${p.choice ? " checked" : ""}> Use the school's signature here</label><small>Unticked: the ${F()}'s own picture</small></td></tr>`;
    if (p.kind === "qr") return `<tr><td>A QR code</td><td>Kept exactly. ${p.reads ? `It reads: “${esc(p.reads.slice(0, 120))}”` : p.reads === "" ? "It could not be read (check it with a phone)." : "Not read (the QR reader didn't load)."}</td></tr>`;
    return "";
  };
  const block = side => { const r = rows(side); return r.length ? `${S.parts.some(p => p.side === "back") ? `<tr class="tb2-impsec"><th colspan="2">${side === "front" ? "Front" : "Back"}</th></tr>` : ""}${r.map(row).join("")}` : ""; };
  return `<table class="tb2-imptab tb2-impdata"><thead><tr><th>On the card</th><th>Becomes</th></tr></thead><tbody>${block("front")}${block("back")}</tbody></table>`;
}
function previewSvg(mode, side) {
  const E = S.ctx.E, o = S.res[mode], d = applied(mode); if (!d) return "";
  const sc = S.ctx.school || E.SAMPLE_SCHOOLS[0], st = (S.ctx.cardType === "staff" ? E.SAMPLES_STAFF : E.SAMPLES)[0];
  return withAlias(E, o.urls, () => E.cardSVG({ w: d.w, h: d.h, objs: d[side] }, sc, st, 220, "imp" + mode + side));
}
// I2d: what happened to the SVG, said plainly
function svgNotes(n) {
  const li = t => `<li>${t}</li>`, u = [...new Set(n.unsupported)];
  return (n.removed ? li(`Removed for safety: ${n.removed} script${n.removed > 1 ? "s" : ""}, link${n.removed > 1 ? "s" : ""} or action${n.removed > 1 ? "s" : ""} inside the file (a card never needs them).`) : "") +
    (n.external ? li(`Left out: ${n.external} picture${n.external > 1 ? "s" : ""} or font${n.external > 1 ? "s" : ""} the file only links to on the internet (not inside the file).`) : "") +
    (n.effects ? li(`${n.effects} effect${n.effects > 1 ? "s" : ""} (blur, glow and similar) kept as a picture: it looks the same but can't be changed.`) : "") +
    (n.shadows ? li(`Drop shadows became the design's own shadows (they can be changed).`) : "") +
    (u.length ? li(`Kept as a picture: ${u.map(esc).join(", ")}.`) : "") +
    (n.cssSkipped ? li(`${n.cssSkipped} style rule${n.cssSkipped > 1 ? "s" : ""} of the file could not be read: compare the colours with the ${"SVG"}.`) : "") +
    (n.dpi72 ? li("Its sizes were read at 72 per inch (as Illustrator and PDF converters write them): the card came out card-sized that way.") : "") +
    (n.hiddenText ? li(`Left out: ${n.hiddenText} text${n.hiddenText > 1 ? "s" : ""} with no colour (invisible).`) : "");
}
function showCompare(side) {
  const r = S.res, E = S.ctx.E, two = !!(r.editable.built.design ? r.editable.built.design.back.length : r.exact.built.design && r.exact.built.design.back.length);
  const col = (mode, label, sub) => { const o = r[mode], d = o.built.design;
    if (!d) return `<div class="tb2-impcol"><h3>${label}</h3><p class="tb2-hint tb2-err">${esc(o.built.error)}</p></div>`;
    const sc = o.score[side];
    return `<div class="tb2-impcol"><h3>${label}</h3><div class="tb2-impview" data-heat="${mode}">${previewSvg(mode, side)}</div>
      <p class="tb2-impscore">${sc ? `Looks like the ${F()}: <b>${sc.pct}%</b> <button type="button" class="tb2-linkbtn" data-diff="${mode}" aria-pressed="false">Show differences</button>` : ""}</p>
      <p class="tb2-hint">${sub}</p>
      <button type="button" class="md-btn ${S.pick === mode ? "md-btn--primary" : "md-btn--secondary"} tb2-imppick" data-pick="${mode}" aria-pressed="${S.pick === mode}">${S.pick === mode ? "✓ Chosen" : "Use this"}</button></div>`; };
  const E1 = r.editable.built.design, X1 = r.exact.built.design, n = d => d ? d.front.length + d.back.length : 0;
  const notes = r.editable.F.notes, fontRows = Object.values(notes.fonts), left = S.pages[S.cards[S.front].page].notes, rp = S.ctx.replaceable;
  const picsN = m => r[m].allPics ? r[m].allPics.length : 0;
  S.body.innerHTML = `<div class="tb2-steps"><span>1 · File</span><span>2 · Card</span><span class="on">3 · Compare</span></div>
    <div class="tb2-row"><h2 class="tb2-h2 tb2-grow" id="tb2ImpTitle">Compare and choose</h2>${two ? `<div class="tb2-seg" role="group" aria-label="Side"><button type="button" data-impside="front" aria-pressed="${side === "front"}">Front</button><button type="button" data-impside="back" aria-pressed="${side === "back"}">Back</button></div>` : ""}</div>
    <div class="tb2-impcols">
      <div class="tb2-impcol"><h3>The ${F()}</h3><div class="tb2-impview tb2-imporig" id="tb2ImpOrig"></div><p class="tb2-hint">${esc(S.file.name)}</p></div>
      ${col("editable", "Editable", `Shapes, pictures and texts you can change. ${n(E1)} parts${E1 ? `, ${Math.round(r.editable.built.chars / 1000)} KB` : ""}.`)}
      ${col("exact", "Exact look", `Shapes kept as pictures (can't be changed); pictures and texts on top stay separate. ${n(X1)} parts${X1 ? `, ${Math.round(r.exact.built.chars / 1000)} KB` : ""}.`)}
    </div>
    <p class="tb2-hint">The % compares with the ${F()} before the data is linked; the pictures show the linked data with a made-up ${S.ctx.cardType === "staff" ? "staff member" : "student"}.</p>
    <details class="tb2-impmore" open><summary>Data on the card</summary>
      <p class="tb2-hint">Student details become data fields, so every card shows its own student's details. Values come in as typed; only the name is in CAPITALS (Case can be changed later). School details are kept as designed unless you link them.</p>
      ${partsTable()}</details>
    <details class="tb2-impmore"><summary>What changes</summary>
      <table class="tb2-imptab"><thead><tr><th>Font in the ${F()}</th><th>In the design</th></tr></thead><tbody>${fontRows.length ? fontRows.map(f => `<tr><td>${esc(f.pdf)}</td><td>${f.how === "text" ? `${esc(f.ours)} (text you can change)` : f.how === "near" ? (S.kind === "svg" ? "Nearest of ours (not on this computer)" : "Nearest of ours (the PDF had no letter shapes)") : S.kind === "svg" ? "Kept as drawn (a picture of the text)" : "Kept as drawn (letter shapes)"}</td></tr>`).join("") : `<tr><td colspan="2">No texts</td></tr>`}</tbody></table>
      <ul class="tb2-implist">
        ${notes.asDrawn.length ? `<li>Kept as drawn (not editable text): ${notes.asDrawn.slice(0, 6).map(x => `“${esc(x.text)}”`).join(", ")}${notes.asDrawn.length > 6 ? ` and ${notes.asDrawn.length - 6} more` : ""}. Reason: ${esc(notes.asDrawn[0].why)}. Linked to a data field, such a text becomes live text in our nearest font.</li>` : ""}
        ${Object.values(notes.fonts).some(f => /kruti|devlys|chanakya|walkman|shusha/i.test(f.pdf)) ? `<li>Texts in old Hindi fonts (Kruti Dev and similar) stay as drawn: their letters are English codes inside, so they can't become data fields.</li>` : ""}
        ${notes.approx.slice(0, 5).map(t => `<li>${esc(t)}</li>`).join("")}
        ${left.hiddenText && !left.svg ? `<li>Left out: ${left.hiddenText} hidden text${left.hiddenText > 1 ? "s" : ""} (the invisible copy some PDFs carry for searching).</li>` : ""}
        ${left.svg ? svgNotes(left) : ""}
        <li>Pictures: Editable ${picsN("editable")}, Exact look ${picsN("exact")}. Nothing is uploaded now: the pictures of the version you choose are uploaded when you save the design.</li>
      </ul></details>
    ${rp ? `<fieldset class="tb2-impsize"><legend>Open as</legend><label class="tb2-radio"><input type="radio" name="tb2ImpAs" value="new"${S.replace ? "" : " checked"}> A new design (it gets its own name when saved)</label><label class="tb2-radio"><input type="radio" name="tb2ImpAs" value="replace"${S.replace ? " checked" : ""}> The next version of “${esc(rp.name)}” (when you save; earlier versions stay)</label></fieldset>` : ""}
    <p class="tb2-hint" id="tb2ImpSay" role="status" aria-live="polite" hidden></p>
    ${acts(`<button type="button" class="md-btn md-btn--secondary" id="tb2ImpBack">Back</button><button type="button" class="md-btn md-btn--secondary" data-close>Cancel</button><button type="button" class="md-btn md-btn--primary" id="tb2ImpGo"${S.pick ? "" : " disabled"}>${S.pick ? "Open " + (S.pick === "exact" ? "Exact look" : "Editable") : "Choose a version first"}</button>`)}`;
  const orig = S.orig && S.orig[side]; if (orig) { const im = document.createElement("img"); im.alt = "The card in the " + F(); im.src = orig.toDataURL("image/png"); im.width = 220; S.body.querySelector("#tb2ImpOrig").appendChild(im); }
  S.body.querySelectorAll("[data-impside]").forEach(b => { b.onclick = () => showCompare(b.dataset.impside); });
  S.body.querySelectorAll("[data-pick]").forEach(b => { b.onclick = () => { S.pick = b.dataset.pick; showCompare(side); }; });
  const redraw = () => { for (const mode of ["editable", "exact"]) { const v = S.body.querySelector(`[data-heat="${mode}"]`); if (!v) continue; const heat = v.querySelector(".tb2-impheat"); v.innerHTML = previewSvg(mode, side); if (heat) v.appendChild(heat); } };
  S.body.querySelectorAll("[data-part]").forEach(el => { el.onchange = () => { const p = S.parts[+el.dataset.part]; p.choice = el.type === "checkbox" ? (el.checked ? el.dataset.val : "") : el.value; p.sure = true;
    const chk = el.parentNode.querySelector(".tb2-impchk"); if (chk) chk.remove(); redraw(); }; });
  S.body.querySelectorAll("input[name=tb2ImpAs]").forEach(el => { el.onchange = () => { S.replace = el.value === "replace"; }; });
  S.body.querySelectorAll("[data-diff]").forEach(b => { b.onclick = () => { const view = S.body.querySelector(`[data-heat="${b.dataset.diff}"]`), on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", on); b.textContent = on ? "Hide differences" : "Show differences";
    const old = view.querySelector(".tb2-impheat"); if (old) old.remove();
    if (on) { const sc = r[b.dataset.diff].score[side]; const im = document.createElement("img"); im.className = "tb2-impheat"; im.alt = "Differences in red"; im.src = sc.heat.toDataURL("image/png"); view.appendChild(im); } }; });
  S.body.querySelector("#tb2ImpBack").onclick = () => stepCard();
  S.body.querySelector("#tb2ImpGo").onclick = () => { if (S.pick) doImport(); };
}
// 4 · hand the chosen version (data choices in) to the editor; its pictures stay in this browser until the design is saved (I2c)
function doImport() {
  const o = S.res[S.pick], d = applied(S.pick);
  const err = S.ctx.E.validate(d); if (err) return say("The design could not be made: " + err, true);
  const used = new Set(); for (const sd of ["front", "back"]) for (const ob of d[sd]) if (ob.type === "image" && PH_RE.test(ob.src || "")) used.add(ob.src);
  const pics = o.allPics.filter(p => used.has(PH(p.key))).map(p => ({ src: PH(p.key), blob: o.blobs[p.key], kind: p.kind }));
  Object.values(S.res).forEach(x => Object.values(x.urls || {}).forEach(u => URL.revokeObjectURL(u)));
  if (S.opened) { S.opened.add(S.front); if (S.back >= 0) S.opened.add(S.back); }
  const left = (S.cards || []).filter((c, i) => !(S.opened && S.opened.has(i))).length;   // designs of this PDF not opened yet
  S.busy = false; S.dlg.hidden = true; S.ctx.done(d, S.file.name.replace(/\.pdf$/i, ""), S.pick, pics, !!(S.replace && S.ctx.replaceable), left);
}
window.TB2I = { readSvg, svgPictures, svgNotesForTest: svgNotes, svgPathSegs, svgTransform, svgColor, svgCss, svgFont, svgPicture, groupCards, sameDesign, cardSig, doImportForTest: doImport, readQR, applied, partOptions, get S() { return S; }, labelMeaning, similar, textRecords, recognise, applyParts, phoneDigits, open, get busy() { return S.busy; }, pdfPicture, designPicture, compare, blobOf, sizeChoices, boxFor, mergeRuns, joinPaths, finishSide, buildDesign, splitWide, convertCard, tidyTexts, gradPaint, localD, textPlan, PH, PH_RE, imageSource, drawItems, rasterOf, textCurves, tightBB, flatten, inside, clipCovers, cardLike, findCards, itemsIn, pickSides, pdfjs, setPdfjs, openPdf, readPage, gradFrom, colorAt, fewerStops, fontInfo, nearWeight, glyphSegs, segsFromOps, pathBB, _g: { mul, ap, inv, det, scl, bbI, bbArea }, MM, CARD, MAX_PAGES, MAX_OBJS };
})();
