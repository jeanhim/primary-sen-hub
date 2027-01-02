/**
 * growthMindset.js — 成長型思維（Carol Dweck）教師讚賞語言與抗逆力支援模組
 * Features:
 *   1. 16 fixed-to-growth Cantonese praise transform cards with TTS & Copy + random draw
 *   2. 10 SEN / 2E × Growth Mindset crosswalk (warns against toxic positivity & 2E perfectionism)
 *   3. 8 classroom resilience micro-routines (1–3 mins, zero-cost)
 *   4. Dual-mode Zero-PII printer:
 *      - Mode A: A4 "Yet（仲未）" classroom wall poster (mindset-poster-a4)
 *      - Mode B: 4-up teacher pocket praise cards (mindset-cards-4up)
 *
 * ZERO PII: Pure in-memory state — NEVER writes to localStorage or uploads anywhere.
 */

import {
  escapeHtml,
  escapeAttr,
  getIconSvg,
  render2eBadge,
  renderComplianceAlerts,
  renderZeroPiiBanner,
  copyTextToClipboard,
  announce,
  renderPreviewJumpBar,
  renderBackToFormButton,
  bindPreviewJumpBars
} from '../utils.js';
import { exportScopedPdf } from '../pdfExporter.js';
import { speakText } from '../udlToolbar.js';

export function renderGrowthMindset(container, ctx) {
  const { data, params } = ctx;
  const gm = data.mindsetData || {};
  const note = gm.pedagogyNote || {};
  const praiseCategories = gm.praiseCategories || [];
  const praiseTransforms = gm.praiseTransforms || [];
  const yetReframers = gm.yetReframers || [];
  const resilienceRoutines = gm.resilienceRoutines || [];
  const crosswalks = gm.senCrosswalk || [];
  const categories = data.senData?.categories || [];

  const paramSen = params?.get('sen') || '';
  const validParamSen = paramSen && data.categoryById?.has(paramSen) ? paramSen : '';

  // Pure in-memory Zero-PII state
  let activeCatId = 'all';
  let activeSen = validParamSen || 'all';
  let selectedCrosswalkSen = validParamSen || (categories.some((c) => c.id === '2e') ? '2e' : (categories[0]?.id || 'spld'));
  let keyword = '';
  let highlightedId = '';
  let builderMode = 'poster'; // 'poster' | 'cards'
  const selectedYetIds = new Set(yetReframers.slice(0, 6).map((y) => y.id));
  const selectedPraiseCardIds = new Set(praiseTransforms.slice(0, 4).map((p) => p.id));
  let posterMeta = createEmptyPosterMeta();

  function createEmptyPosterMeta() {
    return {
      title: '我哋班嘅成長型「仲未（Yet）」金句牆',
      subtitle: '遇困難唔怕錯，換個方法再試一次！'
    };
  }

  function getFilteredPraise() {
    const q = keyword.trim().toLowerCase();
    return praiseTransforms.filter((pt) => {
      if (activeCatId !== 'all' && pt.categoryId !== activeCatId) return false;
      if (activeSen !== 'all' && !(pt.senCategoryIds || []).includes(activeSen)) return false;
      if (q) {
        const hay = `${pt.fixedPhrase} ${pt.growthPhrase} ${pt.whyRisky} ${pt.followUpQuestion}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function buildPlainTextSheet() {
    if (builderMode === 'poster') {
      const items = yetReframers.filter((y) => selectedYetIds.has(y.id));
      const lines = [
        `【${posterMeta.title.trim() || '成長型思維「仲未（Yet）」海報'}】`,
        posterMeta.subtitle.trim() || '',
        ''
      ];
      items.forEach((y, idx) => {
        lines.push(`${idx + 1}. 原本想法：${y.fixedThought}`);
        lines.push(`   仲未轉換：${y.yetThought}`);
      });
      lines.push('', '（Zero PII 提醒：本海報不含任何學生個人資料）');
      return lines.join('\n');
    }
    const items = praiseTransforms.filter((p) => selectedPraiseCardIds.has(p.id)).slice(0, 4);
    const lines = ['【教師成長型讚賞隨身速查卡（4 張）｜Primary SEN Support Hub】', ''];
    items.forEach((p, idx) => {
      lines.push(`■ 卡片 ${idx + 1}`);
      lines.push(`  宜避免：${p.fixedPhrase}`);
      lines.push(`  建議讚賞：${p.growthPhrase}`);
      lines.push(`  反思提問：${p.followUpQuestion}`);
    });
    return lines.join('\n');
  }

  function renderCrosswalkSection() {
    const activeCat = data.categoryById.get(selectedCrosswalkSen) || categories[0];
    const cw = data.mindsetSenById?.get(activeCat?.id) || crosswalks.find((x) => x.senId === activeCat?.id);

    return `
      <section class="card mb-3 no-print" aria-label="10 類 SEN 及 2E 與成長型思維對照">
        <h2 style="margin:0 0 0.25rem;">10 類 SEN／2E × 成長型思維重點與防坑警示</h2>
        <p class="form-hint" style="margin:0 0 0.75rem;">特別警惕「有毒正向」及 2E 完美主義光環陷阱。</p>

        <div class="chip-row mb-2" role="tablist" aria-label="選擇 SEN 類別對照">
          ${categories.map((cat) => `
            <button type="button" class="chip chip-sm" role="tab" data-gm-cw-sen="${escapeAttr(cat.id)}" aria-selected="${activeCat?.id === cat.id}" aria-pressed="${activeCat?.id === cat.id}">
              ${getIconSvg(cat.icon)}<span>${escapeHtml(cat.officialNameZh)}</span>
            </button>
          `).join('')}
        </div>

        ${activeCat && cw ? `
          <div class="vark-sen-card" style="--cat-color:${escapeAttr(activeCat.themeColor || '#15803D')};">
            <div class="flex-wrap-gap mb-1" style="justify-content:space-between;align-items:flex-start;">
              <div>
                <div class="flex-wrap-gap">
                  <h3 style="margin:0;">${escapeHtml(activeCat.officialNameZh)}</h3>
                  ${render2eBadge(activeCat)}
                </div>
                <p class="form-hint" style="margin:0.15rem 0 0;">${escapeHtml(activeCat.officialNameEn || '')}</p>
              </div>
              <button type="button" id="gm-filter-by-cw-sen" class="btn btn-secondary btn-sm">
                ${getIconSvg('search')}以「${escapeHtml(activeCat.officialNameZh)}」篩選讚賞卡
              </button>
            </div>
            <p style="margin:0.65rem 0 0.75rem;">${escapeHtml(cw.mindsetFocus)}</p>
            ${renderComplianceAlerts(cw.pitfallAlerts, '成長型回饋防誤區提醒')}
          </div>
        ` : ''}
      </section>
    `;
  }

  function renderPreviewArea() {
    const area = container.querySelector('#gm-preview-area');
    if (!area) return;

    if (builderMode === 'poster') {
      const items = yetReframers.filter((y) => selectedYetIds.has(y.id));
      area.innerHTML = `
        <div class="profile-sheet" id="mindset-poster-sheet" style="--sheet-accent:#15803D;--sheet-tint:#F0FDF4;">
          <div class="mi-sheet-head">
            <div>
              <h3 style="margin:0;color:#15803D;">${escapeHtml(posterMeta.title.trim() || '我哋班嘅成長型「仲未（Yet）」金句牆')}</h3>
              <p style="margin:0.2rem 0 0;font-size:0.9rem;color:#334155;">${escapeHtml(posterMeta.subtitle.trim() || '遇困難唔怕錯，換個方法再試一次！')}</p>
            </div>
            <span class="badge badge-standard">${getIconSvg('sprout')}Yet 班級海報</span>
          </div>

          <div class="gm-yet-poster-grid">
            ${items.map((y) => `
              <div class="gm-yet-tile">
                <div class="gm-yet-from">✕ ${escapeHtml(y.fixedThought)}</div>
                <div class="gm-yet-to">✓ ${escapeHtml(y.yetThought)}</div>
              </div>
            `).join('')}
            ${items.length === 0 ? `<p class="form-hint">請從左側勾選 1–8 組「仲未（Yet）」轉換句。</p>` : ''}
          </div>

          <div class="profile-sheet-footer mt-2">
            <span>小學全校參與融合教育支援平台 · 成長型思維班級牆貼</span>
            <span>鼓勵策略・肯定歷程・擁抱「仲未識」</span>
          </div>
        </div>
      `;
      return;
    }

    // Mode B: 4-up teacher pocket praise cards
    const cards = praiseTransforms.filter((p) => selectedPraiseCardIds.has(p.id)).slice(0, 4);
    area.innerHTML = `
      <div class="coop-roles-sheet" id="mindset-cards-sheet">
        <div class="print-only-block mb-1" style="grid-column:1 / -1;font-size:9.5pt;color:#475569;text-align:center;">
          教師成長型讚賞隨身卡（A4 一頁 4 張・沿虛線剪裁放在備課夾）
        </div>
        ${cards.map((p) => {
          const catLbl = data.mindsetCategoryById?.get(p.categoryId)?.labelZh || '';
          return `
            <article class="coop-role-card" style="--role-color:#15803D;--role-tint:#F0FDF4;">
              <div class="coop-role-head">
                <span class="coop-role-icon">${getIconSvg('sprout')}</span>
                <div>
                  <h4 style="margin:0;">${escapeHtml(catLbl)}</h4>
                  <span class="coop-role-sub">成長型讚賞隨身句卡</span>
                </div>
              </div>
              <div class="gm-mini-avoid"><strong>宜避免：</strong>${escapeHtml(p.fixedPhrase)}</div>
              <div class="coop-stem-bubble">✓ ${escapeHtml(p.growthPhrase)}</div>
              <p class="coop-role-fit" style="margin-top:auto;"><strong>延伸提問：</strong>${escapeHtml(p.followUpQuestion)}</p>
            </article>
          `;
        }).join('')}
        ${cards.length === 0 ? `<div class="empty-state" style="grid-column:1 / -1;"><p style="margin:0;">請勾選 1–4 張讚賞隨身卡。</p></div>` : ''}
      </div>
    `;
  }

  function render() {
    const filtered = getFilteredPraise();

    container.innerHTML = `
      <div class="zpd-intro-banner mb-3">
        <div class="zpd-intro-icon">${getIconSvg('sprout')}</div>
        <div style="flex:1 1 280px;min-width:0;">
          <strong>${escapeHtml(note.title || 'Carol Dweck 成長型思維')}</strong>
          <p style="margin:0.2rem 0 0;">${escapeHtml(note.body || '')}</p>
          <div class="flex-wrap-gap mt-2 no-print">
            <a href="#teacher/communication" class="btn btn-outline btn-sm">${getIconSvg('message-circle')}連結家校面談話術庫 →</a>
            <a href="#teacher/zpd" class="btn btn-outline btn-sm">${getIconSvg('mountain')}連結 ZPD 鷹架支援 →</a>
            <a href="#teacher/ef" class="btn btn-outline btn-sm">${getIconSvg('brain')}連結執行功能 EF →</a>
          </div>
        </div>
      </div>

      <!-- 1. 16 Fixed -> Growth Cantonese Praise Transforms -->
      <section id="gm-praise-section" class="mb-3" aria-label="固定型轉成長型粵語讚賞轉換庫">
        <div class="flex-wrap-gap mb-2" style="justify-content:space-between;">
          <div>
            <h2 style="margin:0;">粵語讚賞語言轉換卡（共 ${praiseTransforms.length} 組）</h2>
            <p class="form-hint" style="margin:0.15rem 0 0;">肯定具體「努力、策略與修正歷程」，每組支援粵語語音示範朗讀與一鍵複製。</p>
          </div>
          <button type="button" id="gm-random-btn" class="btn btn-secondary btn-sm no-print">${getIconSvg('sparkles')}隨機抽一張練習</button>
        </div>

        <section class="filter-panel no-print" aria-label="讚賞卡篩選條件">
          <div class="filter-track">
            <div class="filter-track-header">
              <span class="filter-track-label">課堂情境</span>
              <div class="chip-row" role="group" aria-label="課堂情境">
                <button type="button" class="chip chip-sm" data-gm-cat="all" aria-pressed="${activeCatId === 'all'}">全部情境 (${praiseTransforms.length})</button>
                ${praiseCategories.map((c) => `
                  <button type="button" class="chip chip-sm" data-gm-cat="${escapeAttr(c.id)}" aria-pressed="${activeCatId === c.id}">${escapeHtml(c.labelZh)}</button>
                `).join('')}
              </div>
            </div>
          </div>
          <div class="filter-track">
            <div class="grid-2">
              <div class="form-field" style="margin-bottom:0;">
                <label for="gm-sen-select">SEN／2E 類別篩選</label>
                <select id="gm-sen-select" class="select">
                  <option value="all" ${activeSen === 'all' ? 'selected' : ''}>全部 SEN／2E 類別</option>
                  ${categories.map((c) => `<option value="${escapeAttr(c.id)}" ${activeSen === c.id ? 'selected' : ''}>${escapeHtml(c.officialNameZh)}</option>`).join('')}
                </select>
              </div>
              <div class="form-field" style="margin-bottom:0;">
                <label for="gm-search">關鍵字搜尋</label>
                <div class="search-input-wrap">
                  ${getIconSvg('search')}
                  <input id="gm-search" type="search" class="input input-search" placeholder="如：聰明、粗心、偷懶、仲未…" value="${escapeAttr(keyword)}">
                </div>
              </div>
            </div>
          </div>
        </section>

        <div class="results-meta no-print">
          <span>目前顯示 <strong>${filtered.length}</strong> 組讚賞對照卡</span>
          ${(activeCatId !== 'all' || activeSen !== 'all' || keyword) ? `
            <button type="button" id="gm-reset-filters" class="btn btn-outline btn-sm">${getIconSvg('refresh')}重設篩選</button>
          ` : ''}
        </div>

        <div id="gm-toast" class="copy-toast mb-2" role="status" aria-live="polite" hidden></div>

        ${filtered.length > 0 ? `
          <div class="gm-transform-list">
            ${filtered.map((pt) => {
              const catLbl = data.mindsetCategoryById?.get(pt.categoryId)?.labelZh || '';
              const isHi = pt.id === highlightedId;
              return `
                <article class="card gm-transform-card ${isHi ? 'is-highlighted' : ''}" id="card-${escapeAttr(pt.id)}">
                  <div class="flex-wrap-gap mb-1" style="justify-content:space-between;">
                    <span class="badge badge-neutral">${escapeHtml(catLbl)}</span>
                    <div class="flex-wrap-gap no-print">
                      <button type="button" class="btn btn-outline btn-sm" data-gm-tts="${escapeAttr(pt.id)}">${getIconSvg('volume')}粵語朗讀</button>
                      <button type="button" class="btn btn-secondary btn-sm" data-gm-copy="${escapeAttr(pt.id)}">${getIconSvg('copy')}複製句式</button>
                    </div>
                  </div>
                  <div class="dos-donts-grid">
                    <div class="dd-card dd-card-dont">
                      <div class="dd-label">${getIconSvg('x-circle')} 固定型說法（宜避免）</div>
                      <p style="font-weight:700;margin-bottom:0.25rem;">${escapeHtml(pt.fixedPhrase)}</p>
                      <span class="gm-risk-note">${escapeHtml(pt.whyRisky)}</span>
                    </div>
                    <div class="dd-card dd-card-do">
                      <div class="dd-label">${getIconSvg('check-circle')} 成長型粵語讚賞（建議）</div>
                      <p style="font-weight:700;margin-bottom:0.25rem;">${escapeHtml(pt.growthPhrase)}</p>
                      <span class="gm-followup-note"><strong>延伸反思提問：</strong>${escapeHtml(pt.followUpQuestion)}</span>
                    </div>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        ` : `<div class="empty-state"><p style="margin:0;">暫無符合篩選條件的讚賞轉換卡。</p></div>`}
      </section>

      <!-- 2. 10 SEN/2E Crosswalk -->
      ${renderCrosswalkSection()}

      <!-- 3. 8 Resilience Micro-Routines -->
      <section class="mb-3" aria-label="課堂抗逆力微練習庫">
        <div class="mb-2">
          <h2 style="margin:0;">課堂抗逆力微練習（共 ${resilienceRoutines.length} 項・1–3 分鐘即推行）</h2>
          <p class="form-hint" style="margin:0.15rem 0 0;">配合日常教學節奏，建立零羞愧的試錯班級文化。</p>
        </div>
        <div class="zpd-stage-grid">
          ${resilienceRoutines.map((r) => `
            <article class="diff-card">
              <div class="cat-badges mb-1">
                <span class="badge badge-tier">${escapeHtml(r.duration)}</span>
                ${(r.grades || []).map((g) => `<span class="badge badge-neutral">${escapeHtml(g)}</span>`).join('')}
              </div>
              <h3 style="margin:0 0 0.35rem;font-size:1.02rem;color:var(--text-main);">${escapeHtml(r.title)}</h3>
              <ol style="margin:0 0 0.5rem;padding-left:1.2rem;font-size:0.9rem;">
                ${(r.steps || []).map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
              </ol>
              <div class="zpd-fading-cue mb-1"><strong>SEN 友善調適：</strong>${escapeHtml(r.senAdaptation)}</div>
              <div class="zero-cost-tip"><strong>零成本貼士：</strong>${escapeHtml(r.zeroCostTip)}</div>
            </article>
          `).join('')}
        </div>
      </section>

      <!-- 4. Dual-mode Poster & 4-Up Praise Pocket Cards Generator -->
      <section id="gm-builder-section" aria-label="Yet 班級海報與讚賞隨身卡生成器">
        <div class="mb-2">
          <h2 style="margin:0;">「仲未（Yet）」班級海報＆讚賞隨身卡生成器（雙 PDF 模式）</h2>
          <p class="form-hint" style="margin:0.15rem 0 0;">可製作 A4 課室牆貼海報 PDF，或 A4 一頁 4 張教師讚賞隨身句卡 PDF。</p>
        </div>

        ${renderZeroPiiBanner('gm-clear-all')}
        ${renderPreviewJumpBar('gm-preview-area', '查看即時 A4 預覽 ↓')}

        <div class="builder-layout">
          <section class="card tool-form-panel no-print" aria-label="海報與隨身卡設定">
            <div class="form-field">
              <label>切換 PDF 模式</label>
              <div class="role-pill-group" role="group" aria-label="切換成長型思維 PDF 模式" style="width:100%;">
                <button type="button" class="role-pill" data-gm-mode="poster" aria-pressed="${builderMode === 'poster'}">模式 A：A4 Yet 海報</button>
                <button type="button" class="role-pill" data-gm-mode="cards" aria-pressed="${builderMode === 'cards'}">模式 B：4 張讚賞隨身卡</button>
              </div>
            </div>

            ${builderMode === 'poster' ? `
              <div class="form-field">
                <label for="gm-poster-title">海報主標題</label>
                <input id="gm-poster-title" class="input" type="text" maxlength="50" value="${escapeAttr(posterMeta.title)}">
              </div>
              <div class="form-field">
                <label for="gm-poster-sub">海報副標題／班級約定</label>
                <input id="gm-poster-sub" class="input" type="text" maxlength="80" value="${escapeAttr(posterMeta.subtitle)}">
              </div>
              <div class="form-field">
                <label>挑選海報金句（已選 ${selectedYetIds.size} / ${yetReframers.length} 組）</label>
                <div class="chip-row">
                  ${yetReframers.map((y) => `
                    <button type="button" class="chip chip-sm chip-tag" data-yet-toggle="${escapeAttr(y.id)}" aria-pressed="${selectedYetIds.has(y.id)}">
                      ${escapeHtml(y.fixedThought)}
                    </button>
                  `).join('')}
                </div>
              </div>
            ` : `
              <div class="form-field">
                <label>挑選教師隨身讚賞卡（最多 4 張，已選 ${selectedPraiseCardIds.size} / 4）</label>
                <div class="chip-row">
                  ${praiseTransforms.map((pt) => `
                    <button type="button" class="chip chip-sm chip-tag" data-praise-card-toggle="${escapeAttr(pt.id)}" aria-pressed="${selectedPraiseCardIds.has(pt.id)}">
                      ${escapeHtml(pt.fixedPhrase.slice(0, 14))}…
                    </button>
                  `).join('')}
                </div>
              </div>
            `}

            <div class="flex-wrap-gap">
              <button type="button" id="gm-sheet-copy" class="btn btn-secondary btn-sm">${getIconSvg('copy')}一鍵複製純文字</button>
              <button type="button" id="gm-sheet-print" class="btn btn-primary btn-sm">
                ${getIconSvg('file-pdf')}${builderMode === 'poster' ? '製作 A4 班級海報 PDF' : '製作 A4 隨身句卡 PDF（一頁 4 張）'}
              </button>
            </div>
            <div id="gm-sheet-feedback" class="copy-toast" role="status" aria-live="polite" hidden></div>
          </section>

          <section class="preview-sticky" aria-label="成長型思維即時預覽">
            <div class="flex-wrap-gap mb-1 no-print" style="justify-content:space-between;">
              <strong style="color:var(--text-main);">${builderMode === 'poster' ? '即時預覽：A4 Yet 班級牆貼海報' : '即時預覽：A4 一頁 4 張教師讚賞卡'}</strong>
              ${renderBackToFormButton('#gm-builder-section .tool-form-panel')}
            </div>
            <div id="gm-preview-area"></div>
          </section>
        </div>
      </section>
    `;

    renderPreviewArea();
    bindPreviewJumpBars(container);
    bindEvents();
  }

  function showToast(sel, msg) {
    const el = container.querySelector(sel);
    if (!el) return;
    el.hidden = false;
    el.textContent = msg;
    setTimeout(() => { el.hidden = true; }, 4000);
  }

  function bindEvents() {
    container.querySelectorAll('[data-gm-cat]').forEach((btn) => {
      btn.addEventListener('click', () => { activeCatId = btn.dataset.gmCat; render(); });
    });
    const senSel = container.querySelector('#gm-sen-select');
    if (senSel) senSel.addEventListener('change', () => { activeSen = senSel.value; render(); });
    const searchEl = container.querySelector('#gm-search');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        keyword = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = container.querySelector('#gm-search');
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch {}
        }
      });
    }
    const resetBtn = container.querySelector('#gm-reset-filters');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        activeCatId = 'all';
        activeSen = 'all';
        keyword = '';
        highlightedId = '';
        render();
      });
    }

    const randomBtn = container.querySelector('#gm-random-btn');
    if (randomBtn) {
      randomBtn.addEventListener('click', () => {
        const list = getFilteredPraise();
        if (list.length === 0) return;
        const pick = list[Math.floor(Math.random() * list.length)];
        highlightedId = pick.id;
        render();
        const card = container.querySelector(`#card-${pick.id}`);
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        announce(`已抽出：${pick.fixedPhrase}`);
      });
    }

    container.querySelectorAll('[data-gm-tts]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pt = praiseTransforms.find((p) => p.id === btn.dataset.gmTts);
        if (!pt) return;
        try {
          speakText(pt.ttsText || pt.growthPhrase);
          showToast('#gm-toast', '正在以粵語示範朗讀（視乎瀏覽器支援 zh-HK 語音包）。');
        } catch {
          showToast('#gm-toast', '目前瀏覽器不支援語音朗讀，請直接參考文字句式。');
        }
      });
    });

    container.querySelectorAll('[data-gm-copy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pt = praiseTransforms.find((p) => p.id === btn.dataset.gmCopy);
        if (!pt) return;
        const text = `宜避免：${pt.fixedPhrase}\n建議粵語讚賞：${pt.growthPhrase}\n延伸反思提問：${pt.followUpQuestion}`;
        const ok = await copyTextToClipboard(text);
        showToast('#gm-toast', ok ? '已複製此組成長型讚賞句式！' : '瀏覽器未能自動複製。');
        announce(ok ? '已複製讚賞句式' : '複製失敗');
      });
    });

    container.querySelectorAll('[data-gm-cw-sen]').forEach((btn) => {
      btn.addEventListener('click', () => { selectedCrosswalkSen = btn.dataset.gmCwSen; render(); });
    });
    const cwFilterBtn = container.querySelector('#gm-filter-by-cw-sen');
    if (cwFilterBtn) {
      cwFilterBtn.addEventListener('click', () => {
        activeSen = selectedCrosswalkSen;
        render();
        const sec = container.querySelector('#gm-praise-section');
        if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }

    container.querySelectorAll('[data-gm-mode]').forEach((btn) => {
      btn.addEventListener('click', () => { builderMode = btn.dataset.gmMode; render(); });
    });
    const titleInp = container.querySelector('#gm-poster-title');
    if (titleInp) titleInp.addEventListener('input', () => { posterMeta.title = titleInp.value; renderPreviewArea(); });
    const subInp = container.querySelector('#gm-poster-sub');
    if (subInp) subInp.addEventListener('input', () => { posterMeta.subtitle = subInp.value; renderPreviewArea(); });

    container.querySelectorAll('[data-yet-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.yetToggle;
        if (selectedYetIds.has(id)) selectedYetIds.delete(id);
        else selectedYetIds.add(id);
        render();
      });
    });
    container.querySelectorAll('[data-praise-card-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.praiseCardToggle;
        if (selectedPraiseCardIds.has(id)) selectedPraiseCardIds.delete(id);
        else if (selectedPraiseCardIds.size < 4) selectedPraiseCardIds.add(id);
        render();
      });
    });

    const copySheetBtn = container.querySelector('#gm-sheet-copy');
    if (copySheetBtn) {
      copySheetBtn.addEventListener('click', async () => {
        const ok = await copyTextToClipboard(buildPlainTextSheet());
        showToast('#gm-sheet-feedback', ok ? '已複製內容純文字！' : '瀏覽器未能自動複製，請改用製作 A4 PDF。');
      });
    }
    const printSheetBtn = container.querySelector('#gm-sheet-print');
    if (printSheetBtn) {
      printSheetBtn.addEventListener('click', () => {
        exportScopedPdf(builderMode === 'poster' ? 'mindset-poster-a4' : 'mindset-cards-4up', { triggerButton: printSheetBtn });
      });
    }
    const clearBtn = container.querySelector('#gm-clear-all');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        posterMeta = createEmptyPosterMeta();
        selectedYetIds.clear();
        selectedPraiseCardIds.clear();
        render();
        announce('已清空海報與隨身卡的全部設定');
      });
    }
  }

  render();
}
