/**
 * teacherZoneView.js — 教師專業專區（3 大任務主軸兩層精簡切換）
 * Tier 1 Axis Pills:
 *   1. teaching   — 日常教學與活動 (subject, dictation, activities)
 *   2. support    — 行為・溝通與交接 (ef, mindset, crisis, communication)
 *   3. assessment — 評估與考務合規 (accommodations, reader, checklist, calculator)
 * Preserves 100% backward compatibility with all existing #teacher/<tab> hash routes.
 */

import { escapeHtml, escapeAttr, getIconSvg, renderAccommodationBadge, renderComplianceAlerts } from '../utils.js';
import { renderPaperChecklist, renderProratedCalculator } from '../tools/assessmentTools.js';
import { renderSubjectDifferentiation } from '../tools/subjectDifferentiation.js';
import { renderMultisensoryMiHub } from '../tools/multisensoryMi.js';
import { renderZpdScaffolding } from '../tools/zpdScaffolding.js';
import { renderCooperativeLearning } from '../tools/cooperativeLearning.js';
import { renderDictationBuilder } from '../tools/dictationBuilder.js';
import { renderInclusiveActivities } from '../tools/inclusiveActivities.js';
import { renderClassroomCrisisCards } from '../tools/classroomCrisisCards.js';
import { renderCommunicationScripts } from '../tools/communicationScripts.js';
import { renderExecutiveFunctioning } from '../tools/executiveFunctioning.js';
import { renderGrowthMindset } from '../tools/growthMindset.js';

const AXES = [
  {
    id: 'teaching',
    label: '日常教學與活動',
    icon: 'layers',
    tabs: [
      { id: 'subject', label: '學科分層調適 (5 科)', icon: 'book-open' },
      { id: 'vark', label: '多感官 (VARK/OG) 與多元智能', icon: 'eye' },
      { id: 'zpd', label: 'ZPD 鷹架設計支援', icon: 'mountain' },
      { id: 'coop', label: '合作學習與共融小組', icon: 'users' },
      { id: 'dictation', label: '默書調適生成器', icon: 'edit' },
      { id: 'activities', label: '非學術與全校活動共融', icon: 'trophy' }
    ]
  },
  {
    id: 'support',
    label: '行為・溝通與交接',
    icon: 'heart-handshake',
    tabs: [
      { id: 'ef', label: '執行功能 EF 支援', icon: 'brain' },
      { id: 'mindset', label: '成長型思維讚賞與抗逆', icon: 'sprout' },
      { id: 'crisis', label: '30 秒突發應對卡＋ABC 表', icon: 'bolt' },
      { id: 'communication', label: '家校面談話術庫 (8 景)', icon: 'message-circle' }
    ]
  },
  {
    id: 'assessment',
    label: '評估與考務合規',
    icon: 'clipboard',
    tabs: [
      { id: 'accommodations', label: '八大評估調適', icon: 'shield' },
      { id: 'reader', label: '讀卷與讀屏守則', icon: 'volume' },
      { id: 'checklist', label: '擬卷 11 項核對', icon: 'check-circle' },
      { id: 'calculator', label: '推算計分與時間軸', icon: 'calculator' }
    ]
  }
];

function findAxisForTab(tabId) {
  for (const ax of AXES) {
    if (ax.tabs.some((t) => t.id === tabId)) return ax;
  }
  return AXES[0];
}

export function renderTeacherZoneView(container, ctx) {
  const { data, subRoute } = ctx;
  const rules = data.assessmentRules;
  const legal = rules.legalBasis || {};

  const initialAxis = findAxisForTab(subRoute);
  let activeTab = initialAxis.tabs.some((t) => t.id === subRoute) ? subRoute : initialAxis.tabs[0].id;
  const expandedIds = new Set(['extra_time']);

  function render() {
    const activeAxis = findAxisForTab(activeTab);

    container.innerHTML = `
      <div class="page-header no-print">
        <div class="page-header-copy">
          <h1>教師專業專區</h1>
          <p class="page-subtitle">按教學現場任務分為三大主軸，先選主軸再選工具，手機與平板永遠清爽俐落。</p>
        </div>
        <div class="page-actions">
          <a href="#library" class="btn btn-outline btn-sm">${getIconSvg('book-open')}SEN 速查庫</a>
        </div>
      </div>

      <nav class="teacher-axis-shell no-print" aria-label="教師專區三大任務主軸導覽">
        <div class="teacher-axis-bar" role="tablist" aria-label="任務主軸">
          ${AXES.map((ax) => `
            <button type="button" class="teacher-axis-pill" role="tab" data-axis="${escapeAttr(ax.id)}" aria-selected="${activeAxis.id === ax.id}">
              ${getIconSvg(ax.icon)}
              <span>${escapeHtml(ax.label)}</span>
              <span class="axis-count">${ax.tabs.length}</span>
            </button>
          `).join('')}
        </div>

        <div class="teacher-subtool-bar" role="tablist" aria-label="${escapeAttr(activeAxis.label)}工具">
          ${activeAxis.tabs.map((t) => `
            <button type="button" class="subtab-btn" role="tab" data-tab="${escapeAttr(t.id)}" aria-selected="${activeTab === t.id}">
              ${getIconSvg(t.icon)}<span>${escapeHtml(t.label)}</span>
            </button>
          `).join('')}
        </div>
      </nav>

      ${activeAxis.id === 'assessment' ? `
        <div class="legal-banner">
          <strong>法定依據：${escapeHtml(legal.ordinance || '')}</strong>
          <p>${escapeHtml(legal.corePrinciple || '')}</p>
        </div>
      ` : ''}

      <div id="teacher-tab-body"></div>
    `;

    const body = container.querySelector('#teacher-tab-body');

    if (activeTab === 'subject') {
      renderSubjectDifferentiation(body, ctx);
    } else if (activeTab === 'vark') {
      renderMultisensoryMiHub(body, ctx);
    } else if (activeTab === 'zpd') {
      renderZpdScaffolding(body, ctx);
    } else if (activeTab === 'coop') {
      renderCooperativeLearning(body, ctx);
    } else if (activeTab === 'dictation') {
      renderDictationBuilder(body, ctx);
    } else if (activeTab === 'activities') {
      renderInclusiveActivities(body, ctx);
    } else if (activeTab === 'ef') {
      renderExecutiveFunctioning(body, ctx);
    } else if (activeTab === 'mindset') {
      renderGrowthMindset(body, ctx);
    } else if (activeTab === 'crisis') {
      renderClassroomCrisisCards(body, ctx);
    } else if (activeTab === 'communication') {
      renderCommunicationScripts(body, ctx, 'teacher');
    } else if (activeTab === 'accommodations') {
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
                <td data-label="項目類別（讀寫困難生適用範圍）"><strong>${getIconSvg('check-circle')} 容許使用電腦讀屏器</strong></td>
                <td data-label="卷別／部分明細">
                  <ul style="margin:0;">
                    ${(app.screenReaderAllowed || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
                  </ul>
                </td>
              </tr>
              <tr class="row-allowed">
                <td data-label="項目類別（讀寫困難生適用範圍）"><strong>${getIconSvg('check-circle')} 容許真人讀卷／查問字詞讀音</strong></td>
                <td data-label="卷別／部分明細">
                  <ul style="margin:0;">
                    ${(app.humanReaderOrAskPronunciationAllowed || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
                  </ul>
                </td>
              </tr>
              <tr class="row-prohibited">
                <td data-label="項目類別（讀寫困難生適用範圍）"><strong>${getIconSvg('x-circle')} 嚴禁使用（會改變考核性質）</strong></td>
                <td data-label="卷別／部分明細">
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
          <td data-label="類別與合規徽章">
            <strong>${escapeHtml(tier.labelZh)}</strong>
            <div class="mt-1">${renderAccommodationBadge(tier)}</div>
          </td>
          <td data-label="典型例子">
            <ul style="margin:0;">
              ${(tier.examples || []).map((ex) => `<li>${escapeHtml(ex)}</li>`).join('')}
            </ul>
          </td>
          <td data-label="呈分試・成績表・教育局填報">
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

    container.querySelectorAll('[data-axis]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ax = AXES.find((a) => a.id === btn.dataset.axis);
        if (!ax) return;
        activeTab = ax.tabs[0].id;
        window.history.replaceState(null, '', `#teacher/${activeTab}`);
        render();
      });
    });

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
