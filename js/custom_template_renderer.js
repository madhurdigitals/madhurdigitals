/* =============================================
   custom_template_renderer.js
   - Generic engine: takes a layout JSON (background + field positions)
     and renders it for any student, on any school.
   - Field data binding is fully dynamic — works with whatever columns
     a school actually has, same normalization pattern as templates 2-4.
   - Supports 9-point alignment (H + V) and an "image" field type for
     uploaded logos/signatures, in addition to text/photo/static/qr/signature.
   ============================================= */

function ctrNormalizeKey(str) {
  return String(str).toLowerCase().replace(/[^a-z0-9]/g, "_").replace(/_+/g, "_");
}

function ctrGetField(student, dataFieldKey) {
  if (!dataFieldKey) return "";
  const wanted = ctrNormalizeKey(dataFieldKey);
  const studentKeys = Object.keys(student);
  const match = studentKeys.find(k => ctrNormalizeKey(k) === wanted);
  return match ? (student[match] || "") : "";
}

/* S1: long text. A text field may have
     fit:      true  -> the font shrinks just enough for this person's text (never below minScale, default 75%)
     lines:    1..3  -> the text may wrap onto that many lines instead of being cut with "..."
   Both are off for existing designs, so their cards come out exactly as before.
   ctrFitText() measures with a canvas; Template Builder and the Print page use the same numbers. */
let ctrCanvasCtx;        // undefined = not tried yet, false = no canvas here
function ctrTextWidthMm(text, fsMm, weight, font) {
  if (ctrCanvasCtx === undefined) {
    try { const c = document.createElement("canvas"); ctrCanvasCtx = c.getContext && c.getContext("2d"); } catch (e) { ctrCanvasCtx = null; }
    if (!ctrCanvasCtx || typeof ctrCanvasCtx.measureText !== "function") { ctrCanvasCtx = false; }
  }
  if (!ctrCanvasCtx) return null;
  ctrCanvasCtx.font = `${weight} ${fsMm * 10}px ${font}`;
  const w = ctrCanvasCtx.measureText(String(text)).width;
  return typeof w === "number" && isFinite(w) ? w / 10 : null;
}
function ctrFieldLines(field) { const n = Math.round(Number(field && field.lines) || 1); return Math.min(3, Math.max(1, n)); }
function ctrMinScale(field) { const m = Number(field && field.minScale); return m >= 0.4 && m <= 1 ? m : 0.75; }
// -> { fs, lines, ok }: the font size (mm) to use; ok=false when even that does not fit, null when it can't be measured
function ctrFitText(field, value, labelText) {
  const base = Number(field.fontSize) || 3, lines = ctrFieldLines(field);
  const font = field.font || "Arial", weight = field.bold ? 700 : 400;
  const availW = (Number(field.width) || 0) * 0.97 - 0.3, height = Number(field.height) || 0;
  const words = String(value === undefined || value === null ? "" : value).trim().split(/\s+/).filter(Boolean);
  const fits = fs => {
    const lw = labelText ? ctrTextWidthMm(labelText, fs, 600, font) : 0;
    if (lw === null) return null;
    const labelW = labelText ? lw + 1 : 0;
    if (lines === 1) {
      const w = ctrTextWidthMm(words.join(" "), fs, weight, font);
      return w === null ? null : labelW + w <= availW;
    }
    const room = Math.max(1, Math.floor(height / (fs * 1.15) + 0.01));
    const maxLines = Math.min(lines, room), space = ctrTextWidthMm(" ", fs, weight, font);
    let used = 1, x = labelW;
    for (const word of words) {
      const w = ctrTextWidthMm(word, fs, weight, font);
      if (x > 0 && x + space + w <= availW) { x += space + w; continue; }
      if (x === 0 && w <= availW) { x = w; continue; }
      if (x > 0) used++;
      if (w > availW) { used += Math.ceil(w / availW) - 1; x = w % availW; } else x = w;
    }
    return used <= maxLines;
  };
  const first = fits(base);
  if (first === null) return { fs: base, lines, ok: null };
  if (first || !field.fit) return { fs: base, lines, ok: first };
  const min = ctrMinScale(field);
  for (let s = 0.975; s >= min - 0.0001; s -= 0.025) {
    const fs = Math.round(base * s * 100) / 100;
    if (fits(fs)) return { fs, lines, ok: true };
  }
  return { fs: Math.round(base * min * 100) / 100, lines, ok: false };
}

/**
 * Renders one side (front or back) of a custom template as an HTML string.
 *
 * @param {Object} sideLayout - { width_mm, height_mm, fields: [...] }
 * @param {Object} student    - student data row (or {} for a static/back side)
 * @param {Object} schoolInfo - school data row
 * @param {String} backgroundUrl - resolved Cloudinary URL for the background image
 */
function renderCustomTemplateSide(sideLayout, student, schoolInfo, backgroundUrl) {
  if (!sideLayout) return "";

  const vAlignMap = { top: "flex-start", middle: "center", bottom: "flex-end" };
  const hAlignMap = { left: "flex-start", center: "center", right: "flex-end" };

  const fieldsHtml = (sideLayout.fields || []).map(field => {

    const commonStyle = `
      position:absolute;
      left:${field.x}mm; top:${field.y}mm;
      width:${field.width}mm; height:${field.height}mm;
      transform:rotate(${field.rotation || 0}deg);
      display:flex;
      align-items:${vAlignMap[field.valign] || "center"};
      justify-content:${hAlignMap[field.align] || "center"};
    `;

    if (field.type === "photo") {
      const photoUrl = student["Photo_Link"] ? getPhotoUrl(student["Photo_Link"], `w_300,h_300,c_fill`) : "";
      const shapeStyle = field.shape === "circle" ? "border-radius:50%;" : field.shape === "rounded" ? "border-radius:2mm;" : "";
      return `
        <div style="${commonStyle} overflow:hidden; ${shapeStyle} background:#f1f5f9;">
          ${photoUrl ? `<img src="${photoUrl}" style="width:100%;height:100%;object-fit:cover;">` : `<span style="font-size:2mm;color:#94a3b8;">Photo</span>`}
        </div>
      `;
    }

    if (field.type === "image") {
      const imgUrl = field.imageLink ? getPhotoUrl(field.imageLink.split("|")[0], "w_400") : "";
      const shapeStyle = field.shape === "circle" ? "border-radius:50%;" : field.shape === "rounded" ? "border-radius:2mm;" : "";
      return `
        <div style="${commonStyle} overflow:hidden; ${shapeStyle}">
          ${imgUrl ? `<img src="${imgUrl}" style="width:100%;height:100%;object-fit:contain;">` : ""}
        </div>
      `;
    }

    if (field.type === "signature") {
      // Placeholder for now — use an "image" field instead if you want a real uploaded signature
      return `
        <div style="${commonStyle} font-size:${field.fontSize || 3}mm; font-style:italic; color:#94a3b8;">
          Signature
        </div>
      `;
    }

    if (field.type === "qr") {
      // Dummy QR placeholder
      return `
        <div style="${commonStyle} background:#fff; border:0.2mm solid #ccc;">
          <span style="font-size:1.8mm; color:#94a3b8;">QR</span>
        </div>
      `;
    }

    if (field.type === "static") {
      const textStyle = `font-family:${field.font || "Arial"}; font-size:${field.fontSize || 3}mm; font-weight:${field.bold ? 700 : 400}; color:${field.color || "#000"}; text-align:${field.align || "center"};`;
      return `<div style="${commonStyle} ${textStyle}">${field.text || ""}</div>`;
    }

    // Default: "text" — bound to a real data field (student or school)
    let value = "";
    if (field.source === "school") {
      value = schoolInfo[field.dataField] || "";
    } else {
      value = ctrGetField(student, field.dataField);
    }

    // Special case: merged Class-Section
    if (field.dataField === "class_section") {
      const cls = student.Class || "";
      const sec = student.Section || "";
      value = sec ? `${cls} - ${sec}` : cls;
    }

    const prefix = field.label ? `<span style="font-weight:600;margin-right:1mm;">${field.label}</span>` : "";

    if (field.fit || ctrFieldLines(field) > 1) {   // S1: shrink to fit / wrap
      const fit = ctrFitText(field, value, field.label || "");
      const fitStyle = `font-family:${field.font || "Arial"}; font-size:${fit.fs}mm; font-weight:${field.bold ? 700 : 400}; color:${field.color || "#000"}; text-align:${field.align || "center"};`;
      if (fit.lines === 1) return `<div style="${commonStyle} ${fitStyle} overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${prefix}${value}</div>`;
      return `<div style="${commonStyle} ${fitStyle} overflow:hidden;"><div style="width:100%; white-space:normal; overflow-wrap:break-word; word-wrap:break-word; line-height:1.15; max-height:${fit.lines * 1.15}em; overflow:hidden;">${prefix}${value}</div></div>`;
    }

    const textStyle = `font-family:${field.font || "Arial"}; font-size:${field.fontSize || 3}mm; font-weight:${field.bold ? 700 : 400}; color:${field.color || "#000"}; text-align:${field.align || "center"};`;
    return `<div style="${commonStyle} ${textStyle} overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${prefix}${value}</div>`;

  }).join("");

  return `
    <div style="position:relative; width:${sideLayout.width_mm}mm; height:${sideLayout.height_mm}mm; overflow:hidden;">
      ${backgroundUrl ? `<img src="${backgroundUrl}" style="position:absolute; top:0; left:0; width:100%; height:100%; object-fit:cover;">` : ""}
      ${fieldsHtml}
    </div>
  `;
}