/**
 * dictationBuilder.js — 默書調適方案生成器（中／英文獨立策略庫）
 * Dynamically switches compliance badge:
 *   - Green: standard accommodations only
 *   - Amber: any option with complianceType === "modification"
 * ZERO PII: pure in-memory state — NEVER writes to localStorage.
 */

import { escapeHtml, escapeAttr, getIconSvg, renderZeroPiiBanner, announce, renderPreviewJumpBar, renderBackToFormButton, bindPreviewJumpBars } from '../utils.js';
import { exportScopedPdf } from '../pdfExporter.js';

export function renderDictationBuilder(container, ctx) {
  const db = ctx.data.teacherToolkits?.dictationBuilder || {};
  const subjects = db.subjects || [];
  const presets = db.studentNeeds || [];
  const optGroups = db.options || { preDictation: [], duringDictation: [], postDictation: [] };

  let subjectId = 'chinese';
  let gradeBand = 'P1-P3 初小';
  let nickname = '';
  let activePresetId = '';
  let customTeacherNote = '';
  let customParentNote = '';
  let customFadingGoal = '';
  const selectedIds = new Set(['pre-advance-list', 'pre-chi-radical', 'dur-slow-read', 'dur-wide-grid', 'post-no-copy-drill', 'post-highlight-correct']);

  const FADING_SUGGESTIONS = [
    '連續 2 次達標後，由供詞填充改為首字／部首提示',
    '熟習 Phonics 音節後，逐步撤走色彩拆音標記',
    '核心字詞穩定後，每次增加 2 個進階詞彙',
    '維持標準調適（大格／加時）保障公平，不急於撤除'
  ];

  const STAGE_META = [
    { key: 'preDictation', title: '一、默前溫習鷹架' },
    { key: 'duringDictation', title: '二、默書進行模式調適' },
    { key: 'postDictation', title: '三、默後回饋與跟進（免機械罰抄）' }
  ];

  function getAvailableOptions(stageKey) {
    return (optGroups[stageKey] || []).filter((o) => (o.subjects || []).includes(subjectId));
  }

  function getSelectedOptions() {
    const all = [
      ...getAvailableOptions('preDictation'),
      ...getAvailableOptions('duringDictation'),
      ...getAvailableOptions('postDictation')
    ];
    return all.filter((o) => selectedIds.has(o.id));
  }

  function applyPreset(preset) {
    activePresetId = preset.id;
    selectedIds.clear();
    const defaults = (preset.defaultOptionIds && preset.defaultOptionIds[subjectId]) || [];
    defaults.forEach((id) => selectedIds.add(id));
    render();
    announce(`已套用「${preset.labelZh}」預設調適方案`);
  }

  function renderZpdBadge(o) {
    if (!o || !o.zpdLevel) return '';
    return `<span class="zpd-level-badge zpd-lvl-${escapeAttr(o.zpdLevel)}">${escapeHtml(o.zpdLevelLabel || `L${o.zpdLevel}`)}</span>`;
  }

  function renderComplianceBanner(picked) {
    if (picked.length === 0) {
      return `<div class="card-subtle mb-2"><span class="badge badge-neutral">請至少勾選 1 項調適安排以檢視合規屬性</span></div>`;
    }
    const mods = picked.filter((o) => o.complianceType === 'modification');
    if (mods.length > 0) {
      return `
        <div class="compliance-alert-box" role="alert" style="border-left-color:#D97706;background:#FFFBEB;border-color:#FCD34D;color:#92400E;">
          <div class="compliance-alert-title" style="color:#92400E;">
            ${getIconSvg('alert')}
            <span>校內進展性調適（不適用呈分試／公開試）・須個案會議議決</span>
          </div>
          <p style="margin:0 0 0.4rem;font-size:0.9rem;">
            目前方案包含 <strong>${mods.length} 項改動考核範圍／形式／評分準則之安排</strong>，屬校內專用調適：
          </p>
          <ul class="compliance-alert-list" style="font-size:0.88rem;">
            ${mods.map((m) => `<li><strong>${escapeHtml(m.label)}</strong>：${escapeHtml(m.complianceNote)}</li>`).join('')}
          </ul>
          <p style="margin:0.45rem 0 0;font-size:0.86rem;">
            <strong>銜接提醒：</strong>若用於小五、小六呈分試，必須按教育局規定處理並預先向家長清楚說明與公開試安排的差異；如個別學生使用給分制而全級用扣分制，須於成績表註明。
          </p>
        </div>
      `;
    }
    return `
      <div class="mb-2" style="padding:0.75rem 1rem;border-radius:10px;background:var(--badge-std-bg);border:1.5px solid var(--badge-std-border);color:var(--badge-std-text);">
        <div class="flex-wrap-gap">
          <span class="badge badge-standard">${getIconSvg('check-circle')}屬標準評估調適・適用各級及呈分試・成績表不宜註明</span>
        </div>
        <p style="margin:0.35rem 0 0;font-size:0.88rem;">目前勾選的全部安排均不改變默書考核性質、範圍或評分準則，可放心於日常及校內評估沿用。</p>
      </div>
    `;
  }

  function updatePreview() {
    const sheet = container.querySelector('#dictation-preview-sheet');
    if (!sheet) return;
    const picked = getSelectedOptions();
    const modOpts = picked.filter((o) => o.complianceType === 'modification');
    const highestLevel = picked.reduce((acc, o) => Math.max(acc, o.zpdLevel || 0), 0);
    const subjectLabel = subjects.find((s) => s.id === subjectId)?.labelZh || '默書';
    const displayName = nickname.trim() || '（暱稱／代號）';

    const teacherRows = STAGE_META.map((st) => {
      const group = getAvailableOptions(st.key).filter((o) => selectedIds.has(o.id));
      if (group.length === 0) return '';
      return `
        <div class="dict-preview-group">
          <h5>${escapeHtml(st.title)}</h5>
          <ul>
            ${group.map((o) => `
              <li>
                <strong>${escapeHtml(o.label)}</strong>
                ${o.complianceType === 'modification' ? '<span class="badge badge-exempt" style="margin-left:0.35rem;font-size:0.74rem;padding:0.1rem 0.45rem;">校內進展性</span>' : '<span class="badge badge-standard" style="margin-left:0.35rem;font-size:0.74rem;padding:0.1rem 0.45rem;">標準</span>'}
                ${renderZpdBadge(o)}
                <div>${escapeHtml(o.teacherAction)}</div>
              </li>
            `).join('')}
          </ul>
        </div>
      `;
    }).join('');

    const parentRows = STAGE_META.map((st) => {
      const group = getAvailableOptions(st.key).filter((o) => selectedIds.has(o.id));
      if (group.length === 0) return '';
      return `
        <div class="dict-preview-group">
          <h5>${escapeHtml(st.title)}</h5>
          <ul>
            ${group.map((o) => `<li><strong>${escapeHtml(o.label)}</strong>：${escapeHtml(o.parentGuide)}</li>`).join('')}
          </ul>
        </div>
      `;
    }).join('');

    const showZpdSection = modOpts.length > 0 || customFadingGoal.trim().length > 0;
    const zpdSectionHtml = showZpdSection ? `
      <div class="dict-sheet-section">
        <h4>三、ZPD 逐步撤架與升階銜接指引</h4>
        ${highestLevel > 0 ? `<p style="margin:0 0 0.4rem;font-size:0.88rem;"><strong>目前最高支援層級：</strong>L${highestLevel}${modOpts.length > 0 ? '（含校內進展性高支援鷹架，建議隨能力提升逐步撤架至標準調適）' : '（屬標準／自主層級調適）'}</p>` : ''}
        ${modOpts.length > 0 ? `
          <ul style="margin:0 0 0.45rem;padding-left:1.2rem;font-size:0.88rem;">
            ${modOpts.map((m) => `<li><strong>${escapeHtml(m.label)}</strong>：${escapeHtml(m.zpdFadingTip || '')}</li>`).join('')}
          </ul>
        ` : ''}
        ${customFadingGoal.trim() ? `<p class="dict-custom-note"><strong>本階段撤架與銜接計劃：</strong>${escapeHtml(customFadingGoal.trim())}</p>` : ''}
      </div>
    ` : '';

    sheet.innerHTML = `
      <div class="dict-sheet-head">
        <div>
          <h3 style="margin:0;color:#15803D;">家校${escapeHtml(subjectLabel)}調適配合單（A4）</h3>
          <p style="margin:0.2rem 0 0;font-size:0.88rem;color:#475569;">學生代號：<strong>${escapeHtml(displayName)}</strong>　｜　年級：<strong>${escapeHtml(gradeBand)}</strong></p>
        </div>
        ${modOpts.length > 0
          ? `<span class="badge badge-exempt">${getIconSvg('alert')}含校內進展性調適</span>`
          : picked.length > 0
            ? `<span class="badge badge-standard">${getIconSvg('check-circle')}標準評估調適</span>`
            : `<span class="badge badge-neutral">未選擇</span>`
        }
      </div>

      ${renderComplianceBanner(picked)}

      <div class="dict-sheet-section">
        <h4>一、科任教師執行要點</h4>
        ${teacherRows || '<p class="form-hint">尚未勾選任何調適項目。</p>'}
        ${customTeacherNote.trim() ? `<p class="dict-custom-note"><strong>補充備註：</strong>${escapeHtml(customTeacherNote.trim())}</p>` : ''}
      </div>

      <div class="dict-sheet-section">
        <h4>二、家長家居溫習配合指引</h4>
        ${parentRows || '<p class="form-hint">尚未勾選任何調適項目。</p>'}
        ${customParentNote.trim() ? `<p class="dict-custom-note"><strong>給家長的話：</strong>${escapeHtml(customParentNote.trim())}</p>` : ''}
      </div>

      ${zpdSectionHtml}

      <div class="signoff-grid" style="margin-top:0.9rem;">
        <div class="signoff-field">科任教師／日期：________________</div>
        <div class="signoff-field">家長閱悉／簽署：________________</div>
      </div>

      <div class="profile-sheet-footer">
        <span>小學全校參與融合教育支援平台 · 家校默書調適配合單</span>
        <span>私隱防線：僅用代號或暱稱，勿載入全名或醫療診斷</span>
      </div>
    `;
  }

  function render() {
    container.innerHTML = `
      ${renderZeroPiiBanner('dict-clear-all')}
      <div class="zpd-dict-banner no-print mb-2">
        <div style="flex:1 1 260px;min-width:0;">
          <strong>${getIconSvg('mountain')} 已連結 ZPD 5 級提示撤架理念</strong>
          <p class="form-hint" style="margin:0.15rem 0 0;">高支援的 <code>L5/L4</code> 校內進展性調適，應隨學生達標逐步撤架至 <code>L3/L2</code> 標準調適與 <code>L1</code> 自主策略。</p>
        </div>
        <a href="#teacher/zpd" class="btn btn-outline btn-sm">${getIconSvg('mountain')}查看 ZPD 5 級提示撤架階梯 →</a>
      </div>
      ${renderPreviewJumpBar('dictation-preview-sheet')}

      <div class="builder-layout">
        <section class="card tool-form-panel no-print" aria-label="默書調適方案設定">
          <div class="flex-wrap-gap mb-2" style="justify-content:space-between;">
            <h3 style="margin:0;">設計三階段默書調適方案</h3>
            <button type="button" id="dict-print-btn" class="btn btn-primary btn-sm">
              ${getIconSvg('file-pdf')}製作 A4 配合單 PDF
            </button>
          </div>

          <div class="grid-3 mb-2">
            <div class="form-field" style="margin-bottom:0;">
              <label>默書科目</label>
              <div class="role-pill-group" role="group" aria-label="切換中英文默書" style="width:100%;">
                ${subjects.map((s) => `
                  <button type="button" class="role-pill" style="flex:1;padding:0.35rem 0.5rem;" data-dict-sub="${escapeAttr(s.id)}" aria-pressed="${subjectId === s.id}">${escapeHtml(s.labelZh)}</button>
                `).join('')}
              </div>
            </div>
            <div class="form-field" style="margin-bottom:0;">
              <label for="dict-grade">年級階段</label>
              <select id="dict-grade" class="select">
                <option value="P1-P3 初小" ${gradeBand === 'P1-P3 初小' ? 'selected' : ''}>P1-P3 初小</option>
                <option value="P4-P6 高小" ${gradeBand === 'P4-P6 高小' ? 'selected' : ''}>P4-P6 高小</option>
              </select>
            </div>
            <div class="form-field" style="margin-bottom:0;">
              <label for="dict-nickname">學生暱稱／代號</label>
              <input id="dict-nickname" class="input" type="text" maxlength="18" placeholder="勿填全名（如：樂樂）" value="${escapeAttr(nickname)}">
            </div>
          </div>

          <div class="form-field">
            <label>一鍵套用常見學習需要預設（可再自由微調）</label>
            <div class="chip-row">
              ${presets.map((p) => `
                <button type="button" class="chip chip-sm" data-preset-id="${escapeAttr(p.id)}" aria-pressed="${activePresetId === p.id}" title="${escapeAttr(p.description)}">
                  ${escapeHtml(p.labelZh)}
                </button>
              `).join('')}
            </div>
          </div>

          ${STAGE_META.map((st) => {
            const opts = getAvailableOptions(st.key);
            return `
              <div class="mb-2">
                <h4 class="mb-1" style="color:var(--primary);">${escapeHtml(st.title)}</h4>
                ${opts.map((o) => {
                  const checked = selectedIds.has(o.id);
                  const isMod = o.complianceType === 'modification';
                  return `
                    <label class="checklist-item ${checked ? 'is-checked' : ''}" for="do-${escapeAttr(o.id)}">
                      <input type="checkbox" id="do-${escapeAttr(o.id)}" data-dict-opt="${escapeAttr(o.id)}" ${checked ? 'checked' : ''}>
                      <span style="flex:1;">
                        <span style="display:flex;flex-wrap:wrap;align-items:center;gap:0.4rem;">
                          <strong>${escapeHtml(o.label)}</strong>
                          <span class="badge ${isMod ? 'badge-exempt' : 'badge-standard'}" style="font-size:0.75rem;padding:0.1rem 0.5rem;">
                            ${isMod ? '校內進展性調適' : '標準調適'}
                          </span>
                          ${renderZpdBadge(o)}
                        </span>
                        <span class="form-hint" style="display:block;margin-top:0.15rem;">${escapeHtml(o.teacherAction)}</span>
                      </span>
                    </label>
                  `;
                }).join('')}
              </div>
            `;
          }).join('')}

          <div class="form-field">
            <label for="dict-note-t">補充教師備註（選填）</label>
            <textarea id="dict-note-t" class="textarea" style="min-height:68px;" placeholder="例如：逢星期三中文默書坐前排近老師位">${escapeHtml(customTeacherNote)}</textarea>
          </div>
          <div class="form-field">
            <label for="dict-note-p">給家長的配合備註（選填）</label>
            <textarea id="dict-note-p" class="textarea" style="min-height:68px;" placeholder="例如：如溫習超過 20 分鐘出現疲勞，可隨時停下並於手冊留言">${escapeHtml(customParentNote)}</textarea>
          </div>
          <div class="form-field">
            <label for="dict-zpd-fading">ZPD 逐步撤架與銜接計劃（選填，特別適用於校內進展性調適）</label>
            <textarea id="dict-zpd-fading" class="textarea" style="min-height:68px;" placeholder="例如：連續 2 次達標後，由供詞填充撤減為首字提示…">${escapeHtml(customFadingGoal)}</textarea>
            <div class="chip-row mt-1">
              ${FADING_SUGGESTIONS.map((tip) => `<button type="button" class="chip chip-sm" data-fading-append="${escapeAttr(tip)}">+ ${escapeHtml(tip)}</button>`).join('')}
            </div>
          </div>
        </section>

        <section class="preview-sticky" aria-label="家校默書配合單即時預覽">
          <div class="flex-wrap-gap mb-1 no-print" style="justify-content:space-between;">
            <strong style="color:var(--text-main);">即時 A4 預覽（自動偵測合規徽章）</strong>
            ${renderBackToFormButton('.tool-form-panel')}
            <span class="form-hint">勾選改動範圍或給分制會即時轉為琥珀警示</span>
          </div>
          <div id="dictation-preview-sheet" class="profile-sheet" style="--sheet-accent:#15803D;--sheet-tint:#F0FDF4;"></div>
        </section>
      </div>
    `;

    updatePreview();
    bindPreviewJumpBars(container);

    container.querySelectorAll('[data-dict-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        subjectId = btn.dataset.dictSub;
        if (activePresetId) {
          const p = presets.find((x) => x.id === activePresetId);
          if (p) applyPreset(p);
          return;
        }
        render();
      });
    });

    container.querySelectorAll('[data-preset-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = presets.find((x) => x.id === btn.dataset.presetId);
        if (p) applyPreset(p);
      });
    });

    container.querySelectorAll('[data-dict-opt]').forEach((box) => {
      box.addEventListener('change', () => {
        activePresetId = '';
        const id = box.dataset.dictOpt;
        if (box.checked) selectedIds.add(id);
        else selectedIds.delete(id);
        const row = box.closest('.checklist-item');
        if (row) row.classList.toggle('is-checked', box.checked);
        container.querySelectorAll('[data-preset-id]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
        updatePreview();
      });
    });

    container.querySelectorAll('[data-fading-append]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.fadingAppend;
        const cur = customFadingGoal.trim();
        customFadingGoal = cur ? (cur.includes(val) ? cur : `${cur}；${val}`) : val;
        const ta = container.querySelector('#dict-zpd-fading');
        if (ta) ta.value = customFadingGoal;
        updatePreview();
      });
    });

    const gradeEl = container.querySelector('#dict-grade');
    if (gradeEl) gradeEl.addEventListener('change', () => { gradeBand = gradeEl.value; updatePreview(); });
    const nickEl = container.querySelector('#dict-nickname');
    if (nickEl) nickEl.addEventListener('input', () => { nickname = nickEl.value; updatePreview(); });
    const noteTEl = container.querySelector('#dict-note-t');
    if (noteTEl) noteTEl.addEventListener('input', () => { customTeacherNote = noteTEl.value; updatePreview(); });
    const notePEl = container.querySelector('#dict-note-p');
    if (notePEl) notePEl.addEventListener('input', () => { customParentNote = notePEl.value; updatePreview(); });
    const fadeEl = container.querySelector('#dict-zpd-fading');
    if (fadeEl) fadeEl.addEventListener('input', () => { customFadingGoal = fadeEl.value; updatePreview(); });

    const clearBtn = container.querySelector('#dict-clear-all');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        selectedIds.clear();
        activePresetId = '';
        nickname = '';
        customTeacherNote = '';
        customParentNote = '';
        customFadingGoal = '';
        render();
        announce('已清空默書調適方案的所有輸入');
      });
    }

    const printBtn = container.querySelector('#dict-print-btn');
    if (printBtn) {
      printBtn.addEventListener('click', () => exportScopedPdf('dictation-a4', { triggerButton: printBtn }));
    }
  }

  render();
}
