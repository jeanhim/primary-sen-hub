/**
 * executiveFunctioning.js — 執行功能理論（EF：Dawson & Guare／Barkley）教師支援模組
 * Features:
 *   1. Collapsible Zero-PII 12-item EF 6-domain Quick-Check hotspot meter
 *   2. 10 SEN / 2E × EF focus & compliance alerts (supports ?sen=<id>)
 *   3. 24-strategy library (6 domains × env_adjust / explicit_teach, fading cues, zero-cost tips)
 *   4. Dual-mode Zero-PII printer:
 *      - Mode A: 4-up cuttable desk visual checklists (ef-cards-4up)
 *      - Mode B: A4 EF classroom support plan (ef-plan-a4)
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

export function renderExecutiveFunctioning(container, ctx) {
  const { data, params } = ctx;
  const ef = data.efData || {};
  const note = ef.pedagogyNote || {};
  const domains = ef.domains || [];
  const quickCheckItems = ef.quickCheckItems || [];
  const strategies = ef.strategies || [];
  const cardTemplates = ef.deskCardTemplates || [];
  const crosswalks = ef.senCrosswalk || [];
  const categories = data.senData?.categories || [];

  const paramSen = params?.get('sen') || '';
  const validParamSen = paramSen && data.categoryById?.has(paramSen) ? paramSen : '';

  // Pure in-memory Zero-PII state
  const checkedQc = new Set();
  const activeDomains = new Set(); // empty = all 6 domains
  let activeSupportType = 'all'; // 'all' | 'env_adjust' | 'explicit_teach'
  let activeGrade = 'all';
  let activeSen = validParamSen || 'all';
  let selectedCrosswalkSen = validParamSen || (categories.some((c) => c.id === 'adhd') ? 'adhd' : (categories[0]?.id || 'adhd'));
  let keyword = '';
  let showQuickCheck = false;
  const selectedStrategyIds = new Set();

  // Dual-mode printer state
  let builderMode = 'cards'; // 'cards' | 'plan'
  const selectedCardIds = new Set(cardTemplates.slice(0, 4).map((c) => c.id));
  let activeEditCardId = cardTemplates[0]?.id || '';
  const customCardEdits = new Map(); // cardId -> { title, stepsText }
  let planMeta = createEmptyPlanMeta();

  function createEmptyPlanMeta() {
    return {
      topic: '',
      gradeBand: 'P1-P3 初小',
      focusNote: ''
    };
  }

  function getDomainObj(id) {
    return data.efDomainById?.get(id) || domains.find((d) => d.id === id) || { id, nameZh: id, icon: 'brain', themeColor: '#15803D', tintBg: '#F0FDF4', borderColor: '#86EFAC' };
  }

  function getCardContent(cd) {
    const edit = customCardEdits.get(cd.id);
    if (!edit) return { title: cd.title, steps: cd.steps || [] };
    return {
      title: edit.title !== undefined ? edit.title : cd.title,
      steps: edit.stepsText !== undefined
        ? edit.stepsText.split('\n').map((s) => s.trim()).filter(Boolean)
        : (cd.steps || [])
    };
  }

  function getQuickCheckStats() {
    const counts = {};
    domains.forEach((d) => { counts[d.id] = 0; });
    let total = 0;
    for (const item of quickCheckItems) {
      if (checkedQc.has(item.id)) {
        counts[item.domainId] = (counts[item.domainId] || 0) + 1;
        total += 1;
      }
    }
    const maxCount = Math.max(0, ...Object.values(counts));
    const topDomainIds = maxCount > 0
      ? domains.filter((d) => counts[d.id] === maxCount).map((d) => d.id)
      : [];
    return { counts, total, maxCount, topDomainIds };
  }

  function getFilteredStrategies() {
    const q = keyword.trim().toLowerCase();
    return strategies.filter((st) => {
      if (activeDomains.size > 0 && !activeDomains.has(st.domainId)) return false;
      if (activeSupportType !== 'all' && st.supportType !== activeSupportType) return false;
      if (activeGrade !== 'all' && !(st.grades || []).includes(activeGrade)) return false;
      if (activeSen !== 'all' && !(st.senCategoryIds || []).includes(activeSen)) return false;
      if (q) {
        const hay = `${st.title} ${st.action} ${st.fadingCue || ''} ${st.zeroCostTip || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function getSelectedStrategies() {
    return strategies.filter((s) => selectedStrategyIds.has(s.id));
  }

  function buildPlainTextPlan() {
    const picked = getSelectedStrategies();
    const stats = getQuickCheckStats();
    const lines = [
      '【執行功能（EF）課堂支援計劃單｜Primary SEN Support Hub】',
      `場景／課題：${planMeta.topic.trim() || '（未填寫）'}`,
      `年級階段：${planMeta.gradeBand}`,
      stats.topDomainIds.length > 0
        ? `優先支援領域：${stats.topDomainIds.map((id) => getDomainObj(id).nameZh).join('、')}`
        : '優先支援領域：（未作快檢定位）',
      planMeta.focusNote.trim() ? `環境外顯化備註：${planMeta.focusNote.trim()}` : '',
      ''
    ].filter((l) => l !== '');

    lines.push('');
    if (picked.length > 0) {
      picked.forEach((s, i) => {
        const dm = getDomainObj(s.domainId);
        const typeLbl = s.supportType === 'env_adjust' ? '環境減負' : '技巧訓練';
        lines.push(`${i + 1}. [${dm.nameZh}｜${typeLbl}] ${s.title}`);
        lines.push(`   - 做法：${s.action}`);
        if (s.fadingCue) lines.push(`   - 內化／撤架訊號：${s.fadingCue}`);
        if (s.zeroCostTip) lines.push(`   - 零成本貼士：${s.zeroCostTip}`);
      });
    } else {
      lines.push('（尚未勾選 EF 支援策略）');
    }
    lines.push('', '（Zero PII 提醒：本計劃單不含任何學生全名、學號或醫療診斷紀錄）');
    return lines.join('\n');
  }

  function renderQuickCheckBody() {
    const stats = getQuickCheckStats();
    const topNames = stats.topDomainIds.map((id) => getDomainObj(id).nameZh).join('、');

    return `
      <div class="vark-obs-body">
        <div class="vark-obs-meta">
          <div class="form-hint" style="margin:0;">
            ${getIconSvg('shield')} <strong>Zero PII：</strong>純本機記憶體計算，關閉分頁即自動清除，僅作教學支持參考。
          </div>
          <button type="button" id="ef-qc-clear" class="btn btn-danger-outline btn-sm" ${stats.total === 0 ? 'disabled' : ''}>
            ${getIconSvg('trash')}一鍵清空所有勾選
          </button>
        </div>

        <div class="ef-qc-grid">
          ${domains.map((dm) => {
            const items = quickCheckItems.filter((i) => i.domainId === dm.id);
            const cnt = stats.counts[dm.id] || 0;
            return `
              <div class="vark-obs-col" style="--ch-color:${escapeAttr(dm.themeColor)};--ch-tint:${escapeAttr(dm.tintBg)};--ch-border:${escapeAttr(dm.borderColor)};">
                <div class="vark-obs-col-head">
                  <strong style="font-size:0.9rem;display:inline-flex;align-items:center;gap:0.3rem;color:var(--text-main);">${getIconSvg(dm.icon)}${escapeHtml(dm.nameZh)}</strong>
                  <span class="badge badge-neutral">${cnt}/${items.length}</span>
                </div>
                <div class="vark-obs-list">
                  ${items.map((q) => {
                    const checked = checkedQc.has(q.id);
                    return `
                      <label class="vark-obs-item ${checked ? 'is-checked' : ''}" for="${escapeAttr(q.id)}">
                        <input type="checkbox" id="${escapeAttr(q.id)}" data-ef-qc="${escapeAttr(q.id)}" ${checked ? 'checked' : ''}>
                        <span>
                          <strong class="vark-obs-text">${escapeHtml(q.text)}</strong>
                          ${q.hint ? `<span class="vark-obs-hint">${escapeHtml(q.hint)}</span>` : ''}
                        </span>
                      </label>
                    `;
                  }).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="vark-result-summary" id="ef-qc-result" aria-live="polite">
          <div class="vark-result-head">
            <div style="flex:1 1 260px;min-width:0;">
              <h4 style="margin:0 0 0.2rem;color:var(--text-main);">
                ${stats.total > 0 ? `最優先支援領域：${escapeHtml(topNames)}` : '尚未勾選課堂觀察表現'}
              </h4>
              <p class="form-hint" style="margin:0;">
                ${stats.total > 0
                  ? '建議先由「環境外顯化減負」介入，穩定後再逐步訓練自主執行技巧。'
                  : '勾選上方 12 項日常課堂表現，系統會即時繪出 6 大執行技巧卡點熱點。'}
              </p>
            </div>
            <button type="button" id="ef-apply-qc-btn" class="btn btn-primary btn-sm" ${stats.topDomainIds.length === 0 ? 'disabled' : ''}>
              ${getIconSvg('arrow-right')}一鍵篩選優先領域策略
            </button>
          </div>

          <div class="vark-meters">
            ${domains.map((dm) => {
              const cnt = stats.counts[dm.id] || 0;
              const pct = Math.round((cnt / 2) * 100);
              const isTop = stats.topDomainIds.includes(dm.id);
              return `
                <div class="vark-meter-row ${isTop ? 'is-recommended' : ''}">
                  <span class="ef-meter-label">${escapeHtml(dm.nameZh)}</span>
                  <div class="vark-meter-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${escapeAttr(dm.nameZh)} 卡點強度">
                    <div class="vark-meter-fill" style="width:${pct}%;background:${escapeAttr(dm.themeColor)};"></div>
                  </div>
                  <span class="vark-meter-val"><strong>${cnt}/2</strong> 項</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function renderCrosswalkSection() {
    const activeCat = data.categoryById.get(selectedCrosswalkSen) || categories[0];
    const cw = data.efSenById?.get(activeCat?.id) || crosswalks.find((x) => x.senId === activeCat?.id);

    return `
      <section class="card mb-3 no-print" aria-label="10 類 SEN 及 2E 與執行功能對照">
        <div class="flex-wrap-gap mb-1" style="justify-content:space-between;">
          <div>
            <h2 style="margin:0;">10 類 SEN／2E × 執行功能（EF）支援焦點</h2>
            <p class="form-hint" style="margin:0.15rem 0 0;">點選類別查看常見卡住的執行技巧與合規提醒。</p>
          </div>
        </div>

        <div class="chip-row mt-1 mb-2" role="tablist" aria-label="選擇 SEN 類別對照">
          ${categories.map((cat) => `
            <button type="button" class="chip chip-sm" role="tab" data-ef-cw-sen="${escapeAttr(cat.id)}" aria-selected="${activeCat?.id === cat.id}" aria-pressed="${activeCat?.id === cat.id}">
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
              <button type="button" id="ef-filter-by-cw-sen" class="btn btn-secondary btn-sm">
                ${getIconSvg('search')}以「${escapeHtml(activeCat.officialNameZh)}」篩選下方策略
              </button>
            </div>

            <div class="flex-wrap-gap mt-2 mb-2">
              <span class="form-hint" style="font-weight:700;">常見卡點領域：</span>
              ${(cw.keyDomains || []).map((did) => {
                const dm = getDomainObj(did);
                return `<span class="mi-pill" style="--mi-color:${escapeAttr(dm.themeColor)};--mi-tint:${escapeAttr(dm.tintBg)};--mi-border:${escapeAttr(dm.borderColor)};">${getIconSvg(dm.icon)}<span>${escapeHtml(dm.nameZh)}</span></span>`;
              }).join('')}
            </div>

            <p style="margin:0 0 0.75rem;">${escapeHtml(cw.focusSummary)}</p>

            ${renderComplianceAlerts(cw.pitfallAlerts, '執行功能支援紅線與防誤區提醒')}
          </div>
        ` : ''}
      </section>
    `;
  }

  function renderPreviewArea() {
    const area = container.querySelector('#ef-preview-area');
    if (!area) return;

    if (builderMode === 'cards') {
      const activeCards = cardTemplates.filter((c) => selectedCardIds.has(c.id)).slice(0, 4);
      area.innerHTML = `
        <div class="coop-roles-sheet" id="ef-cards-sheet">
          <div class="print-only-block mb-1" style="grid-column:1 / -1;font-size:9.5pt;color:#475569;text-align:center;">
            書桌執行技巧視覺檢核卡（A4 一頁 4 張・沿虛線剪裁貼於書桌角／筆盒）${planMeta.topic.trim() ? `｜${escapeHtml(planMeta.topic.trim())}` : ''}
          </div>
          ${activeCards.map((cd) => {
            const content = getCardContent(cd);
            return `
              <article class="coop-role-card" style="--role-color:${escapeAttr(cd.themeColor)};--role-tint:${escapeAttr(cd.tintBg)};">
                <div class="coop-role-head">
                  <span class="coop-role-icon">${getIconSvg('brain')}</span>
                  <div>
                    <h4 style="margin:0;">${escapeHtml(content.title)}</h4>
                    <span class="coop-role-sub">${escapeHtml(cd.subtitle)}</span>
                  </div>
                </div>
                <div class="coop-role-duties">
                  <ol>
                    ${content.steps.map((st) => `<li>${escapeHtml(st)}</li>`).join('')}
                  </ol>
                </div>
                <div class="coop-stem-bubble" style="margin-top:auto;">${escapeHtml(cd.selfCheck)}</div>
              </article>
            `;
          }).join('')}
          ${activeCards.length === 0 ? `<div class="empty-state" style="grid-column:1 / -1;"><p style="margin:0;">請勾選 1–4 款桌卡範本。</p></div>` : ''}
        </div>
      `;
      return;
    }

    // Mode B: A4 EF Support Plan
    const picked = getSelectedStrategies();
    const stats = getQuickCheckStats();
    area.innerHTML = `
      <div class="profile-sheet" id="ef-plan-sheet" style="--sheet-accent:#15803D;--sheet-tint:#F0FDF4;">
        <div class="dict-sheet-head">
          <div>
            <h3 style="margin:0;color:#15803D;">執行功能（EF）課堂支援計劃單（A4）</h3>
            <p style="margin:0.2rem 0 0;font-size:0.88rem;color:#475569;">
              場景／課題：<strong>${escapeHtml(planMeta.topic.trim() || '（未填寫）')}</strong>　｜　年級：<strong>${escapeHtml(planMeta.gradeBand)}</strong>
            </p>
          </div>
          <span class="badge badge-tier">已選 ${picked.length} 項策略</span>
        </div>

        ${stats.topDomainIds.length > 0 ? `
          <p style="margin:0.35rem 0 0.6rem;font-size:0.9rem;">
            <strong>快檢優先領域：</strong>${escapeHtml(stats.topDomainIds.map((id) => getDomainObj(id).nameZh).join('、'))}
          </p>
        ` : ''}

        ${planMeta.focusNote.trim() ? `<p style="margin:0.35rem 0 0.6rem;font-size:0.9rem;"><strong>環境外顯化備忘：</strong>${escapeHtml(planMeta.focusNote.trim())}</p>` : ''}

        <div class="dict-sheet-section">
          <h4>已選課堂支援策略（環境減負＋技巧訓練）</h4>
          ${picked.length > 0 ? `
            <ul style="margin:0;padding-left:1.2rem;font-size:0.88rem;">
              ${picked.map((s) => {
                const dm = getDomainObj(s.domainId);
                return `
                  <li style="margin-bottom:0.45rem;">
                    <strong>[${escapeHtml(dm.nameZh)}｜${s.supportType === 'env_adjust' ? '環境減負' : '技巧訓練'}] ${escapeHtml(s.title)}</strong>：${escapeHtml(s.action)}
                    ${s.fadingCue ? `<div style="font-size:0.82rem;color:#475569;margin-top:0.1rem;">內化／撤架訊號：${escapeHtml(s.fadingCue)}</div>` : ''}
                  </li>
                `;
              }).join('')}
            </ul>
          ` : `<p class="form-hint" style="margin:0;">尚未勾選策略。請於上方 24 項 EF 策略庫勾選心水做法。</p>`}
        </div>

        <div class="profile-sheet-footer">
          <span>小學全校參與融合教育支援平台 · 執行功能 EF 支援計劃單</span>
          <span>私隱防線：嚴守 Zero PII，請勿填入學生全名</span>
        </div>
      </div>
    `;
  }

  function render() {
    const filtered = getFilteredStrategies();
    const stats = getQuickCheckStats();
    const activeCard = cardTemplates.find((c) => c.id === activeEditCardId) || cardTemplates[0];
    const activeCardContent = activeCard ? getCardContent(activeCard) : { title: '', steps: [] };

    container.innerHTML = `
      <div class="zpd-intro-banner mb-3">
        <div class="zpd-intro-icon">${getIconSvg('brain')}</div>
        <div style="flex:1 1 280px;min-width:0;">
          <strong>${escapeHtml(note.title || '執行功能理論（EF）支援')}</strong>
          <p style="margin:0.2rem 0 0;">${escapeHtml(note.body || '')}</p>
          <div class="flex-wrap-gap mt-2 no-print">
            <a href="#teacher/zpd" class="btn btn-outline btn-sm">${getIconSvg('mountain')}連結 ZPD 鷹架與撤架 →</a>
            <a href="#teacher/crisis" class="btn btn-outline btn-sm">${getIconSvg('bolt')}連結 30 秒突發應對卡 →</a>
            <a href="#teacher/mindset" class="btn btn-outline btn-sm">${getIconSvg('sprout')}連結成長型思維讚賞 →</a>
          </div>
        </div>
      </div>

      <!-- 1. Collapsible EF 6-Domain Quick-Check -->
      <section class="card mb-3 no-print" aria-label="EF 六大執行領域課堂快檢">
        <button type="button" id="ef-qc-toggle" class="vark-obs-toggle" aria-expanded="${showQuickCheck}">
          <span class="vark-obs-toggle-title">
            ${getIconSvg('compass')}
            <span>
              <strong>EF 六大執行技巧課堂快檢（12 項・Zero PII）</strong>
              <span class="form-hint" style="display:block;margin:0.1rem 0 0;font-weight:400;">快速辨識學生最卡住的是工作記憶、抑制控制、組織計劃、任務啟動、情緒調節或自我監察。</span>
            </span>
          </span>
          <span class="flex-wrap-gap">
            <span class="badge badge-tier">已勾選 ${stats.total} / ${quickCheckItems.length} 項</span>
            <span class="accordion-chevron">${getIconSvg('chevron')}</span>
          </span>
        </button>

        <div id="ef-qc-panel" ${showQuickCheck ? '' : 'hidden'}>
          ${renderQuickCheckBody()}
        </div>
      </section>

      <!-- 2. 10 SEN/2E Crosswalk -->
      ${renderCrosswalkSection()}

      <!-- 3. 24-Strategy Library -->
      <section id="ef-library-section" class="mb-3" aria-label="24 項執行功能課堂實戰策略庫">
        <div class="flex-wrap-gap mb-2" style="justify-content:space-between;">
          <div>
            <h2 style="margin:0;">執行功能課堂支援策略庫（共 ${strategies.length} 項）</h2>
            <p class="form-hint" style="margin:0.15rem 0 0;">區分「環境減負（外顯化）」與「技巧訓練（逐步內化）」，勾選即可納入下方 A4 支援計劃單。</p>
          </div>
        </div>

        <section class="filter-panel no-print" aria-label="EF 策略篩選條件">
          <div class="filter-track">
            <div class="filter-track-header">
              <span class="filter-track-label">執行功能領域（可複選）</span>
              <div class="chip-row" role="group" aria-label="EF 領域">
                <button type="button" class="chip chip-sm" data-ef-dom="all" aria-pressed="${activeDomains.size === 0}">全部領域 (${strategies.length})</button>
                ${domains.map((dm) => `
                  <button type="button" class="chip chip-sm" data-ef-dom="${escapeAttr(dm.id)}" aria-pressed="${activeDomains.has(dm.id)}">
                    ${getIconSvg(dm.icon)}<span>${escapeHtml(dm.nameZh)}</span>
                  </button>
                `).join('')}
              </div>
            </div>
            <div class="filter-track-header mt-1">
              <span class="filter-track-label">支援取向</span>
              <div class="chip-row" role="group" aria-label="支援類型">
                <button type="button" class="chip chip-sm" data-ef-type="all" aria-pressed="${activeSupportType === 'all'}">全部類型</button>
                <button type="button" class="chip chip-sm" data-ef-type="env_adjust" aria-pressed="${activeSupportType === 'env_adjust'}">環境減負（外顯化）</button>
                <button type="button" class="chip chip-sm" data-ef-type="explicit_teach" aria-pressed="${activeSupportType === 'explicit_teach'}">技巧訓練（自主內化）</button>
              </div>
            </div>
          </div>

          <div class="filter-track">
            <div class="grid-3">
              <div class="form-field" style="margin-bottom:0;">
                <span class="filter-track-label" style="display:block;margin-bottom:0.35rem;">年級範圍</span>
                <div class="chip-row" role="group" aria-label="年級">
                  <button type="button" class="chip chip-sm" data-ef-grade="all" aria-pressed="${activeGrade === 'all'}">全部</button>
                  <button type="button" class="chip chip-sm" data-ef-grade="P1-P3" aria-pressed="${activeGrade === 'P1-P3'}">P1-P3</button>
                  <button type="button" class="chip chip-sm" data-ef-grade="P4-P6" aria-pressed="${activeGrade === 'P4-P6'}">P4-P6</button>
                </div>
              </div>
              <div class="form-field" style="margin-bottom:0;">
                <label for="ef-sen-select">SEN／2E 類別篩選</label>
                <select id="ef-sen-select" class="select">
                  <option value="all" ${activeSen === 'all' ? 'selected' : ''}>全部 SEN／2E 類別</option>
                  ${categories.map((c) => `<option value="${escapeAttr(c.id)}" ${activeSen === c.id ? 'selected' : ''}>${escapeHtml(c.officialNameZh)}</option>`).join('')}
                </select>
              </div>
              <div class="form-field" style="margin-bottom:0;">
                <label for="ef-search">關鍵字搜尋</label>
                <div class="search-input-wrap">
                  ${getIconSvg('search')}
                  <input id="ef-search" type="search" class="input input-search" placeholder="如：書包、泊車區、倒數、B 計劃…" value="${escapeAttr(keyword)}">
                </div>
              </div>
            </div>
          </div>
        </section>

        <div class="results-meta no-print">
          <span>目前顯示 <strong>${filtered.length}</strong> 項 EF 策略（已勾選 <strong>${selectedStrategyIds.size}</strong> 項加入下方計劃單）</span>
          ${(activeDomains.size > 0 || activeSupportType !== 'all' || activeGrade !== 'all' || activeSen !== 'all' || keyword) ? `
            <button type="button" id="ef-reset-filters" class="btn btn-outline btn-sm">${getIconSvg('refresh')}重設篩選</button>
          ` : ''}
        </div>

        ${filtered.length > 0 ? `
          <div class="zpd-stage-grid">
            ${filtered.map((st) => {
              const dm = getDomainObj(st.domainId);
              const checked = selectedStrategyIds.has(st.id);
              return `
                <article class="diff-card ${checked ? 'is-selected' : ''}">
                  <label class="diff-card-check" for="ef-${escapeAttr(st.id)}">
                    <input type="checkbox" id="ef-${escapeAttr(st.id)}" data-ef-pick="${escapeAttr(st.id)}" ${checked ? 'checked' : ''}>
                    <span class="diff-card-title">${escapeHtml(st.title)}</span>
                  </label>
                  <div class="cat-badges mb-1">
                    <span class="mi-pill" style="--mi-color:${escapeAttr(dm.themeColor)};--mi-tint:${escapeAttr(dm.tintBg)};--mi-border:${escapeAttr(dm.borderColor)};">${getIconSvg(dm.icon)}<span>${escapeHtml(dm.nameZh)}</span></span>
                    <span class="badge ${st.supportType === 'env_adjust' ? 'badge-standard' : 'badge-tier'}">${st.supportType === 'env_adjust' ? '環境減負' : '技巧訓練'}</span>
                    ${(st.grades || []).map((g) => `<span class="badge badge-neutral">${escapeHtml(g)}</span>`).join('')}
                  </div>
                  <p style="margin:0 0 0.45rem;font-size:0.92rem;">${escapeHtml(st.action)}</p>
                  ${st.fadingCue ? `<div class="zpd-fading-cue mb-1"><strong>撤架／內化訊號：</strong>${escapeHtml(st.fadingCue)}</div>` : ''}
                  ${st.zeroCostTip ? `<div class="zero-cost-tip"><strong>零成本貼士：</strong>${escapeHtml(st.zeroCostTip)}</div>` : ''}
                </article>
              `;
            }).join('')}
          </div>
        ` : `<div class="empty-state"><p style="margin:0;">暫無符合篩選條件的 EF 策略。</p></div>`}
      </section>

      <!-- 4. Dual-mode Printer: 4-up Desk Checklists & A4 EF Support Plan -->
      <section id="ef-builder-section" aria-label="書桌執行技巧檢核卡及支援計劃單生成器">
        <div class="flex-wrap-gap mb-2" style="justify-content:space-between;">
          <div>
            <h2 style="margin:0;">書桌執行技巧檢核卡＆EF 支援計劃單（雙 PDF 模式）</h2>
            <p class="form-hint" style="margin:0.15rem 0 0;">可製作「A4 一頁 4 張虛線可剪裁書桌小卡 PDF」或「A4 教師 EF 支援計劃單 PDF」。</p>
          </div>
        </div>

        ${renderZeroPiiBanner('ef-clear-all')}
        ${renderPreviewJumpBar('ef-preview-area', '查看即時 A4 預覽 ↓')}

        <div class="builder-layout">
          <section class="card tool-form-panel no-print" aria-label="EF 檢核卡與計劃單設定">
            <div class="form-field">
              <label>切換 PDF 模式</label>
              <div class="role-pill-group" role="group" aria-label="切換 EF PDF 模式" style="width:100%;">
                <button type="button" class="role-pill" data-ef-mode="cards" aria-pressed="${builderMode === 'cards'}">模式 A：4 張書桌檢核卡</button>
                <button type="button" class="role-pill" data-ef-mode="plan" aria-pressed="${builderMode === 'plan'}">模式 B：A4 支援計劃單</button>
              </div>
            </div>

            <div class="grid-2">
              <div class="form-field">
                <label for="ef-topic">班級／課題名稱（選填）</label>
                <input id="ef-topic" class="input" type="text" maxlength="60" placeholder="例如：小三下學期課堂常規" value="${escapeAttr(planMeta.topic)}">
              </div>
              <div class="form-field">
                <label for="ef-grade">年級階段</label>
                <select id="ef-grade" class="select">
                  <option value="P1-P3 初小" ${planMeta.gradeBand === 'P1-P3 初小' ? 'selected' : ''}>P1-P3 初小</option>
                  <option value="P4-P6 高小" ${planMeta.gradeBand === 'P4-P6 高小' ? 'selected' : ''}>P4-P6 高小</option>
                  <option value="P1-P6 全校通用" ${planMeta.gradeBand === 'P1-P6 全校通用' ? 'selected' : ''}>P1-P6 全校通用</option>
                </select>
              </div>
            </div>

            ${builderMode === 'cards' ? `
              <div class="form-field">
                <label>選擇要製作 PDF 的檢核卡（最多 4 張，已選 ${selectedCardIds.size} / 4）</label>
                <div class="chip-row mb-1">
                  ${cardTemplates.map((cd) => `
                    <button type="button" class="chip chip-sm" data-ef-card-toggle="${escapeAttr(cd.id)}" aria-pressed="${selectedCardIds.has(cd.id)}">${escapeHtml(cd.title)}</button>
                  `).join('')}
                </div>
              </div>
              ${activeCard ? `
                <div class="form-field">
                  <label for="ef-card-title-edit">微調檢核卡內容（點選切換編輯對象）</label>
                  <div class="chip-row mb-1">
                    ${cardTemplates.filter((cd) => selectedCardIds.has(cd.id)).map((cd) => `
                      <button type="button" class="chip chip-sm" style="min-height:34px;font-size:0.78rem;" data-ef-card-tab="${escapeAttr(cd.id)}" aria-pressed="${activeEditCardId === cd.id}">${escapeHtml(cd.title)}</button>
                    `).join('')}
                  </div>
                  <input id="ef-card-title-edit" class="input mb-1" type="text" maxlength="40" value="${escapeAttr(activeCardContent.title)}" aria-label="檢核卡標題">
                  <textarea id="ef-card-steps-edit" class="textarea" style="min-height:84px;" aria-label="檢核卡步驟（每行一步）">${escapeHtml(activeCardContent.steps.join('\n'))}</textarea>
                </div>
              ` : ''}
            ` : `
              <div class="form-field">
                <label for="ef-focus-note">環境外顯化備忘（勿填學生姓名）</label>
                <textarea id="ef-focus-note" class="textarea" style="min-height:72px;" maxlength="160" placeholder="例如：座位貼雙色L型功課夾提示；派紙後 60 秒內優先陪做第 1 題">${escapeHtml(planMeta.focusNote)}</textarea>
              </div>
            `}

            <div class="flex-wrap-gap">
              <button type="button" id="ef-copy-btn" class="btn btn-secondary btn-sm">${getIconSvg('copy')}一鍵複製純文字</button>
              <button type="button" id="ef-print-btn" class="btn btn-primary btn-sm">
                ${getIconSvg('file-pdf')}${builderMode === 'cards' ? '製作 A4 書桌檢核卡 PDF（一頁 4 張）' : '製作 A4 支援計劃單 PDF'}
              </button>
            </div>
            <div id="ef-copy-feedback" class="copy-toast" role="status" aria-live="polite" hidden></div>
          </section>

          <section class="preview-sticky" aria-label="EF 即時 A4 PDF 預覽">
            <div class="flex-wrap-gap mb-1 no-print" style="justify-content:space-between;">
              <strong style="color:var(--text-main);">${builderMode === 'cards' ? '即時預覽：A4 一頁 4 張可剪裁檢核卡' : '即時預覽：A4 EF 課堂支援計劃單'}</strong>
              ${renderBackToFormButton('#ef-builder-section .tool-form-panel')}
            </div>
            <div id="ef-preview-area"></div>
          </section>
        </div>
      </section>
    `;

    renderPreviewArea();
    bindPreviewJumpBars(container);
    bindEvents();
  }

  function refreshQcOnly() {
    const panel = container.querySelector('#ef-qc-panel');
    const toggle = container.querySelector('#ef-qc-toggle');
    if (toggle) {
      const badge = toggle.querySelector('.badge-tier');
      if (badge) badge.textContent = `已勾選 ${checkedQc.size} / ${quickCheckItems.length} 項`;
    }
    if (panel) {
      panel.innerHTML = renderQuickCheckBody();
      bindQcEvents();
    }
    renderPreviewArea();
  }

  function bindQcEvents() {
    container.querySelectorAll('[data-ef-qc]').forEach((box) => {
      box.addEventListener('change', () => {
        const id = box.dataset.efQc;
        if (box.checked) checkedQc.add(id);
        else checkedQc.delete(id);
        refreshQcOnly();
      });
    });
    const clearQc = container.querySelector('#ef-qc-clear');
    if (clearQc) {
      clearQc.addEventListener('click', () => {
        checkedQc.clear();
        refreshQcOnly();
        announce('已清空 EF 課堂快檢勾選');
      });
    }
    const applyQc = container.querySelector('#ef-apply-qc-btn');
    if (applyQc) {
      applyQc.addEventListener('click', () => {
        const { topDomainIds } = getQuickCheckStats();
        if (topDomainIds.length === 0) return;
        activeDomains.clear();
        topDomainIds.forEach((id) => activeDomains.add(id));
        render();
        const lib = container.querySelector('#ef-library-section');
        if (lib) lib.scrollIntoView({ behavior: 'smooth', block: 'start' });
        announce('已套用優先支援的 EF 領域策略');
      });
    }
  }

  function bindEvents() {
    const qcToggle = container.querySelector('#ef-qc-toggle');
    if (qcToggle) {
      qcToggle.addEventListener('click', () => {
        showQuickCheck = !showQuickCheck;
        qcToggle.setAttribute('aria-expanded', showQuickCheck ? 'true' : 'false');
        const panel = container.querySelector('#ef-qc-panel');
        if (panel) panel.hidden = !showQuickCheck;
      });
    }
    bindQcEvents();

    container.querySelectorAll('[data-ef-cw-sen]').forEach((btn) => {
      btn.addEventListener('click', () => { selectedCrosswalkSen = btn.dataset.efCwSen; render(); });
    });
    const cwFilterBtn = container.querySelector('#ef-filter-by-cw-sen');
    if (cwFilterBtn) {
      cwFilterBtn.addEventListener('click', () => {
        activeSen = selectedCrosswalkSen;
        render();
        const lib = container.querySelector('#ef-library-section');
        if (lib) lib.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }

    container.querySelectorAll('[data-ef-dom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.efDom;
        if (id === 'all') activeDomains.clear();
        else if (activeDomains.has(id)) activeDomains.delete(id);
        else activeDomains.add(id);
        render();
      });
    });
    container.querySelectorAll('[data-ef-type]').forEach((btn) => {
      btn.addEventListener('click', () => { activeSupportType = btn.dataset.efType; render(); });
    });
    container.querySelectorAll('[data-ef-grade]').forEach((btn) => {
      btn.addEventListener('click', () => { activeGrade = btn.dataset.efGrade; render(); });
    });
    const senSel = container.querySelector('#ef-sen-select');
    if (senSel) senSel.addEventListener('change', () => { activeSen = senSel.value; render(); });
    const searchEl = container.querySelector('#ef-search');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        keyword = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = container.querySelector('#ef-search');
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch {}
        }
      });
    }
    const resetBtn = container.querySelector('#ef-reset-filters');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        activeDomains.clear();
        activeSupportType = 'all';
        activeGrade = 'all';
        activeSen = 'all';
        keyword = '';
        render();
      });
    }

    container.querySelectorAll('[data-ef-pick]').forEach((box) => {
      box.addEventListener('change', () => {
        const id = box.dataset.efPick;
        if (box.checked) selectedStrategyIds.add(id);
        else selectedStrategyIds.delete(id);
        const card = box.closest('.diff-card');
        if (card) card.classList.toggle('is-selected', box.checked);
        const meta = container.querySelector('.results-meta span strong:last-of-type');
        if (meta) meta.textContent = String(selectedStrategyIds.size);
        renderPreviewArea();
      });
    });

    container.querySelectorAll('[data-ef-mode]').forEach((btn) => {
      btn.addEventListener('click', () => { builderMode = btn.dataset.efMode; render(); });
    });
    container.querySelectorAll('[data-ef-card-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.efCardToggle;
        if (selectedCardIds.has(id)) selectedCardIds.delete(id);
        else if (selectedCardIds.size < 4) selectedCardIds.add(id);
        if (!selectedCardIds.has(activeEditCardId)) {
          activeEditCardId = [...selectedCardIds][0] || cardTemplates[0]?.id || '';
        }
        render();
      });
    });
    container.querySelectorAll('[data-ef-card-tab]').forEach((btn) => {
      btn.addEventListener('click', () => { activeEditCardId = btn.dataset.efCardTab; render(); });
    });

    const editTitle = container.querySelector('#ef-card-title-edit');
    if (editTitle) {
      editTitle.addEventListener('input', () => {
        const prev = customCardEdits.get(activeEditCardId) || {};
        customCardEdits.set(activeEditCardId, { ...prev, title: editTitle.value });
        renderPreviewArea();
      });
    }
    const editSteps = container.querySelector('#ef-card-steps-edit');
    if (editSteps) {
      editSteps.addEventListener('input', () => {
        const prev = customCardEdits.get(activeEditCardId) || {};
        customCardEdits.set(activeEditCardId, { ...prev, stepsText: editSteps.value });
        renderPreviewArea();
      });
    }

    const bindMeta = (sel, key) => {
      const el = container.querySelector(sel);
      if (!el) return;
      const fn = () => { planMeta[key] = el.value; renderPreviewArea(); };
      el.addEventListener('input', fn);
      el.addEventListener('change', fn);
    };
    bindMeta('#ef-topic', 'topic');
    bindMeta('#ef-grade', 'gradeBand');
    bindMeta('#ef-focus-note', 'focusNote');

    const copyBtn = container.querySelector('#ef-copy-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const ok = await copyTextToClipboard(buildPlainTextPlan());
        const fb = container.querySelector('#ef-copy-feedback');
        if (fb) {
          fb.hidden = false;
          fb.textContent = ok ? '已複製 EF 支援計劃單純文字！' : '瀏覽器未能自動複製，請改用製作 A4 PDF。';
          setTimeout(() => { fb.hidden = true; }, 4000);
        }
        announce(ok ? '已複製 EF 計劃單文字' : '複製失敗');
      });
    }
    const printBtn = container.querySelector('#ef-print-btn');
    if (printBtn) {
      printBtn.addEventListener('click', () => {
        exportScopedPdf(builderMode === 'cards' ? 'ef-cards-4up' : 'ef-plan-a4', { triggerButton: printBtn });
      });
    }
    const clearAllBtn = container.querySelector('#ef-clear-all');
    if (clearAllBtn) {
      clearAllBtn.addEventListener('click', () => {
        checkedQc.clear();
        selectedStrategyIds.clear();
        customCardEdits.clear();
        planMeta = createEmptyPlanMeta();
        selectedCardIds.clear();
        cardTemplates.slice(0, 4).forEach((c) => selectedCardIds.add(c.id));
        activeEditCardId = cardTemplates[0]?.id || '';
        render();
        announce('已清空執行功能支援工具的全部輸入');
      });
    }
  }

  render();
}
