/**
 * subjectDifferentiation.js — 學科分層調適（中、英、數、小學人文科、小學科學科）
 * 3D Filter: Subject × Grade (P1-P3 / P4-P6) × SEN Category / Difficulty + keyword search.
 * Outputs a live in-memory lesson-prep sheet with Copy Plain Text & Print A4 support (Zero PII).
 */

import { escapeHtml, escapeAttr, getIconSvg, copyTextToClipboard, announce } from '../utils.js';
import { exportScopedPdf } from '../pdfExporter.js';

export function renderSubjectDifferentiation(container, ctx) {
  const { data } = ctx;
  const sd = data.teacherToolkits?.subjectDifferentiation || {};
  const subjects = sd.subjects || [];
  const stages = sd.stages || [];
  const difficulties = sd.difficulties || [];
  const strategies = sd.strategies || [];
  const categories = data.senData?.categories || [];

  const VARK_META = [
    { id: 'V', shortZh: '視覺 V', icon: 'eye' },
    { id: 'A', shortZh: '聽覺 A', icon: 'ear' },
    { id: 'R', shortZh: '讀寫 R', icon: 'book-open' },
    { id: 'K', shortZh: '動覺 K', icon: 'zap' }
  ];

  const ZPD_STAGE_META = [
    { id: 'i_do', shortZh: 'I Do 示範', icon: 'teacher' },
    { id: 'we_do', shortZh: 'We Do 共作', icon: 'heart-handshake' },
    { id: 'you_do_together', shortZh: 'Together 協作', icon: 'users' },
    { id: 'you_do_alone', shortZh: 'Alone 撤架', icon: 'sparkles' }
  ];

  let activeSubject = subjects[0]?.id || 'chinese';
  let activeGrade = 'all';
  let activeVark = 'all';
  let activeZpd = 'all';
  let activeDifficulty = 'all';
  let activeSen = 'all';
  let keyword = '';
  let lessonTopic = '';
  const selectedIds = new Set();

  function getZpdMeta(id) {
    return ZPD_STAGE_META.find((m) => m.id === id) || null;
  }

  function getFiltered() {
    const q = keyword.trim().toLowerCase();
    return strategies.filter((st) => {
      if (st.subjectId !== activeSubject) return false;
      if (activeGrade !== 'all' && !(st.grades || []).includes(activeGrade)) return false;
      if (activeVark !== 'all' && !(st.varkChannels || []).includes(activeVark)) return false;
      if (activeZpd !== 'all' && st.zpdStage !== activeZpd) return false;
      if (activeDifficulty !== 'all' && !(st.difficultyIds || []).includes(activeDifficulty)) return false;
      if (activeSen !== 'all' && !(st.senCategoryIds || []).includes(activeSen)) return false;
      if (q) {
        const hay = `${st.title} ${st.action} ${st.exampleTip || ''} ${st.fadingCue || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function buildPlainTextSheet() {
    const picked = strategies.filter((s) => selectedIds.has(s.id));
    if (picked.length === 0) return '';
    const zpdCounts = { i_do: 0, we_do: 0, you_do_together: 0, you_do_alone: 0 };
    picked.forEach((p) => { if (zpdCounts[p.zpdStage] !== undefined) zpdCounts[p.zpdStage] += 1; });
    const lines = [
      '【本課堂分層調適備課單｜Primary SEN Support Hub】',
      `課題／單元：${lessonTopic.trim() || '（未填寫）'}`,
      `年級範圍：${activeGrade === 'all' ? 'P1–P6' : activeGrade}`,
      `已選策略數量：${picked.length} 項`,
      `ZPD 階段覆蓋：I Do:${zpdCounts.i_do} / We Do:${zpdCounts.we_do} / Together:${zpdCounts.you_do_together} / Alone:${zpdCounts.you_do_alone}`,
      ''
    ];
    for (const stage of stages) {
      const group = picked.filter((p) => p.stage === stage.id);
      if (group.length === 0) continue;
      lines.push(`■ ${stage.labelZh}`);
      group.forEach((p, idx) => {
        const sub = data.subjectById.get(p.subjectId);
        const varkTag = Array.isArray(p.varkChannels) && p.varkChannels.length > 0 ? ` [${p.varkChannels.join('+')}]` : '';
        const zm = getZpdMeta(p.zpdStage);
        const zpdTag = zm ? ` [${zm.shortZh}]` : '';
        lines.push(`${idx + 1}. [${sub ? sub.nameZh : p.subjectId}]${varkTag}${zpdTag} ${p.title}`);
        lines.push(`   - 做法：${p.action}`);
        if (p.exampleTip) lines.push(`   - 貼士：${p.exampleTip}`);
        if (p.fadingCue) lines.push(`   - 撤架訊號：${p.fadingCue}`);
      });
      lines.push('');
    }
    lines.push('（備註：此備課單不含任何學生個人識別資料 Zero PII）');
    return lines.join('\n');
  }

  function renderPrepSheet() {
    const picked = strategies.filter((s) => selectedIds.has(s.id));
    const zpdLinkHref = `#teacher/zpd${activeSen !== 'all' ? `?sen=${encodeURIComponent(activeSen)}` : ''}`;
    if (picked.length === 0) {
      return `
        <div class="card-subtle" id="lesson-prep-sheet">
          <div class="flex-wrap-gap" style="justify-content:space-between;">
            <strong style="color:var(--text-main);">${getIconSvg('clipboard')} 本課堂備課調適單（已選 0 項）</strong>
            <div class="flex-wrap-gap no-print">
              <span class="form-hint">勾選下方任意策略，即可匯出純文字貼入教案或製作 A4 PDF</span>
              <a href="${escapeAttr(zpdLinkHref)}" class="btn btn-outline btn-sm">${getIconSvg('mountain')}前往 ZPD 鷹架與撤架指南 →</a>
            </div>
          </div>
        </div>
      `;
    }

    const zpdCounts = { i_do: 0, we_do: 0, you_do_together: 0, you_do_alone: 0 };
    picked.forEach((p) => { if (zpdCounts[p.zpdStage] !== undefined) zpdCounts[p.zpdStage] += 1; });
    const missingFading = zpdCounts.you_do_alone === 0;

    const groupedHtml = stages.map((stage) => {
      const group = picked.filter((p) => p.stage === stage.id);
      if (group.length === 0) return '';
      return `
        <div class="prep-stage-group">
          <h4>${escapeHtml(stage.labelZh)}（${group.length}）</h4>
          <ul>
            ${group.map((p) => {
              const sub = data.subjectById.get(p.subjectId);
              const zm = getZpdMeta(p.zpdStage);
              return `
                <li>
                  <span class="badge badge-neutral" style="margin-right:0.35rem;">${escapeHtml(sub ? sub.nameZh : '')}</span>
                  ${zm ? `<span class="zpd-stage-pill zpd-stage-pill-sm zpd-stage-${escapeAttr(zm.id)}" style="margin-right:0.35rem;vertical-align:middle;">${getIconSvg(zm.icon)}<span>${escapeHtml(zm.shortZh)}</span></span>` : ''}
                  <strong>${escapeHtml(p.title)}</strong>：${escapeHtml(p.action)}
                  ${p.exampleTip ? `<div class="form-hint" style="margin-top:0.15rem;">${escapeHtml(p.exampleTip)}</div>` : ''}
                  ${p.fadingCue ? `<div class="form-hint" style="margin-top:0.1rem;color:var(--badge-cond-text);"><strong>撤架訊號：</strong>${escapeHtml(p.fadingCue)}</div>` : ''}
                </li>
              `;
            }).join('')}
          </ul>
        </div>
      `;
    }).join('');

    return `
      <div class="card prep-sheet-card" id="lesson-prep-sheet">
        <div class="flex-wrap-gap mb-1" style="justify-content:space-between;">
          <div>
            <h3 style="margin:0;">${getIconSvg('clipboard')} 本課堂備課調適單（已選 ${picked.length} 項）</h3>
            <p class="form-hint" style="margin:0.15rem 0 0;">僅於本機瀏覽器暫存，關閉分頁即清除，請勿填入學生全名。</p>
          </div>
          <div class="flex-wrap-gap no-print">
            <a href="${escapeAttr(zpdLinkHref)}" class="btn btn-outline btn-sm">${getIconSvg('mountain')}前往 ZPD 鷹架與撤架指南 →</a>
            <button type="button" id="prep-copy-btn" class="btn btn-secondary btn-sm">${getIconSvg('copy')}一鍵複製純文字</button>
            <button type="button" id="prep-print-btn" class="btn btn-primary btn-sm">${getIconSvg('file-pdf')}製作 A4 備課單 PDF</button>
            <button type="button" id="prep-clear-btn" class="btn btn-outline btn-sm">${getIconSvg('trash')}清空勾選</button>
          </div>
        </div>

        <div class="vark-cov-bar mb-1">
          <div class="vark-cov-pills" aria-label="ZPD 四階段覆蓋燈號">
            ${ZPD_STAGE_META.map((zm) => {
              const cnt = zpdCounts[zm.id] || 0;
              return `<span class="zpd-cov-pill zpd-stage-${escapeAttr(zm.id)} ${cnt > 0 ? 'is-covered' : ''}">${escapeHtml(zm.shortZh)} ${cnt > 0 ? `✓ (${cnt})` : '○'}</span>`;
            }).join('')}
          </div>
          <span class="vark-cov-status ${missingFading ? 'is-warning' : ''}">
            ${missingFading ? '提醒：尚未選取「Alone 撤架」階段策略，建議規劃退場條件避免提示依賴' : '已包含逐步撤架設計（Alone 階段）'}
          </span>
        </div>

        <div class="form-field mt-1 no-print" style="max-width:460px;">
          <label for="prep-topic-input">選填：課題／單元名稱（會顯示於 PDF 及複製文字）</label>
          <input id="prep-topic-input" class="input" type="text" maxlength="60" placeholder="例如：小四科學・磁鐵與物料 / 小二人文・社區變遷" value="${escapeAttr(lessonTopic)}">
        </div>

        <div class="print-only-block mb-1">
          <strong>課題／單元：</strong>${escapeHtml(lessonTopic.trim() || '（未填寫）')}　｜　<strong>年級：</strong>${escapeHtml(activeGrade === 'all' ? 'P1–P6' : activeGrade)}
        </div>

        <div id="prep-copy-feedback" class="copy-toast" role="status" aria-live="polite" hidden></div>

        ${groupedHtml}
        <p class="form-hint print-only-block mt-1">匯出自「小學全校參與融合教育支援平台」・此備課單嚴守零學生個人資料（Zero PII）原則。</p>
      </div>
    `;
  }

  function render() {
    const currentSubject = data.subjectById.get(activeSubject) || subjects[0];
    const filtered = getFiltered();

    container.innerHTML = `
      <div class="mb-2">
        <div class="subject-tab-row" role="tablist" aria-label="選擇科目">
          ${subjects.map((sub) => `
            <button type="button" class="subject-tab" role="tab" data-sub="${escapeAttr(sub.id)}" aria-selected="${activeSubject === sub.id}" style="--sub-color:${escapeAttr(sub.themeColor)};">
              ${getIconSvg(sub.icon)}
              <span>${escapeHtml(sub.nameZh)}</span>
            </button>
          `).join('')}
        </div>

        ${currentSubject ? `
          <div class="subject-focus-banner mt-2" style="--sub-color:${escapeAttr(currentSubject.themeColor)};">
            <div>
              <strong>${escapeHtml(currentSubject.nameZh)}（${escapeHtml(currentSubject.nameEn)}）課程調適焦點</strong>
              <p style="margin:0.2rem 0 0;">${escapeHtml(currentSubject.curriculumFocus)}</p>
            </div>
          </div>
        ` : ''}
      </div>

      <section class="filter-panel no-print" aria-label="學科分層篩選條件">
        <div class="filter-track">
          <div class="filter-track-header">
            <span class="filter-track-label">年級篩選</span>
            <div class="chip-row" role="group" aria-label="年級">
              <button type="button" class="chip chip-sm" data-sub-grade="all" aria-pressed="${activeGrade === 'all'}">全部年級</button>
              <button type="button" class="chip chip-sm" data-sub-grade="P1-P3" aria-pressed="${activeGrade === 'P1-P3'}">P1-P3 初小</button>
              <button type="button" class="chip chip-sm" data-sub-grade="P4-P6" aria-pressed="${activeGrade === 'P4-P6'}">P4-P6 高小</button>
            </div>
          </div>
          <div class="filter-track-header mt-1">
            <span class="filter-track-label">VARK 感官渠道</span>
            <div class="chip-row" role="group" aria-label="VARK 感官渠道">
              <button type="button" class="chip chip-sm" data-sub-vark="all" aria-pressed="${activeVark === 'all'}">全部渠道</button>
              ${VARK_META.map((vm) => `
                <button type="button" class="chip chip-sm" data-sub-vark="${escapeAttr(vm.id)}" aria-pressed="${activeVark === vm.id}">
                  ${getIconSvg(vm.icon)}<span>${escapeHtml(vm.shortZh)}</span>
                </button>
              `).join('')}
            </div>
          </div>
          <div class="filter-track-header mt-1">
            <span class="filter-track-label">ZPD 鷹架階段</span>
            <div class="chip-row" role="group" aria-label="ZPD 鷹架階段">
              <button type="button" class="chip chip-sm" data-sub-zpd="all" aria-pressed="${activeZpd === 'all'}">全部階段</button>
              ${ZPD_STAGE_META.map((zm) => `
                <button type="button" class="chip chip-sm" data-sub-zpd="${escapeAttr(zm.id)}" aria-pressed="${activeZpd === zm.id}">
                  ${getIconSvg(zm.icon)}<span>${escapeHtml(zm.shortZh)}</span>
                </button>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="filter-track">
          <div class="grid-3">
            <div class="form-field" style="margin-bottom:0;">
              <label for="sd-difficulty">學習難點篩選</label>
              <select id="sd-difficulty" class="select">
                <option value="all" ${activeDifficulty === 'all' ? 'selected' : ''}>全部學習難點</option>
                ${difficulties.map((d) => `<option value="${escapeAttr(d.id)}" ${activeDifficulty === d.id ? 'selected' : ''}>${escapeHtml(d.labelZh)}</option>`).join('')}
              </select>
            </div>
            <div class="form-field" style="margin-bottom:0;">
              <label for="sd-sen">SEN 類別篩選</label>
              <select id="sd-sen" class="select">
                <option value="all" ${activeSen === 'all' ? 'selected' : ''}>全部 SEN／2E 類別</option>
                ${categories.map((c) => `<option value="${escapeAttr(c.id)}" ${activeSen === c.id ? 'selected' : ''}>${escapeHtml(c.officialNameZh)}</option>`).join('')}
              </select>
            </div>
            <div class="form-field" style="margin-bottom:0;">
              <label for="sd-search">關鍵字搜尋</label>
              <div class="search-input-wrap">
                ${getIconSvg('search')}
                <input id="sd-search" type="search" class="input input-search" placeholder="如：POE、Phonics、時序軸、棒形圖…" value="${escapeAttr(keyword)}">
              </div>
            </div>
          </div>
        </div>
      </section>

      <div class="mb-3" id="prep-sheet-mount">
        ${renderPrepSheet()}
      </div>

      <div class="results-meta">
        <span>${escapeHtml(currentSubject ? currentSubject.nameZh : '')}共找到 <strong>${filtered.length}</strong> 項分層調適策略（可跨科目同時勾選加入上方備課單）</span>
        ${(activeGrade !== 'all' || activeVark !== 'all' || activeZpd !== 'all' || activeDifficulty !== 'all' || activeSen !== 'all' || keyword) ? `
          <button type="button" id="sd-reset-filters" class="btn btn-outline btn-sm">${getIconSvg('refresh')}重設篩選</button>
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
                const checked = selectedIds.has(st.id);
                const senLabels = (st.senCategoryIds || [])
                  .map((id) => data.categoryById.get(id)?.officialNameZh)
                  .filter(Boolean)
                  .slice(0, 3);
                const varkPills = (st.varkChannels || []).map((code) => {
                  const meta = VARK_META.find((m) => m.id === code);
                  if (!meta) return '';
                  return `<span class="vark-pill vark-pill-sm vark-pill-${code.toLowerCase()}" title="${escapeAttr(meta.shortZh)}">${getIconSvg(meta.icon)}<span>${escapeHtml(code)}</span></span>`;
                }).join('');
                const zm = getZpdMeta(st.zpdStage);
                const zpdPill = zm ? `<span class="zpd-stage-pill zpd-stage-pill-sm zpd-stage-${escapeAttr(zm.id)}">${getIconSvg(zm.icon)}<span>${escapeHtml(zm.shortZh)}</span></span>` : '';
                return `
                  <article class="diff-card ${checked ? 'is-selected' : ''}">
                    <label class="diff-card-check" for="st-${escapeAttr(st.id)}">
                      <input type="checkbox" id="st-${escapeAttr(st.id)}" data-pick-id="${escapeAttr(st.id)}" ${checked ? 'checked' : ''}>
                      <span class="diff-card-title">${escapeHtml(st.title)}</span>
                    </label>
                    <div class="cat-badges mb-1">
                      ${zpdPill}
                      ${varkPills}
                      ${(st.grades || []).map((g) => `<span class="badge badge-neutral">${escapeHtml(g)}</span>`).join('')}
                      ${senLabels.map((lbl) => `<span class="badge badge-tier">${escapeHtml(lbl)}</span>`).join('')}
                    </div>
                    <p style="margin:0 0 0.45rem;font-size:0.92rem;">${escapeHtml(st.action)}</p>
                    ${st.exampleTip ? `<div class="diff-tip"><strong>實戰貼士：</strong>${escapeHtml(st.exampleTip)}</div>` : ''}
                    ${st.fadingCue ? `<div class="zpd-fading-cue mt-1"><strong>撤架訊號：</strong>${escapeHtml(st.fadingCue)}</div>` : ''}
                  </article>
                `;
              }).join('') : `<div class="empty-state" style="padding:1.25rem;"><p style="margin:0;font-size:0.9rem;">此階段暫無符合篩選條件的策略。</p></div>`}
            </section>
          `;
        }).join('')}
      </div>
    `;

    bindEvents();
  }

  function bindPrepButtons() {
    const topicEl = container.querySelector('#prep-topic-input');
    if (topicEl) {
      topicEl.addEventListener('input', () => {
        lessonTopic = topicEl.value;
      });
    }
    const copyBtn = container.querySelector('#prep-copy-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const text = buildPlainTextSheet();
        const ok = await copyTextToClipboard(text);
        const fb = container.querySelector('#prep-copy-feedback');
        if (fb) {
          fb.hidden = false;
          fb.textContent = ok
            ? '已複製備課調適單純文字！可直接貼入教案、備課簿或 Google Docs。'
            : '瀏覽器未能自動複製，請改用「製作 A4 備課單 PDF」。';
          setTimeout(() => { fb.hidden = true; }, 4000);
        }
        announce(ok ? '已複製備課單文字' : '複製失敗');
      });
    }
    const printBtn = container.querySelector('#prep-print-btn');
    if (printBtn) {
      printBtn.addEventListener('click', () => exportScopedPdf('lesson-prep-a4', { triggerButton: printBtn }));
    }
    const clearBtn = container.querySelector('#prep-clear-btn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        selectedIds.clear();
        lessonTopic = '';
        render();
        announce('已清空全部勾選策略');
      });
    }
  }

  function bindEvents() {
    container.querySelectorAll('[data-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSubject = btn.dataset.sub;
        render();
      });
    });
    container.querySelectorAll('[data-sub-grade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeGrade = btn.dataset.subGrade;
        render();
      });
    });
    container.querySelectorAll('[data-sub-vark]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeVark = btn.dataset.subVark;
        render();
      });
    });
    container.querySelectorAll('[data-sub-zpd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeZpd = btn.dataset.subZpd;
        render();
      });
    });
    const diffSel = container.querySelector('#sd-difficulty');
    if (diffSel) diffSel.addEventListener('change', () => { activeDifficulty = diffSel.value; render(); });
    const senSel = container.querySelector('#sd-sen');
    if (senSel) senSel.addEventListener('change', () => { activeSen = senSel.value; render(); });
    const searchEl = container.querySelector('#sd-search');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        keyword = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = container.querySelector('#sd-search');
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch {}
        }
      });
    }
    const resetBtn = container.querySelector('#sd-reset-filters');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        activeGrade = 'all';
        activeVark = 'all';
        activeZpd = 'all';
        activeDifficulty = 'all';
        activeSen = 'all';
        keyword = '';
        render();
      });
    }
    container.querySelectorAll('[data-pick-id]').forEach((box) => {
      box.addEventListener('change', () => {
        const id = box.dataset.pickId;
        if (box.checked) selectedIds.add(id);
        else selectedIds.delete(id);
        const card = box.closest('.diff-card');
        if (card) card.classList.toggle('is-selected', box.checked);
        const mount = container.querySelector('#prep-sheet-mount');
        if (mount) {
          mount.innerHTML = renderPrepSheet();
          bindPrepButtons();
        }
      });
    });

    bindPrepButtons();
  }

  render();
}
