/**
 * inclusiveActivities.js — 非學術與全校活動共融實務指引
 * 5 HK primary non-academic venues (expanded PE & Sports Day), red-line safety alerts,
 * 3-stage strategies with zero-cost instant tips, and Zero-PII Event Inclusion Plan Sheet.
 */

import {
  escapeHtml,
  escapeAttr,
  getIconSvg,
  renderComplianceAlerts,
  renderZeroPiiBanner,
  copyTextToClipboard,
  announce,
  renderPreviewJumpBar,
  renderBackToFormButton,
  bindPreviewJumpBars
} from '../utils.js';
import { exportScopedPdf } from '../pdfExporter.js';

export function renderInclusiveActivities(container, ctx) {
  const { data } = ctx;
  const ia = data.inclusiveActivities || {};
  const venues = ia.venues || [];
  const stages = ia.stages || [];
  const strategies = ia.strategies || [];
  const categories = data.senData?.categories || [];

  let activeVenueId = venues[0]?.id || 'pe_sports_day';
  let activeSen = 'all';
  let keyword = '';
  let showPlan = false;

  // Pure in-memory Zero-PII plan state
  let planMeta = createEmptyMeta();
  const selectedIds = new Set();

  function createEmptyMeta() {
    return {
      eventName: '',
      eventDate: '',
      location: '',
      staffRoles: ''
    };
  }

  function getFiltered() {
    const q = keyword.trim().toLowerCase();
    return strategies.filter((st) => {
      if (st.venueId !== activeVenueId) return false;
      if (activeSen !== 'all' && !(st.senCategoryIds || []).includes(activeSen)) return false;
      if (q) {
        const hay = `${st.title} ${st.action} ${st.zeroCostTip || ''} ${st.subTopic || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function getSelectedStrategies() {
    return strategies.filter((s) => selectedIds.has(s.id));
  }

  function getRelevantSafetyAlerts() {
    const picked = getSelectedStrategies();
    const venueIds = new Set(picked.map((p) => p.venueId));
    if (venueIds.size === 0) venueIds.add(activeVenueId);
    const alerts = [];
    for (const vid of venueIds) {
      const vn = data.venueById.get(vid);
      if (!vn) continue;
      (vn.safetyAlerts || []).forEach((al) => {
        alerts.push(`[${vn.nameZh}] ${al}`);
      });
    }
    return alerts;
  }

  function buildPlainTextPlan() {
    const picked = getSelectedStrategies();
    const alerts = getRelevantSafetyAlerts();
    const lines = [
      '【活動共融預案與安全檢核單｜Primary SEN Support Hub】',
      `活動名稱：${planMeta.eventName.trim() || '（未填寫）'}`,
      `活動日期：${planMeta.eventDate.trim() || '（未填寫）'}`,
      `地點／場地：${planMeta.location.trim() || '（未填寫）'}`,
      `隨團老師／教學助理分工：${planMeta.staffRoles.trim() || '（未填寫）'}`,
      ''
    ];
    if (alerts.length > 0) {
      lines.push('■ 安全與合規紅線警示（必核對）');
      alerts.forEach((a) => lines.push(`- ${a}`));
      lines.push('');
    }
    if (picked.length > 0) {
      for (const stage of stages) {
        const group = picked.filter((p) => p.stage === stage.id);
        if (group.length === 0) continue;
        lines.push(`■ ${stage.labelZh}（${group.length} 項）`);
        group.forEach((p, idx) => {
          const vn = data.venueById.get(p.venueId);
          lines.push(`${idx + 1}. [${vn ? vn.nameZh : ''}] ${p.title}`);
          lines.push(`   - 做法：${p.action}`);
          if (p.zeroCostTip) lines.push(`   - 零成本即場替代：${p.zeroCostTip}`);
        });
        lines.push('');
      }
    } else {
      lines.push('（尚未勾選活動共融策略）');
    }
    lines.push('（Zero PII 提醒：本預案不含任何學生全名、學號或詳細醫療診斷紀錄）');
    return lines.join('\n');
  }

  function renderPlanPreviewInner() {
    const picked = getSelectedStrategies();
    const alerts = getRelevantSafetyAlerts();

    const groupsHtml = stages.map((stage) => {
      const group = picked.filter((p) => p.stage === stage.id);
      if (group.length === 0) return '';
      return `
        <div class="prep-stage-group">
          <h4>${escapeHtml(stage.labelZh)}（${group.length} 項）</h4>
          <ul>
            ${group.map((p) => {
              const vn = data.venueById.get(p.venueId);
              return `
                <li>
                  <span class="badge badge-neutral" style="margin-right:0.3rem;">${escapeHtml(vn ? vn.nameZh : '')}</span>
                  <strong>${escapeHtml(p.title)}</strong>：${escapeHtml(p.action)}
                  ${p.zeroCostTip ? `<div class="form-hint" style="margin-top:0.15rem;">零成本替代：${escapeHtml(p.zeroCostTip)}</div>` : ''}
                </li>
              `;
            }).join('')}
          </ul>
        </div>
      `;
    }).join('');

    return `
      <div class="profile-sheet-header" style="--sheet-accent:#15803D;--sheet-tint:#F0FDF4;">
        <div>
          <h3 style="margin:0;color:#15803D;">活動共融預案與安全檢核單（A4）</h3>
          <p style="margin:0.2rem 0 0;font-size:0.88rem;color:#475569;">
            活動：<strong>${escapeHtml(planMeta.eventName.trim() || '（活動名稱）')}</strong>　｜　
            日期：<strong>${escapeHtml(planMeta.eventDate.trim() || '（待定）')}</strong>　｜　
            場地：<strong>${escapeHtml(planMeta.location.trim() || '（待定）')}</strong>
          </p>
        </div>
      </div>

      ${planMeta.staffRoles.trim() ? `
        <div class="profile-box full mb-2" style="--sheet-accent:#15803D;">
          <h4>隨團老師／教學助理安全分工備忘</h4>
          <p>${escapeHtml(planMeta.staffRoles.trim())}</p>
        </div>
      ` : ''}

      ${renderComplianceAlerts(alerts, '安全與合規紅線警示（活動前必核對）')}

      ${groupsHtml || '<p class="form-hint">請於下方勾選所需活動策略，系統會自動按三階段彙整於此。</p>'}

      <div class="signoff-grid">
        <div class="signoff-field">活動負責老師：__________________</div>
        <div class="signoff-field">SENCO／級主任核閱：____________</div>
      </div>
      <div class="profile-sheet-footer">
        <span>小學全校參與融合教育支援平台 · 活動共融預案與安全檢核單</span>
        <span>Zero PII 防線：切勿載入學生全名或詳細醫療資料</span>
      </div>
    `;
  }

  function updatePlanPreview() {
    const el = container.querySelector('#activity-plan-sheet');
    if (el) el.innerHTML = renderPlanPreviewInner();
    const countEl = container.querySelector('#act-selected-count');
    if (countEl) countEl.textContent = String(selectedIds.size);
  }

  function render() {
    const activeVenue = data.venueById.get(activeVenueId) || venues[0];
    const filtered = getFiltered();

    container.innerHTML = `
      <div class="mb-2">
        <div class="subject-tab-row" role="tablist" aria-label="選擇非學術或全校活動場景">
          ${venues.map((vn) => `
            <button type="button" class="subject-tab" role="tab" data-venue="${escapeAttr(vn.id)}" aria-selected="${activeVenueId === vn.id}" style="--sub-color:${escapeAttr(vn.themeColor)};">
              ${getIconSvg(vn.icon)}
              <span>${escapeHtml(vn.nameZh)}</span>
            </button>
          `).join('')}
        </div>

        ${activeVenue ? `
          <div class="subject-focus-banner mt-2" style="--sub-color:${escapeAttr(activeVenue.themeColor)};">
            <strong>${escapeHtml(activeVenue.nameZh)}（${escapeHtml(activeVenue.nameEn)}）</strong>
            <p style="margin:0.2rem 0 0;">${escapeHtml(activeVenue.summary)}</p>
          </div>
          <div class="mt-2">
            ${renderComplianceAlerts(activeVenue.safetyAlerts, `${activeVenue.nameZh} — 安全與合規紅線警示（必須先核對）`)}
          </div>
        ` : ''}
      </div>

      <!-- 3D Filter Bar -->
      <section class="filter-panel no-print" aria-label="活動共融篩選條件">
        <div class="grid-2">
          <div class="form-field" style="margin-bottom:0;">
            <label for="act-sen">按 SEN 類別篩選</label>
            <select id="act-sen" class="select">
              <option value="all" ${activeSen === 'all' ? 'selected' : ''}>全部 SEN／2E 類別</option>
              ${categories.map((c) => `<option value="${escapeAttr(c.id)}" ${activeSen === c.id ? 'selected' : ''}>${escapeHtml(c.officialNameZh)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field" style="margin-bottom:0;">
            <label for="act-search">關鍵字搜尋（含零成本替代法）</label>
            <div class="search-input-wrap">
              ${getIconSvg('search')}
              <input id="act-search" type="search" class="input input-search" placeholder="如：哨聲、粉筆、氣球、防走失、降噪…" value="${escapeAttr(keyword)}">
            </div>
          </div>
        </div>
        <div class="flex-wrap-gap mt-1" style="justify-content:space-between;">
          <span class="form-hint">目前場景顯示 <strong>${filtered.length}</strong> 項策略 · 跨場景已勾選 <strong id="act-selected-count">${selectedIds.size}</strong> 項加入預案單</span>
          <div class="flex-wrap-gap">
            ${(activeSen !== 'all' || keyword) ? `<button type="button" id="act-reset-filters" class="btn btn-outline btn-sm">${getIconSvg('refresh')}重設篩選</button>` : ''}
            <button type="button" id="act-plan-toggle" class="btn btn-primary btn-sm" aria-expanded="${showPlan}">
              ${getIconSvg('clipboard')}${showPlan ? '收合預案檢核單' : '展開預案檢核單'}
            </button>
          </div>
        </div>
      </section>

      <!-- Collapsible Zero-PII Event Inclusion Plan Sheet -->
      ${showPlan ? `
        <section class="card mb-3" aria-label="活動共融預案與安全檢核單">
          ${renderZeroPiiBanner('act-clear-all')}
          ${renderPreviewJumpBar('activity-plan-sheet', '查看預案 A4 預覽 ↓')}

          <div class="builder-layout">
            <div class="tool-form-panel no-print">
              <h3 style="margin:0 0 0.75rem;">填寫活動基本資料（不含學生私隱）</h3>
              <div class="form-field">
                <label for="act-name">活動名稱</label>
                <input id="act-name" class="input" type="text" maxlength="60" placeholder="例如：2026–27 周年陸運會 / 小四海洋公園學習日" value="${escapeAttr(planMeta.eventName)}">
              </div>
              <div class="grid-2">
                <div class="form-field">
                  <label for="act-date">活動日期</label>
                  <input id="act-date" class="input" type="text" maxlength="24" placeholder="例如：2027 年 3 月 12 日" value="${escapeAttr(planMeta.eventDate)}">
                </div>
                <div class="form-field">
                  <label for="act-loc">地點／場地</label>
                  <input id="act-loc" class="input" type="text" maxlength="40" placeholder="例如：學校操場／灣仔運動場" value="${escapeAttr(planMeta.location)}">
                </div>
              </div>
              <div class="form-field">
                <label for="act-staff">隨團老師／教學助理安全分工備忘（勿寫學生姓名）</label>
                <textarea id="act-staff" class="textarea" placeholder="例如：看台邊位安靜站由陳助教輪值；雙人點名由班主任及科任負責；急救站設於南門陰涼處。">${escapeHtml(planMeta.staffRoles)}</textarea>
              </div>
            </div>

            <div class="preview-sticky">
              <div class="flex-wrap-gap mb-1 no-print" style="justify-content:space-between;">
                <strong style="color:var(--text-main);">即時 A4 預覽</strong>
                ${renderBackToFormButton('.tool-form-panel')}
                <div class="flex-wrap-gap">
                  <button type="button" id="act-copy-btn" class="btn btn-secondary btn-sm">${getIconSvg('copy')}一鍵複製純文字</button>
                  <button type="button" id="act-print-btn" class="btn btn-primary btn-sm">${getIconSvg('file-pdf')}製作 A4 預案單 PDF</button>
                </div>
              </div>
              <div id="act-copy-toast" class="copy-toast" role="status" aria-live="polite" hidden></div>
              <div id="activity-plan-sheet" class="profile-sheet" style="--sheet-accent:#15803D;--sheet-tint:#F0FDF4;"></div>
            </div>
          </div>
        </section>
      ` : ''}

      <!-- 3-Stage Strategy Grid -->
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
                const checked = selectedIds.has(st.id);
                const senLabels = (st.senCategoryIds || [])
                  .map((id) => data.categoryById.get(id)?.officialNameZh)
                  .filter(Boolean)
                  .slice(0, 3);
                return `
                  <article class="diff-card ${checked ? 'is-selected' : ''}">
                    <label class="diff-card-check" for="act-st-${escapeAttr(st.id)}">
                      <input type="checkbox" id="act-st-${escapeAttr(st.id)}" data-act-pick="${escapeAttr(st.id)}" ${checked ? 'checked' : ''}>
                      <span class="diff-card-title">${escapeHtml(st.title)}</span>
                    </label>
                    <div class="cat-badges mb-1">
                      <span class="badge badge-conditional">${escapeHtml(st.subTopic)}</span>
                      ${senLabels.map((lbl) => `<span class="badge badge-tier">${escapeHtml(lbl)}</span>`).join('')}
                    </div>
                    <p style="margin:0 0 0.5rem;font-size:0.92rem;">${escapeHtml(st.action)}</p>
                    ${st.zeroCostTip ? `
                      <div class="zero-cost-tip">
                        <strong>${getIconSvg('sparkles')} 零成本即場替代貼士：</strong>${escapeHtml(st.zeroCostTip)}
                      </div>
                    ` : ''}
                  </article>
                `;
              }).join('') : `<div class="empty-state" style="padding:1.25rem;"><p style="margin:0;font-size:0.9rem;">此階段暫無符合篩選條件的策略。</p></div>`}
            </section>
          `;
        }).join('')}
      </div>
    `;

    // Bind venue tabs
    container.querySelectorAll('[data-venue]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeVenueId = btn.dataset.venue;
        render();
      });
    });

    const senSel = container.querySelector('#act-sen');
    if (senSel) senSel.addEventListener('change', () => { activeSen = senSel.value; render(); });

    const searchEl = container.querySelector('#act-search');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        keyword = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = container.querySelector('#act-search');
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch {}
        }
      });
    }

    const resetBtn = container.querySelector('#act-reset-filters');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        activeSen = 'all';
        keyword = '';
        render();
      });
    }

    const planToggle = container.querySelector('#act-plan-toggle');
    if (planToggle) {
      planToggle.addEventListener('click', () => {
        showPlan = !showPlan;
        render();
      });
    }

    container.querySelectorAll('[data-act-pick]').forEach((box) => {
      box.addEventListener('change', () => {
        const id = box.dataset.actPick;
        if (box.checked) selectedIds.add(id);
        else selectedIds.delete(id);
        const card = box.closest('.diff-card');
        if (card) card.classList.toggle('is-selected', box.checked);
        updatePlanPreview();
      });
    });

    if (showPlan) {
      updatePlanPreview();
      bindPreviewJumpBars(container);

      const bindMeta = (id, key) => {
        const el = container.querySelector(`#${id}`);
        if (!el) return;
        el.addEventListener('input', () => {
          planMeta[key] = el.value;
          updatePlanPreview();
        });
      };
      bindMeta('act-name', 'eventName');
      bindMeta('act-date', 'eventDate');
      bindMeta('act-loc', 'location');
      bindMeta('act-staff', 'staffRoles');

      const copyBtn = container.querySelector('#act-copy-btn');
      if (copyBtn) {
        copyBtn.addEventListener('click', async () => {
          const ok = await copyTextToClipboard(buildPlainTextPlan());
          const toast = container.querySelector('#act-copy-toast');
          if (toast) {
            toast.hidden = false;
            toast.textContent = ok
              ? '已複製活動共融預案單純文字！可直接貼入活動計劃書或隨團備忘。'
              : '瀏覽器未能自動複製，請改用「製作 A4 預案單 PDF」。';
            setTimeout(() => { toast.hidden = true; }, 4000);
          }
          announce(ok ? '已複製活動預案單文字' : '複製失敗');
        });
      }

      const printBtn = container.querySelector('#act-print-btn');
      if (printBtn) {
        printBtn.addEventListener('click', () => exportScopedPdf('activity-plan-a4', { triggerButton: printBtn }));
      }

      const clearBtn = container.querySelector('#act-clear-all');
      if (clearBtn) {
        clearBtn.addEventListener('click', () => {
          selectedIds.clear();
          planMeta = createEmptyMeta();
          render();
          announce('已清空活動共融預案單的所有輸入與勾選');
        });
      }
    }
  }

  render();
}
