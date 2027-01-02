/**
 * zpdScaffolding.js — 近側發展區（ZPD）鷹架設計與支援
 * Features:
 *   1. ZPD 3-zone overview banner + Zero-PII 9-signal Classroom ZPD Locator
 *   2. Interactive 5-level Prompt Hierarchy & Fading Ladder (L5 -> L1)
 *   3. 10 SEN / 2E × ZPD scaffolding focus & red-line alerts (supports ?sen=<id>)
 *   4. Collapsible Zero-PII ZPD Lesson Scaffold Design Sheet (copy + A4 print)
 *   5. GRR 4-stage 32-strategy library with explicit Fading Cues & zero-cost tips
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
  announce
} from '../utils.js';
import { exportScopedPdf } from '../pdfExporter.js';

const STAGE_ORDER = ['i_do', 'we_do', 'you_do_together', 'you_do_alone'];
const ZONE_ORDER = ['independent', 'zpd', 'frustration'];

function renderStagePill(stage, { small = false } = {}) {
  if (!stage) return '';
  const cls = `zpd-stage-pill ${small ? 'zpd-stage-pill-sm' : ''} zpd-stage-${escapeAttr(stage.id)}`;
  return `<span class="${cls}">${getIconSvg(stage.icon || 'layers')}<span>${escapeHtml(stage.shortZh || stage.labelZh)}</span></span>`;
}

export function renderZpdScaffolding(container, ctx) {
  const { data, params } = ctx;
  const zpd = data.zpdData || {};
  const note = zpd.pedagogyNote || {};
  const zones = zpd.zones || [];
  const locatorSignals = zpd.locatorSignals || [];
  const grrStages = zpd.grrStages || [];
  const scaffoldTypes = zpd.scaffoldTypes || [];
  const promptHierarchy = zpd.promptHierarchy || [];
  const crosswalks = zpd.senCrosswalk || [];
  const strategies = zpd.strategies || [];
  const categories = data.senData?.categories || [];

  const urlSen = params?.get('sen') || '';
  const validUrlSen = urlSen && data.categoryById?.has(urlSen) ? urlSen : '';

  // Pure in-memory Zero-PII state
  const checkedSignals = new Set();
  const selectedStrategyIds = new Set();
  const activeStagesFilter = new Set(); // empty = all 4 stages
  let activeType = 'all';
  let activeGrade = 'all';
  let activeSen = validUrlSen || 'all';
  let selectedCrosswalkSen = validUrlSen || (categories.some((c) => c.id === 'spld') ? 'spld' : (categories[0]?.id || 'spld'));
  let activePromptLevel = 4;
  let keyword = '';
  let showLocator = false;
  let showPlan = false;
  let planMeta = createEmptyPlanMeta();

  function createEmptyPlanMeta() {
    return {
      lessonTopic: '',
      gradeBand: 'P1-P3 初小',
      learningGoal: '',
      independentBaseline: '',
      zpdStepTarget: ''
    };
  }

  function getStageObj(id) {
    return data.zpdStageById?.get(id) || grrStages.find((s) => s.id === id) || { id, shortZh: id, labelZh: id, icon: 'layers' };
  }

  function getTypeLabel(id) {
    return scaffoldTypes.find((t) => t.id === id)?.labelZh || id;
  }

  function getZoneObj(id) {
    return data.zpdZoneById?.get(id) || zones.find((z) => z.id === id) || { id, labelZh: id, shortZh: id, recommendedStages: [] };
  }

  function getLocatorDiagnosis() {
    const counts = { independent: 0, zpd: 0, frustration: 0 };
    let total = 0;
    for (const sig of locatorSignals) {
      if (checkedSignals.has(sig.id)) {
        counts[sig.zoneId] = (counts[sig.zoneId] || 0) + 1;
        total += 1;
      }
    }

    if (total === 0) {
      return {
        counts,
        total,
        dominantZoneId: null,
        heading: '尚未勾選課堂訊號',
        summary: '請在上方勾選學生於當前課題呈現的觀察表現（可複選），系統會即時判斷區間並建議最適 GRR 鷹架階段。',
        action: '',
        recommendedStages: []
      };
    }

    // Safety-first rule: if frustration is tied for highest or >= 2, prioritize stabilizing frustration first
    const maxCount = Math.max(counts.independent, counts.zpd, counts.frustration);
    let dominantZoneId = 'zpd';
    let mixedNote = '';

    if (counts.frustration >= 2 || (counts.frustration === maxCount && counts.frustration > 0)) {
      dominantZoneId = 'frustration';
      if (counts.independent > 0 || counts.zpd > 0) {
        mixedNote = '（偵測到同時出現超負荷訊號，優先建議先降階穩住安全感，再回到 ZPD 步距。）';
      }
    } else if (counts.zpd === maxCount && counts.zpd > 0) {
      dominantZoneId = 'zpd';
      if (counts.independent > 0) {
        mixedNote = '（部分內容已進入舒適區，可精簡基礎重複練習並聚焦 ZPD 關鍵卡點。）';
      }
    } else {
      dominantZoneId = 'independent';
    }

    const zone = getZoneObj(dominantZoneId);
    return {
      counts,
      total,
      dominantZoneId,
      heading: `目前定位傾向：${zone.labelZh}`,
      summary: `${zone.summary}${mixedNote}`,
      action: zone.teacherAction || '',
      recommendedStages: zone.recommendedStages || []
    };
  }

  function getFilteredStrategies() {
    const q = keyword.trim().toLowerCase();
    return strategies.filter((st) => {
      if (activeStagesFilter.size > 0 && !activeStagesFilter.has(st.stage)) return false;
      if (activeType !== 'all' && st.scaffoldType !== activeType) return false;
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

  function getCoverageStats(picked) {
    const cov = { i_do: 0, we_do: 0, you_do_together: 0, you_do_alone: 0 };
    for (const s of picked) {
      if (cov[s.stage] !== undefined) cov[s.stage] += 1;
    }
    const coveredCount = STAGE_ORDER.filter((id) => cov[id] > 0).length;
    const missingFading = picked.length > 0 && cov.you_do_alone === 0;
    let statusText = '尚未選取鷹架策略，勾選下方任意策略即可自動組成 ZPD 設計單';
    if (missingFading) {
      statusText = '提醒：尚未選取「階段 4 逐步撤架」策略，建議至少補選 1 項避免提示依賴';
    } else if (picked.length > 0 && cov.you_do_alone > 0) {
      statusText = `已覆蓋 ${coveredCount} / 4 個 GRR 階段（已包含逐步撤架設計）`;
    }
    return { cov, coveredCount, missingFading, statusText };
  }

  function buildPlainTextPlan() {
    const picked = getSelectedStrategies();
    const { cov, coveredCount, missingFading } = getCoverageStats(picked);
    const activeSenObj = activeSen !== 'all' ? data.categoryById.get(activeSen) : null;
    const activeCw = activeSen !== 'all' ? data.zpdSenById?.get(activeSen) : null;

    const lines = [
      '【近側發展區（ZPD）課堂鷹架設計單｜Primary SEN Support Hub】',
      `課題／單元：${planMeta.lessonTopic.trim() || '（未填寫）'}`,
      `年級階段：${planMeta.gradeBand}`,
      `本課學習目標：${planMeta.learningGoal.trim() || '（未填寫）'}`,
      `學生現時獨立起點：${planMeta.independentBaseline.trim() || '（未填寫）'}`,
      `ZPD 目標步距（搭架後可達）：${planMeta.zpdStepTarget.trim() || '（未填寫）'}`,
      `重點照顧類別：${activeSenObj ? activeSenObj.officialNameZh : '全班共融（未限定單一 SEN）'}`,
      `GRR 階段覆蓋（${coveredCount} / 4）：I Do:${cov.i_do} / We Do:${cov.we_do} / Together:${cov.you_do_together} / Alone:${cov.you_do_alone}`
    ];

    if (missingFading) {
      lines.push('※ 提醒：目前未選取「階段 4｜逐步撤架」策略，建議補上明確退場條件避免提示依賴。');
    }

    if (activeCw && (activeCw.pitfallAlerts || []).length > 0) {
      lines.push('', '■ ZPD 鷹架設計紅線與防坑提醒');
      activeCw.pitfallAlerts.forEach((a) => lines.push(`- ${a}`));
    }

    lines.push('');
    if (picked.length > 0) {
      for (const stage of grrStages) {
        const group = picked.filter((p) => p.stage === stage.id);
        if (group.length === 0) continue;
        lines.push(`■ ${stage.labelZh}（${group.length} 項）`);
        group.forEach((p, idx) => {
          lines.push(`${idx + 1}. [${getTypeLabel(p.scaffoldType)}] ${p.title}`);
          lines.push(`   - 做法：${p.action}`);
          if (p.fadingCue) lines.push(`   - 撤架訊號：${p.fadingCue}`);
          if (p.zeroCostTip) lines.push(`   - 零成本貼士：${p.zeroCostTip}`);
        });
        lines.push('');
      }
    } else {
      lines.push('（尚未勾選鷹架策略）');
    }

    lines.push('（Zero PII 提醒：本設計單不含任何學生全名、學號或詳細醫療診斷紀錄）');
    return lines.join('\n');
  }

  function renderLocatorBody() {
    const diag = getLocatorDiagnosis();
    return `
      <div class="zpd-locator-body">
        <div class="vark-obs-meta">
          <div class="form-hint" style="margin:0;">
            ${getIconSvg('shield')} <strong>Zero PII：</strong>純本機記憶體判斷，關閉分頁即清除，僅用於選擇合適的教學階梯。
          </div>
          <button type="button" id="zpd-locator-clear" class="btn btn-danger-outline btn-sm" ${diag.total === 0 ? 'disabled' : ''}>
            ${getIconSvg('trash')}一鍵清空勾選
          </button>
        </div>

        <div class="zpd-zone-grid">
          ${ZONE_ORDER.map((zid) => {
            const z = getZoneObj(zid);
            const sigs = locatorSignals.filter((s) => s.zoneId === zid);
            return `
              <div class="zpd-zone-col zpd-zone-${escapeAttr(zid)}">
                <div class="vark-obs-col-head">
                  <strong>${escapeHtml(z.shortZh)}</strong>
                  <span class="badge badge-${escapeAttr(z.badgeTone || 'neutral')}">${diag.counts[zid] || 0}/${sigs.length}</span>
                </div>
                <div class="vark-obs-list">
                  ${sigs.map((sig) => {
                    const checked = checkedSignals.has(sig.id);
                    return `
                      <label class="vark-obs-item ${checked ? 'is-checked' : ''}" for="${escapeAttr(sig.id)}">
                        <input type="checkbox" id="${escapeAttr(sig.id)}" data-zpd-sig="${escapeAttr(sig.id)}" ${checked ? 'checked' : ''}>
                        <span>
                          <strong class="vark-obs-text">${escapeHtml(sig.text)}</strong>
                          ${sig.hint ? `<span class="vark-obs-hint">${escapeHtml(sig.hint)}</span>` : ''}
                        </span>
                      </label>
                    `;
                  }).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="zpd-result-box" id="zpd-locator-result" aria-live="polite">
          <div class="vark-result-head" style="margin-bottom:0;">
            <div style="flex:1 1 280px;min-width:0;">
              <h4 style="margin:0 0 0.2rem;color:var(--text-main);">${escapeHtml(diag.heading)}</h4>
              <p class="form-hint" style="margin:0;">${escapeHtml(diag.summary)}</p>
              ${diag.action ? `<p style="margin:0.45rem 0 0;font-size:0.9rem;"><strong>建議教學調階：</strong>${escapeHtml(diag.action)}</p>` : ''}
            </div>
            <button type="button" id="zpd-apply-locator-btn" class="btn btn-primary btn-sm" ${diag.recommendedStages.length === 0 ? 'disabled' : ''}>
              ${getIconSvg('arrow-right')}一鍵套用建議階段至下方鷹架庫
            </button>
          </div>
          ${diag.recommendedStages.length > 0 ? `
            <div class="flex-wrap-gap mt-1">
              <span class="form-hint" style="font-weight:700;">建議優先選用：</span>
              ${diag.recommendedStages.map((sid) => renderStagePill(getStageObj(sid), { small: true })).join('')}
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  function renderPromptLadderSection() {
    const activeItem = promptHierarchy.find((p) => p.level === activePromptLevel) || promptHierarchy[0];
    return `
      <section class="card mb-3 no-print zpd-ladder-card" aria-label="5 級提示撤架階梯">
        <div class="flex-wrap-gap mb-1" style="justify-content:space-between;">
          <div>
            <h2 style="margin:0;">5 級提示撤架階梯（Prompt Hierarchy &amp; Fading）</h2>
            <p class="form-hint" style="margin:0.15rem 0 0;">由左（高支援）至右（完全撤架）點選任一階梯，查看教師粵語範例與「防提示依賴」退場準則。</p>
          </div>
        </div>

        <div class="zpd-ladder-bar mt-2" role="tablist" aria-label="選擇提示層級">
          ${promptHierarchy.map((item) => `
            <button type="button" class="zpd-ladder-step" role="tab" data-prompt-level="${item.level}" aria-selected="${item.level === activePromptLevel}">
              <span class="zpd-ladder-code">${escapeHtml(item.code)}</span>
              <span class="zpd-ladder-tag">${escapeHtml(item.supportTag)}</span>
            </button>
          `).join('')}
        </div>

        ${activeItem ? `
          <div class="zpd-ladder-detail mt-2" id="zpd-ladder-detail" aria-live="polite">
            <div class="flex-wrap-gap mb-1" style="justify-content:space-between;">
              <h3 style="margin:0;">Level ${activeItem.level}｜${escapeHtml(activeItem.labelZh)}</h3>
              <span class="badge ${activeItem.level === 1 ? 'badge-standard' : activeItem.level >= 4 ? 'badge-exempt' : 'badge-tier'}">${escapeHtml(activeItem.supportTag)}</span>
            </div>
            <p style="margin:0.35rem 0;font-size:0.92rem;"><strong>適用時機：</strong>${escapeHtml(activeItem.whenToUse)}</p>
            <div class="zpd-script-box mt-1">
              <strong>教師粵語提示範例：</strong>${escapeHtml(activeItem.teacherExample)}
            </div>
            <div class="zpd-fading-box mt-1">
              <strong>何時撤架降一級（防提示依賴）：</strong>${escapeHtml(activeItem.fadingRule)}
            </div>
          </div>
        ` : ''}
      </section>
    `;
  }

  function renderCrosswalkSection() {
    const activeCat = data.categoryById.get(selectedCrosswalkSen) || categories[0];
    const cw = data.zpdSenById?.get(activeCat?.id) || crosswalks.find((x) => x.senId === activeCat?.id);

    return `
      <section class="card mb-3 no-print" aria-label="10 類 SEN 及 2E 與 ZPD 鷹架設計對照">
        <div class="flex-wrap-gap mb-1" style="justify-content:space-between;">
          <div>
            <h2 style="margin:0;">10 類 SEN／2E × ZPD 鷹架設計重點與紅線警示</h2>
            <p class="form-hint" style="margin:0.15rem 0 0;">點選任一類別，了解起手鷹架、撤架路徑及必須避開的誤區。</p>
          </div>
        </div>

        <div class="chip-row mt-1 mb-2" role="tablist" aria-label="選擇 SEN 類別對照">
          ${categories.map((cat) => `
            <button type="button" class="chip chip-sm" role="tab" data-zpd-cw-sen="${escapeAttr(cat.id)}" aria-selected="${activeCat?.id === cat.id}" aria-pressed="${activeCat?.id === cat.id}">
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
              <button type="button" id="zpd-filter-by-cw-sen" class="btn btn-secondary btn-sm">
                ${getIconSvg('search')}以「${escapeHtml(activeCat.officialNameZh)}」篩選下方鷹架
              </button>
            </div>

            <div class="grid-2 mt-2 mb-2">
              <div class="card-subtle">
                <strong style="color:var(--primary);">起手鷹架建議</strong>
                <p style="margin:0.25rem 0 0;font-size:0.9rem;">${escapeHtml(cw.startingScaffold)}</p>
              </div>
              <div class="card-subtle">
                <strong style="color:var(--primary);">逐步撤架路徑</strong>
                <p style="margin:0.25rem 0 0;font-size:0.9rem;">${escapeHtml(cw.fadingStrategy)}</p>
              </div>
            </div>

            <p style="margin:0 0 0.75rem;"><strong>ZPD 核心焦點：</strong>${escapeHtml(cw.zpdFocus)}</p>

            ${renderComplianceAlerts(cw.pitfallAlerts, 'ZPD 鷹架設計紅線與防坑提醒')}
          </div>
        ` : ''}
      </section>
    `;
  }

  function renderPlanCoverageStrip() {
    const picked = getSelectedStrategies();
    const { cov, missingFading, statusText } = getCoverageStats(picked);
    return `
      <div class="vark-cov-bar">
        <div class="vark-cov-pills" aria-label="GRR 四階段覆蓋燈號">
          ${grrStages.map((st) => {
            const count = cov[st.id] || 0;
            const covered = count > 0;
            return `<span class="zpd-cov-pill zpd-stage-${escapeAttr(st.id)} ${covered ? 'is-covered' : ''}">${escapeHtml(st.shortZh)} ${covered ? `✓ (${count})` : '○'}</span>`;
          }).join('')}
        </div>
        <span class="vark-cov-status ${missingFading ? 'is-warning' : ''}">${escapeHtml(statusText)}</span>
      </div>
    `;
  }

  function renderPlanPreviewSheet() {
    const picked = getSelectedStrategies();
    const { cov, coveredCount, missingFading } = getCoverageStats(picked);
    const activeSenObj = activeSen !== 'all' ? data.categoryById.get(activeSen) : null;
    const activeCw = activeSen !== 'all' ? data.zpdSenById?.get(activeSen) : null;

    const groupsHtml = grrStages.map((stage) => {
      const group = picked.filter((p) => p.stage === stage.id);
      if (group.length === 0) return '';
      return `
        <div class="prep-stage-group">
          <h4>${escapeHtml(stage.labelZh)}（${group.length} 項）</h4>
          <ul>
            ${group.map((p) => `
              <li>
                ${renderStagePill(stage, { small: true })}<strong>${escapeHtml(p.title)}</strong>：${escapeHtml(p.action)}
                ${p.fadingCue ? `<div class="form-hint" style="margin-top:0.15rem;">撤架訊號：${escapeHtml(p.fadingCue)}</div>` : ''}
                ${p.zeroCostTip ? `<div class="form-hint" style="margin-top:0.1rem;">零成本貼士：${escapeHtml(p.zeroCostTip)}</div>` : ''}
              </li>
            `).join('')}
          </ul>
        </div>
      `;
    }).join('');

    return `
      <div class="zpd-lesson-sheet card-subtle mt-2" id="zpd-lesson-sheet">
        <div class="flex-wrap-gap mb-1" style="justify-content:space-between;align-items:flex-start;">
          <div>
            <h3 style="margin:0;color:var(--primary);">近側發展區（ZPD）課堂鷹架設計單</h3>
            <p class="form-hint" style="margin:0.15rem 0 0;">
              課題：${escapeHtml(planMeta.lessonTopic.trim() || '（未填寫）')}　｜　年級：${escapeHtml(planMeta.gradeBand)}　｜　GRR 覆蓋：${coveredCount}/4 階段
            </p>
          </div>
          <div class="vark-cov-pills">
            ${grrStages.map((st) => {
              const cnt = cov[st.id] || 0;
              return `<span class="zpd-cov-pill zpd-stage-${escapeAttr(st.id)} ${cnt > 0 ? 'is-covered' : ''}">${escapeHtml(st.shortZh)} ${cnt > 0 ? `✓(${cnt})` : '○'}</span>`;
            }).join('')}
          </div>
        </div>

        <div class="grid-3 mt-1 mb-2 zpd-sheet-meta-grid">
          <div class="card-subtle" style="padding:0.55rem 0.7rem;">
            <span class="form-hint" style="font-weight:700;">本課學習目標</span>
            <p style="margin:0.15rem 0 0;font-size:0.88rem;">${escapeHtml(planMeta.learningGoal.trim() || '（未填寫）')}</p>
          </div>
          <div class="card-subtle" style="padding:0.55rem 0.7rem;">
            <span class="form-hint" style="font-weight:700;">學生現時獨立起點</span>
            <p style="margin:0.15rem 0 0;font-size:0.88rem;">${escapeHtml(planMeta.independentBaseline.trim() || '（未填寫）')}</p>
          </div>
          <div class="card-subtle" style="padding:0.55rem 0.7rem;">
            <span class="form-hint" style="font-weight:700;">ZPD 目標步距（搭架後可達）</span>
            <p style="margin:0.15rem 0 0;font-size:0.88rem;">${escapeHtml(planMeta.zpdStepTarget.trim() || '（未填寫）')}</p>
          </div>
        </div>

        ${activeSenObj ? `<p style="margin:0.3rem 0;font-size:0.88rem;"><strong>重點照顧類別：</strong>${escapeHtml(activeSenObj.officialNameZh)}</p>` : ''}
        ${missingFading ? `<div class="zpd-fading-warning mb-1">${getIconSvg('alert')}<span>尚未選取「階段 4｜逐步撤架」策略，建議補選至少 1 項明確退場條件。</span></div>` : ''}
        ${activeCw && (activeCw.pitfallAlerts || []).length > 0 ? renderComplianceAlerts(activeCw.pitfallAlerts, `${activeSenObj?.officialNameZh || ''}ZPD 紅線與防坑提醒`) : ''}

        ${picked.length > 0 ? groupsHtml : `<p class="form-hint" style="margin:0.75rem 0;">尚未勾選任何鷹架策略。請於下方 32 項策略庫勾選所需做法，本設計單會即時更新。</p>`}

        <p class="form-hint print-only-block mt-2" style="margin-bottom:0;">匯出自「小學全校參與融合教育支援平台」・嚴守零學生個人資料（Zero PII）原則，請勿填寫學生全名或敏感醫療資料。</p>
      </div>
    `;
  }

  function renderPlanPanel() {
    const picked = getSelectedStrategies();
    return `
      <section class="card vark-plan-shell mb-3" aria-label="ZPD 課堂鷹架設計單面板">
        <div class="vark-plan-head">
          <div class="vark-plan-head-copy">
            <h3 style="margin:0;">${getIconSvg('clipboard')} ZPD 課堂鷹架設計單（已選 ${picked.length} 項）</h3>
            ${renderPlanCoverageStrip()}
          </div>
          <button type="button" id="zpd-plan-toggle" class="btn ${showPlan ? 'btn-outline' : 'btn-primary'} btn-sm no-print" aria-expanded="${showPlan}">
            ${getIconSvg('chevron')}<span>${showPlan ? '收合設計單' : '展開編輯／PDF'}</span>
          </button>
        </div>

        ${showPlan ? `
          <div class="zpd-plan-body mt-2">
            ${renderZeroPiiBanner('zpd-plan-clear')}

            <div class="grid-2 mt-1 no-print">
              <div class="form-field" style="margin-bottom:0;">
                <label for="zpd-meta-topic">課題／單元名稱（選填）</label>
                <input id="zpd-meta-topic" class="input" type="text" maxlength="60" placeholder="例如：小四數學・分數加減應用題" value="${escapeAttr(planMeta.lessonTopic)}">
              </div>
              <div class="form-field" style="margin-bottom:0;">
                <label for="zpd-meta-grade">年級階段</label>
                <select id="zpd-meta-grade" class="select">
                  <option value="P1-P3 初小" ${planMeta.gradeBand === 'P1-P3 初小' ? 'selected' : ''}>P1-P3 初小</option>
                  <option value="P4-P6 高小" ${planMeta.gradeBand === 'P4-P6 高小' ? 'selected' : ''}>P4-P6 高小</option>
                  <option value="P1-P6 全校通用" ${planMeta.gradeBand === 'P1-P6 全校通用' ? 'selected' : ''}>P1-P6 全校通用</option>
                </select>
              </div>
            </div>

            <div class="grid-3 mt-1 no-print">
              <div class="form-field" style="margin-bottom:0;">
                <label for="zpd-meta-goal">本課學習目標（勿填學生姓名）</label>
                <input id="zpd-meta-goal" class="input" type="text" maxlength="80" placeholder="例如：能辨認異分母分數加法步驟" value="${escapeAttr(planMeta.learningGoal)}">
              </div>
              <div class="form-field" style="margin-bottom:0;">
                <label for="zpd-meta-baseline">學生現時獨立起點</label>
                <input id="zpd-meta-baseline" class="input" type="text" maxlength="80" placeholder="例如：可獨力完成同分母加法" value="${escapeAttr(planMeta.independentBaseline)}">
              </div>
              <div class="form-field" style="margin-bottom:0;">
                <label for="zpd-meta-target">ZPD 目標步距（搭架後可達）</label>
                <input id="zpd-meta-target" class="input" type="text" maxlength="80" placeholder="例如：配步驟卡完成 2 題通分" value="${escapeAttr(planMeta.zpdStepTarget)}">
              </div>
            </div>

            <div class="flex-wrap-gap mt-2 no-print">
              <button type="button" id="zpd-copy-btn" class="btn btn-secondary btn-sm" ${picked.length === 0 ? 'disabled' : ''}>${getIconSvg('copy')}一鍵複製純文字</button>
              <button type="button" id="zpd-print-btn" class="btn btn-primary btn-sm" ${picked.length === 0 ? 'disabled' : ''}>${getIconSvg('file-pdf')}製作 A4 鷹架設計單 PDF</button>
              <span class="form-hint">一鍵本機製作 PDF，自動保留柔和色塊</span>
            </div>

            <div id="zpd-copy-feedback" class="copy-toast" role="status" aria-live="polite" hidden></div>

            <div id="zpd-plan-sheet-wrap">
              ${renderPlanPreviewSheet()}
            </div>
          </div>
        ` : ''}
      </section>
    `;
  }

  function render() {
    const filtered = getFilteredStrategies();
    const diag = getLocatorDiagnosis();
    const visibleStages = activeStagesFilter.size > 0
      ? grrStages.filter((st) => activeStagesFilter.has(st.id))
      : grrStages;

    container.innerHTML = `
      <div class="zpd-intro-banner mb-3">
        <div class="zpd-intro-icon">${getIconSvg('mountain')}</div>
        <div style="flex:1 1 280px;min-width:0;">
          <strong>${escapeHtml(note.title || '近側發展區（ZPD）鷹架設計與撤架支援')}</strong>
          <p style="margin:0.2rem 0 0;">${escapeHtml(note.body || '')}</p>
          <div class="zpd-zones-visual mt-2" aria-label="ZPD 三大區間示意">
            ${zones.map((z) => `
              <div class="zpd-mini-zone zpd-zone-${escapeAttr(z.id)}">
                <strong>${escapeHtml(z.order)}. ${escapeHtml(z.shortZh)}</strong>
                <span>${escapeHtml(z.id === 'independent' ? '太易／精簡並延伸' : z.id === 'zpd' ? '搭架並計劃撤架' : '降階減負再示範')}</span>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <section class="card mb-3 no-print" aria-label="課堂 ZPD 區間快速定位器">
        <button type="button" id="zpd-locator-toggle" class="vark-obs-toggle" aria-expanded="${showLocator}">
          <span class="vark-obs-toggle-title">
            ${getIconSvg('compass')}
            <span>
              <strong>課堂 ZPD 區間快速定位器（9 項訊號・Zero PII）</strong>
              <span class="form-hint" style="display:block;margin:0.1rem 0 0;font-weight:400;">勾選學生當下的課堂表現，快速分辨處於舒適區、ZPD 黃金區抑或超負荷挫折區，並一鍵套用對應 GRR 階段。</span>
            </span>
          </span>
          <span class="flex-wrap-gap">
            <span class="badge badge-tier">已勾選 ${diag.total} / ${locatorSignals.length} 項</span>
            <span class="accordion-chevron">${getIconSvg('chevron')}</span>
          </span>
        </button>

        <div id="zpd-locator-panel" ${showLocator ? '' : 'hidden'}>
          ${renderLocatorBody()}
        </div>
      </section>

      ${renderPromptLadderSection()}

      ${renderCrosswalkSection()}

      <div id="zpd-plan-mount">
        ${renderPlanPanel()}
      </div>

      <section id="zpd-library-section" aria-label="GRR 四階段鷹架策略庫">
        <div class="flex-wrap-gap mb-2" style="justify-content:space-between;">
          <div>
            <h2 style="margin:0;">漸進釋放責任（GRR）四階段鷹架策略庫（共 ${strategies.length} 項）</h2>
            <p class="form-hint" style="margin:0.15rem 0 0;">每項策略均標註明確的「撤架退場訊號（Fading Cue）」，勾選即可自動組裝上方 A4 設計單。</p>
          </div>
          <div class="flex-wrap-gap no-print">
            <a href="#teacher/coop" class="btn btn-outline btn-sm">${getIconSvg('users')}合作學習（Kagan / J&amp;J）</a>
            <a href="#teacher/subject" class="btn btn-outline btn-sm">${getIconSvg('book-open')}5 科分層調適（已含 ZPD 標記）</a>
            <a href="#teacher/dictation" class="btn btn-outline btn-sm">${getIconSvg('edit')}默書調適（已含 ZPD 撤架）</a>
          </div>
        </div>

        <section class="filter-panel no-print" aria-label="ZPD 鷹架策略篩選條件">
          <div class="filter-track">
            <div class="filter-track-header">
              <span class="filter-track-label">GRR 階段篩選（可複選）</span>
              <div class="chip-row" role="group" aria-label="GRR 階段">
                <button type="button" class="chip chip-sm" data-zpd-stage="all" aria-pressed="${activeStagesFilter.size === 0}">全部階段 (${strategies.length})</button>
                ${grrStages.map((st) => `
                  <button type="button" class="chip chip-sm" data-zpd-stage="${escapeAttr(st.id)}" aria-pressed="${activeStagesFilter.has(st.id)}">
                    ${getIconSvg(st.icon)}<span>${escapeHtml(st.shortZh)}</span>
                  </button>
                `).join('')}
              </div>
            </div>
          </div>

          <div class="filter-track">
            <div class="grid-3">
              <div class="form-field" style="margin-bottom:0;">
                <label for="zpd-type-select">鷹架類型篩選</label>
                <select id="zpd-type-select" class="select">
                  <option value="all" ${activeType === 'all' ? 'selected' : ''}>全部鷹架類型</option>
                  ${scaffoldTypes.map((t) => `<option value="${escapeAttr(t.id)}" ${activeType === t.id ? 'selected' : ''}>${escapeHtml(t.labelZh)}</option>`).join('')}
                </select>
              </div>
              <div class="form-field" style="margin-bottom:0;">
                <label for="zpd-sen-select">SEN／2E 類別篩選</label>
                <select id="zpd-sen-select" class="select">
                  <option value="all" ${activeSen === 'all' ? 'selected' : ''}>全部 SEN／2E 類別</option>
                  ${categories.map((c) => `<option value="${escapeAttr(c.id)}" ${activeSen === c.id ? 'selected' : ''}>${escapeHtml(c.officialNameZh)}</option>`).join('')}
                </select>
              </div>
              <div class="form-field" style="margin-bottom:0;">
                <label for="zpd-search">關鍵字搜尋</label>
                <div class="search-input-wrap">
                  ${getIconSvg('search')}
                  <input id="zpd-search" type="search" class="input input-search" placeholder="如：半成品、思考出聲、退出券…" value="${escapeAttr(keyword)}">
                </div>
              </div>
            </div>
            <div class="filter-track-header mt-1">
              <span class="filter-track-label">年級範圍</span>
              <div class="chip-row" role="group" aria-label="年級">
                <button type="button" class="chip chip-sm" data-zpd-grade="all" aria-pressed="${activeGrade === 'all'}">全部</button>
                <button type="button" class="chip chip-sm" data-zpd-grade="P1-P3" aria-pressed="${activeGrade === 'P1-P3'}">P1-P3 初小</button>
                <button type="button" class="chip chip-sm" data-zpd-grade="P4-P6" aria-pressed="${activeGrade === 'P4-P6'}">P4-P6 高小</button>
              </div>
            </div>
          </div>
        </section>

        <div class="results-meta no-print">
          <span>目前顯示 <strong>${filtered.length}</strong> 項鷹架策略${activeStagesFilter.size > 0 ? `（階段：${[...activeStagesFilter].map((id) => getStageObj(id).shortZh).join('、')}）` : ''}${activeSen !== 'all' ? `（SEN：${escapeHtml(data.categoryById.get(activeSen)?.officialNameZh || activeSen)}）` : ''}</span>
          ${(activeStagesFilter.size > 0 || activeType !== 'all' || activeGrade !== 'all' || activeSen !== 'all' || keyword) ? `
            <button type="button" id="zpd-reset-filters" class="btn btn-outline btn-sm">${getIconSvg('refresh')}重設篩選</button>
          ` : ''}
        </div>

        <div class="zpd-stage-grid">
          ${visibleStages.map((stage) => {
            const items = filtered.filter((s) => s.stage === stage.id);
            return `
              <section class="stage-column" aria-label="${escapeAttr(stage.labelZh)}">
                <div class="stage-column-head">
                  <div>
                    <h3 style="margin:0;">${escapeHtml(stage.labelZh)}</h3>
                    <span class="form-hint" style="display:block;font-size:0.78rem;">${escapeHtml(stage.roleFocus)}</span>
                  </div>
                  <span class="badge badge-neutral">${items.length} 項</span>
                </div>
                ${items.length > 0 ? items.map((st) => {
                  const checked = selectedStrategyIds.has(st.id);
                  const senLabels = (st.senCategoryIds || [])
                    .map((id) => data.categoryById.get(id)?.officialNameZh)
                    .filter(Boolean)
                    .slice(0, 3);
                  return `
                    <article class="diff-card ${checked ? 'is-selected' : ''}">
                      <label class="diff-card-check" for="zp-${escapeAttr(st.id)}">
                        <input type="checkbox" id="zp-${escapeAttr(st.id)}" data-zpd-pick="${escapeAttr(st.id)}" ${checked ? 'checked' : ''}>
                        <span class="diff-card-title">${escapeHtml(st.title)}</span>
                      </label>
                      <div class="cat-badges mb-1">
                        ${renderStagePill(stage, { small: true })}
                        <span class="badge badge-neutral">${escapeHtml(getTypeLabel(st.scaffoldType))}</span>
                        ${(st.grades || []).map((g) => `<span class="badge badge-neutral">${escapeHtml(g)}</span>`).join('')}
                        ${senLabels.map((lbl) => `<span class="badge badge-tier">${escapeHtml(lbl)}</span>`).join('')}
                      </div>
                      <p style="margin:0 0 0.45rem;font-size:0.92rem;">${escapeHtml(st.action)}</p>
                      ${st.fadingCue ? `<div class="zpd-fading-cue mb-1"><strong>撤架退場訊號：</strong>${escapeHtml(st.fadingCue)}</div>` : ''}
                      ${st.zeroCostTip ? `<div class="zero-cost-tip"><strong>零成本貼士：</strong>${escapeHtml(st.zeroCostTip)}</div>` : ''}
                    </article>
                  `;
                }).join('') : `<div class="empty-state" style="padding:1.25rem;"><p style="margin:0;font-size:0.9rem;">此階段暫無符合篩選條件的策略。</p></div>`}
              </section>
            `;
          }).join('')}
        </div>
      </section>
    `;

    bindEvents();
  }

  function refreshLocatorOnly() {
    const panel = container.querySelector('#zpd-locator-panel');
    const toggleBtn = container.querySelector('#zpd-locator-toggle');
    if (toggleBtn) {
      const badge = toggleBtn.querySelector('.badge-tier');
      if (badge) badge.textContent = `已勾選 ${checkedSignals.size} / ${locatorSignals.length} 項`;
    }
    if (panel) {
      panel.innerHTML = renderLocatorBody();
      bindLocatorEvents();
    }
  }

  function bindLocatorEvents() {
    container.querySelectorAll('[data-zpd-sig]').forEach((box) => {
      box.addEventListener('change', () => {
        const id = box.dataset.zpdSig;
        if (box.checked) checkedSignals.add(id);
        else checkedSignals.delete(id);
        refreshLocatorOnly();
      });
    });

    const clearBtn = container.querySelector('#zpd-locator-clear');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        checkedSignals.clear();
        refreshLocatorOnly();
        announce('已清空所有 ZPD 區間觀察訊號');
      });
    }

    const applyBtn = container.querySelector('#zpd-apply-locator-btn');
    if (applyBtn) {
      applyBtn.addEventListener('click', () => {
        const { recommendedStages, heading } = getLocatorDiagnosis();
        if (recommendedStages.length === 0) return;
        activeStagesFilter.clear();
        recommendedStages.forEach((sid) => activeStagesFilter.add(sid));
        render();
        const lib = container.querySelector('#zpd-library-section');
        if (lib) lib.scrollIntoView({ behavior: 'smooth', block: 'start' });
        announce(`已根據「${heading}」套用建議 GRR 階段`);
      });
    }
  }

  function refreshPlanMountOnly() {
    const mount = container.querySelector('#zpd-plan-mount');
    if (mount) {
      mount.innerHTML = renderPlanPanel();
      bindPlanEvents();
    }
  }

  function bindPlanEvents() {
    const toggle = container.querySelector('#zpd-plan-toggle');
    if (toggle) {
      toggle.addEventListener('click', () => {
        showPlan = !showPlan;
        refreshPlanMountOnly();
      });
    }

    const bindMeta = (sel, key) => {
      const el = container.querySelector(sel);
      if (!el) return;
      const update = () => {
        planMeta[key] = el.value;
        const sheetWrap = container.querySelector('#zpd-plan-sheet-wrap');
        if (sheetWrap) sheetWrap.innerHTML = renderPlanPreviewSheet();
      };
      el.addEventListener('input', update);
      el.addEventListener('change', update);
    };
    bindMeta('#zpd-meta-topic', 'lessonTopic');
    bindMeta('#zpd-meta-grade', 'gradeBand');
    bindMeta('#zpd-meta-goal', 'learningGoal');
    bindMeta('#zpd-meta-baseline', 'independentBaseline');
    bindMeta('#zpd-meta-target', 'zpdStepTarget');

    const copyBtn = container.querySelector('#zpd-copy-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const ok = await copyTextToClipboard(buildPlainTextPlan());
        const fb = container.querySelector('#zpd-copy-feedback');
        if (fb) {
          fb.hidden = false;
          fb.textContent = ok
            ? '已複製 ZPD 鷹架設計單純文字！可直接貼入教案、備課簿或 Google Docs。'
            : '瀏覽器未能自動複製，請改用「製作 A4 鷹架設計單 PDF」。';
          setTimeout(() => { fb.hidden = true; }, 4000);
        }
        announce(ok ? '已複製 ZPD 設計單文字' : '複製失敗');
      });
    }

    const printBtn = container.querySelector('#zpd-print-btn');
    if (printBtn) {
      printBtn.addEventListener('click', () => exportScopedPdf('zpd-scaffold-a4', { triggerButton: printBtn }));
    }

    const clearBtn = container.querySelector('#zpd-plan-clear');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        selectedStrategyIds.clear();
        planMeta = createEmptyPlanMeta();
        render();
        announce('已清空 ZPD 鷹架設計單全部輸入與勾選');
      });
    }
  }

  function bindEvents() {
    const locToggle = container.querySelector('#zpd-locator-toggle');
    if (locToggle) {
      locToggle.addEventListener('click', () => {
        showLocator = !showLocator;
        locToggle.setAttribute('aria-expanded', showLocator ? 'true' : 'false');
        const panel = container.querySelector('#zpd-locator-panel');
        if (panel) panel.hidden = !showLocator;
      });
    }

    bindLocatorEvents();
    bindPlanEvents();

    container.querySelectorAll('[data-prompt-level]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activePromptLevel = Number(btn.dataset.promptLevel);
        render();
      });
    });

    container.querySelectorAll('[data-zpd-cw-sen]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedCrosswalkSen = btn.dataset.zpdCwSen;
        render();
      });
    });

    const cwFilterBtn = container.querySelector('#zpd-filter-by-cw-sen');
    if (cwFilterBtn) {
      cwFilterBtn.addEventListener('click', () => {
        activeSen = selectedCrosswalkSen;
        render();
        const lib = container.querySelector('#zpd-library-section');
        if (lib) lib.scrollIntoView({ behavior: 'smooth', block: 'start' });
        announce(`已按 ${data.categoryById.get(activeSen)?.officialNameZh || activeSen} 篩選 ZPD 鷹架策略`);
      });
    }

    container.querySelectorAll('[data-zpd-stage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.zpdStage;
        if (sid === 'all') {
          activeStagesFilter.clear();
        } else if (activeStagesFilter.has(sid)) {
          activeStagesFilter.delete(sid);
        } else {
          activeStagesFilter.add(sid);
        }
        render();
      });
    });

    const typeSel = container.querySelector('#zpd-type-select');
    if (typeSel) typeSel.addEventListener('change', () => { activeType = typeSel.value; render(); });

    const senSel = container.querySelector('#zpd-sen-select');
    if (senSel) senSel.addEventListener('change', () => { activeSen = senSel.value; render(); });

    container.querySelectorAll('[data-zpd-grade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeGrade = btn.dataset.zpdGrade;
        render();
      });
    });

    const searchEl = container.querySelector('#zpd-search');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        keyword = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = container.querySelector('#zpd-search');
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch {}
        }
      });
    }

    const resetBtn = container.querySelector('#zpd-reset-filters');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        activeStagesFilter.clear();
        activeType = 'all';
        activeGrade = 'all';
        activeSen = 'all';
        keyword = '';
        render();
      });
    }

    container.querySelectorAll('[data-zpd-pick]').forEach((box) => {
      box.addEventListener('change', () => {
        const id = box.dataset.zpdPick;
        if (box.checked) selectedStrategyIds.add(id);
        else selectedStrategyIds.delete(id);
        const card = box.closest('.diff-card');
        if (card) card.classList.toggle('is-selected', box.checked);
        refreshPlanMountOnly();
      });
    });
  }

  render();
}
