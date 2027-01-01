/**
 * teacherZoneView.js — 教師專業專區
 * 4 Sub-tabs:
 *   1. 八大評估調適（摺疊／展開卡片）
 *   2. 讀卷員及電腦讀屏器守則（對照表＋技術核對）
 *   3. 擬卷無障礙 11 項互動核對表
 *   4. 豁免試卷推算分數計算器與小一識別時間軸
 */

import { escapeHtml, escapeAttr, getIconSvg, renderAccommodationBadge, renderComplianceAlerts } from '../utils.js';
import { renderPaperChecklist, renderProratedCalculator } from '../tools/assessmentTools.js';

export function renderTeacherZoneView(container, ctx) {
  const { data, subRoute } = ctx;
  const rules = data.assessmentRules;
  const legal = rules.legalBasis || {};
  const validTabs = ['accommodations', 'reader', 'checklist', 'calculator'];
  let activeTab = validTabs.includes(subRoute) ? subRoute : 'accommodations';
  const expandedIds = new Set(['extra_time']);

  function render() {
    container.innerHTML = `
      <div class="page-header">
        <div class="page-header-copy">
          <h1>教師專業專區</h1>
          <p class="page-subtitle">依據《為有特殊教育需要學生提供校內考試特別安排》（2025年9月修訂）及《殘疾歧視條例》整理的前線實務工具。</p>
        </div>
        <div class="page-actions">
          <a href="#library" class="btn btn-outline btn-sm">${getIconSvg('book-open')}返回 SEN 速查庫</a>
        </div>
      </div>

      <div class="legal-banner">
        <strong>法定依據：${escapeHtml(legal.ordinance || '')}</strong>
        <p>${escapeHtml(legal.corePrinciple || '')}</p>
      </div>

      <div class="subtabs" role="tablist" aria-label="教師專區分頁">
        <button type="button" class="subtab-btn" role="tab" data-tab="accommodations" aria-selected="${activeTab === 'accommodations'}">① 八大評估調適</button>
        <button type="button" class="subtab-btn" role="tab" data-tab="reader" aria-selected="${activeTab === 'reader'}">② 讀卷員與讀屏器守則</button>
        <button type="button" class="subtab-btn" role="tab" data-tab="checklist" aria-selected="${activeTab === 'checklist'}">③ 擬卷無障礙 11 項核對表</button>
        <button type="button" class="subtab-btn" role="tab" data-tab="calculator" aria-selected="${activeTab === 'calculator'}">④ 豁免計分計算器與時間軸</button>
      </div>

      <div id="teacher-tab-body"></div>
    `;

    const body = container.querySelector('#teacher-tab-body');

    if (activeTab === 'accommodations') {
      const types = rules.eightAccommodationTypes || [];
      body.innerHTML = `
        <div class="flex-wrap-gap mb-2" style="justify-content:space-between;">
          <h2 style="margin:0;">八大評估調適形式（共 ${types.length} 項）</h2>
          <div class="flex-wrap-gap">
            <button type="button" class="btn btn-outline btn-sm" id="acc-expand-all">全部展開</button>
            <button type="button" class="btn btn-outline btn-sm" id="acc-collapse-all">全部收合</button>
          </div>
        </div>

        ${renderComplianceAlerts([
          '唯一法定例外：以點字為學習媒介的視障學生，使用電腦應考時「必須啟動」中文輸入法的「顯示相關字詞」功能以辨別同音字；其餘類別學生則必須關閉該功能。',
          'ADHD 及自閉症學生不應自動獲加時，須先試行一般調適並有客觀證據及專業意見支持。'
        ], '關鍵評估合規紅線提醒')}

        ${types.map((item) => {
          const isOpen = expandedIds.has(item.id);
          return `
            <div class="accordion-item">
              <button type="button" class="accordion-trigger" data-acc-id="${escapeAttr(item.id)}" aria-expanded="${isOpen}">
                <span class="accordion-title-wrap">
                  <span class="accordion-order">${escapeHtml(item.order)}</span>
                  <span>${escapeHtml(item.nameZh)}</span>
                </span>
                <span class="accordion-chevron">${getIconSvg('chevron')}</span>
              </button>
              <div class="accordion-panel" ${isOpen ? '' : 'hidden'}>
                <h4 class="mt-1" style="color:var(--primary);">常見調適模式</h4>
                <ul>
                  ${(item.modes || []).map((m) => `<li>${escapeHtml(m)}</li>`).join('')}
                </ul>
                <h4 style="color:var(--alert-accent);">主要注意事項</h4>
                <ul style="margin-bottom:0;">
                  ${(item.keyPrecautions || []).map((p) => `<li>${escapeHtml(p)}</li>`).join('')}
                </ul>
              </div>
            </div>
          `;
        }).join('')}
      `;

      body.querySelectorAll('[data-acc-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.accId;
          if (expandedIds.has(id)) expandedIds.delete(id);
          else expandedIds.add(id);
          render();
        });
      });
      body.querySelector('#acc-expand-all').addEventListener('click', () => {
        types.forEach((t) => expandedIds.add(t.id));
        render();
      });
      body.querySelector('#acc-collapse-all').addEventListener('click', () => {
        expandedIds.clear();
        render();
      });
    } else if (activeTab === 'reader') {
      const proto = rules.readerAndScreenReaderProtocol || {};
      const app = proto.applicablePapersForSpLD || {};
      body.innerHTML = `
        <h2 class="mb-2">讀卷員及電腦讀屏器守則</h2>

        ${renderComplianceAlerts([
          '讀卷員必須為校內人員（教師、學生輔導人員或教學助理），嚴禁由學生家長或高年級學生擔任。',
          '開考前必須核實讀屏電腦設定：非點字視障生關閉「顯示相關字詞」；點字視障生則「必須開啟」該功能。'
        ], '考室執行紅線')}

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:28%;">項目類別（讀寫困難生適用範圍）</th>
                <th>卷別／部分明細</th>
              </tr>
            </thead>
            <tbody>
              <tr class="row-allowed">
                <td><strong>${getIconSvg('check-circle')} 容許使用電腦讀屏器</strong></td>
                <td>
                  <ul style="margin:0;">
                    ${(app.screenReaderAllowed || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
                  </ul>
                </td>
              </tr>
              <tr class="row-allowed">
                <td><strong>${getIconSvg('check-circle')} 容許真人讀卷／查問字詞讀音</strong></td>
                <td>
                  <ul style="margin:0;">
                    ${(app.humanReaderOrAskPronunciationAllowed || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
                  </ul>
                </td>
              </tr>
              <tr class="row-prohibited">
                <td><strong>${getIconSvg('x-circle')} 嚴禁使用（會改變考核性質）</strong></td>
                <td>
                  <ul style="margin:0;">
                    ${(app.strictlyProhibited || []).map((t) => `<li><strong>${escapeHtml(t)}</strong></li>`).join('')}
                  </ul>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="grid-2">
          <div class="card">
            <h3>${getIconSvg('users')} 監考／讀卷員守則（只讀不釋）</h3>
            <ul style="margin-bottom:0;">
              ${(proto.invigilatorReadingRules || []).map((r) => `<li>${escapeHtml(r)}</li>`).join('')}
            </ul>
          </div>
          <div class="card">
            <h3>${getIconSvg('clipboard')} 電腦讀屏器考前技術檢核</h3>
            <ul style="margin-bottom:0;">
              ${(proto.screenReaderTechChecklist || []).map((r) => `<li>${escapeHtml(r)}</li>`).join('')}
            </ul>
          </div>
        </div>
      `;
    } else if (activeTab === 'checklist') {
      renderPaperChecklist(body, ctx, { showSignOff: true });
    } else if (activeTab === 'calculator') {
      const exRules = rules.exemptionAndSspaRules || {};
      const timeline = data.resourcesData.schoolBasedSupportTemplate?.annualHomeSchoolTimeline || [];

      const tiersHtml = (exRules.threeTierClassification || []).map((tier) => `
        <tr>
          <td>
            <strong>${escapeHtml(tier.labelZh)}</strong>
            <div class="mt-1">${renderAccommodationBadge(tier)}</div>
          </td>
          <td>
            <ul style="margin:0;">
              ${(tier.examples || []).map((ex) => `<li>${escapeHtml(ex)}</li>`).join('')}
            </ul>
          </td>
          <td>
            <p style="margin:0 0 0.25rem;"><strong>呈分試：</strong>${tier.allowedInSspa === true ? '適用' : tier.allowedInSspa === false ? '不適用' : escapeHtml(tier.allowedInSspa)}</p>
            <p style="margin:0 0 0.25rem;"><strong>成績表註明：</strong>${tier.reportCardNoteRequired ? '必須註明' : '不宜註明'}</p>
            <p style="margin:0;"><strong>教育局填報：</strong>${tier.edbReportingRequired === false ? '無須填報' : escapeHtml(tier.edbReportingRequired)}</p>
          </td>
        </tr>
      `).join('');

      body.innerHTML = `
        <div id="teacher-calc-mount" class="mb-3"></div>

        <h2 class="mb-2">三類評估安排與呈分試申報規則</h2>
        <div class="table-wrap mb-3">
          <table class="data-table">
            <thead>
              <tr>
                <th style="width:30%;">類別與合規徽章</th>
                <th style="width:35%;">典型例子</th>
                <th>呈分試・成績表・教育局填報</th>
              </tr>
            </thead>
            <tbody>${tiersHtml}</tbody>
          </table>
        </div>

        <div class="card mb-3">
          <h3>${getIconSvg('alert')} 管治與銜接備忘</h3>
          <ul style="margin-bottom:0;">
            ${(exRules.governanceAndTransitionReminders || []).map((r) => `<li>${escapeHtml(r)}</li>`).join('')}
          </ul>
        </div>

        <h2 class="mb-1">小一及早識別與全年融合支援時間軸</h2>
        <p class="form-hint mb-2">配合「及早識別和輔導有學習困難的小一學生」計劃及全年三層支援節奏。</p>
        <div class="timeline">
          ${timeline.map((step) => `
            <div class="timeline-item">
              <span class="timeline-period">${escapeHtml(step.period)}</span>
              <p style="margin:0;">${escapeHtml(step.milestone)}</p>
            </div>
          `).join('')}
        </div>
      `;

      renderProratedCalculator(body.querySelector('#teacher-calc-mount'), ctx);
    }

    container.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        window.history.replaceState(null, '', `#teacher/${activeTab}`);
        render();
      });
    });
  }

  render();
}
