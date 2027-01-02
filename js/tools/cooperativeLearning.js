/**
 * cooperativeLearning.js — 合作學習與共融小組（Johnson & Johnson / Kagan）
 * Features:
 *   1. Johnson & Johnson 5 elements (PIGS-F) interactive checklist + auto repair tips
 *   2. Kagan 12 structured cooperative strategies with SEN anti-marginalization adaptations
 *   3. Dual-mode Zero-PII builder:
 *      - Mode A: A4 4-up cuttable inclusive role desk cards with Cantonese stems (coop-roles-4up)
 *      - Mode B: A4 teacher cooperative lesson plan (coop-plan-a4)
 *
 * ZERO PII: Pure in-memory state — NEVER writes to localStorage or uploads anywhere.
 */

import {
  escapeHtml,
  escapeAttr,
  getIconSvg,
  renderZeroPiiBanner,
  copyTextToClipboard,
  announce,
  renderPreviewJumpBar,
  renderBackToFormButton,
  bindPreviewJumpBars
} from '../utils.js';
import { exportScopedPdf } from '../pdfExporter.js';

export function renderCooperativeLearning(container, ctx) {
  const { data, params } = ctx;
  const coop = data.cooperativeData || {};
  const note = coop.pedagogyNote || {};
  const jjElements = coop.jjElements || [];
  const taskContexts = coop.taskContexts || [];
  const kaganStructures = coop.kaganStructures || [];
  const inclusiveRoles = coop.inclusiveRoles || [];
  const categories = data.senData?.categories || [];

  const paramSen = params?.get('sen') || '';
  const validParamSen = paramSen && data.categoryById?.has(paramSen) ? paramSen : '';

  // Pure in-memory Zero-PII state
  const checkedJj = new Set();
  let activeContext = 'all';
  let activeGrade = 'all';
  let activeSen = validParamSen || 'all';
  let keyword = '';
  let selectedKaganId = kaganStructures.some((k) => k.id === 'kagan-02') ? 'kagan-02' : (kaganStructures[0]?.id || '');
  const selectedRoleIds = new Set(['role-timer', 'role-materials', 'role-recorder', 'role-presenter']);
  let builderMode = 'roles'; // 'roles' | 'plan'
  let activeEditRoleId = 'role-timer';
  const customRoleStems = new Map();
  let planMeta = createEmptyPlanMeta();

  function createEmptyPlanMeta() {
    return {
      topic: '',
      gradeBand: 'P1-P3 初小',
      groupRule: '每組 4 人異質編組，先輪流講意見再動筆，只給線索不代寫。',
      senNote: ''
    };
  }

  function getRoleStems(role) {
    if (customRoleStems.has(role.id)) {
      return customRoleStems.get(role.id).split('\n').map((s) => s.trim()).filter(Boolean);
    }
    return role.cantoneseStems || [];
  }

  function getFilteredKagan() {
    const q = keyword.trim().toLowerCase();
    return kaganStructures.filter((k) => {
      if (activeContext !== 'all' && !(k.contextIds || []).includes(activeContext)) return false;
      if (activeGrade !== 'all' && !(k.grades || []).includes(activeGrade)) return false;
      if (activeSen !== 'all' && !(k.senCategoryIds || []).includes(activeSen)) return false;
      if (q) {
        const hay = `${k.nameZh} ${k.nameEn} ${k.jjHighlight} ${k.senAdaptations} ${(k.steps || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function getSelectedRoles() {
    return inclusiveRoles.filter((r) => selectedRoleIds.has(r.id)).slice(0, 4);
  }

  function buildPlainTextPlan() {
    const kg = data.kaganById?.get(selectedKaganId) || kaganStructures.find((k) => k.id === selectedKaganId);
    const roles = getSelectedRoles();
    const missingJj = jjElements.filter((el) => !checkedJj.has(el.id));

    const lines = [
      '【合作學習共融課堂設計單｜Primary SEN Support Hub】',
      `課題／活動：${planMeta.topic.trim() || '（未填寫）'}`,
      `年級階段：${planMeta.gradeBand}`,
      `編組與規則：${planMeta.groupRule.trim() || '（未填寫）'}`,
      `J&J 五大要素檢核：已達成 ${checkedJj.size} / ${jjElements.length} 項`,
      ''
    ];
    if (kg) {
      lines.push(`■ 選用 Kagan 結構：${kg.nameZh}（${kg.groupSize}｜${kg.duration}）`);
      (kg.steps || []).forEach((st, i) => lines.push(`  ${i + 1}. ${st}`));
      lines.push(`  - 積極互賴／個人問責：${kg.jjHighlight}`);
      lines.push(`  - SEN 防邊緣化調適：${kg.senAdaptations}`);
      lines.push('');
    }
    if (missingJj.length > 0) {
      lines.push('■ 待加強之 J&J 要素修補建議');
      missingJj.forEach((el) => lines.push(`- [${el.code}] ${el.nameZh}：${el.repairTip}`));
      lines.push('');
    }
    if (roles.length > 0) {
      lines.push(`■ 小組共融角色分工（${roles.length} 個角色）`);
      roles.forEach((r) => {
        lines.push(`- ${r.nameZh}：${(r.duties || []).join('；')}`);
        const stems = getRoleStems(r);
        if (stems.length > 0) lines.push(`  粵語提示句：${stems.join(' ／ ')}`);
      });
      lines.push('');
    }
    if (planMeta.senNote.trim()) {
      lines.push(`■ 課堂特別照顧備註：${planMeta.senNote.trim()}`, '');
    }
    lines.push('（Zero PII 提醒：本設計單不含任何學生全名、學號或醫療診斷紀錄）');
    return lines.join('\n');
  }

  function renderJjRepairBox() {
    const missing = jjElements.filter((el) => !checkedJj.has(el.id));
    const pct = Math.round((checkedJj.size / Math.max(1, jjElements.length)) * 100);
    if (missing.length === 0) {
      return `
        <div class="jj-repair-card is-complete mt-2" id="jj-repair-box" aria-live="polite">
          <strong>${getIconSvg('check-circle')} 五大要素已全數達標（100%）！</strong>
          <p style="margin:0.2rem 0 0;font-size:0.9rem;">此小組活動已兼顧積極互賴、個人問責與社交鷹架，可有效避免「能者全包、弱者旁觀」。</p>
        </div>
      `;
    }
    return `
      <div class="jj-repair-card mt-2" id="jj-repair-box" aria-live="polite">
        <div class="flex-wrap-gap mb-1" style="justify-content:space-between;">
          <strong>${getIconSvg('alert')} 尚未勾選 ${missing.length} 項要素（完成度 ${pct}%）— 預防「假合作」即時修補建議</strong>
        </div>
        <ul style="margin:0;padding-left:1.2rem;font-size:0.88rem;">
          ${missing.map((el) => `<li><strong>[${escapeHtml(el.code)}] ${escapeHtml(el.nameZh.split('（')[0])}：</strong>${escapeHtml(el.repairTip)}</li>`).join('')}
        </ul>
      </div>
    `;
  }

  function renderPreviewArea() {
    const area = container.querySelector('#coop-preview-area');
    if (!area) return;

    const roles = getSelectedRoles();
    const kg = data.kaganById?.get(selectedKaganId) || kaganStructures.find((k) => k.id === selectedKaganId);
    const missingJj = jjElements.filter((el) => !checkedJj.has(el.id));

    if (builderMode === 'roles') {
      area.innerHTML = `
        <div class="coop-roles-sheet" id="coop-roles-sheet">
          <div class="print-only-block mb-1" style="grid-column:1 / -1;font-size:9.5pt;color:#475569;text-align:center;">
            共融小組角色桌卡（A4 一頁 4 張・沿虛線剪裁摺疊放於桌角）${planMeta.topic.trim() ? `｜課題：${escapeHtml(planMeta.topic.trim())}` : ''}
          </div>
          ${roles.map((r) => {
            const stems = getRoleStems(r);
            return `
              <article class="coop-role-card" style="--role-color:${escapeAttr(r.themeColor || '#15803D')};--role-tint:${escapeAttr(r.tintBg || '#F0FDF4')};">
                <div class="coop-role-head">
                  <span class="coop-role-icon">${getIconSvg(r.icon)}</span>
                  <div>
                    <h4 style="margin:0;">${escapeHtml(r.nameZh)}</h4>
                    <span class="coop-role-sub">小學共融小組角色</span>
                  </div>
                </div>
                <p class="coop-role-fit"><strong>適合發揮：</strong>${escapeHtml(r.suitableFor)}</p>
                <div class="coop-role-duties">
                  <strong>我的任務：</strong>
                  <ol>
                    ${(r.duties || []).map((d) => `<li>${escapeHtml(d)}</li>`).join('')}
                  </ol>
                </div>
                <div class="coop-role-stems">
                  <strong>可以這樣說（粵語提示）：</strong>
                  ${stems.map((st) => `<div class="coop-stem-bubble">${escapeHtml(st)}</div>`).join('')}
                </div>
              </article>
            `;
          }).join('')}
          ${roles.length === 0 ? `<div class="empty-state" style="grid-column:1 / -1;"><p style="margin:0;">請從左側勾選最多 4 個小組角色以生成 A4 可剪裁桌卡。</p></div>` : ''}
        </div>
      `;
      return;
    }

    // Mode B: A4 Cooperative Learning Teacher Plan
    area.innerHTML = `
      <div class="profile-sheet" id="coop-plan-sheet" style="--sheet-accent:#15803D;--sheet-tint:#F0FDF4;">
        <div class="dict-sheet-head">
          <div>
            <h3 style="margin:0;color:#15803D;">合作學習共融課堂設計單（A4）</h3>
            <p style="margin:0.2rem 0 0;font-size:0.88rem;color:#475569;">
              課題：<strong>${escapeHtml(planMeta.topic.trim() || '（未填寫）')}</strong>　｜　年級：<strong>${escapeHtml(planMeta.gradeBand)}</strong>
            </p>
          </div>
          <span class="badge ${missingJj.length === 0 ? 'badge-standard' : 'badge-tier'}">J&amp;J ${checkedJj.size} / ${jjElements.length}</span>
        </div>

        <p style="margin:0.4rem 0 0.7rem;font-size:0.9rem;"><strong>編組與合作規則：</strong>${escapeHtml(planMeta.groupRule.trim() || '（未填寫）')}</p>

        ${kg ? `
          <div class="dict-sheet-section">
            <h4>一、選用 Kagan 結構：${escapeHtml(kg.nameZh)}</h4>
            <p style="margin:0 0 0.35rem;font-size:0.85rem;color:#475569;">規模：${escapeHtml(kg.groupSize)}　｜　時間：${escapeHtml(kg.duration)}　｜　核心：${escapeHtml(kg.jjHighlight)}</p>
            <ol style="margin:0 0 0.45rem;padding-left:1.25rem;font-size:0.88rem;">
              ${(kg.steps || []).map((st) => `<li>${escapeHtml(st)}</li>`).join('')}
            </ol>
            <div class="zpd-fading-cue"><strong>SEN 防邊緣化與感官調適：</strong>${escapeHtml(kg.senAdaptations)}</div>
          </div>
        ` : ''}

        <div class="dict-sheet-section">
          <h4>二、Johnson &amp; Johnson 五大要素檢核（${checkedJj.size} / ${jjElements.length}）</h4>
          <ul style="margin:0;padding-left:1.2rem;font-size:0.86rem;">
            ${jjElements.map((el) => {
              const ok = checkedJj.has(el.id);
              return `<li>${ok ? '☑' : '☐'} <strong>[${escapeHtml(el.code)}] ${escapeHtml(el.nameZh.split('（')[0])}</strong>：${ok ? '已涵蓋' : `待補強（${escapeHtml(el.repairTip)}）`}</li>`;
            }).join('')}
          </ul>
        </div>

        <div class="dict-sheet-section">
          <h4>三、共融小組角色分工（${roles.length} 個角色）</h4>
          ${roles.length > 0 ? `
            <ul style="margin:0;padding-left:1.2rem;font-size:0.86rem;">
              ${roles.map((r) => `<li><strong>${escapeHtml(r.nameZh)}</strong>：${escapeHtml((r.duties || []).join('；'))}<br><span style="color:#475569;">粵語提示：${escapeHtml(getRoleStems(r).join(' ／ '))}</span></li>`).join('')}
            </ul>
          ` : '<p class="form-hint" style="margin:0;">尚未選取角色。</p>'}
          ${planMeta.senNote.trim() ? `<p class="dict-custom-note"><strong>特別照顧備註：</strong>${escapeHtml(planMeta.senNote.trim())}</p>` : ''}
        </div>

        <div class="profile-sheet-footer">
          <span>小學全校參與融合教育支援平台 · 合作學習設計單</span>
          <span>私隱防線：嚴守 Zero PII，請勿填入學生全名</span>
        </div>
      </div>
    `;
  }

  function render() {
    const filteredKagan = getFilteredKagan();
    const pct = Math.round((checkedJj.size / Math.max(1, jjElements.length)) * 100);
    const activeRole = inclusiveRoles.find((r) => r.id === activeEditRoleId) || inclusiveRoles[0];

    container.innerHTML = `
      <div class="zpd-intro-banner mb-3">
        <div class="zpd-intro-icon">${getIconSvg('users')}</div>
        <div style="flex:1 1 280px;min-width:0;">
          <strong>${escapeHtml(note.title || '合作學習（Johnson & Johnson / Kagan）')}</strong>
          <p style="margin:0.2rem 0 0;">${escapeHtml(note.body || '')}</p>
          <div class="flex-wrap-gap mt-2 no-print">
            <a href="#teacher/zpd" class="btn btn-outline btn-sm">${getIconSvg('mountain')}連結 ZPD 階段 3「同儕協作」鷹架 →</a>
            <a href="#teacher/vark?panel=mi" class="btn btn-outline btn-sm">${getIconSvg('palette')}連結多元智能作業選單 →</a>
          </div>
        </div>
      </div>

      <!-- 1. Johnson & Johnson 5 Elements Checker -->
      <section class="card mb-3 no-print" aria-label="Johnson and Johnson 合作學習五大要素檢核器">
        <div class="flex-wrap-gap mb-1" style="justify-content:space-between;">
          <div>
            <h2 style="margin:0;">Johnson &amp; Johnson 五大要素檢核器（PIGS-F）</h2>
            <p class="form-hint" style="margin:0.15rem 0 0;">開展小組活動前用 30 秒快檢，系統自動為未勾選項目彈出「防能者全包、弱者旁觀」修補建議。</p>
          </div>
          <span class="badge ${checkedJj.size === jjElements.length ? 'badge-standard' : 'badge-tier'}" id="jj-progress-badge">已達成 ${checkedJj.size} / ${jjElements.length} 項</span>
        </div>

        <div class="jj-progress-track mb-2" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="合作學習五大要素達成進度">
          <div class="jj-progress-fill" id="jj-progress-fill" style="width:${pct}%;"></div>
        </div>

        <div class="jj-grid">
          ${jjElements.map((el) => {
            const checked = checkedJj.has(el.id);
            return `
              <label class="checklist-item ${checked ? 'is-checked' : ''}" for="jj-${escapeAttr(el.id)}">
                <input type="checkbox" id="jj-${escapeAttr(el.id)}" data-jj-id="${escapeAttr(el.id)}" ${checked ? 'checked' : ''}>
                <span style="flex:1;min-width:0;">
                  <strong style="display:block;font-size:0.93rem;">[${escapeHtml(el.code)}] ${escapeHtml(el.nameZh)}</strong>
                  <span style="display:block;font-size:0.86rem;margin-top:0.1rem;">${escapeHtml(el.checkPrompt)}</span>
                  <span class="form-hint" style="display:block;font-size:0.78rem;margin-top:0.1rem;">${escapeHtml(el.whyItMatters)}</span>
                </span>
              </label>
            `;
          }).join('')}
        </div>

        <div id="jj-repair-wrap">${renderJjRepairBox()}</div>
      </section>

      <!-- 2. Kagan 12 Structures Library -->
      <section id="coop-kagan-section" class="mb-3" aria-label="Kagan 結構化合作學習策略庫">
        <div class="flex-wrap-gap mb-2" style="justify-content:space-between;">
          <div>
            <h2 style="margin:0;">Kagan 結構化合作學習實戰庫（共 ${kaganStructures.length} 種）</h2>
            <p class="form-hint" style="margin:0.15rem 0 0;">每種結構均附 SEN 防邊緣化與感官過載調適，點按「套入下方設計單」即可匯出教案。</p>
          </div>
        </div>

        <section class="filter-panel no-print" aria-label="Kagan 策略篩選條件">
          <div class="filter-track">
            <div class="filter-track-header">
              <span class="filter-track-label">任務情境</span>
              <div class="chip-row" role="group" aria-label="任務情境篩選">
                <button type="button" class="chip chip-sm" data-kg-ctx="all" aria-pressed="${activeContext === 'all'}">全部 (${kaganStructures.length})</button>
                ${taskContexts.map((tc) => `
                  <button type="button" class="chip chip-sm" data-kg-ctx="${escapeAttr(tc.id)}" aria-pressed="${activeContext === tc.id}">${escapeHtml(tc.labelZh)}</button>
                `).join('')}
              </div>
            </div>
            <div class="filter-track-header mt-1">
              <span class="filter-track-label">年級範圍</span>
              <div class="chip-row" role="group" aria-label="年級篩選">
                <button type="button" class="chip chip-sm" data-kg-grade="all" aria-pressed="${activeGrade === 'all'}">全部</button>
                <button type="button" class="chip chip-sm" data-kg-grade="P1-P3" aria-pressed="${activeGrade === 'P1-P3'}">P1-P3 初小</button>
                <button type="button" class="chip chip-sm" data-kg-grade="P4-P6" aria-pressed="${activeGrade === 'P4-P6'}">P4-P6 高小</button>
              </div>
            </div>
          </div>

          <div class="filter-track">
            <div class="grid-2">
              <div class="form-field" style="margin-bottom:0;">
                <label for="coop-sen-select">SEN／2E 類別篩選</label>
                <select id="coop-sen-select" class="select">
                  <option value="all" ${activeSen === 'all' ? 'selected' : ''}>全部 SEN／2E 類別</option>
                  ${categories.map((c) => `<option value="${escapeAttr(c.id)}" ${activeSen === c.id ? 'selected' : ''}>${escapeHtml(c.officialNameZh)}</option>`).join('')}
                </select>
              </div>
              <div class="form-field" style="margin-bottom:0;">
                <label for="coop-search">關鍵字搜尋</label>
                <div class="search-input-wrap">
                  ${getIconSvg('search')}
                  <input id="coop-search" type="search" class="input input-search" placeholder="如：拼圖、白板、輪流、問責…" value="${escapeAttr(keyword)}">
                </div>
              </div>
            </div>
          </div>
        </section>

        <div class="results-meta no-print">
          <span>目前顯示 <strong>${filteredKagan.length}</strong> 種合作學習結構${activeSen !== 'all' ? `（SEN：${escapeHtml(data.categoryById.get(activeSen)?.officialNameZh || activeSen)}）` : ''}</span>
          ${(activeContext !== 'all' || activeGrade !== 'all' || activeSen !== 'all' || keyword) ? `
            <button type="button" id="coop-reset-filters" class="btn btn-outline btn-sm">${getIconSvg('refresh')}重設篩選</button>
          ` : ''}
        </div>

        ${filteredKagan.length > 0 ? `
          <div class="zpd-stage-grid">
            ${filteredKagan.map((kg) => {
              const isPicked = selectedKaganId === kg.id;
              return `
                <article class="diff-card ${isPicked ? 'is-selected' : ''}">
                  <div class="flex-wrap-gap mb-1" style="justify-content:space-between;align-items:flex-start;">
                    <div>
                      <h3 style="margin:0;font-size:1.02rem;color:var(--text-main);">${escapeHtml(kg.nameZh)}</h3>
                      <span class="form-hint" style="font-size:0.8rem;">${escapeHtml(kg.nameEn)}</span>
                    </div>
                    <button type="button" class="btn ${isPicked ? 'btn-primary' : 'btn-outline'} btn-sm no-print" data-pick-kagan="${escapeAttr(kg.id)}">
                      ${isPicked ? `${getIconSvg('check')}已套入設計單` : '套入設計單'}
                    </button>
                  </div>
                  <div class="cat-badges mb-1">
                    <span class="badge badge-tier">${escapeHtml(kg.groupSize)}</span>
                    <span class="badge badge-neutral">${escapeHtml(kg.duration)}</span>
                    ${(kg.grades || []).map((g) => `<span class="badge badge-neutral">${escapeHtml(g)}</span>`).join('')}
                  </div>
                  <ol style="margin:0 0 0.55rem;padding-left:1.2rem;font-size:0.89rem;">
                    ${(kg.steps || []).map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
                  </ol>
                  <p style="margin:0 0 0.45rem;font-size:0.86rem;"><strong>J&amp;J 核心亮點：</strong>${escapeHtml(kg.jjHighlight)}</p>
                  <div class="zpd-fading-cue mb-1"><strong>SEN 防邊緣化與感官調適：</strong>${escapeHtml(kg.senAdaptations)}</div>
                  <div class="zero-cost-tip"><strong>零成本貼士：</strong>${escapeHtml(kg.zeroCostTip)}</div>
                </article>
              `;
            }).join('')}
          </div>
        ` : `<div class="empty-state"><p style="margin:0;">暫無符合篩選條件的合作學習結構。</p></div>`}
      </section>

      <!-- 3. Dual-mode Role Desk Cards & Lesson Plan Generator -->
      <section id="coop-builder-section" aria-label="共融小組角色桌卡及合作學習設計單生成器">
        <div class="flex-wrap-gap mb-2" style="justify-content:space-between;">
          <div>
            <h2 style="margin:0;">共融小組角色桌卡＆合作學習設計單（雙 PDF 模式）</h2>
            <p class="form-hint" style="margin:0.15rem 0 0;">可製作「A4 一頁 4 張可剪裁角色桌卡 PDF（含粵語協作句式）」或「A4 合作學習教師設計單 PDF」。</p>
          </div>
        </div>

        ${renderZeroPiiBanner('coop-clear-all')}
        ${renderPreviewJumpBar('coop-preview-area', '查看即時 A4 預覽 ↓')}

        <div class="builder-layout">
          <section class="card tool-form-panel no-print" aria-label="角色桌卡與設計單設定">
            <div class="form-field">
              <label>切換 PDF 模式</label>
              <div class="role-pill-group" role="group" aria-label="切換合作學習 PDF 模式" style="width:100%;">
                <button type="button" class="role-pill" style="flex:1;" data-coop-mode="roles" aria-pressed="${builderMode === 'roles'}">模式 A：4 張角色桌卡</button>
                <button type="button" class="role-pill" style="flex:1;" data-coop-mode="plan" aria-pressed="${builderMode === 'plan'}">模式 B：A4 教師設計單</button>
              </div>
            </div>

            <div class="grid-2">
              <div class="form-field">
                <label for="coop-topic">課題／活動名稱（選填）</label>
                <input id="coop-topic" class="input" type="text" maxlength="60" placeholder="例如：小四人文・社區設施專題" value="${escapeAttr(planMeta.topic)}">
              </div>
              <div class="form-field">
                <label for="coop-grade">年級階段</label>
                <select id="coop-grade" class="select">
                  <option value="P1-P3 初小" ${planMeta.gradeBand === 'P1-P3 初小' ? 'selected' : ''}>P1-P3 初小</option>
                  <option value="P4-P6 高小" ${planMeta.gradeBand === 'P4-P6 高小' ? 'selected' : ''}>P4-P6 高小</option>
                  <option value="P1-P6 全校通用" ${planMeta.gradeBand === 'P1-P6 全校通用' ? 'selected' : ''}>P1-P6 全校通用</option>
                </select>
              </div>
            </div>

            <div class="form-field">
              <label for="coop-rule">編組與協作規則</label>
              <input id="coop-rule" class="input" type="text" maxlength="100" value="${escapeAttr(planMeta.groupRule)}">
            </div>

            <div class="form-field">
              <label for="coop-sen-note">特別照顧備註（勿填學生全名）</label>
              <textarea id="coop-sen-note" class="textarea" style="min-height:58px;" maxlength="140" placeholder="例如：使用視覺倒數計時器；匯報容許雙人拍檔協作">${escapeHtml(planMeta.senNote)}</textarea>
            </div>

            <div class="form-field">
              <label>挑選小組角色（最多選 4 個，已選 ${selectedRoleIds.size} / 4）</label>
              <div class="chip-row">
                ${inclusiveRoles.map((r) => {
                  const active = selectedRoleIds.has(r.id);
                  const disabled = !active && selectedRoleIds.size >= 4;
                  return `
                    <button type="button" class="chip chip-sm" data-coop-role="${escapeAttr(r.id)}" aria-pressed="${active}" ${disabled ? 'disabled' : ''}>
                      ${getIconSvg(r.icon)}<span>${escapeHtml(r.nameZh)}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>

            ${activeRole ? `
              <div class="form-field">
                <label for="coop-edit-stems">自訂「${escapeHtml(activeRole.nameZh)}」粵語協作提示句（每行一句）</label>
                <div class="chip-row mb-1">
                  ${inclusiveRoles.filter((r) => selectedRoleIds.has(r.id)).map((r) => `
                    <button type="button" class="chip chip-sm" style="min-height:34px;font-size:0.78rem;" data-edit-role-tab="${escapeAttr(r.id)}" aria-pressed="${activeEditRoleId === r.id}">${escapeHtml(r.nameZh)}</button>
                  `).join('')}
                </div>
                <textarea id="coop-edit-stems" class="textarea" style="min-height:66px;">${escapeHtml(getRoleStems(activeRole).join('\n'))}</textarea>
              </div>
            ` : ''}

            <div class="flex-wrap-gap">
              <button type="button" id="coop-copy-btn" class="btn btn-secondary btn-sm">${getIconSvg('copy')}一鍵複製純文字</button>
              <button type="button" id="coop-print-btn" class="btn btn-primary btn-sm">
                ${getIconSvg('file-pdf')}${builderMode === 'roles' ? '製作 A4 角色桌卡 PDF（一頁 4 張）' : '製作 A4 合作學習設計單 PDF'}
              </button>
            </div>
            <div id="coop-copy-feedback" class="copy-toast" role="status" aria-live="polite" hidden></div>
          </section>

          <section class="preview-sticky" aria-label="合作學習即時預覽">
            <div class="flex-wrap-gap mb-1 no-print" style="justify-content:space-between;">
              <strong style="color:var(--text-main);">${builderMode === 'roles' ? '即時預覽：A4 一頁 4 張可剪裁角色桌卡' : '即時預覽：A4 合作學習教師設計單'}</strong>
              ${renderBackToFormButton('#coop-builder-section .tool-form-panel')}
            </div>
            <div id="coop-preview-area"></div>
          </section>
        </div>
      </section>
    `;

    renderPreviewArea();
    bindPreviewJumpBars(container);
    bindEvents();
  }

  function updateJjUi() {
    const pct = Math.round((checkedJj.size / Math.max(1, jjElements.length)) * 100);
    const badge = container.querySelector('#jj-progress-badge');
    if (badge) {
      badge.textContent = `已達成 ${checkedJj.size} / ${jjElements.length} 項`;
      badge.className = `badge ${checkedJj.size === jjElements.length ? 'badge-standard' : 'badge-tier'}`;
    }
    const fill = container.querySelector('#jj-progress-fill');
    if (fill) fill.style.width = `${pct}%`;
    const wrap = container.querySelector('#jj-repair-wrap');
    if (wrap) wrap.innerHTML = renderJjRepairBox();
    renderPreviewArea();
  }

  function bindEvents() {
    container.querySelectorAll('[data-jj-id]').forEach((box) => {
      box.addEventListener('change', () => {
        const id = box.dataset.jjId;
        if (box.checked) checkedJj.add(id);
        else checkedJj.delete(id);
        const row = box.closest('.checklist-item');
        if (row) row.classList.toggle('is-checked', box.checked);
        updateJjUi();
      });
    });

    container.querySelectorAll('[data-kg-ctx]').forEach((btn) => {
      btn.addEventListener('click', () => { activeContext = btn.dataset.kgCtx; render(); });
    });
    container.querySelectorAll('[data-kg-grade]').forEach((btn) => {
      btn.addEventListener('click', () => { activeGrade = btn.dataset.kgGrade; render(); });
    });
    const senSel = container.querySelector('#coop-sen-select');
    if (senSel) senSel.addEventListener('change', () => { activeSen = senSel.value; render(); });
    const searchEl = container.querySelector('#coop-search');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        keyword = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = container.querySelector('#coop-search');
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch {}
        }
      });
    }
    const resetBtn = container.querySelector('#coop-reset-filters');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        activeContext = 'all';
        activeGrade = 'all';
        activeSen = 'all';
        keyword = '';
        render();
      });
    }

    container.querySelectorAll('[data-pick-kagan]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedKaganId = btn.dataset.pickKagan;
        render();
        const target = container.querySelector('#coop-builder-section');
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        announce(`已套入 ${data.kaganById?.get(selectedKaganId)?.nameZh || ''}`);
      });
    });

    container.querySelectorAll('[data-coop-mode]').forEach((btn) => {
      btn.addEventListener('click', () => { builderMode = btn.dataset.coopMode; render(); });
    });

    container.querySelectorAll('[data-coop-role]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rid = btn.dataset.coopRole;
        if (selectedRoleIds.has(rid)) {
          selectedRoleIds.delete(rid);
          if (activeEditRoleId === rid) {
            activeEditRoleId = [...selectedRoleIds][0] || inclusiveRoles[0]?.id || '';
          }
        } else if (selectedRoleIds.size < 4) {
          selectedRoleIds.add(rid);
          activeEditRoleId = rid;
        }
        render();
      });
    });

    container.querySelectorAll('[data-edit-role-tab]').forEach((btn) => {
      btn.addEventListener('click', () => { activeEditRoleId = btn.dataset.editRoleTab; render(); });
    });

    const editStemsEl = container.querySelector('#coop-edit-stems');
    if (editStemsEl) {
      editStemsEl.addEventListener('input', () => {
        customRoleStems.set(activeEditRoleId, editStemsEl.value);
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
    bindMeta('#coop-topic', 'topic');
    bindMeta('#coop-grade', 'gradeBand');
    bindMeta('#coop-rule', 'groupRule');
    bindMeta('#coop-sen-note', 'senNote');

    const copyBtn = container.querySelector('#coop-copy-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const ok = await copyTextToClipboard(buildPlainTextPlan());
        const fb = container.querySelector('#coop-copy-feedback');
        if (fb) {
          fb.hidden = false;
          fb.textContent = ok ? '已複製合作學習設計單純文字！可直接貼入教案或 Google Docs。' : '瀏覽器未能自動複製，請改用製作 A4 PDF。';
          setTimeout(() => { fb.hidden = true; }, 4000);
        }
        announce(ok ? '已複製合作學習設計單文字' : '複製失敗');
      });
    }

    const printBtn = container.querySelector('#coop-print-btn');
    if (printBtn) {
      printBtn.addEventListener('click', () => {
        exportScopedPdf(builderMode === 'roles' ? 'coop-roles-4up' : 'coop-plan-a4', { triggerButton: printBtn });
      });
    }

    const clearBtn = container.querySelector('#coop-clear-all');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        checkedJj.clear();
        customRoleStems.clear();
        planMeta = createEmptyPlanMeta();
        selectedRoleIds.clear();
        ['role-timer', 'role-materials', 'role-recorder', 'role-presenter'].forEach((id) => selectedRoleIds.add(id));
        render();
        announce('已清空合作學習設計單全部輸入');
      });
    }
  }

  render();
}
