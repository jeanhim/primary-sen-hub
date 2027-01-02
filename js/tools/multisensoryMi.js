/**
 * multisensoryMi.js — 3-Panel Hub for #teacher/vark
 *   Panel 1 (vark): VARK 觀察與多感官策略（保留原有 renderVarkClassroom）
 *   Panel 2 (og):   Orton-Gillingham（VAKT 四感官）語文與基礎微操練庫（16 項）
 *   Panel 3 (mi):   Howard Gardner 8 大多元智能對照 ＋ 學生友善作業選單（Choice Board）生成器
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
import { renderVarkClassroom } from './varkClassroom.js';

const VAKT_META = [
  { key: 'V', label: 'V 視覺' },
  { key: 'A', label: 'A 聽覺' },
  { key: 'K', label: 'K 動覺' },
  { key: 'T', label: 'T 觸覺' }
];

export function renderMultisensoryMiHub(container, ctx) {
  const { data, params } = ctx;
  const miData = data.multisensoryMiData || {};
  const ogSubjects = miData.ogSubjects || [];
  const ogDrills = miData.ogDrills || [];
  const intelligences = miData.intelligences || [];
  const senCrosswalk = miData.senMiCrosswalk || [];
  const categories = data.senData?.categories || [];

  const paramPanel = params?.get('panel') || 'vark';
  let activePanel = ['vark', 'og', 'mi'].includes(paramPanel) ? paramPanel : 'vark';

  const paramSen = params?.get('sen') || '';
  const validParamSen = paramSen && data.categoryById?.has(paramSen) ? paramSen : '';

  // OG panel state
  let ogSubjectFilter = 'all';
  let ogGradeFilter = 'all';
  let ogSenFilter = validParamSen || 'all';
  let ogKeyword = '';

  // MI panel state (pure in-memory Zero PII)
  let selectedMiSen = validParamSen || (categories.some((c) => c.id === 'spld') ? 'spld' : (categories[0]?.id || 'spld'));
  let cbLayout = '2x2'; // '2x2' (4 slots) | '3x2' (6 slots)
  let cbMiFilter = 'all';
  let cbMeta = createEmptyCbMeta();
  // Default 4 student-friendly slots covering diverse intelligences
  let cbSlots = buildDefaultSlots();

  function createEmptyCbMeta() {
    return {
      topic: '',
      gradeBand: 'P1-P3 初小',
      ruleText: '請從以下任務自由挑選 1–2 格完成，並於完成後在方格內打 ✓。'
    };
  }

  function buildDefaultSlots() {
    const defaults = [
      { miId: 'linguistic', promptId: 'mi-ling-1' },
      { miId: 'spatial', promptId: 'mi-spa-1' },
      { miId: 'kinesthetic', promptId: 'mi-kin-1' },
      { miId: 'logical', promptId: 'mi-log-1' }
    ];
    const out = [];
    for (const d of defaults) {
      const mi = data.miIntelligenceById?.get(d.miId);
      const pr = mi?.classroomPrompts?.find((p) => p.id === d.promptId);
      if (mi && pr) {
        out.push({
          id: pr.id,
          miId: mi.id,
          title: pr.title,
          studentTask: pr.studentTask,
          senFriendlyNote: pr.senFriendlyNote || ''
        });
      }
    }
    return out;
  }

  function getMaxSlots() {
    return cbLayout === '3x2' ? 6 : 4;
  }

  function getAllPrompts() {
    const list = [];
    for (const mi of intelligences) {
      for (const p of (mi.classroomPrompts || [])) {
        list.push({ ...p, miId: mi.id, miObj: mi });
      }
    }
    return list;
  }

  function getFilteredOgDrills() {
    const q = ogKeyword.trim().toLowerCase();
    return ogDrills.filter((d) => {
      if (ogSubjectFilter !== 'all' && d.subjectId !== ogSubjectFilter) return false;
      if (ogGradeFilter !== 'all' && !(d.grades || []).includes(ogGradeFilter)) return false;
      if (ogSenFilter !== 'all' && !(d.senCategoryIds || []).includes(ogSenFilter)) return false;
      if (q) {
        const hay = `${d.title} ${d.targetSkill} ${d.vaktSteps?.V || ''} ${d.vaktSteps?.A || ''} ${d.vaktSteps?.K || ''} ${d.vaktSteps?.T || ''} ${d.zeroCostTip || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderSwitcher() {
    const tabs = [
      { id: 'vark', label: '① VARK 觀察與多感官策略', icon: 'eye' },
      { id: 'og', label: `② OG-VAKT 四感官語文操練 (${ogDrills.length})`, icon: 'zap' },
      { id: 'mi', label: '③ Gardner 多元智能與作業選單', icon: 'palette' }
    ];
    return `
      <nav class="inner-panel-bar no-print mb-3" role="tablist" aria-label="多感官與多元智能子模組">
        ${tabs.map((t) => `
          <button type="button" class="inner-panel-btn" role="tab" data-ms-panel="${escapeAttr(t.id)}" aria-selected="${activePanel === t.id}">
            ${getIconSvg(t.icon)}<span>${escapeHtml(t.label)}</span>
          </button>
        `).join('')}
      </nav>
    `;
  }

  function renderOgPanel(mount) {
    const note = miData.ogPedagogyNote || {};
    const filtered = getFilteredOgDrills();

    mount.innerHTML = `
      <div class="zpd-intro-banner mb-3">
        <div class="zpd-intro-icon">${getIconSvg('zap')}</div>
        <div style="flex:1 1 280px;min-width:0;">
          <strong>${escapeHtml(note.title || 'Orton-Gillingham 多感官教學（V-A-K-T）')}</strong>
          <p style="margin:0.2rem 0 0;">${escapeHtml(note.body || '')}</p>
        </div>
      </div>

      <section class="filter-panel no-print" aria-label="OG-VAKT 四感官操練篩選條件">
        <div class="filter-track">
          <div class="filter-track-header">
            <span class="filter-track-label">科目／領域</span>
            <div class="chip-row" role="group" aria-label="科目篩選">
              <button type="button" class="chip chip-sm" data-og-sub="all" aria-pressed="${ogSubjectFilter === 'all'}">全部 (${ogDrills.length})</button>
              ${ogSubjects.map((s) => `
                <button type="button" class="chip chip-sm" data-og-sub="${escapeAttr(s.id)}" aria-pressed="${ogSubjectFilter === s.id}">${escapeHtml(s.labelZh)}</button>
              `).join('')}
            </div>
          </div>
          <div class="filter-track-header mt-1">
            <span class="filter-track-label">年級範圍</span>
            <div class="chip-row" role="group" aria-label="年級篩選">
              <button type="button" class="chip chip-sm" data-og-grade="all" aria-pressed="${ogGradeFilter === 'all'}">全部</button>
              <button type="button" class="chip chip-sm" data-og-grade="P1-P3" aria-pressed="${ogGradeFilter === 'P1-P3'}">P1-P3 初小</button>
              <button type="button" class="chip chip-sm" data-og-grade="P4-P6" aria-pressed="${ogGradeFilter === 'P4-P6'}">P4-P6 高小</button>
            </div>
          </div>
        </div>

        <div class="filter-track">
          <div class="grid-2">
            <div class="form-field" style="margin-bottom:0;">
              <label for="og-sen-select">SEN／2E 類別篩選</label>
              <select id="og-sen-select" class="select">
                <option value="all" ${ogSenFilter === 'all' ? 'selected' : ''}>全部 SEN／2E 類別</option>
                ${categories.map((c) => `<option value="${escapeAttr(c.id)}" ${ogSenFilter === c.id ? 'selected' : ''}>${escapeHtml(c.officialNameZh)}</option>`).join('')}
              </select>
            </div>
            <div class="form-field" style="margin-bottom:0;">
              <label for="og-search">關鍵字搜尋</label>
              <div class="search-input-wrap">
                ${getIconSvg('search')}
                <input id="og-search" type="search" class="input input-search" placeholder="如：部首、Phonics、十格陣、分數牆…" value="${escapeAttr(ogKeyword)}">
              </div>
            </div>
          </div>
        </div>
      </section>

      <div class="results-meta no-print">
        <span>共找到 <strong>${filtered.length}</strong> 項 V-A-K-T 四感官同步微操練</span>
        ${(ogSubjectFilter !== 'all' || ogGradeFilter !== 'all' || ogSenFilter !== 'all' || ogKeyword) ? `
          <button type="button" id="og-reset-filters" class="btn btn-outline btn-sm">${getIconSvg('refresh')}重設篩選</button>
        ` : ''}
      </div>

      ${filtered.length > 0 ? `
        <div class="zpd-stage-grid">
          ${filtered.map((d) => {
            const subLabel = ogSubjects.find((s) => s.id === d.subjectId)?.labelZh || d.subjectId;
            const senLabels = (d.senCategoryIds || []).map((id) => data.categoryById.get(id)?.officialNameZh).filter(Boolean).slice(0, 3);
            return `
              <article class="diff-card">
                <div class="cat-badges mb-1">
                  <span class="badge badge-neutral">${escapeHtml(subLabel)}</span>
                  ${(d.grades || []).map((g) => `<span class="badge badge-neutral">${escapeHtml(g)}</span>`).join('')}
                  ${senLabels.map((lbl) => `<span class="badge badge-tier">${escapeHtml(lbl)}</span>`).join('')}
                </div>
                <h3 style="margin:0 0 0.2rem;font-size:1.02rem;color:var(--text-main);">${escapeHtml(d.title)}</h3>
                <p class="form-hint" style="margin:0 0 0.65rem;"><strong>目標技能：</strong>${escapeHtml(d.targetSkill)}</p>

                <div class="og-vakt-grid mb-1">
                  ${VAKT_META.map((m) => `
                    <div class="og-vakt-cell og-vakt-${m.key.toLowerCase()}">
                      <span class="og-vakt-tag">${escapeHtml(m.label)}</span>
                      <p>${escapeHtml(d.vaktSteps?.[m.key] || '')}</p>
                    </div>
                  `).join('')}
                </div>

                ${d.sensoryAlternative ? `<div class="zpd-fading-cue mb-1"><strong>SEN 感官替代：</strong>${escapeHtml(d.sensoryAlternative)}</div>` : ''}
                ${d.zeroCostTip ? `<div class="zero-cost-tip"><strong>零成本貼士：</strong>${escapeHtml(d.zeroCostTip)}</div>` : ''}
              </article>
            `;
          }).join('')}
        </div>
      ` : `<div class="empty-state"><p style="margin:0;">暫無符合篩選條件的四感官操練，請試重設篩選。</p></div>`}
    `;

    mount.querySelectorAll('[data-og-sub]').forEach((btn) => {
      btn.addEventListener('click', () => { ogSubjectFilter = btn.dataset.ogSub; renderOgPanel(mount); });
    });
    mount.querySelectorAll('[data-og-grade]').forEach((btn) => {
      btn.addEventListener('click', () => { ogGradeFilter = btn.dataset.ogGrade; renderOgPanel(mount); });
    });
    const senSel = mount.querySelector('#og-sen-select');
    if (senSel) senSel.addEventListener('change', () => { ogSenFilter = senSel.value; renderOgPanel(mount); });
    const searchEl = mount.querySelector('#og-search');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        ogKeyword = e.target.value;
        const pos = e.target.selectionStart;
        renderOgPanel(mount);
        const next = mount.querySelector('#og-search');
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch {}
        }
      });
    }
    const resetBtn = mount.querySelector('#og-reset-filters');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        ogSubjectFilter = 'all';
        ogGradeFilter = 'all';
        ogSenFilter = 'all';
        ogKeyword = '';
        renderOgPanel(mount);
      });
    }
  }

  function buildChoiceBoardPlainText() {
    const lines = [
      '【多元智能作業選單 Choice Board｜Primary SEN Support Hub】',
      `課題／單元：${cbMeta.topic.trim() || '（未填寫）'}`,
      `年級階段：${cbMeta.gradeBand}　｜　版面：${cbLayout === '3x2' ? '3×2 六宮格' : '2×2 四宮格'}`,
      `完成規則：${cbMeta.ruleText.trim() || '請自由選擇任務完成'}`,
      ''
    ];
    cbSlots.slice(0, getMaxSlots()).forEach((slot, idx) => {
      const mi = data.miIntelligenceById?.get(slot.miId);
      lines.push(`□ 格 ${idx + 1} [${mi ? mi.nameZh : ''}] ${slot.title}`);
      lines.push(`   ${slot.studentTask}`);
    });
    lines.push('', '（Zero PII 提醒：本作業選單不含任何學生全名或個人資料）');
    return lines.join('\n');
  }

  function updateChoiceBoardPreview(mount) {
    const sheet = mount.querySelector('#mi-choice-sheet');
    if (!sheet) return;
    const maxSlots = getMaxSlots();
    const activeSlots = cbSlots.slice(0, maxSlots);

    sheet.innerHTML = `
      <div class="mi-sheet-head">
        <div>
          <h3 style="margin:0;color:var(--sheet-accent, #15803D);">多元表達／作業選單（Choice Board）</h3>
          <p style="margin:0.2rem 0 0;font-size:0.9rem;color:#334155;">
            課題：<strong>${escapeHtml(cbMeta.topic.trim() || '（請填寫課題／單元）')}</strong>　｜　年級：<strong>${escapeHtml(cbMeta.gradeBand)}</strong>
          </p>
        </div>
        <span class="badge badge-standard">${cbLayout === '3x2' ? '3×2 六宮格' : '2×2 四宮格'}</span>
      </div>

      <div class="mi-sheet-rule">
        <strong>任務規則：</strong>${escapeHtml(cbMeta.ruleText.trim() || '請從以下任務自由挑選完成，並於選做方格打 ✓。')}
      </div>

      <div class="mi-choice-grid ${cbLayout === '3x2' ? 'grid-3x2' : 'grid-2x2'}">
        ${activeSlots.map((slot, idx) => {
          const mi = data.miIntelligenceById?.get(slot.miId);
          const color = mi?.themeColor || '#15803D';
          const tint = mi?.tintBg || '#F0FDF4';
          const border = mi?.borderColor || '#86EFAC';
          return `
            <div class="mi-choice-tile" style="--mi-color:${escapeAttr(color)};--mi-tint:${escapeAttr(tint)};--mi-border:${escapeAttr(border)};">
              <div class="mi-choice-tile-head">
                <span class="mi-pill">${getIconSvg(mi?.icon || 'sparkles')}<span>${escapeHtml(mi?.nameZh || '多元任務')}</span></span>
                <span class="mi-tile-num">格 ${idx + 1}</span>
              </div>
              <h4 class="mi-choice-title">${escapeHtml(slot.title)}</h4>
              <p class="mi-choice-desc">${escapeHtml(slot.studentTask)}</p>
              <div class="mi-choice-check">
                <span class="mi-checkbox-box" aria-hidden="true"></span>
                <span>我選做這一格！</span>
              </div>
            </div>
          `;
        }).join('')}
        ${Array.from({ length: Math.max(0, maxSlots - activeSlots.length) }).map((_, i) => `
          <div class="mi-choice-tile is-empty">
            <span class="form-hint">（空位 ${activeSlots.length + i + 1}：請從左側任務庫點選加入）</span>
          </div>
        `).join('')}
      </div>

      <div class="profile-sheet-footer mt-2">
        <span>學生姓名／班別：____________　日期：________</span>
        <span>小學全校參與融合教育支援平台 · 多元智能作業選單</span>
      </div>
    `;
  }

  function renderMiPanel(mount) {
    const note = miData.miPedagogyNote || {};
    const activeCat = data.categoryById.get(selectedMiSen) || categories[0];
    const cw = data.miSenById?.get(activeCat?.id) || senCrosswalk.find((x) => x.senId === activeCat?.id);
    const maxSlots = getMaxSlots();
    const visibleSlots = cbSlots.slice(0, maxSlots);
    const selectedIdSet = new Set(visibleSlots.map((s) => s.id));
    const allPrompts = getAllPrompts().filter((p) => cbMiFilter === 'all' || p.miId === cbMiFilter);

    mount.innerHTML = `
      <div class="zpd-intro-banner mb-3">
        <div class="zpd-intro-icon">${getIconSvg('palette')}</div>
        <div style="flex:1 1 280px;min-width:0;">
          <strong>${escapeHtml(note.title || 'Howard Gardner 多元智能理論')}</strong>
          <p style="margin:0.2rem 0 0;">${escapeHtml(note.body || '')}</p>
        </div>
      </div>

      <section class="card mb-3 no-print" aria-label="10 類 SEN 及 2E 與多元智能潛能發掘">
        <h2 style="margin:0 0 0.25rem;">10 類 SEN／2E × 8 大智能「發掘優勢潛能」對照</h2>
        <p class="form-hint" style="margin:0 0 0.75rem;">從「補弱」轉向「揚長」，發掘每位學生常被純紙筆測驗掩蓋的亮點。</p>

        <div class="chip-row mb-2" role="tablist" aria-label="選擇 SEN 類別">
          ${categories.map((cat) => `
            <button type="button" class="chip chip-sm" role="tab" data-mi-cw-sen="${escapeAttr(cat.id)}" aria-selected="${activeCat?.id === cat.id}" aria-pressed="${activeCat?.id === cat.id}">
              ${getIconSvg(cat.icon)}<span>${escapeHtml(cat.officialNameZh)}</span>
            </button>
          `).join('')}
        </div>

        ${activeCat && cw ? `
          <div class="vark-sen-card" style="--cat-color:${escapeAttr(activeCat.themeColor || '#15803D')};">
            <div class="flex-wrap-gap mb-1" style="align-items:center;">
              <h3 style="margin:0;">${escapeHtml(activeCat.officialNameZh)}</h3>
              ${render2eBadge(activeCat)}
            </div>
            <div class="flex-wrap-gap mb-2">
              <span class="form-hint" style="font-weight:700;">常見易被忽略的優勢智能：</span>
              ${(cw.oftenOverlookedStrengths || []).map((id) => {
                const mi = data.miIntelligenceById?.get(id);
                if (!mi) return '';
                return `<span class="mi-pill" style="--mi-color:${escapeAttr(mi.themeColor)};--mi-tint:${escapeAttr(mi.tintBg)};--mi-border:${escapeAttr(mi.borderColor)};">${getIconSvg(mi.icon)}<span>${escapeHtml(mi.nameZh)}</span></span>`;
              }).join('')}
            </div>
            <p style="margin:0 0 0.65rem;">${escapeHtml(cw.discoveryGuidance)}</p>
            <div class="card-subtle mb-2">
              <strong style="color:var(--primary);">課堂多元表達點子</strong>
              <ul style="margin:0.35rem 0 0;padding-left:1.2rem;font-size:0.9rem;">
                ${(cw.expressionIdeas || []).map((idea) => `<li>${escapeHtml(idea)}</li>`).join('')}
              </ul>
            </div>
            ${renderComplianceAlerts(cw.pitfallAlerts, '多元智能教學防誤區提醒')}
          </div>
        ` : ''}
      </section>

      <section aria-label="學生版多元智能作業選單生成器">
        <div class="flex-wrap-gap mb-2" style="justify-content:space-between;">
          <div>
            <h2 style="margin:0;">多元表達／作業選單（Choice Board）生成器</h2>
            <p class="form-hint" style="margin:0.15rem 0 0;">自選 4 格（2×2 初小友善）或 6 格（3×2 高小／專題），自由修改任務字眼後製作學生版 A4 選單卡 PDF。</p>
          </div>
        </div>

        ${renderZeroPiiBanner('mi-cb-clear')}
        ${renderPreviewJumpBar('mi-choice-sheet', '查看即時學生版 A4 選單 ↓')}

        <div class="builder-layout">
          <section class="card tool-form-panel no-print" aria-label="作業選單設定">
            <div class="flex-wrap-gap mb-2" style="justify-content:space-between;">
              <h3 style="margin:0;">設定選單內容（已選 ${visibleSlots.length} / ${maxSlots} 格）</h3>
              <div class="role-pill-group" role="group" aria-label="切換版面格數">
                <button type="button" class="role-pill" data-cb-layout="2x2" aria-pressed="${cbLayout === '2x2'}">2×2 四宮格</button>
                <button type="button" class="role-pill" data-cb-layout="3x2" aria-pressed="${cbLayout === '3x2'}">3×2 六宮格</button>
              </div>
            </div>

            <div class="grid-2">
              <div class="form-field">
                <label for="cb-topic">課題／單元名稱</label>
                <input id="cb-topic" class="input" type="text" maxlength="60" placeholder="例如：小三常識／人文・香港舊街市" value="${escapeAttr(cbMeta.topic)}">
              </div>
              <div class="form-field">
                <label for="cb-grade">年級階段</label>
                <select id="cb-grade" class="select">
                  <option value="P1-P3 初小" ${cbMeta.gradeBand === 'P1-P3 初小' ? 'selected' : ''}>P1-P3 初小</option>
                  <option value="P4-P6 高小" ${cbMeta.gradeBand === 'P4-P6 高小' ? 'selected' : ''}>P4-P6 高小</option>
                  <option value="P1-P6 全校通用" ${cbMeta.gradeBand === 'P1-P6 全校通用' ? 'selected' : ''}>P1-P6 全校通用</option>
                </select>
              </div>
            </div>

            <div class="form-field">
              <label for="cb-rule">給學生的完成規則</label>
              <input id="cb-rule" class="input" type="text" maxlength="100" value="${escapeAttr(cbMeta.ruleText)}">
            </div>

            <div class="form-field">
              <label>從 8 大智能任務庫挑格（點選加入／移除，上限 ${maxSlots} 格）</label>
              <div class="chip-row mb-1">
                <button type="button" class="chip chip-sm" data-cb-mi="all" aria-pressed="${cbMiFilter === 'all'}">全部智能</button>
                ${intelligences.map((mi) => `
                  <button type="button" class="chip chip-sm" data-cb-mi="${escapeAttr(mi.id)}" aria-pressed="${cbMiFilter === mi.id}">
                    ${getIconSvg(mi.icon)}<span>${escapeHtml(mi.nameZh.replace('智能', ''))}</span>
                  </button>
                `).join('')}
              </div>
              <div class="mi-prompt-picker">
                ${allPrompts.map((p) => {
                  const picked = selectedIdSet.has(p.id);
                  const disabled = !picked && visibleSlots.length >= maxSlots;
                  return `
                    <button type="button" class="mi-prompt-option ${picked ? 'is-picked' : ''}" data-pick-prompt="${escapeAttr(p.id)}" ${disabled ? 'disabled' : ''}>
                      <span class="flex-wrap-gap" style="justify-content:space-between;width:100%;">
                        <strong style="font-size:0.86rem;">${escapeHtml(p.title)}</strong>
                        <span class="badge ${picked ? 'badge-standard' : 'badge-neutral'}" style="font-size:0.72rem;padding:0.08rem 0.4rem;">${picked ? '已選' : escapeHtml(p.miObj.nameZh.replace('智能', ''))}</span>
                      </span>
                      <span class="form-hint" style="display:block;font-size:0.78rem;margin-top:0.15rem;text-align:left;">${escapeHtml(p.studentTask)}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>

            <div class="form-field">
              <label>自訂已選格子的任務字眼（可配合實際課題微調）</label>
              <div class="mi-slot-editors">
                ${visibleSlots.length > 0 ? visibleSlots.map((slot, idx) => {
                  const mi = data.miIntelligenceById?.get(slot.miId);
                  return `
                    <div class="mi-slot-editor">
                      <div class="flex-wrap-gap mb-1" style="justify-content:space-between;">
                        <strong style="font-size:0.84rem;">格 ${idx + 1}｜${escapeHtml(mi?.nameZh || '')}</strong>
                        <button type="button" class="btn btn-outline btn-sm" style="min-height:32px;padding:0.15rem 0.5rem;" data-remove-slot="${escapeAttr(slot.id)}">移除</button>
                      </div>
                      <input type="text" class="input mb-1" style="min-height:38px;" maxlength="40" data-edit-slot-title="${escapeAttr(slot.id)}" value="${escapeAttr(slot.title)}" aria-label="格 ${idx + 1} 標題">
                      <textarea class="textarea" style="min-height:54px;" maxlength="140" data-edit-slot-task="${escapeAttr(slot.id)}" aria-label="格 ${idx + 1} 任務說明">${escapeHtml(slot.studentTask)}</textarea>
                    </div>
                  `;
                }).join('') : `<p class="form-hint" style="margin:0;">尚未挑選任務格，請由上方任務庫點選。</p>`}
              </div>
            </div>

            <div class="flex-wrap-gap">
              <button type="button" id="mi-cb-copy" class="btn btn-secondary btn-sm" ${visibleSlots.length === 0 ? 'disabled' : ''}>${getIconSvg('copy')}一鍵複製純文字</button>
              <button type="button" id="mi-cb-print" class="btn btn-primary btn-sm" ${visibleSlots.length === 0 ? 'disabled' : ''}>${getIconSvg('file-pdf')}製作學生版 A4 選單卡 PDF</button>
            </div>
            <div id="mi-cb-copy-feedback" class="copy-toast" role="status" aria-live="polite" hidden></div>
          </section>

          <section class="preview-sticky" aria-label="學生版作業選單即時預覽">
            <div class="flex-wrap-gap mb-1 no-print" style="justify-content:space-between;">
              <strong style="color:var(--text-main);">學生版即時 A4 預覽</strong>
              ${renderBackToFormButton('.tool-form-panel')}
              <span class="form-hint">一鍵本機製作 PDF，自動保留柔和色塊</span>
            </div>
            <div id="mi-choice-sheet" class="profile-sheet" style="--sheet-accent:#15803D;--sheet-tint:#F0FDF4;"></div>
          </section>
        </div>
      </section>
    `;

    updateChoiceBoardPreview(mount);
    bindPreviewJumpBars(mount);

    mount.querySelectorAll('[data-mi-cw-sen]').forEach((btn) => {
      btn.addEventListener('click', () => { selectedMiSen = btn.dataset.miCwSen; renderMiPanel(mount); });
    });
    mount.querySelectorAll('[data-cb-layout]').forEach((btn) => {
      btn.addEventListener('click', () => {
        cbLayout = btn.dataset.cbLayout;
        if (cbLayout === '2x2' && cbSlots.length > 4) cbSlots = cbSlots.slice(0, 4);
        renderMiPanel(mount);
      });
    });
    mount.querySelectorAll('[data-cb-mi]').forEach((btn) => {
      btn.addEventListener('click', () => { cbMiFilter = btn.dataset.cbMi; renderMiPanel(mount); });
    });
    mount.querySelectorAll('[data-pick-prompt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.pickPrompt;
        const existingIdx = cbSlots.findIndex((s) => s.id === pid);
        if (existingIdx >= 0) {
          cbSlots.splice(existingIdx, 1);
        } else if (cbSlots.length < getMaxSlots()) {
          const found = getAllPrompts().find((p) => p.id === pid);
          if (found) {
            cbSlots.push({
              id: found.id,
              miId: found.miId,
              title: found.title,
              studentTask: found.studentTask,
              senFriendlyNote: found.senFriendlyNote || ''
            });
          }
        }
        renderMiPanel(mount);
      });
    });
    mount.querySelectorAll('[data-remove-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        cbSlots = cbSlots.filter((s) => s.id !== btn.dataset.removeSlot);
        renderMiPanel(mount);
      });
    });
    mount.querySelectorAll('[data-edit-slot-title]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const slot = cbSlots.find((s) => s.id === inp.dataset.editSlotTitle);
        if (slot) { slot.title = inp.value; updateChoiceBoardPreview(mount); }
      });
    });
    mount.querySelectorAll('[data-edit-slot-task]').forEach((ta) => {
      ta.addEventListener('input', () => {
        const slot = cbSlots.find((s) => s.id === ta.dataset.editSlotTask);
        if (slot) { slot.studentTask = ta.value; updateChoiceBoardPreview(mount); }
      });
    });

    const bindMeta = (sel, key) => {
      const el = mount.querySelector(sel);
      if (!el) return;
      const fn = () => { cbMeta[key] = el.value; updateChoiceBoardPreview(mount); };
      el.addEventListener('input', fn);
      el.addEventListener('change', fn);
    };
    bindMeta('#cb-topic', 'topic');
    bindMeta('#cb-grade', 'gradeBand');
    bindMeta('#cb-rule', 'ruleText');

    const copyBtn = mount.querySelector('#mi-cb-copy');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const ok = await copyTextToClipboard(buildChoiceBoardPlainText());
        const fb = mount.querySelector('#mi-cb-copy-feedback');
        if (fb) {
          fb.hidden = false;
          fb.textContent = ok ? '已複製多元智能作業選單純文字！' : '瀏覽器未能自動複製，請改用製作學生版 A4 選單卡 PDF。';
          setTimeout(() => { fb.hidden = true; }, 4000);
        }
        announce(ok ? '已複製作業選單文字' : '複製失敗');
      });
    }
    const printBtn = mount.querySelector('#mi-cb-print');
    if (printBtn) {
      printBtn.addEventListener('click', () => exportScopedPdf('mi-choice-a4', { triggerButton: printBtn }));
    }
    const clearBtn = mount.querySelector('#mi-cb-clear');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        cbMeta = createEmptyCbMeta();
        cbSlots = [];
        renderMiPanel(mount);
        announce('已清空多元智能作業選單全部內容');
      });
    }
  }

  function render() {
    container.innerHTML = `
      ${renderSwitcher()}
      <div id="ms-panel-mount"></div>
    `;

    const mount = container.querySelector('#ms-panel-mount');
    if (activePanel === 'og') {
      renderOgPanel(mount);
    } else if (activePanel === 'mi') {
      renderMiPanel(mount);
    } else {
      renderVarkClassroom(mount, ctx);
    }

    container.querySelectorAll('[data-ms-panel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activePanel = btn.dataset.msPanel;
        render();
      });
    });
  }

  render();
}
