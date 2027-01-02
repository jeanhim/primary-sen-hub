/**
 * varkClassroom.js — VARK 多感官課堂支援（含教師觀察快測、10 類 SEN/2E 避坑對照、32 項策略庫與 UDL 備課單）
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

const CHANNEL_ORDER = ['V', 'A', 'R', 'K'];

function renderVarkPill(channel, { small = false, compactText = false } = {}) {
  if (!channel) return '';
  const code = channel.id || channel.code;
  const cls = `vark-pill ${small ? 'vark-pill-sm' : ''} vark-pill-${String(code || '').toLowerCase()}`;
  const label = compactText ? code : (channel.shortZh || `${code}`);
  return `<span class="${cls}">${getIconSvg(channel.icon || 'sparkles')}<span>${escapeHtml(label)}</span></span>`;
}

export function renderVarkClassroom(container, ctx) {
  const { data } = ctx;
  const vark = data.varkData || {};
  const channels = vark.channels || [];
  const stages = vark.stages || [];
  const observations = vark.observationChecklist || [];
  const crosswalks = vark.senCrosswalk || [];
  const strategies = vark.strategies || [];
  const categories = data.senData?.categories || [];
  const udlNote = vark.udlPedagogyNote || {};

  // Pure in-memory Zero-PII state
  const checkedObs = new Set();
  const selectedStrategyIds = new Set();
  const activeChannels = new Set(); // empty = all channels
  let activeGrade = 'all';
  let activeSen = 'all';
  let selectedCrosswalkSen = categories.some((c) => c.id === 'spld') ? 'spld' : (categories[0]?.id || 'spld');
  let keyword = '';
  let showQuickCheck = false;
  let showPlan = false;
  let planMeta = createEmptyPlanMeta();

  function createEmptyPlanMeta() {
    return {
      lessonTopic: '',
      gradeBand: 'P1-P3 初小',
      notes: ''
    };
  }

  function getChannelObj(code) {
    return data.varkChannelById?.get(code) || channels.find((c) => c.id === code) || { id: code, shortZh: code, nameZh: code, icon: 'sparkles', themeColor: '#0277BD' };
  }

  function getObsStats() {
    const counts = { V: 0, A: 0, R: 0, K: 0 };
    let total = 0;
    for (const obs of observations) {
      if (checkedObs.has(obs.id)) {
        counts[obs.channel] = (counts[obs.channel] || 0) + 1;
        total += 1;
      }
    }
    const maxCount = Math.max(counts.V, counts.A, counts.R, counts.K);
    const percents = {};
    for (const code of CHANNEL_ORDER) {
      percents[code] = total > 0 ? Math.round((counts[code] / total) * 100) : 0;
    }

    let profileLabel = '尚未勾選觀察表現';
    let profileDesc = '請在上方勾選你在日常課堂觀察到的學生表現（可複選），系統會即時分析各感官渠道比例。';
    let recommendedCodes = [];

    if (total > 0) {
      // Channels sharing top score or within 1 tick (if >= 2) are grouped as multimodal preference
      const topExact = CHANNEL_ORDER.filter((code) => counts[code] === maxCount);
      const nearTop = maxCount >= 2
        ? CHANNEL_ORDER.filter((code) => counts[code] >= maxCount - 1 && counts[code] > 0)
        : topExact;

      if (nearTop.length === 4) {
        recommendedCodes = [...CHANNEL_ORDER];
        profileLabel = '均衡多模態傾向（V + A + R + K）';
        profileDesc = '四種感官渠道表現相當均衡，建議於同一堂課彈性交替運用圖表、口述、步驟文字與實作活動。';
      } else if (topExact.length === 1 && nearTop.length === 1) {
        const ch = getChannelObj(topExact[0]);
        recommendedCodes = [topExact[0]];
        profileLabel = `明顯單一優勢傾向：${ch.shortZh}`;
        profileDesc = `目前觀察表現集中於${ch.nameZh}。建議以該渠道作為切入主軸，同時搭配另外 1–2 種感官強化遷移（UDL 多模態原則）。`;
      } else {
        recommendedCodes = nearTop;
        const labels = recommendedCodes.map((c) => getChannelObj(c).shortZh).join(' + ');
        profileLabel = `多模態組合傾向：${labels}`;
        profileDesc = `學生同時善用多個渠道學習。可一鍵套用「${labels}」篩選下方實戰策略，設計一課多感官方案。`;
      }
    }

    return { counts, total, maxCount, percents, profileLabel, profileDesc, recommendedCodes };
  }

  function getFilteredStrategies() {
    const q = keyword.trim().toLowerCase();
    return strategies.filter((st) => {
      if (activeChannels.size > 0 && !activeChannels.has(st.channel)) return false;
      if (activeGrade !== 'all' && !(st.grades || []).includes(activeGrade)) return false;
      if (activeSen !== 'all' && !(st.senCategoryIds || []).includes(activeSen)) return false;
      if (q) {
        const hay = `${st.title} ${st.action} ${st.zeroCostTip || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function getSelectedStrategies() {
    return strategies.filter((s) => selectedStrategyIds.has(s.id));
  }

  function getCoverageStats(picked) {
    const cov = { V: 0, A: 0, R: 0, K: 0 };
    for (const s of picked) {
      if (cov[s.channel] !== undefined) cov[s.channel] += 1;
    }
    const coveredCount = CHANNEL_ORDER.filter((c) => cov[c] > 0).length;
    let statusText = '尚未選取策略，勾選下方任意策略即可自動組成多感官備課單';
    if (picked.length > 0 && coveredCount === 1) {
      const onlyCode = CHANNEL_ORDER.find((c) => cov[c] > 0);
      statusText = `目前只涵蓋「${getChannelObj(onlyCode).shortZh}」單一渠道，建議再補 1 種渠道達致 UDL 多模態均衡`;
    } else if (coveredCount >= 2) {
      statusText = `已覆蓋 ${coveredCount} 個感官渠道（多模態均衡）`;
    }
    return { cov, coveredCount, statusText };
  }

  function buildPlainTextPlan() {
    const picked = getSelectedStrategies();
    const { cov, coveredCount } = getCoverageStats(picked);
    const covSummary = CHANNEL_ORDER.map((c) => `${c}:${cov[c] > 0 ? cov[c] : 0}`).join(' / ');
    const activeSenObj = activeSen !== 'all' ? data.categoryById.get(activeSen) : null;
    const activeCw = activeSen !== 'all' ? data.varkSenCrosswalkById?.get(activeSen) : null;

    const lines = [
      '【一課多感官（VARK / UDL）備課單｜Primary SEN Support Hub】',
      `課題／單元：${planMeta.lessonTopic.trim() || '（未填寫）'}`,
      `年級階段：${planMeta.gradeBand}`,
      `重點照顧類別：${activeSenObj ? activeSenObj.officialNameZh : '全班共融（未限定單一 SEN）'}`,
      `感官渠道覆蓋（共 ${coveredCount} / 4）：${covSummary}`,
      planMeta.notes.trim() ? `課堂備註／分組分工：${planMeta.notes.trim()}` : '',
      ''
    ].filter((l) => l !== '');

    if (activeCw && (activeCw.pitfallAlerts || []).length > 0) {
      lines.push('');
      lines.push('■ 課堂感官避坑與合規提醒');
      activeCw.pitfallAlerts.forEach((a) => lines.push(`- ${a}`));
    }

    lines.push('');
    if (picked.length > 0) {
      for (const stage of stages) {
        const group = picked.filter((p) => p.stage === stage.id);
        if (group.length === 0) continue;
        lines.push(`■ ${stage.labelZh}（${group.length} 項）`);
        group.forEach((p, idx) => {
          lines.push(`${idx + 1}. [${p.channel}] ${p.title}`);
          lines.push(`   - 做法：${p.action}`);
          if (p.zeroCostTip) lines.push(`   - 零成本貼士：${p.zeroCostTip}`);
        });
        lines.push('');
      }
    } else {
      lines.push('（尚未勾選課堂策略）');
    }

    lines.push('（Zero PII 提醒：本備課單不含任何學生全名、學號或詳細醫療診斷紀錄）');
    return lines.join('\n');
  }

  function renderQuickCheckBody() {
    const stats = getObsStats();
    return `
      <div class="vark-obs-body">
        <div class="vark-obs-meta">
          <div class="form-hint" style="margin:0;">
            ${getIconSvg('shield')} <strong>Zero PII：</strong>純本機記憶體計算，關閉分頁即自動清除，切勿用作診斷或貼標籤。
          </div>
          <button type="button" id="vark-obs-clear" class="btn btn-danger-outline btn-sm" ${stats.total === 0 ? 'disabled' : ''}>
            ${getIconSvg('trash')}一鍵清空所有勾選
          </button>
        </div>

        <div class="vark-obs-grid">
          ${channels.map((ch) => {
            const items = observations.filter((o) => o.channel === ch.id);
            return `
              <div class="vark-obs-col" style="--ch-color:${escapeAttr(ch.themeColor)};--ch-tint:${escapeAttr(ch.tintBg)};--ch-border:${escapeAttr(ch.borderColor)};">
                <div class="vark-obs-col-head">
                  ${renderVarkPill(ch)}
                  <span class="badge badge-neutral">${stats.counts[ch.id]}/${items.length}</span>
                </div>
                <div class="vark-obs-list">
                  ${items.map((obs) => {
                    const checked = checkedObs.has(obs.id);
                    return `
                      <label class="vark-obs-item ${checked ? 'is-checked' : ''}" for="${escapeAttr(obs.id)}">
                        <input type="checkbox" id="${escapeAttr(obs.id)}" data-obs-id="${escapeAttr(obs.id)}" ${checked ? 'checked' : ''}>
                        <span>
                          <strong class="vark-obs-text">${escapeHtml(obs.text)}</strong>
                          ${obs.hint ? `<span class="vark-obs-hint">${escapeHtml(obs.hint)}</span>` : ''}
                        </span>
                      </label>
                    `;
                  }).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="vark-result-summary" id="vark-obs-result" aria-live="polite">
          <div class="vark-result-head">
            <div>
              <h4 style="margin:0 0 0.2rem;color:var(--text-main);">${escapeHtml(stats.profileLabel)}</h4>
              <p class="form-hint" style="margin:0;">${escapeHtml(stats.profileDesc)}</p>
            </div>
            <button type="button" id="vark-apply-obs-btn" class="btn btn-primary btn-sm" ${stats.recommendedCodes.length === 0 ? 'disabled' : ''}>
              ${getIconSvg('arrow-right')}一鍵套用推薦渠道至下方策略庫
            </button>
          </div>

          <div class="vark-meters">
            ${channels.map((ch) => {
              const pct = stats.percents[ch.id] || 0;
              const cnt = stats.counts[ch.id] || 0;
              const isRec = stats.recommendedCodes.includes(ch.id);
              return `
                <div class="vark-meter-row ${isRec ? 'is-recommended' : ''}">
                  <span class="vark-meter-label">${renderVarkPill(ch, { small: true })}</span>
                  <div class="vark-meter-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${escapeAttr(ch.shortZh)} 比例">
                    <div class="vark-meter-fill vark-fill-${ch.id.toLowerCase()}" style="width:${pct}%;"></div>
                  </div>
                  <span class="vark-meter-val"><strong>${pct}%</strong>（${cnt} 項）</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function renderPlanCoverageStrip() {
    const picked = getSelectedStrategies();
    const { cov, statusText } = getCoverageStats(picked);
    return `
      <div class="vark-cov-bar">
        <div class="vark-cov-pills" aria-label="感官渠道覆蓋燈號">
          ${channels.map((ch) => {
            const count = cov[ch.id] || 0;
            const covered = count > 0;
            return `<span class="vark-cov-pill vark-pill-${ch.id.toLowerCase()} ${covered ? 'is-covered' : ''}">${escapeHtml(ch.id)} ${covered ? `✓ (${count})` : '○'}</span>`;
          }).join('')}
        </div>
        <span class="vark-cov-status">${escapeHtml(statusText)}</span>
      </div>
    `;
  }

  function renderPlanPreviewSheet() {
    const picked = getSelectedStrategies();
    const { cov, coveredCount } = getCoverageStats(picked);
    const activeSenObj = activeSen !== 'all' ? data.categoryById.get(activeSen) : null;
    const activeCw = activeSen !== 'all' ? data.varkSenCrosswalkById?.get(activeSen) : null;

    const groupsHtml = stages.map((stage) => {
      const group = picked.filter((p) => p.stage === stage.id);
      if (group.length === 0) return '';
      return `
        <div class="prep-stage-group">
          <h4>${escapeHtml(stage.labelZh)}（${group.length} 項）</h4>
          <ul>
            ${group.map((p) => `
              <li>
                ${renderVarkPill(getChannelObj(p.channel), { small: true })}
                <strong>${escapeHtml(p.title)}</strong>：${escapeHtml(p.action)}
                ${p.zeroCostTip ? `<div class="form-hint" style="margin-top:0.15rem;">零成本貼士：${escapeHtml(p.zeroCostTip)}</div>` : ''}
              </li>
            `).join('')}
          </ul>
        </div>
      `;
    }).join('');

    return `
      <div class="vark-lesson-sheet card-subtle mt-2" id="vark-lesson-sheet">
        <div class="flex-wrap-gap mb-1" style="justify-content:space-between;align-items:flex-start;">
          <div>
            <h3 style="margin:0;color:var(--primary);">一課多感官（VARK / UDL）備課單</h3>
            <p class="form-hint" style="margin:0.15rem 0 0;">
              課題：${escapeHtml(planMeta.lessonTopic.trim() || '（未填寫）')}　｜　年級：${escapeHtml(planMeta.gradeBand)}　｜　覆蓋：${coveredCount}/4 渠道
            </p>
          </div>
          <div class="vark-cov-pills">
            ${CHANNEL_ORDER.map((code) => {
              const cnt = cov[code] || 0;
              return `<span class="vark-cov-pill vark-pill-${code.toLowerCase()} ${cnt > 0 ? 'is-covered' : ''}">${code} ${cnt > 0 ? `✓(${cnt})` : '○'}</span>`;
            }).join('')}
          </div>
        </div>

        ${activeSenObj ? `<p style="margin:0.35rem 0;font-size:0.88rem;"><strong>重點照顧類別：</strong>${escapeHtml(activeSenObj.officialNameZh)}</p>` : ''}
        ${planMeta.notes.trim() ? `<p style="margin:0.35rem 0;font-size:0.88rem;"><strong>課堂備註／分工：</strong>${escapeHtml(planMeta.notes.trim())}</p>` : ''}

        ${activeCw && (activeCw.pitfallAlerts || []).length > 0 ? renderComplianceAlerts(activeCw.pitfallAlerts, `${activeSenObj?.officialNameZh || ''}感官避坑提醒`) : ''}

        ${picked.length > 0 ? groupsHtml : `<p class="form-hint" style="margin:0.75rem 0;">尚未勾選任何策略。請於下方 32 項策略庫勾選心水做法，本預覽單會即時更新。</p>`}

        <p class="form-hint print-only-block mt-2" style="margin-bottom:0;">匯出自「小學全校參與融合教育支援平台」・嚴守零學生個人資料（Zero PII）原則，請勿填寫學生全名或敏感醫療資料。</p>
      </div>
    `;
  }

  function renderPlanPanel() {
    const picked = getSelectedStrategies();
    return `
      <section class="card vark-plan-shell mb-3" aria-label="一課多感官備課單面板">
        <div class="vark-plan-head">
          <div class="vark-plan-head-copy">
            <h3 style="margin:0;">${getIconSvg('clipboard')} 一課多感官（UDL）備課單（已選 ${picked.length} 項）</h3>
            ${renderPlanCoverageStrip()}
          </div>
          <button type="button" id="vark-plan-toggle" class="btn ${showPlan ? 'btn-outline' : 'btn-primary'} btn-sm no-print" aria-expanded="${showPlan}">
            ${getIconSvg('chevron')}<span>${showPlan ? '收合備課單' : '展開編輯／PDF'}</span>
          </button>
        </div>

        ${showPlan ? `
          <div class="vark-plan-body mt-2">
            ${renderZeroPiiBanner('vark-plan-clear')}

            <div class="grid-3 mt-1 no-print">
              <div class="form-field" style="margin-bottom:0;">
                <label for="vark-meta-topic">課題／單元名稱（選填）</label>
                <input id="vark-meta-topic" class="input" type="text" maxlength="60" placeholder="例如：小三數學・分數概念" value="${escapeAttr(planMeta.lessonTopic)}">
              </div>
              <div class="form-field" style="margin-bottom:0;">
                <label for="vark-meta-grade">年級階段</label>
                <select id="vark-meta-grade" class="select">
                  <option value="P1-P3 初小" ${planMeta.gradeBand === 'P1-P3 初小' ? 'selected' : ''}>P1-P3 初小</option>
                  <option value="P4-P6 高小" ${planMeta.gradeBand === 'P4-P6 高小' ? 'selected' : ''}>P4-P6 高小</option>
                  <option value="P1-P6 全校通用" ${planMeta.gradeBand === 'P1-P6 全校通用' ? 'selected' : ''}>P1-P6 全校通用</option>
                </select>
              </div>
              <div class="form-field" style="margin-bottom:0;">
                <label for="vark-meta-notes">教具／助理分工備註（勿填學生姓名）</label>
                <input id="vark-meta-notes" class="input" type="text" maxlength="100" placeholder="例如：自備磁貼流程條＋萬用積木" value="${escapeAttr(planMeta.notes)}">
              </div>
            </div>

            <div class="flex-wrap-gap mt-2 no-print">
              <button type="button" id="vark-copy-btn" class="btn btn-secondary btn-sm" ${picked.length === 0 ? 'disabled' : ''}>${getIconSvg('copy')}一鍵複製純文字</button>
              <button type="button" id="vark-print-btn" class="btn btn-primary btn-sm" ${picked.length === 0 ? 'disabled' : ''}>${getIconSvg('file-pdf')}製作 A4 多感官備課單 PDF</button>
              <span class="form-hint">一鍵本機製作 PDF，自動保留柔和色塊</span>
            </div>

            <div id="vark-copy-feedback" class="copy-toast" role="status" aria-live="polite" hidden></div>

            <div id="vark-plan-sheet-wrap">
              ${renderPlanPreviewSheet()}
            </div>
          </div>
        ` : ''}
      </section>
    `;
  }

  function renderCrosswalkSection() {
    const activeCat = data.categoryById.get(selectedCrosswalkSen) || categories[0];
    const cw = data.varkSenCrosswalkById?.get(activeCat?.id) || crosswalks.find((x) => x.senId === activeCat?.id);

    return `
      <section class="card mb-3 no-print" aria-label="九大官方 SEN 及 2E 與 VARK 適配對照">
        <div class="flex-wrap-gap mb-1" style="justify-content:space-between;">
          <div>
            <h2 style="margin:0;">10 類 SEN／2E × VARK 適配與避坑對照</h2>
            <p class="form-hint" style="margin:0.15rem 0 0;">點選任一類別，查看建議主力渠道及必須避開的單一感官誤區。</p>
          </div>
        </div>

        <div class="chip-row mt-1 mb-2" role="tablist" aria-label="選擇 SEN 類別對照">
          ${categories.map((cat) => `
            <button type="button" class="chip chip-sm" role="tab" data-cw-sen="${escapeAttr(cat.id)}" aria-selected="${activeCat?.id === cat.id}" aria-pressed="${activeCat?.id === cat.id}">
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
              <button type="button" id="vark-filter-by-cw-sen" class="btn btn-secondary btn-sm">
                ${getIconSvg('search')}以「${escapeHtml(activeCat.officialNameZh)}」篩選下方策略
              </button>
            </div>

            <div class="vark-channel-row mt-2">
              <div class="vark-channel-group">
                <span class="vark-channel-group-label">建議主力渠道：</span>
                <div class="flex-wrap-gap">
                  ${(cw.recommendedChannels || []).map((code) => renderVarkPill(getChannelObj(code))).join('')}
                </div>
              </div>
              <div class="vark-channel-group">
                <span class="vark-channel-group-label">慎用／需配合調適渠道：</span>
                <div class="flex-wrap-gap">
                  ${(cw.cautionChannels || []).length > 0
                    ? cw.cautionChannels.map((code) => `<span class="badge badge-exempt">${getIconSvg('alert')}${escapeHtml(getChannelObj(code).shortZh)}</span>`).join('')
                    : `<span class="badge badge-standard">${getIconSvg('check-circle')}無固定禁用（按並存 SEN 而定）</span>`}
                </div>
              </div>
            </div>

            <p style="margin:0.75rem 0;">${escapeHtml(cw.strengthGuidance)}</p>

            ${renderComplianceAlerts(cw.pitfallAlerts, '課堂感官避坑與合規提醒')}
          </div>
        ` : ''}
      </section>
    `;
  }

  function render() {
    const filtered = getFilteredStrategies();
    const obsStats = getObsStats();

    container.innerHTML = `
      <div class="vark-udl-banner mb-3">
        <div class="vark-udl-banner-icon">${getIconSvg('sparkles')}</div>
        <div>
          <strong>${escapeHtml(udlNote.title || 'UDL 多模態教學渠道提醒')}</strong>
          <p style="margin:0.2rem 0 0;">${escapeHtml(udlNote.body || '')}</p>
        </div>
      </div>

      <section class="card mb-3 no-print" aria-label="教師版課堂觀察快測">
        <button type="button" id="vark-obs-toggle" class="vark-obs-toggle" aria-expanded="${showQuickCheck}">
          <span class="vark-obs-toggle-title">
            ${getIconSvg('compass')}
            <span>
              <strong>教師版「課堂觀察快測」（12 項・Zero PII）</strong>
              <span class="form-hint" style="display:block;margin:0.1rem 0 0;font-weight:400;">不確定哪些教學渠道最幫到學生？快速勾選日常課堂觀察表現，即時生成多模態比例與推薦策略。</span>
            </span>
          </span>
          <span class="flex-wrap-gap">
            <span class="badge badge-tier">已勾選 ${obsStats.total} / ${observations.length} 項</span>
            <span class="accordion-chevron">${getIconSvg('chevron')}</span>
          </span>
        </button>

        <div id="vark-obs-panel" ${showQuickCheck ? '' : 'hidden'}>
          ${renderQuickCheckBody()}
        </div>
      </section>

      ${renderCrosswalkSection()}

      <div id="vark-plan-mount">
        ${renderPlanPanel()}
      </div>

      <section id="vark-library-section" aria-label="VARK 四大渠道課堂實戰策略庫">
        <div class="flex-wrap-gap mb-2" style="justify-content:space-between;">
          <div>
            <h2 style="margin:0;">VARK 多感官實戰策略庫（共 ${strategies.length} 項）</h2>
            <p class="form-hint" style="margin:0.15rem 0 0;">按「教師講解／課堂互動／作業表達」三環節整理，勾選即可加入上方一課多感官備課單。</p>
          </div>
        </div>

        <section class="filter-panel no-print" aria-label="VARK 策略篩選條件">
          <div class="filter-track">
            <div class="filter-track-header">
              <span class="filter-track-label">感官渠道篩選（可複選）</span>
              <div class="chip-row" role="group" aria-label="感官渠道">
                <button type="button" class="chip chip-sm" data-vark-ch="all" aria-pressed="${activeChannels.size === 0}">全部渠道 (${strategies.length})</button>
                ${channels.map((ch) => {
                  const pressed = activeChannels.has(ch.id);
                  return `
                    <button type="button" class="chip chip-sm" data-vark-ch="${escapeAttr(ch.id)}" aria-pressed="${pressed}">
                      ${getIconSvg(ch.icon)}<span>${escapeHtml(ch.shortZh)}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          </div>

          <div class="filter-track">
            <div class="grid-3">
              <div class="form-field" style="margin-bottom:0;">
                <span class="filter-track-label" style="display:block;margin-bottom:0.35rem;">年級範圍</span>
                <div class="chip-row" role="group" aria-label="年級">
                  <button type="button" class="chip chip-sm" data-vark-grade="all" aria-pressed="${activeGrade === 'all'}">全部</button>
                  <button type="button" class="chip chip-sm" data-vark-grade="P1-P3" aria-pressed="${activeGrade === 'P1-P3'}">P1-P3</button>
                  <button type="button" class="chip chip-sm" data-vark-grade="P4-P6" aria-pressed="${activeGrade === 'P4-P6'}">P4-P6</button>
                </div>
              </div>
              <div class="form-field" style="margin-bottom:0;">
                <label for="vark-sen-select">SEN／2E 類別篩選</label>
                <select id="vark-sen-select" class="select">
                  <option value="all" ${activeSen === 'all' ? 'selected' : ''}>全部 SEN／2E 類別</option>
                  ${categories.map((c) => `<option value="${escapeAttr(c.id)}" ${activeSen === c.id ? 'selected' : ''}>${escapeHtml(c.officialNameZh)}</option>`).join('')}
                </select>
              </div>
              <div class="form-field" style="margin-bottom:0;">
                <label for="vark-search">關鍵字搜尋</label>
                <div class="search-input-wrap">
                  ${getIconSvg('search')}
                  <input id="vark-search" type="search" class="input input-search" placeholder="如：口訣、閱讀尺、CPA、退出券…" value="${escapeAttr(keyword)}">
                </div>
              </div>
            </div>
          </div>
        </section>

        <div class="results-meta no-print">
          <span>目前顯示 <strong>${filtered.length}</strong> 項多感官策略${activeChannels.size > 0 ? `（渠道：${[...activeChannels].map((c) => getChannelObj(c).shortZh).join('、')}）` : ''}</span>
          ${(activeChannels.size > 0 || activeGrade !== 'all' || activeSen !== 'all' || keyword) ? `
            <button type="button" id="vark-reset-filters" class="btn btn-outline btn-sm">${getIconSvg('refresh')}重設篩選</button>
          ` : ''}
        </div>

        <div class="stage-grid">
          ${stages.map((stage) => {
            const items = filtered.filter((s) => s.stage === stage.id);
            return `
              <section class="stage-column" aria-label="${escapeAttr(stage.labelZh)}">
                <div class="stage-column-head">
                  <h3 style="margin:0;">${escapeHtml(stage.labelZh)}</h3>
                  <span class="badge badge-neutral">${items.length} 項</span>
                </div>
                ${items.length > 0 ? items.map((st) => {
                  const checked = selectedStrategyIds.has(st.id);
                  const chObj = getChannelObj(st.channel);
                  const senLabels = (st.senCategoryIds || [])
                    .map((id) => data.categoryById.get(id)?.officialNameZh)
                    .filter(Boolean)
                    .slice(0, 3);
                  return `
                    <article class="diff-card ${checked ? 'is-selected' : ''}">
                      <label class="diff-card-check" for="vk-${escapeAttr(st.id)}">
                        <input type="checkbox" id="vk-${escapeAttr(st.id)}" data-vark-pick="${escapeAttr(st.id)}" ${checked ? 'checked' : ''}>
                        <span class="diff-card-title">${escapeHtml(st.title)}</span>
                      </label>
                      <div class="cat-badges mb-1">
                        ${renderVarkPill(chObj, { small: true })}
                        ${(st.grades || []).map((g) => `<span class="badge badge-neutral">${escapeHtml(g)}</span>`).join('')}
                        ${senLabels.map((lbl) => `<span class="badge badge-tier">${escapeHtml(lbl)}</span>`).join('')}
                      </div>
                      <p style="margin:0 0 0.45rem;font-size:0.92rem;">${escapeHtml(st.action)}</p>
                      ${st.zeroCostTip ? `<div class="zero-cost-tip"><strong>零成本貼士：</strong>${escapeHtml(st.zeroCostTip)}</div>` : ''}
                    </article>
                  `;
                }).join('') : `<div class="empty-state" style="padding:1.25rem;"><p style="margin:0;font-size:0.9rem;">此環節暫無符合篩選條件的策略。</p></div>`}
              </section>
            `;
          }).join('')}
        </div>
      </section>
    `;

    bindEvents();
  }

  function refreshObsPanelOnly() {
    const panel = container.querySelector('#vark-obs-panel');
    const toggleBtn = container.querySelector('#vark-obs-toggle');
    if (toggleBtn) {
      const badge = toggleBtn.querySelector('.badge-tier');
      if (badge) badge.textContent = `已勾選 ${checkedObs.size} / ${observations.length} 項`;
    }
    if (panel) {
      panel.innerHTML = renderQuickCheckBody();
      bindObsEvents();
    }
  }

  function bindObsEvents() {
    container.querySelectorAll('[data-obs-id]').forEach((box) => {
      box.addEventListener('change', () => {
        const id = box.dataset.obsId;
        if (box.checked) checkedObs.add(id);
        else checkedObs.delete(id);
        refreshObsPanelOnly();
      });
    });

    const clearObsBtn = container.querySelector('#vark-obs-clear');
    if (clearObsBtn) {
      clearObsBtn.addEventListener('click', () => {
        checkedObs.clear();
        refreshObsPanelOnly();
        announce('已清空所有課堂觀察勾選');
      });
    }

    const applyBtn = container.querySelector('#vark-apply-obs-btn');
    if (applyBtn) {
      applyBtn.addEventListener('click', () => {
        const { recommendedCodes } = getObsStats();
        if (recommendedCodes.length === 0) return;
        activeChannels.clear();
        recommendedCodes.forEach((c) => activeChannels.add(c));
        render();
        const lib = container.querySelector('#vark-library-section');
        if (lib) lib.scrollIntoView({ behavior: 'smooth', block: 'start' });
        announce(`已套用推薦渠道：${recommendedCodes.map((c) => getChannelObj(c).shortZh).join('、')}`);
      });
    }
  }

  function refreshPlanMountOnly() {
    const mount = container.querySelector('#vark-plan-mount');
    if (mount) {
      mount.innerHTML = renderPlanPanel();
      bindPlanEvents();
    }
  }

  function bindPlanEvents() {
    const toggle = container.querySelector('#vark-plan-toggle');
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
        const sheetWrap = container.querySelector('#vark-plan-sheet-wrap');
        if (sheetWrap) sheetWrap.innerHTML = renderPlanPreviewSheet();
      };
      el.addEventListener('input', update);
      el.addEventListener('change', update);
    };
    bindMeta('#vark-meta-topic', 'lessonTopic');
    bindMeta('#vark-meta-grade', 'gradeBand');
    bindMeta('#vark-meta-notes', 'notes');

    const copyBtn = container.querySelector('#vark-copy-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const ok = await copyTextToClipboard(buildPlainTextPlan());
        const fb = container.querySelector('#vark-copy-feedback');
        if (fb) {
          fb.hidden = false;
          fb.textContent = ok
            ? '已複製多感官備課單純文字！可直接貼入教案或 Google Docs。'
            : '瀏覽器未能自動複製，請改用「製作 A4 多感官備課單 PDF」。';
          setTimeout(() => { fb.hidden = true; }, 4000);
        }
        announce(ok ? '已複製備課單文字' : '複製失敗');
      });
    }

    const printBtn = container.querySelector('#vark-print-btn');
    if (printBtn) {
      printBtn.addEventListener('click', () => exportScopedPdf('vark-lesson-a4', { triggerButton: printBtn }));
    }

    const clearBtn = container.querySelector('#vark-plan-clear');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        selectedStrategyIds.clear();
        planMeta = createEmptyPlanMeta();
        render();
        announce('已清空一課多感官備課單全部輸入與勾選');
      });
    }
  }

  function bindEvents() {
    const obsToggle = container.querySelector('#vark-obs-toggle');
    if (obsToggle) {
      obsToggle.addEventListener('click', () => {
        showQuickCheck = !showQuickCheck;
        obsToggle.setAttribute('aria-expanded', showQuickCheck ? 'true' : 'false');
        const panel = container.querySelector('#vark-obs-panel');
        if (panel) panel.hidden = !showQuickCheck;
      });
    }

    bindObsEvents();
    bindPlanEvents();

    container.querySelectorAll('[data-cw-sen]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedCrosswalkSen = btn.dataset.cwSen;
        render();
      });
    });

    const cwFilterBtn = container.querySelector('#vark-filter-by-cw-sen');
    if (cwFilterBtn) {
      cwFilterBtn.addEventListener('click', () => {
        activeSen = selectedCrosswalkSen;
        render();
        const lib = container.querySelector('#vark-library-section');
        if (lib) lib.scrollIntoView({ behavior: 'smooth', block: 'start' });
        announce(`已按 ${data.categoryById.get(activeSen)?.officialNameZh || activeSen} 篩選 VARK 策略`);
      });
    }

    container.querySelectorAll('[data-vark-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ch = btn.dataset.varkCh;
        if (ch === 'all') {
          activeChannels.clear();
        } else if (activeChannels.has(ch)) {
          activeChannels.delete(ch);
        } else {
          activeChannels.add(ch);
        }
        render();
      });
    });

    container.querySelectorAll('[data-vark-grade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeGrade = btn.dataset.varkGrade;
        render();
      });
    });

    const senSel = container.querySelector('#vark-sen-select');
    if (senSel) {
      senSel.addEventListener('change', () => {
        activeSen = senSel.value;
        render();
      });
    }

    const searchEl = container.querySelector('#vark-search');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        keyword = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = container.querySelector('#vark-search');
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch {}
        }
      });
    }

    const resetBtn = container.querySelector('#vark-reset-filters');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        activeChannels.clear();
        activeGrade = 'all';
        activeSen = 'all';
        keyword = '';
        render();
      });
    }

    container.querySelectorAll('[data-vark-pick]').forEach((box) => {
      box.addEventListener('change', () => {
        const id = box.dataset.varkPick;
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
