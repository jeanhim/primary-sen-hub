/**
 * classroomCrisisCards.js — 課堂突發 30 秒應對卡（9 大高頻場景）＋ 無 PII 事後 ABC 行為觀察速記表
 * Supports A4 4-up pocket cards printing and printable ABC observation log for SENCO/Guidance.
 * ZERO PII: pure in-memory state — NEVER writes to localStorage.
 */

import { escapeHtml, escapeAttr, getIconSvg, renderZeroPiiBanner, announce, renderPreviewJumpBar, renderBackToFormButton, bindPreviewJumpBars } from '../utils.js';
import { exportScopedPdf } from '../pdfExporter.js';
import { speakText } from '../udlToolbar.js';

export function renderClassroomCrisisCards(container, ctx) {
  const { data } = ctx;
  const crisis = data.teacherToolkits?.classroomCrisis || {};
  const scenarios = crisis.scenarios || [];
  const abcOpts = crisis.abcOptions || {};

  let activeId = scenarios[0]?.id || '';
  let showAbc = false;
  let printPickIds = scenarios.slice(0, 4).map((s) => s.id);
  let showPrintPicker = false;

  // Zero-PII in-memory ABC log state
  let abcState = createEmptyAbc();

  function createEmptyAbc() {
    return {
      studentCode: '',
      context: '',
      periodNote: '',
      antecedents: [],
      customAntecedent: '',
      behaviours: [],
      customBehaviour: '',
      consequences: [],
      customConsequence: '',
      followUps: [],
      customFollowUp: ''
    };
  }

  function joinSelected(arr, custom) {
    const out = [...arr];
    const trimmed = String(custom || '').trim();
    if (trimmed) out.push(trimmed);
    return out;
  }

  function ensurePrintSetIncludes(id) {
    if (!printPickIds.includes(id)) {
      printPickIds = [id, ...printPickIds.slice(0, 3)];
    }
  }

  function renderCrisis4UpSheet() {
    const cards = printPickIds
      .map((id) => data.crisisById.get(id))
      .filter(Boolean)
      .slice(0, 4);

    return `
      <div id="crisis-print-sheet" class="crisis-print-grid" aria-label="A4 一頁 4 張教師應急小卡列印區">
        ${cards.map((sc) => `
          <article class="crisis-pocket-card" style="--sc-color:${escapeAttr(sc.themeColor)};">
            <div class="crisis-pocket-head">
              <strong>${escapeHtml(sc.shortTitle)}</strong>
              <span>${escapeHtml(sc.tagLabel)}</span>
            </div>
            <div class="crisis-pocket-block do-block">
              <h5>① 立刻做</h5>
              <ul>${(sc.immediateActions || []).slice(0, 3).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
            </div>
            <div class="crisis-pocket-block say-block">
              <h5>② 粵語金句</h5>
              <ul>${(sc.sayInCantonese || []).slice(0, 2).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
            </div>
            <div class="crisis-pocket-block dont-block">
              <h5>③ 切忌踩雷</h5>
              <ul>${(sc.avoidSaying || []).slice(0, 2).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
            </div>
          </article>
        `).join('')}
      </div>
    `;
  }

  function renderAbcPreviewInner() {
    const ants = joinSelected(abcState.antecedents, abcState.customAntecedent);
    const behs = joinSelected(abcState.behaviours, abcState.customBehaviour);
    const cons = joinSelected(abcState.consequences, abcState.customConsequence);
    const fups = joinSelected(abcState.followUps, abcState.customFollowUp);

    const listOrDash = (arr) => arr.length > 0
      ? `<ul style="margin:0;padding-left:1.1rem;">${arr.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>`
      : '<span style="color:#64748B;">（未選取）</span>';

    return `
      <div class="profile-sheet-header" style="--sheet-accent:#15803D;--sheet-tint:#F0FDF4;">
        <div>
          <h3 style="margin:0;color:#15803D;">事後 ABC 行為觀察速記表（交 SENCO／輔導組）</h3>
          <p style="margin:0.2rem 0 0;font-size:0.88rem;color:#475569;">
            學生代號：<strong>${escapeHtml(abcState.studentCode.trim() || '（請填代號）')}</strong>　｜　
            情境：<strong>${escapeHtml(abcState.context || '（未選）')}</strong>　｜　
            時段／課節：<strong>${escapeHtml(abcState.periodNote.trim() || '（如：第三節）')}</strong>
          </p>
        </div>
      </div>

      <div class="profile-sheet-grid" style="--sheet-accent:#15803D;">
        <div class="profile-box">
          <h4>A・前因（發生前出現甚麼？）</h4>
          ${listOrDash(ants)}
        </div>
        <div class="profile-box">
          <h4>B・客觀行為（實際見到／聽到甚麼？）</h4>
          ${listOrDash(behs)}
        </div>
        <div class="profile-box">
          <h4>C・即時回應與後果（成人點做／學生反應）</h4>
          ${listOrDash(cons)}
        </div>
        <div class="profile-box">
          <h4>建議跟進與支援方向</h4>
          ${listOrDash(fups)}
        </div>
      </div>

      <div class="signoff-grid">
        <div class="signoff-field">觀察日期／教師代號：____________</div>
        <div class="signoff-field">SENCO／輔導組收悉：____________</div>
      </div>
      <div class="profile-sheet-footer">
        <span>小學全校參與融合教育支援平台 · Zero PII 觀察速記表</span>
        <span>提醒：請只填客觀描述與代號，切勿輸入學生全名或上載至公開網站</span>
      </div>
    `;
  }

  function updateAbcPreview() {
    const el = container.querySelector('#abc-preview-sheet');
    if (el) el.innerHTML = renderAbcPreviewInner();
  }

  function renderChipSelector(key, items) {
    return items.map((item) => {
      const active = abcState[key].includes(item);
      return `
        <button type="button" class="icon-chip" data-abc-group="${escapeAttr(key)}" data-val="${escapeAttr(item)}" aria-pressed="${active}">
          ${active ? getIconSvg('check') : ''}
          <span>${escapeHtml(item)}</span>
        </button>
      `;
    }).join('');
  }

  function render() {
    const active = data.crisisById.get(activeId) || scenarios[0];

    container.innerHTML = `
      <section class="mb-3" aria-label="9 大高頻課堂突發情景">
        <div class="flex-wrap-gap mb-2" style="justify-content:space-between;">
          <div>
            <h2 style="margin:0;">課堂突發 30 秒應對卡（9 大高頻場景）</h2>
            <p class="form-hint" style="margin:0.2rem 0 0;">點選現場情況，即時查看「立刻做 / 粵語實戰金句 / 切忌踩雷」，支援一鍵粵語朗讀及製作 A4 應急小卡 PDF。</p>
          </div>
          <div class="flex-wrap-gap no-print">
            <button type="button" id="crisis-pick-toggle" class="btn btn-outline btn-sm" aria-expanded="${showPrintPicker}">
              ${getIconSvg('layers')}自選 4 張 PDF 小卡
            </button>
            <button type="button" id="crisis-print-4up" class="btn btn-primary btn-sm">
              ${getIconSvg('file-pdf')}製作 4 合 1 小卡 PDF
            </button>
          </div>
        </div>

        ${showPrintPicker ? `
          <div class="card-subtle mb-2 no-print">
            <p style="margin:0 0 0.5rem;font-weight:700;color:var(--text-main);">請勾選要印在 A4 同一頁的 4 張小卡（已選 ${printPickIds.length} / 4 張）：</p>
            <div class="chip-row">
              ${scenarios.map((sc) => {
                const picked = printPickIds.includes(sc.id);
                return `
                  <button type="button" class="chip chip-sm" data-print-pick="${escapeAttr(sc.id)}" aria-pressed="${picked}">
                    ${picked ? getIconSvg('check') : ''}
                    ${escapeHtml(sc.shortTitle)}
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}

        <div class="crisis-btn-grid no-print" role="group" aria-label="選擇突發場景">
          ${scenarios.map((sc) => `
            <button type="button" class="crisis-btn" data-crisis-id="${escapeAttr(sc.id)}" aria-pressed="${sc.id === activeId}" style="--sc-color:${escapeAttr(sc.themeColor)};">
              <span class="crisis-btn-tag">${escapeHtml(sc.tagLabel)}</span>
              <span class="crisis-btn-title">${escapeHtml(sc.shortTitle)}</span>
            </button>
          `).join('')}
        </div>

        ${active ? `
          <article class="crisis-flash-card mt-2" id="crisis-active-card" style="--sc-color:${escapeAttr(active.themeColor)};">
            <div class="crisis-flash-head">
              <div>
                <span class="badge badge-neutral mb-1">${escapeHtml(active.tagLabel)}</span>
                <h3 style="margin:0;font-size:1.3rem;">${escapeHtml(active.shortTitle)}</h3>
              </div>
              <div class="flex-wrap-gap no-print">
                <button type="button" id="crisis-tts-btn" class="btn btn-outline btn-sm">${getIconSvg('volume')}朗讀應對卡</button>
                <a href="#tools/iceberg?tag=${escapeAttr(active.relatedIcebergTag)}" class="btn btn-outline btn-sm">${getIconSvg('compass')}冰山水面下反思</a>
                <a href="#teacher/ef" class="btn btn-outline btn-sm">${getIconSvg('brain')}EF 執行功能策略 →</a>
                <a href="#tools/calm" class="btn btn-secondary btn-sm">${getIconSvg('heart-handshake')}冷靜計劃卡</a>
              </div>
            </div>

            <div class="crisis-3col">
              <div class="crisis-col col-do">
                <h4>${getIconSvg('bolt')} ① 立刻做（降溫動作）</h4>
                <ul>${(active.immediateActions || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
              </div>
              <div class="crisis-col col-say">
                <h4>${getIconSvg('message-circle')} ② 建議這樣說（粵語實戰金句）</h4>
                <ul>${(active.sayInCantonese || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
              </div>
              <div class="crisis-col col-avoid">
                <h4>${getIconSvg('x-circle')} ③ 切忌這樣說（避雷地雷）</h4>
                <ul>${(active.avoidSaying || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
              </div>
            </div>

            <div class="crisis-aftercare">
              <strong>事後跟進提醒：</strong>${escapeHtml((active.afterCareSteps || []).join(' ／ '))}
            </div>
          </article>
        ` : ''}
      </section>

      <!-- Hidden/Print-only 4-up A4 sheet -->
      <div class="print-only-block">
        ${renderCrisis4UpSheet()}
      </div>

      <!-- Section B: Zero-PII ABC Observation Log -->
      <section class="card" aria-label="事後 ABC 行為觀察速記表">
        <div class="flex-wrap-gap" style="justify-content:space-between;">
          <div>
            <h3 style="margin:0;">${getIconSvg('edit')} 事後 ABC 行為觀察速記表（無 PII・可製作 PDF 交 SENCO）</h3>
            <p class="form-hint" style="margin:0.2rem 0 0;">以點選方式快速整理客觀前因（A）、可見行為（B）與即時反應（C），方便支援會議對焦。</p>
          </div>
          <button type="button" id="abc-toggle-btn" class="btn btn-outline btn-sm no-print" aria-expanded="${showAbc}">
            ${showAbc ? '收合 ABC 速記表' : '展開填寫 ABC 速記表'}
            ${getIconSvg('chevron')}
          </button>
        </div>

        ${showAbc ? `
          <div class="mt-2">
            ${renderZeroPiiBanner('abc-clear-all')}
            ${renderPreviewJumpBar('abc-preview-sheet', '查看 ABC A4 預覽 ↓')}

            <div class="builder-layout">
              <div class="tool-form-panel no-print">
                <div class="grid-3 mb-2">
                  <div class="form-field" style="margin-bottom:0;">
                    <label for="abc-code">學生代號（勿填全名／學號）</label>
                    <input id="abc-code" class="input" type="text" maxlength="16" placeholder="例如：A生、小星" value="${escapeAttr(abcState.studentCode)}">
                  </div>
                  <div class="form-field" style="margin-bottom:0;">
                    <label for="abc-context">發生情境</label>
                    <select id="abc-context" class="select">
                      <option value="">— 請選擇 —</option>
                      ${(abcOpts.contexts || []).map((c) => `<option value="${escapeAttr(c)}" ${abcState.context === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
                    </select>
                  </div>
                  <div class="form-field" style="margin-bottom:0;">
                    <label for="abc-period">大約時段／課節</label>
                    <input id="abc-period" class="input" type="text" maxlength="24" placeholder="如：第 3 節、小息前" value="${escapeAttr(abcState.periodNote)}">
                  </div>
                </div>

                <div class="form-field">
                  <label>A・前因（發生前剛發生甚麼？）</label>
                  <div class="icon-chip-grid">${renderChipSelector('antecedents', abcOpts.antecedents || [])}</div>
                  <input id="abc-c-ant" class="input mt-1" type="text" placeholder="補充其他客觀前因" value="${escapeAttr(abcState.customAntecedent)}">
                </div>

                <div class="form-field">
                  <label>B・客觀行為（實際觀察到的動作或說話，避免猜測動機）</label>
                  <div class="icon-chip-grid">${renderChipSelector('behaviours', abcOpts.behaviours || [])}</div>
                  <input id="abc-c-beh" class="input mt-1" type="text" placeholder="補充其他可見行為（如持續約 2 分鐘）" value="${escapeAttr(abcState.customBehaviour)}">
                </div>

                <div class="form-field">
                  <label>C・成人回應與即時後果</label>
                  <div class="icon-chip-grid">${renderChipSelector('consequences', abcOpts.consequences || [])}</div>
                  <input id="abc-c-con" class="input mt-1" type="text" placeholder="補充其他回應或學生反應" value="${escapeAttr(abcState.customConsequence)}">
                </div>

                <div class="form-field">
                  <label>建議跟進方向</label>
                  <div class="icon-chip-grid">${renderChipSelector('followUps', abcOpts.followUps || [])}</div>
                  <input id="abc-c-fup" class="input mt-1" type="text" placeholder="補充其他建議" value="${escapeAttr(abcState.customFollowUp)}">
                </div>
              </div>

              <div class="preview-sticky">
                <div class="flex-wrap-gap mb-1 no-print" style="justify-content:space-between;">
                  <strong style="color:var(--text-main);">即時 A4 預覽</strong>
                  ${renderBackToFormButton('.tool-form-panel')}
                  <button type="button" id="abc-print-btn" class="btn btn-primary btn-sm">${getIconSvg('file-pdf')}製作 A4 速記表 PDF</button>
                </div>
                <div id="abc-preview-sheet" class="profile-sheet" style="--sheet-accent:#15803D;--sheet-tint:#F0FDF4;"></div>
              </div>
            </div>
          </div>
        ` : ''}
      </section>
    `;

    // Bind crisis cards
    container.querySelectorAll('[data-crisis-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeId = btn.dataset.crisisId;
        ensurePrintSetIncludes(activeId);
        render();
      });
    });

    const pickToggle = container.querySelector('#crisis-pick-toggle');
    if (pickToggle) {
      pickToggle.addEventListener('click', () => {
        showPrintPicker = !showPrintPicker;
        render();
      });
    }

    container.querySelectorAll('[data-print-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.printPick;
        const idx = printPickIds.indexOf(id);
        if (idx >= 0) {
          if (printPickIds.length > 1) printPickIds.splice(idx, 1);
        } else {
          if (printPickIds.length >= 4) printPickIds.shift();
          printPickIds.push(id);
        }
        render();
      });
    });

    const print4Btn = container.querySelector('#crisis-print-4up');
    if (print4Btn) {
      print4Btn.addEventListener('click', () => exportScopedPdf('crisis-4up', { triggerButton: print4Btn }));
    }

    const ttsBtn = container.querySelector('#crisis-tts-btn');
    if (ttsBtn && active) {
      ttsBtn.addEventListener('click', () => {
        const text = [
          active.shortTitle,
          `立刻做：${(active.immediateActions || []).join('。')}`,
          `建議這樣說：${(active.sayInCantonese || []).join('。')}`,
          `切忌這樣說：${(active.avoidSaying || []).join('。')}`
        ].join('。');
        speakText(text, active.shortTitle);
      });
    }

    // Bind ABC log
    const abcToggle = container.querySelector('#abc-toggle-btn');
    if (abcToggle) {
      abcToggle.addEventListener('click', () => {
        showAbc = !showAbc;
        render();
      });
    }

    if (showAbc) {
      updateAbcPreview();
      bindPreviewJumpBars(container);
      const bindInput = (id, key) => {
        const el = container.querySelector(`#${id}`);
        if (!el) return;
        el.addEventListener('input', () => { abcState[key] = el.value; updateAbcPreview(); });
        el.addEventListener('change', () => { abcState[key] = el.value; updateAbcPreview(); });
      };
      bindInput('abc-code', 'studentCode');
      bindInput('abc-context', 'context');
      bindInput('abc-period', 'periodNote');
      bindInput('abc-c-ant', 'customAntecedent');
      bindInput('abc-c-beh', 'customBehaviour');
      bindInput('abc-c-con', 'customConsequence');
      bindInput('abc-c-fup', 'customFollowUp');

      container.querySelectorAll('[data-abc-group]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.abcGroup;
          const val = btn.dataset.val;
          const idx = abcState[key].indexOf(val);
          if (idx >= 0) {
            abcState[key].splice(idx, 1);
            btn.setAttribute('aria-pressed', 'false');
            btn.innerHTML = `<span>${escapeHtml(val)}</span>`;
          } else {
            abcState[key].push(val);
            btn.setAttribute('aria-pressed', 'true');
            btn.innerHTML = `${getIconSvg('check')}<span>${escapeHtml(val)}</span>`;
          }
          updateAbcPreview();
        });
      });

      const abcClear = container.querySelector('#abc-clear-all');
      if (abcClear) {
        abcClear.addEventListener('click', () => {
          abcState = createEmptyAbc();
          render();
          announce('已清空 ABC 行為觀察速記表');
        });
      }

      const abcPrint = container.querySelector('#abc-print-btn');
      if (abcPrint) {
        abcPrint.addEventListener('click', () => exportScopedPdf('abc-a4', { triggerButton: abcPrint }));
      }
    }
  }

  render();
}
