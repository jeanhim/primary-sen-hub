/**
 * pdfExporter.js — Pure Client-Side Zero-PII PDF 1.4 Generator
 * Renders target A4 printable sheets strictly inside browser memory (no uploads),
 * supports smart non-splitting pagination, preserves UDL colors/SVG avatars,
 * and falls back gracefully if SVG foreignObject canvas capture is restricted.
 */

import { announce, escapeHtml, getIconSvg, triggerScopedPrint } from './utils.js';

const PAGE_W = 595.28; // A4 portrait width (pt)
const PAGE_H = 841.89; // A4 portrait height (pt)
const MARGIN = 28.35;  // 10mm margin (pt)
const MAX_W = PAGE_W - MARGIN * 2;
const MAX_H = PAGE_H - MARGIN * 2;

const CONTENT_W = 794; // 96dpi A4 content width (~210mm)
const FOOTER_H = 36;
const PAGE_CONTENT_H = 1080; // Fixed A4 content area height per page (total 1116px w/ footer)
const MAX_PACK_H = 1020;     // 60px safety buffer against font-metric variance
const RENDER_SCALE = 2;      // 2x HiDPI crisp CJK text & borders
const TOAST_TTL_MS = 180_000;

let cachedCssPromise = null;
let activeBlobUrl = null;
let toastTimerId = null;

const MODE_CONFIG = {
  'profile-a4': {
    selector: '#profile-preview-sheet',
    singlePage: true,
    paperBorder: null,
    getFilename: () => {
      const nick = getInputValue('#pf-nickname');
      return `一頁檔案_${sanitizeFilename(nick || 'A4')}.pdf`;
    }
  },
  'calm-a4': {
    selector: '#calm-preview-sheet',
    singlePage: true,
    paperBorder: null,
    getFilename: () => {
      const nick = getInputValue('#cp-nickname');
      return `冷靜計劃卡_A4牆貼_${sanitizeFilename(nick || '範本')}.pdf`;
    }
  },
  'calm-desk': {
    selector: '#calm-preview-sheet',
    singlePage: true,
    paperBorder: null,
    getFilename: () => {
      const nick = getInputValue('#cp-nickname');
      return `冷靜計劃卡_書桌小卡_${sanitizeFilename(nick || '範本')}.pdf`;
    }
  },
  'checklist-a4': {
    selector: '#checklist-print-area',
    singlePage: false,
    paperBorder: null,
    getFilename: () => '擬卷無障礙核對清單.pdf'
  },
  'category-summary': {
    selector: '#app-main > .container',
    singlePage: false,
    paperBorder: null,
    getFilename: () => {
      const title = document.querySelector('#app-main h1')?.textContent?.trim() || '類別';
      return `SEN支援摘要_${sanitizeFilename(title)}.pdf`;
    }
  },
  'lesson-prep-a4': {
    selector: '#lesson-prep-sheet',
    singlePage: false,
    paperBorder: '#15803D',
    getFilename: () => '學科分層備課調適單.pdf'
  },
  'dictation-a4': {
    selector: '#dictation-preview-sheet',
    singlePage: false,
    paperBorder: '#15803D',
    getFilename: () => '家校默書調適配合單.pdf'
  },
  'crisis-4up': {
    selector: '#crisis-print-sheet',
    singlePage: true,
    paperBorder: null,
    getFilename: () => '教師30秒應急小卡_一頁4張.pdf'
  },
  'abc-a4': {
    selector: '#abc-preview-sheet',
    singlePage: false,
    paperBorder: '#15803D',
    getFilename: () => 'ABC行為觀察速記表.pdf'
  },
  'comm-prep-a4': {
    selector: '#comm-prep-sheet',
    singlePage: false,
    paperBorder: 'var(--sheet-accent, #15803D)',
    getFilename: () => {
      const heading = document.querySelector('#comm-prep-sheet h3')?.textContent || '';
      const isParent = heading.includes('家長') || document.getElementById('app-main')?.dataset?.zone === 'parent';
      return `${isParent ? '家長面談3分鐘備忘卡' : '教師面談3分鐘準備單'}.pdf`;
    }
  },
  'activity-plan-a4': {
    selector: '#activity-plan-sheet',
    singlePage: false,
    paperBorder: '#15803D',
    getFilename: () => '活動共融預案與安全檢核單.pdf'
  },
  'vark-lesson-a4': {
    selector: '#vark-lesson-sheet',
    singlePage: false,
    paperBorder: '#15803D',
    getFilename: () => 'VARK多感官備課單.pdf'
  },
  'zpd-scaffold-a4': {
    selector: '#zpd-lesson-sheet',
    singlePage: false,
    paperBorder: '#15803D',
    getFilename: () => 'ZPD鷹架與撤架設計單.pdf'
  },
  'mi-choice-a4': {
    selector: '#mi-choice-sheet',
    singlePage: true,
    paperBorder: '#15803D',
    getFilename: () => '多元智能學習任務自選表.pdf'
  },
  'coop-roles-4up': {
    selector: '#coop-roles-sheet',
    singlePage: true,
    paperBorder: null,
    getFilename: () => '合作學習角色桌卡_一頁4張.pdf'
  },
  'coop-plan-a4': {
    selector: '#coop-plan-sheet',
    singlePage: false,
    paperBorder: '#15803D',
    getFilename: () => '合作學習分組教案單.pdf'
  },
  'ef-cards-4up': {
    selector: '#ef-cards-sheet',
    singlePage: true,
    paperBorder: null,
    getFilename: () => '執行功能書桌檢核卡_一頁4張.pdf'
  },
  'ef-plan-a4': {
    selector: '#ef-plan-sheet',
    singlePage: false,
    paperBorder: '#15803D',
    getFilename: () => '執行功能課堂支援計劃單.pdf'
  },
  'mindset-poster-a4': {
    selector: '#mindset-poster-sheet',
    singlePage: true,
    paperBorder: '#15803D',
    getFilename: () => '成長思維還沒課室海報.pdf'
  },
  'mindset-cards-4up': {
    selector: '#mindset-cards-sheet',
    singlePage: true,
    paperBorder: null,
    getFilename: () => '成長思維讚賞金句小卡_一頁4張.pdf'
  }
};

function getInputValue(selector) {
  const el = document.querySelector(selector);
  return el && typeof el.value === 'string' ? el.value.trim() : '';
}

function sanitizeFilename(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[\\/:*?"<>|\s]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return cleaned || 'SEN_Export';
}

function stripXmlInvalidChars(str) {
  return String(str).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

function uint8ToBase64(bytes) {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function dataUrlToUint8(dataUrl) {
  const comma = dataUrl.indexOf(',');
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function pdfEscapeAscii(text) {
  const safe = String(text || 'Primary SEN Support Hub')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/([()\\])/g, '\\$1');
  return safe || 'Primary SEN Support Hub';
}

/**
 * Pure JS PDF 1.4 binary writer using exact UTF-8 byte offsets for xref table.
 */
function buildPdfFromPages(pages, metaTitle = 'Primary SEN Support Hub') {
  const encoder = new TextEncoder();
  const chunks = [];
  let byteOffset = 0;

  const pushBytes = (bytes) => {
    chunks.push(bytes);
    byteOffset += bytes.length;
  };
  const pushStr = (str) => pushBytes(encoder.encode(str));

  // Header + binary marker comment
  pushStr('%PDF-1.4\n');
  pushBytes(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));

  const offsets = [0]; // index 0 is unused free object
  const beginObj = (id) => {
    offsets[id] = byteOffset;
    pushStr(`${id} 0 obj\n`);
  };
  const endObj = () => {
    pushStr('\nendobj\n');
  };

  const pageIds = [];
  // Object IDs: 1 = Catalog, 2 = Pages, 3 = Info, then 3 objects per page (img, content, page)
  let nextId = 4;
  const pageRecords = pages.map((pg) => {
    const imgId = nextId++;
    const contentId = nextId++;
    const pageId = nextId++;
    pageIds.push(pageId);
    return { ...pg, imgId, contentId, pageId };
  });

  // 1: Catalog
  beginObj(1);
  pushStr('<< /Type /Catalog /Pages 2 0 R >>');
  endObj();

  // 2: Pages
  beginObj(2);
  pushStr(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`);
  endObj();

  // 3: Info
  beginObj(3);
  pushStr(
    `<< /Title (${pdfEscapeAscii(metaTitle)}) /Creator (Primary SEN Support Hub) /Producer (Zero-PII Client-Side PDF Engine) >>`
  );
  endObj();

  // Per-page Image XObject, Content stream, and Page dictionary
  for (const rec of pageRecords) {
    const scale = Math.min(MAX_W / rec.width, MAX_H / rec.height);
    const drawW = rec.width * scale;
    const drawH = rec.height * scale;
    const drawX = MARGIN + (MAX_W - drawW) / 2;
    const drawY = PAGE_H - MARGIN - drawH; // PDF origin is bottom-left; top-align content

    beginObj(rec.imgId);
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${Math.round(rec.width)} /Height ${Math.round(rec.height)} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${rec.jpegBytes.length} >>\nstream\n`
    );
    pushBytes(rec.jpegBytes);
    pushStr('\nendstream');
    endObj();

    const contentStream = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm\n/Im1 Do\nQ\n`;
    const contentBytes = encoder.encode(contentStream);
    beginObj(rec.contentId);
    pushStr(`<< /Length ${contentBytes.length} >>\nstream\n`);
    pushBytes(contentBytes);
    pushStr('endstream');
    endObj();

    beginObj(rec.pageId);
    pushStr(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Resources << /XObject << /Im1 ${rec.imgId} 0 R >> >> /Contents ${rec.contentId} 0 R >>`
    );
    endObj();
  }

  // Exact 20-byte xref table
  const xrefStart = byteOffset;
  const totalObjs = nextId;
  pushStr(`xref\n0 ${totalObjs}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < totalObjs; i++) {
    const offStr = String(offsets[i]).padStart(10, '0');
    pushStr(`${offStr} 00000 n \n`);
  }

  pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  const merged = new Uint8Array(byteOffset);
  let cursor = 0;
  for (const ch of chunks) {
    merged.set(ch, cursor);
    cursor += ch.length;
  }
  return new Blob([merged], { type: 'application/pdf' });
}

function getPaperNormalizationCss() {
  return `
    html, body, .pdf-export-body {
      margin: 0 !important;
      padding: 0 !important;
      background: #FFFFFF !important;
      color: #0F172A !important;
      font-size: 16px !important;
      line-height: 1.55 !important;
      font-family: 'Noto Sans CJK TC', 'PingFang HK', 'Microsoft JhengHei', 'Hiragino Sans GB', 'WenQuanYi Micro Hei', sans-serif !important;
      -webkit-font-smoothing: antialiased;
    }
    .pdf-export-body *, .pdf-export-body *::before, .pdf-export-body *::after {
      box-shadow: none !important;
      text-shadow: none !important;
      animation: none !important;
      transition: none !important;
      font-family: inherit;
    }
    .pdf-export-body #app-main {
      padding: 0 !important;
      margin: 0 !important;
      background: #FFFFFF !important;
      display: block !important;
    }
    .pdf-canvas-viewport {
      width: ${CONTENT_W}px;
      background: #FFFFFF;
      box-sizing: border-box;
      display: flow-root;
    }
    .pdf-sheet-root {
      width: ${CONTENT_W}px;
      padding: 14px;
      background: #FFFFFF;
      box-sizing: border-box;
      display: flow-root;
    }
    .pdf-sheet-root .container {
      max-width: 100% !important;
      width: 100% !important;
      padding: 0 !important;
      margin: 0 !important;
    }
    .pdf-sheet-root .print-only-block {
      display: block !important;
    }
    .pdf-sheet-root .no-print,
    .pdf-sheet-root button,
    .pdf-sheet-root .btn,
    .pdf-sheet-root .subtabs,
    .pdf-sheet-root .mobile-preview-bar,
    .pdf-sheet-root .mobile-back-to-form,
    .pdf-sheet-root .copy-toast {
      display: none !important;
    }
    .pdf-sheet-root a {
      color: inherit !important;
      text-decoration: none !important;
    }
    .pdf-sheet-root .profile-sheet-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
      gap: 12px !important;
    }
    .pdf-sheet-root .calm-quad-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
      gap: 14px !important;
    }
    .pdf-sheet-root .calm-card-sheet.is-desk {
      padding: 14px 18px !important;
      border: 1.5px solid #0284C7 !important;
    }
    .pdf-sheet-root .calm-card-sheet:not(.is-desk) {
      padding: 24px !important;
    }
    .pdf-sheet-root #calm-preview-sheet {
      display: flex !important;
      flex-direction: column !important;
      gap: 14px !important;
    }
    .pdf-sheet-root #crisis-print-sheet,
    .pdf-sheet-root #coop-roles-sheet,
    .pdf-sheet-root #ef-cards-sheet,
    .pdf-sheet-root #mindset-cards-sheet {
      display: grid !important;
      grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
      gap: 16px !important;
      width: 100% !important;
    }
    .pdf-sheet-root .zpd-sheet-meta-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
      gap: 10px !important;
    }
    .pdf-sheet-root .mi-choice-grid.grid-2x2 {
      grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
      gap: 14px !important;
    }
    .pdf-sheet-root .mi-choice-grid.grid-3x2 {
      grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
      gap: 12px !important;
    }
    .pdf-sheet-root .gm-yet-poster-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
      gap: 14px !important;
    }
    .pdf-sheet-root .coop-role-card {
      padding: 14px !important;
    }
    .pdf-sheet-root .grid-2 {
      grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
      gap: 12px !important;
    }
    .pdf-sheet-root .grid-3 {
      grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
      gap: 12px !important;
    }
    .pdf-sheet-root .checklist-item {
      display: flex !important;
      align-items: flex-start !important;
      gap: 10px !important;
      padding: 8px 12px !important;
      margin-bottom: 6px !important;
      border-color: #94A3B8 !important;
    }
    .pdf-check-box {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 16px;
      height: 16px;
      min-width: 16px;
      margin-top: 2px;
      border: 1.8px solid #475569;
      border-radius: 3px;
      background: #FFFFFF;
      color: #FFFFFF;
      font-size: 12px;
      font-weight: 800;
      line-height: 1;
      flex-shrink: 0;
    }
    .pdf-check-box.is-checked {
      background: var(--primary, #0277BD);
      border-color: var(--primary, #0277BD);
      color: #FFFFFF;
    }
    .pdf-section-divider {
      font-size: 1.15rem !important;
      font-weight: 700 !important;
      color: var(--primary, #0277BD) !important;
      border-bottom: 2px solid var(--primary, #0277BD) !important;
      padding-bottom: 6px !important;
      margin: 18px 0 12px !important;
    }
    .pdf-sheet-root .detail-tab-panel {
      display: block !important;
    }
    .pdf-sheet-root .detail-print-section {
      display: block !important;
      margin-bottom: 14px !important;
    }
    .pdf-sheet-root .preview-sticky {
      position: static !important;
    }
    .pdf-sheet-root .builder-layout {
      display: block !important;
    }
    .pdf-sheet-root .pdf-mode-framed {
      border: 2px solid var(--pdf-frame-border, var(--primary, #0277BD)) !important;
      border-radius: 12px !important;
      padding: 18px !important;
      background: #FFFFFF !important;
    }
  `;
}

async function getBundledCss() {
  if (!cachedCssPromise) {
    cachedCssPromise = (async () => {
      const [tokensRes, stylesRes] = await Promise.all([
        fetch('./css/tokens.css', { cache: 'no-cache' }),
        fetch('./css/styles.css', { cache: 'no-cache' })
      ]);
      const tokens = tokensRes.ok ? await tokensRes.text() : '';
      const styles = stylesRes.ok ? await stylesRes.text() : '';
      return `${tokens}\n${styles}\n${getPaperNormalizationCss()}`;
    })().catch((err) => {
      cachedCssPromise = null;
      throw err;
    });
  }
  return cachedCssPromise;
}

function getZoneContext() {
  const main = document.getElementById('app-main');
  const zone = main?.dataset?.zone || 'default';
  const role = document.documentElement.dataset.role || 'all';
  return { zone, role };
}

function prepareExportClone(mode, sourceEl, cfg) {
  const clone = sourceEl.cloneNode(true);

  // Sync live checkbox states BEFORE replacing them with crisp static glyphs
  const origChecks = sourceEl.querySelectorAll('input[type="checkbox"]');
  const cloneChecks = clone.querySelectorAll('input[type="checkbox"]');
  origChecks.forEach((orig, idx) => {
    const target = cloneChecks[idx];
    if (!target) return;
    const isChecked = !!orig.checked;
    const box = document.createElement('span');
    box.className = `pdf-check-box${isChecked ? ' is-checked' : ''}`;
    box.textContent = isChecked ? '✓' : '';
    target.replaceWith(box);
  });

  // Replace any remaining input[type="text"] / textarea with readable static text if present
  clone.querySelectorAll('.no-print, script, button, .mobile-preview-bar, .mobile-back-to-form, .copy-toast, .subtabs').forEach((node) => {
    node.remove();
  });

  // Reveal all print-only blocks
  clone.querySelectorAll('.print-only-block').forEach((el) => {
    el.style.display = 'block';
  });

  // Mode-specific layout normalization
  if (mode === 'category-summary') {
    clone.querySelectorAll('.detail-tab-panel').forEach((panel) => {
      panel.removeAttribute('hidden');
      panel.style.display = 'block';
      const title = panel.dataset?.printTitle;
      if (title) {
        const heading = document.createElement('h2');
        heading.className = 'pdf-section-divider';
        heading.textContent = title;
        panel.prepend(heading);
      }
    });
  }

  const grid4UpIds = {
    'crisis-4up': 'crisis-print-sheet',
    'coop-roles-4up': 'coop-roles-sheet',
    'ef-cards-4up': 'ef-cards-sheet',
    'mindset-cards-4up': 'mindset-cards-sheet'
  };
  if (grid4UpIds[mode]) {
    clone.id = grid4UpIds[mode];
    clone.style.display = 'grid';
    clone.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
    clone.style.gap = '16px';
    clone.style.width = '100%';
  }

  if (cfg.paperBorder) {
    clone.classList.add('pdf-mode-framed');
    if (cfg.paperBorder.startsWith('var(')) {
      const accent = sourceEl.style.getPropertyValue('--sheet-accent')?.trim() || '#15803D';
      clone.style.setProperty('--pdf-frame-border', accent);
    } else {
      clone.style.setProperty('--pdf-frame-border', cfg.paperBorder);
    }
  }

  // Strip stray inline hidden attributes on clone root
  clone.removeAttribute('hidden');
  return clone;
}

function isHeadingElement(el) {
  if (!el || el.nodeType !== 1) return false;
  if (el.matches('.pdf-section-divider, .compliance-alert-title, h1, h2, h3, h4')) return true;
  return false;
}

function measureElementHeight(el, host) {
  const prev = Array.from(host.childNodes);
  host.innerHTML = '';
  const probe = document.createElement('div');
  probe.className = 'pdf-sheet-root';
  probe.appendChild(el.cloneNode(true));
  host.appendChild(probe);
  const h = Math.ceil(probe.scrollHeight || probe.getBoundingClientRect().height);
  host.innerHTML = '';
  prev.forEach((n) => host.appendChild(n));
  return h;
}

function splitOversizedUnit(unit, measureHost) {
  const h = measureElementHeight(unit, measureHost);
  if (h <= MAX_PACK_H) return [unit];

  const isCard = unit.classList?.contains('card');
  const children = Array.from(unit.children).filter((c) => c.nodeType === 1);
  if (children.length <= 1) return [unit];

  const result = [];
  const makeChunkWrap = (isContinuation) => {
    const wrap = document.createElement('div');
    if (isCard) {
      wrap.className = unit.className;
      if (unit.style?.cssText) wrap.style.cssText = unit.style.cssText;
      if (isContinuation) {
        const note = document.createElement('div');
        note.style.cssText = 'font-size:0.82rem;font-weight:700;color:#64748B;margin-bottom:8px;';
        note.textContent = '（續上頁）';
        wrap.appendChild(note);
      }
    } else {
      wrap.style.cssText = 'display:flow-root;';
    }
    return wrap;
  };

  let current = makeChunkWrap(false);
  const probeWrap = document.createElement('div');
  probeWrap.className = 'pdf-sheet-root';
  measureHost.innerHTML = '';
  measureHost.appendChild(probeWrap);
  probeWrap.appendChild(current);

  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    const clonedChild = child.cloneNode(true);
    current.appendChild(clonedChild);
    const curH = Math.ceil(probeWrap.scrollHeight || probeWrap.getBoundingClientRect().height);
    if (curH > MAX_PACK_H && current.children.length > (result.length > 0 ? 2 : 1)) {
      current.removeChild(clonedChild);
      result.push(current);
      current = makeChunkWrap(true);
      probeWrap.innerHTML = '';
      probeWrap.appendChild(current);
      current.appendChild(clonedChild);
    }
  }
  if (current.children.length > (result.length > 0 ? 1 : 0)) {
    result.push(current);
  }
  measureHost.innerHTML = '';
  return result.length > 0 ? result : [unit];
}

function extractFlowUnits(cloned, mode, measureHost) {
  let wrapperMeta = null;
  const rawUnits = [];

  if (mode === 'category-summary') {
    for (const child of Array.from(cloned.children)) {
      if (child.nodeType !== 1) continue;
      if (child.classList.contains('detail-tab-panel')) {
        for (const sub of Array.from(child.children)) {
          if (sub.nodeType === 1) rawUnits.push(sub.cloneNode(true));
        }
      } else {
        rawUnits.push(child.cloneNode(true));
      }
    }
  } else {
    wrapperMeta = {
      className: cloned.className || '',
      styleCssText: cloned.style?.cssText || '',
      id: cloned.id || ''
    };
    for (const child of Array.from(cloned.children)) {
      if (child.nodeType === 1) rawUnits.push(child.cloneNode(true));
    }
  }

  // Split any oversized cards/grids BEFORE heading pairing so dividers attach to chunk 1
  const normalized = [];
  for (const unit of rawUnits) {
    const chunks = splitOversizedUnit(unit, measureHost);
    for (const ch of chunks) normalized.push(ch);
  }

  return { units: normalized, wrapperMeta };
}

function bundleHeadingsWithNext(units) {
  const bundles = [];
  let i = 0;
  while (i < units.length) {
    const cur = units[i];
    if (isHeadingElement(cur) && i + 1 < units.length) {
      const keep = document.createElement('div');
      keep.className = 'pdf-keep-together';
      keep.style.cssText = 'display:flow-root;';
      keep.appendChild(cur);
      keep.appendChild(units[i + 1]);
      bundles.push(keep);
      i += 2;
      // Also attach a second sibling if the first paired element was itself a heading (e.g. divider + h3 + content)
      if (isHeadingElement(keep.lastElementChild) && i < units.length) {
        keep.appendChild(units[i]);
        i += 1;
      }
    } else {
      bundles.push(cur);
      i += 1;
    }
  }
  return bundles;
}

function createPageContainer(wrapperMeta) {
  const root = document.createElement('div');
  root.className = 'pdf-sheet-root';
  let body = root;
  if (wrapperMeta) {
    const frame = document.createElement('div');
    if (wrapperMeta.id) frame.id = wrapperMeta.id;
    if (wrapperMeta.className) frame.className = wrapperMeta.className;
    if (wrapperMeta.styleCssText) frame.style.cssText = wrapperMeta.styleCssText;
    root.appendChild(frame);
    body = frame;
  }
  return { root, body };
}

function packIntoPages(cloned, mode, singlePage, totalH, fakeMain, rootWrap) {
  // Fast path: fixed single-page templates OR short sheets fitting cleanly on 1 A4 page
  if (singlePage || totalH <= PAGE_CONTENT_H) {
    return [rootWrap];
  }

  const savedChild = rootWrap;
  fakeMain.innerHTML = '';

  const { units, wrapperMeta } = extractFlowUnits(cloned, mode, fakeMain);
  if (units.length === 0) {
    fakeMain.appendChild(savedChild);
    return [savedChild];
  }

  const bundles = bundleHeadingsWithNext(units);
  const pages = [];
  let active = createPageContainer(wrapperMeta);
  fakeMain.innerHTML = '';
  fakeMain.appendChild(active.root);

  for (const bundle of bundles) {
    active.body.appendChild(bundle);
    const curH = Math.ceil(active.root.scrollHeight || active.root.getBoundingClientRect().height);
    if (curH > MAX_PACK_H && active.body.children.length > 1) {
      active.body.removeChild(bundle);
      pages.push(active.root);
      active = createPageContainer(wrapperMeta);
      fakeMain.innerHTML = '';
      fakeMain.appendChild(active.root);
      active.body.appendChild(bundle);
    }
  }

  if (active.body.children.length > 0) {
    pages.push(active.root);
  }

  // Re-attach page 1 so host stays clean
  fakeMain.innerHTML = '';
  if (pages.length > 0) fakeMain.appendChild(pages[0]);
  return pages.length > 0 ? pages : [savedChild];
}

function drawFooter(ctx, width, contentH, pageIndex, totalPages) {
  const lineY = contentH + 6;
  ctx.save();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(14, lineY);
  ctx.lineTo(width - 14, lineY);
  ctx.stroke();

  ctx.fillStyle = '#64748B';
  ctx.font = '500 11px "Noto Sans CJK TC", "PingFang HK", "Microsoft JhengHei", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('小學全校參與融合教育支援平台（Zero PII 本機製作）', 14, lineY + 15);
  ctx.textAlign = 'right';
  ctx.fillText(`第 ${pageIndex + 1} / ${totalPages} 頁`, width - 14, lineY + 15);
  ctx.restore();
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('SVG 影像載入失敗'));
    img.src = src;
  });
}

async function renderPagesWithSvgForeignObject(pageEls, css, { zone, role, singlePage, fakeMain }) {
  const serializer = new XMLSerializer();
  const safeCss = stripXmlInvalidChars(css).replace(/]]>/g, ']]&gt;');
  const pages = [];

  for (let i = 0; i < pageEls.length; i++) {
    const pageEl = pageEls[i];
    fakeMain.innerHTML = '';
    fakeMain.appendChild(pageEl);
    const measuredH = Math.ceil(pageEl.scrollHeight || pageEl.getBoundingClientRect().height);
    // Single-page mode sizes tightly to fit 1 A4; multi-page locks uniform PAGE_CONTENT_H
    // Add generous 40px safety pad when measured content approaches PAGE_CONTENT_H
    const svgH = singlePage
      ? Math.max(measuredH + 12, 1)
      : Math.max(PAGE_CONTENT_H, measuredH + 40);
    const canvasH = svgH + FOOTER_H;

    // Render each discrete page cleanly from y=0 (zero translateY drift!)
    const innerHtml = stripXmlInvalidChars(serializer.serializeToString(pageEl));
    const svgString = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${CONTENT_W}" height="${svgH}" viewBox="0 0 ${CONTENT_W} ${svgH}">`,
      `<style><![CDATA[${safeCss}]]></style>`,
      `<foreignObject x="0" y="0" width="${CONTENT_W}" height="${svgH}">`,
      `<html xmlns="http://www.w3.org/1999/xhtml" data-theme="white" data-role="${role}" data-font-scale="100" data-line-height="1.6">`,
      `<body class="pdf-export-body">`,
      `<main id="app-main" data-zone="${zone}">`,
      `<div class="pdf-canvas-viewport">`,
      innerHtml,
      `</div>`,
      `</main>`,
      `</body>`,
      `</html>`,
      `</foreignObject>`,
      `</svg>`
    ].join('');

    const svgBytes = new TextEncoder().encode(svgString);
    const dataUri = `data:image/svg+xml;base64,${uint8ToBase64(svgBytes)}`;
    const img = await loadImage(dataUri);

    const canvas = document.createElement('canvas');
    canvas.width = CONTENT_W * RENDER_SCALE;
    canvas.height = canvasH * RENDER_SCALE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('未能建立繪圖畫布');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(RENDER_SCALE, RENDER_SCALE);
    ctx.drawImage(img, 0, 0, CONTENT_W, svgH);
    drawFooter(ctx, CONTENT_W, svgH, i, pageEls.length);
    ctx.restore();

    // Throws SecurityError if browser taints canvas from foreignObject
    const jpegUrl = canvas.toDataURL('image/jpeg', 0.92);
    pages.push({
      jpegBytes: dataUrlToUint8(jpegUrl),
      width: CONTENT_W,
      height: canvasH
    });
  }

  return pages;
}

function loadScriptWithTimeout(url, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-pdf-fallback="${url}"]`);
    if (existing && window.html2canvas) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = url;
    script.async = true;
    script.dataset.pdfFallback = url;
    const timer = setTimeout(() => {
      script.remove();
      reject(new Error('備援渲染器載入逾時'));
    }, timeoutMs);
    script.onload = () => {
      clearTimeout(timer);
      resolve();
    };
    script.onerror = () => {
      clearTimeout(timer);
      script.remove();
      reject(new Error('備援渲染器未能載入'));
    };
    document.head.appendChild(script);
  });
}

async function renderPagesWithHtml2CanvasFallback(pageEls, fakeMain, singlePage) {
  await loadScriptWithTimeout('https://cdn.jsdelivr.net/npm/html2canvas-pro@1.5.8/dist/html2canvas-pro.min.js', 6000);
  if (typeof window.html2canvas !== 'function') {
    throw new Error('html2canvas 不可用');
  }
  const pages = [];
  for (let i = 0; i < pageEls.length; i++) {
    const pageEl = pageEls[i];
    fakeMain.innerHTML = '';
    fakeMain.appendChild(pageEl);
    await waitFrames();
    const measuredH = Math.ceil(pageEl.scrollHeight || pageEl.getBoundingClientRect().height);
    const svgH = singlePage
      ? Math.max(measuredH + 12, 1)
      : Math.max(PAGE_CONTENT_H, measuredH + 40);
    const canvasH = svgH + FOOTER_H;

    const captured = await window.html2canvas(pageEl, {
      scale: RENDER_SCALE,
      backgroundColor: '#FFFFFF',
      useCORS: true,
      logging: false
    });
    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = CONTENT_W * RENDER_SCALE;
    pageCanvas.height = canvasH * RENDER_SCALE;
    const ctx = pageCanvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
    ctx.drawImage(captured, 0, 0);
    ctx.save();
    ctx.scale(RENDER_SCALE, RENDER_SCALE);
    drawFooter(ctx, CONTENT_W, svgH, i, pageEls.length);
    ctx.restore();
    pages.push({
      jpegBytes: dataUrlToUint8(pageCanvas.toDataURL('image/jpeg', 0.92)),
      width: CONTENT_W,
      height: canvasH
    });
  }
  return pages;
}

function revokePreviousBlob() {
  if (toastTimerId) {
    clearTimeout(toastTimerId);
    toastTimerId = null;
  }
  if (activeBlobUrl) {
    try { URL.revokeObjectURL(activeBlobUrl); } catch {}
    activeBlobUrl = null;
  }
}

function removeToast() {
  const existing = document.getElementById('pdf-export-toast');
  if (existing) existing.remove();
}

function showPdfToast({ filename, blobUrl, pageCount, mode, isFallback = false, message = '' }) {
  removeToast();
  const toast = document.createElement('div');
  toast.id = 'pdf-export-toast';
  toast.className = `pdf-toast no-print${isFallback ? ' is-fallback' : ''}`;
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');

  if (isFallback) {
    toast.innerHTML = `
      <div class="pdf-toast-head">
        ${getIconSvg('info')}
        <span>${escapeHtml(message || '已切換為系統「儲存為 PDF／列印」視窗')}</span>
        <button type="button" class="pdf-toast-close" data-toast-close aria-label="關閉提示">×</button>
      </div>
    `;
  } else {
    toast.innerHTML = `
      <div class="pdf-toast-head">
        ${getIconSvg('check-circle')}
        <div class="pdf-toast-text">
          <strong>已製作 PDF：${escapeHtml(filename)}</strong>
          <span>共 ${pageCount} 頁・純本機記憶體生成，未上傳任何資料</span>
        </div>
        <button type="button" class="pdf-toast-close" data-toast-close aria-label="關閉提示">×</button>
      </div>
      <div class="pdf-toast-actions">
        <a href="${blobUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">${getIconSvg('external')}開啟預覽</a>
        <button type="button" class="btn btn-outline btn-sm" data-toast-print>${getIconSvg('printer')}改用系統列印</button>
      </div>
    `;
  }

  document.body.appendChild(toast);

  const closeBtn = toast.querySelector('[data-toast-close]');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      removeToast();
      if (!isFallback) revokePreviousBlob();
    });
  }

  const printBtn = toast.querySelector('[data-toast-print]');
  if (printBtn) {
    printBtn.addEventListener('click', () => triggerScopedPrint(mode));
  }

  toastTimerId = setTimeout(() => {
    removeToast();
    if (!isFallback) revokePreviousBlob();
  }, TOAST_TTL_MS);
}

function triggerDownload(blobUrl, filename) {
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => link.remove(), 250);
}

function waitFrames() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  });
}

async function waitForFonts() {
  if (!document.fonts?.ready) return;
  await Promise.race([
    document.fonts.ready.catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 600))
  ]);
}

function setButtonBusy(btn, busy) {
  if (!btn) return null;
  if (busy) {
    const prevHtml = btn.innerHTML;
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.innerHTML = `${getIconSvg('clock')}正在製作 PDF…`;
    return prevHtml;
  }
  return null;
}

function restoreButton(btn, prevHtml) {
  if (!btn) return;
  btn.disabled = false;
  btn.removeAttribute('aria-busy');
  if (prevHtml !== null) btn.innerHTML = prevHtml;
}

/**
 * Public entry point: generate and download a real A4 PDF directly in browser memory.
 */
export async function exportScopedPdf(mode, { triggerButton = null, filename = '' } = {}) {
  const cfg = MODE_CONFIG[mode];
  if (!cfg) {
    triggerScopedPrint(mode);
    return;
  }

  const sourceEl = document.querySelector(cfg.selector);
  if (!sourceEl) {
    announce('找不到要匯出的內容，改用系統列印視窗。');
    showPdfToast({ isFallback: true, message: '找不到目標區塊，已改用系統「儲存為 PDF／列印」視窗。' });
    triggerScopedPrint(mode);
    return;
  }

  const outFilename = filename || cfg.getFilename();
  const prevBtnHtml = setButtonBusy(triggerButton, true);
  announce(`正在製作 ${outFilename}`);

  let measureHost = null;

  try {
    const css = await getBundledCss();
    const { zone, role } = getZoneContext();

    // Clone & sanitize target element
    const cloned = prepareExportClone(mode, sourceEl, cfg);
    const rootWrap = document.createElement('div');
    rootWrap.className = 'pdf-sheet-root';
    rootWrap.appendChild(cloned);

    // Build hidden off-screen measurement host locked to white theme / 16px
    measureHost = document.createElement('div');
    measureHost.className = 'pdf-export-body';
    measureHost.setAttribute('data-theme', 'white');
    measureHost.setAttribute('data-role', role);
    measureHost.setAttribute('data-font-scale', '100');
    measureHost.setAttribute('data-line-height', '1.6');
    measureHost.style.cssText = [
      'position:fixed',
      'left:-12000px',
      'top:0',
      `width:${CONTENT_W}px`,
      'background:#FFFFFF',
      'color:#0F172A',
      'z-index:-1',
      'pointer-events:none',
      'visibility:visible'
    ].join(';');

    const fakeMain = document.createElement('div');
    fakeMain.id = 'app-main';
    fakeMain.dataset.zone = zone;
    fakeMain.style.padding = '0';
    fakeMain.style.margin = '0';
    fakeMain.style.background = '#FFFFFF';
    fakeMain.appendChild(rootWrap);
    measureHost.appendChild(fakeMain);

    // Inject scoped paper normalization style while measuring so layout matches SVG capture
    const styleEl = document.createElement('style');
    styleEl.textContent = getPaperNormalizationCss().replace(/\.pdf-export-body/g, '[data-pdf-measure]');
    measureHost.setAttribute('data-pdf-measure', '1');
    measureHost.appendChild(styleEl);

    document.body.appendChild(measureHost);
    await waitForFonts();
    await waitFrames();

    const totalH = Math.ceil(rootWrap.scrollHeight || rootWrap.getBoundingClientRect().height);
    const pageEls = packIntoPages(cloned, mode, cfg.singlePage, totalH, fakeMain, rootWrap);

    let pages;
    try {
      pages = await renderPagesWithSvgForeignObject(pageEls, css, {
        zone,
        role,
        singlePage: cfg.singlePage,
        fakeMain
      });
    } catch (svgErr) {
      console.warn('[PDF Exporter] SVG foreignObject failed, trying html2canvas fallback:', svgErr);
      pages = await renderPagesWithHtml2CanvasFallback(pageEls, fakeMain, cfg.singlePage);
    }

    const blob = buildPdfFromPages(pages, outFilename.replace(/\.pdf$/i, ''));
    revokePreviousBlob();
    activeBlobUrl = URL.createObjectURL(blob);

    triggerDownload(activeBlobUrl, outFilename);
    showPdfToast({
      filename: outFilename,
      blobUrl: activeBlobUrl,
      pageCount: pages.length,
      mode
    });
    announce(`已製作並下載 PDF：${outFilename}，共 ${pages.length} 頁。`);
  } catch (err) {
    console.warn('[PDF Exporter] Falling back to system print dialog:', err);
    showPdfToast({
      isFallback: true,
      message: '此瀏覽器限制自動封裝 PDF，已為你開啟系統「儲存為 PDF／列印」視窗。'
    });
    announce('改用系統儲存為 PDF 或列印視窗。');
    triggerScopedPrint(mode);
  } finally {
    if (measureHost) measureHost.remove();
    restoreButton(triggerButton, prevBtnHtml);
  }
}
