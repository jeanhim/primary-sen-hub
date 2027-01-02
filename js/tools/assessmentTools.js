/**
 * assessmentTools.js — Reusable Assessment Tools
 * 1. 擬卷無障礙 11 項互動核對表（支援進度條、重置與列印簽核版）
 * 2. 豁免試卷「按比例推算總分計算器」（具嚴格防呆檢核）
 */

import { escapeHtml, escapeAttr, getIconSvg, announce } from '../utils.js';
import { exportScopedPdf } from '../pdfExporter.js';

export function renderPaperChecklist(container, ctx, { showSignOff = true } = {}) {
  const checklist = ctx.data.assessmentRules.paperDesignChecklist || {};
  const sections = checklist.sections || [];
  const totalItems = sections.reduce((sum, s) => sum + (s.items || []).length, 0);

  // In-memory checked state
  const checkedSet = new Set();

  function render() {
    const done = checkedSet.size;
    const pct = totalItems > 0 ? Math.round((done / totalItems) * 100) : 0;

    container.innerHTML = `
      <div class="card" id="checklist-print-area">
        <div class="flex-wrap-gap mb-1" style="justify-content:space-between;">
          <div>
            <h3 style="margin:0;">擬卷無障礙 ${totalItems} 項自檢核對清單</h3>
            <p class="form-hint" style="margin:0.2rem 0 0;">${escapeHtml(checklist.description || '')}</p>
          </div>
          <div class="flex-wrap-gap no-print">
            <button type="button" id="chk-reset-btn" class="btn btn-outline btn-sm">${getIconSvg('refresh')}一鍵重置</button>
            <button type="button" id="chk-print-btn" class="btn btn-primary btn-sm">${getIconSvg('file-pdf')}製作簽核版 PDF</button>
          </div>
        </div>

        <div class="progress-wrap mt-2">
          <div class="progress-head">
            <span>完成進度：${done} / ${totalItems} 項（${pct}%）</span>
            <span class="badge ${done === totalItems && totalItems > 0 ? 'badge-standard' : 'badge-neutral'}">
              ${done === totalItems && totalItems > 0 ? '已完成全部自檢' : '檢核進行中'}
            </span>
          </div>
          <div class="progress-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="擬卷核對完成進度">
            <div class="progress-fill" style="width:${pct}%;"></div>
          </div>
        </div>

        ${sections.map((sec) => `
          <div class="mb-2">
            <h4 class="mb-1" style="color:var(--primary);">${escapeHtml(sec.category)}</h4>
            ${(sec.items || []).map((item) => {
              const isChecked = checkedSet.has(item.id);
              return `
                <label class="checklist-item ${isChecked ? 'is-checked' : ''}" for="chk-${escapeAttr(item.id)}">
                  <input type="checkbox" id="chk-${escapeAttr(item.id)}" data-chk-id="${escapeAttr(item.id)}" ${isChecked ? 'checked' : ''}>
                  <span><span class="checklist-id">[${escapeHtml(item.id)}]</span>${escapeHtml(item.text)}</span>
                </label>
              `;
            }).join('')}
          </div>
        `).join('')}

        ${showSignOff ? `
          <div class="signoff-grid">
            <div class="signoff-field">科目及級別：__________________</div>
            <div class="signoff-field">學年／評估期：________________</div>
            <div class="signoff-field">擬卷教師簽署：________________</div>
            <div class="signoff-field">科主任／SENCO 審閱：__________</div>
          </div>
          <p class="form-hint print-only-block mt-1">匯出自「小學全校參與融合教育支援平台」・此簽核表不涉及任何學生個人識別資料。</p>
        ` : ''}
      </div>
    `;

    container.querySelectorAll('[data-chk-id]').forEach((box) => {
      box.addEventListener('change', () => {
        const id = box.dataset.chkId;
        if (box.checked) checkedSet.add(id);
        else checkedSet.delete(id);
        render();
        const focusEl = container.querySelector(`#chk-${id}`);
        if (focusEl) focusEl.focus();
      });
    });

    const resetBtn = container.querySelector('#chk-reset-btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        checkedSet.clear();
        render();
        announce('已重置全部核對項目');
      });
    }

    const printBtn = container.querySelector('#chk-print-btn');
    if (printBtn) {
      printBtn.addEventListener('click', () => exportScopedPdf('checklist-a4', { triggerButton: printBtn }));
    }
  }

  render();
}

export function renderProratedCalculator(container, ctx) {
  const formulaInfo = ctx.data.assessmentRules.exemptionAndSspaRules?.proratedScoringFormula || {};

  container.innerHTML = `
    <div class="card">
      <div class="flex-wrap-gap mb-1" style="justify-content:space-between;">
        <div>
          <h3 style="margin:0;">${getIconSvg('calculator')} 豁免試卷「按比例推算總分計算器」</h3>
          <p class="form-hint" style="margin:0.2rem 0 0;">純本機即時運算，不儲存任何學生成績或個人資料。</p>
        </div>
        <button type="button" id="calc-example-btn" class="btn btn-outline btn-sm">套用官方範例（170 / 300 × 400）</button>
      </div>

      <div class="card-subtle mt-1 mb-2">
        <p style="margin:0 0 0.35rem;font-weight:700;color:var(--text-main);">官方計算公式</p>
        <p style="margin:0 0 0.35rem;font-size:0.94rem;">${escapeHtml(formulaInfo.formulaText || '')}</p>
        <p class="form-hint" style="margin:0;">${escapeHtml(formulaInfo.workedExample || '')}</p>
      </div>

      <form id="prorated-form" novalidate>
        <div class="calc-grid">
          <div class="form-field">
            <label for="calc-score">已應考試卷得分</label>
            <input id="calc-score" class="input" type="number" step="0.5" min="0" inputmode="decimal" placeholder="例如：170">
            <span id="err-score" class="field-error" role="alert" hidden></span>
          </div>
          <div class="form-field">
            <label for="calc-taken-max">已應考試卷滿分總和</label>
            <input id="calc-taken-max" class="input" type="number" step="1" min="1" inputmode="decimal" placeholder="例如：300">
            <span id="err-taken-max" class="field-error" role="alert" hidden></span>
          </div>
          <div class="form-field">
            <label for="calc-total-max">全科滿分總和</label>
            <input id="calc-total-max" class="input" type="number" step="1" min="1" inputmode="decimal" placeholder="例如：400">
            <span id="err-total-max" class="field-error" role="alert" hidden></span>
          </div>
        </div>

        <div class="flex-wrap-gap">
          <button type="submit" class="btn btn-primary">${getIconSvg('calculator')}計算推算總分</button>
          <button type="button" id="calc-clear-btn" class="btn btn-outline">${getIconSvg('refresh')}清除重算</button>
        </div>
      </form>

      <div id="calc-output" aria-live="polite"></div>
    </div>
  `;

  const form = container.querySelector('#prorated-form');
  const scoreEl = container.querySelector('#calc-score');
  const takenEl = container.querySelector('#calc-taken-max');
  const totalEl = container.querySelector('#calc-total-max');
  const outputEl = container.querySelector('#calc-output');

  const errScore = container.querySelector('#err-score');
  const errTaken = container.querySelector('#err-taken-max');
  const errTotal = container.querySelector('#err-total-max');

  function clearErrors() {
    [scoreEl, takenEl, totalEl].forEach((el) => el.classList.remove('is-invalid'));
    [errScore, errTaken, errTotal].forEach((el) => {
      el.hidden = true;
      el.textContent = '';
    });
  }

  function showError(inputEl, errEl, msg) {
    inputEl.classList.add('is-invalid');
    errEl.textContent = msg;
    errEl.hidden = false;
  }

  function calculate() {
    clearErrors();
    const rawScore = scoreEl.value.trim();
    const rawTaken = takenEl.value.trim();
    const rawTotal = totalEl.value.trim();

    let valid = true;
    const score = Number(rawScore);
    const takenMax = Number(rawTaken);
    const totalMax = Number(rawTotal);

    if (rawScore === '' || Number.isNaN(score)) {
      showError(scoreEl, errScore, '請輸入有效的已應考試卷得分。');
      valid = false;
    } else if (score < 0) {
      showError(scoreEl, errScore, '得分不可為負數。');
      valid = false;
    }

    if (rawTaken === '' || Number.isNaN(takenMax)) {
      showError(takenEl, errTaken, '請輸入有效的已應考試卷滿分總和。');
      valid = false;
    } else if (takenMax <= 0) {
      showError(takenEl, errTaken, '已應考試卷滿分總和必須大於 0（不可為 0 或負數）。');
      valid = false;
    }

    if (rawTotal === '' || Number.isNaN(totalMax)) {
      showError(totalEl, errTotal, '請輸入有效的全科滿分總和。');
      valid = false;
    } else if (totalMax <= 0) {
      showError(totalEl, errTotal, '全科滿分總和必須大於 0（不可為 0 或負數）。');
      valid = false;
    }

    if (valid && score > takenMax) {
      showError(scoreEl, errScore, `得分（${score}）不可高於已應考試卷滿分總和（${takenMax}）。`);
      valid = false;
    }

    if (valid && takenMax > totalMax) {
      showError(takenEl, errTaken, `已應考試卷滿分總和（${takenMax}）不可大於全科滿分總和（${totalMax}）。`);
      valid = false;
    }

    if (!valid) {
      outputEl.innerHTML = '';
      return;
    }

    const exact = (score / takenMax) * totalMax;
    const rounded = Math.round(exact);
    const pct = (score / takenMax) * 100;

    outputEl.innerHTML = `
      <div class="calc-result-box">
        <div class="flex-wrap-gap" style="justify-content:space-between;align-items:baseline;">
          <div>
            <span style="font-weight:700;color:var(--text-main);">推算全科總分（四捨五入至整數）：</span>
            <div class="calc-score-big">${rounded} / ${totalMax} 分</div>
          </div>
          <span class="badge badge-standard">得分率 ${pct.toFixed(1)}%</span>
        </div>
        <div class="calc-formula">(${score} ÷ ${takenMax}) × ${totalMax} ＝ ${exact.toFixed(2)} ≈ <strong>${rounded} 分</strong></div>
        <p class="form-hint" style="margin:0;">提醒：如屬小五、小六呈分試擬申請豁免個別科目或卷別分數，須先諮詢專業人員、取得家長同意書存檔，並向教育局學位分配組填報；成績表上亦須按規定註明。</p>
      </div>
    `;
    announce(`計算完成，推算總分為 ${rounded} 分`);
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    calculate();
  });

  // Live feedback when all fields filled
  [scoreEl, takenEl, totalEl].forEach((el) => {
    el.addEventListener('input', () => {
      if (scoreEl.value !== '' && takenEl.value !== '' && totalEl.value !== '') {
        calculate();
      } else {
        clearErrors();
        outputEl.innerHTML = '';
      }
    });
  });

  container.querySelector('#calc-example-btn').addEventListener('click', () => {
    scoreEl.value = '170';
    takenEl.value = '300';
    totalEl.value = '400';
    calculate();
  });

  container.querySelector('#calc-clear-btn').addEventListener('click', () => {
    form.reset();
    clearErrors();
    outputEl.innerHTML = '';
  });
}
