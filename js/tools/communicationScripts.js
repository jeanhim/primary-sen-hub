/**
 * communicationScripts.js — 雙向家校正向面談話術庫
 * Shared module for Teacher mode (8 scenarios) & Parent mode (6 scenarios).
 * Includes Cantonese TTS, Copy Script, and collapsible Zero-PII 3-Minute Prep Sheet (A4 Print / Copy Text).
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
import { speakText } from '../udlToolbar.js';

export function renderCommunicationScripts(container, ctx, mode = 'teacher') {
  const isTeacher = mode === 'teacher';
  const db = ctx.data.communicationScripts || {};
  const scripts = isTeacher ? (db.teacherScripts || []) : (db.parentScripts || []);
  const scriptMap = isTeacher ? ctx.data.teacherScriptById : ctx.data.parentScriptById;

  let keyword = '';
  let activeId = scripts[0]?.id || '';
  let showPrep = false;
  let prep = createEmptyPrep();

  function createEmptyPrep() {
    return {
      studentCode: '',
      channel: isTeacher ? '家長日面談' : '約見班主任面談',
      strengthFirst: '',
      keyTopics: '',
      openingLine: '',
      nextStep: '',
      followUpDate: ''
    };
  }

  function getFiltered() {
    const q = keyword.trim().toLowerCase();
    if (!q) return scripts;
    return scripts.filter((sc) => {
      const col1 = isTeacher ? (sc.communicationSteps || []) : (sc.openingIcebreakers || []);
      const col4 = isTeacher ? (sc.complianceOrPracticalTips || []) : (sc.prepItems || []);
      const hay = [
        sc.shortTitle,
        sc.categoryTag,
        ...col1,
        ...(sc.recommendedCantonese || []),
        ...(sc.avoidSaying || []),
        ...col4
      ].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }

  function buildScriptPlainText(sc) {
    if (!sc) return '';
    const col1Title = isTeacher ? '① 三明治溝通步驟' : '① 溫和破冰開場句';
    const col1Items = isTeacher ? (sc.communicationSteps || []) : (sc.openingIcebreakers || []);
    const col2Title = isTeacher ? '② 建議粵語實戰話術' : '② 具體表達訴求（粵語實戰話術）';
    const col3Title = isTeacher ? '③ 切忌踩雷句' : '③ 避免造成對立的說法';
    const col4Title = isTeacher ? '④ 合規／實務小貼士' : '④ 面談前可準備的小物／小貼士';
    const col4Items = isTeacher ? (sc.complianceOrPracticalTips || []) : (sc.prepItems || []);

    return [
      `【${isTeacher ? '教師家校面談話術' : '家長與學校正向溝通話術'}｜${sc.shortTitle}】`,
      '',
      col1Title,
      ...col1Items.map((t) => `- ${t}`),
      '',
      col2Title,
      ...(sc.recommendedCantonese || []).map((t) => `- ${t}`),
      '',
      col3Title,
      ...(sc.avoidSaying || []).map((t) => `- ${t}`),
      '',
      col4Title,
      ...col4Items.map((t) => `- ${t}`)
    ].join('\n');
  }

  function buildPrepPlainText() {
    const title = isTeacher ? '教師面談／陽光電話 3 分鐘準備單' : '家長面談 3 分鐘備忘卡';
    return [
      `【${title}｜Primary SEN Support Hub】`,
      `學生代號／暱稱：${prep.studentCode.trim() || '（未填）'}`,
      `溝通形式：${prep.channel}`,
      `預計跟進時間：${prep.followUpDate.trim() || '（未填）'}`,
      '',
      `1. ${isTeacher ? '先肯定的 1 項具體優點（三明治第一層）' : '想先感謝老師／肯定孩子的一件事'}：`,
      `   ${prep.strengthFirst.trim() || '（未填）'}`,
      '',
      `2. 建議開場句：`,
      `   ${prep.openingLine.trim() || '（未填）'}`,
      '',
      `3. 核心想溝通的 1–2 項重點／訴求：`,
      `   ${prep.keyTopics.trim() || '（未填）'}`,
      '',
      `4. 期望共同跟進的一小步：`,
      `   ${prep.nextStep.trim() || '（未填）'}`,
      '',
      '（Zero PII 提醒：本準備單不含任何學生全名或敏感個人資料）'
    ].join('\n');
  }

  function renderPrepSheetInner() {
    const title = isTeacher ? '教師面談／陽光電話 3 分鐘準備單' : '家長面談 3 分鐘備忘卡';
    const textOrHint = (val, hint) => val.trim() ? escapeHtml(val.trim()) : `<span style="color:#64748B;">${escapeHtml(hint)}</span>`;
    return `
      <div class="profile-sheet-header" style="--sheet-accent:${isTeacher ? '#15803D' : '#C2410C'};--sheet-tint:${isTeacher ? '#F0FDF4' : '#FFF7ED'};">
        <div>
          <h3 style="margin:0;color:${isTeacher ? '#15803D' : '#9A3412'};">${escapeHtml(title)}</h3>
          <p style="margin:0.2rem 0 0;font-size:0.88rem;color:#475569;">
            學生代號：<strong>${escapeHtml(prep.studentCode.trim() || '（只填暱稱／代號）')}</strong>　｜　
            溝通形式：<strong>${escapeHtml(prep.channel)}</strong>　｜　
            跟進時間：<strong>${escapeHtml(prep.followUpDate.trim() || '（待定）')}</strong>
          </p>
        </div>
      </div>

      <div class="profile-sheet-grid" style="--sheet-accent:${isTeacher ? '#15803D' : '#C2410C'};">
        <div class="profile-box">
          <h4>1. ${isTeacher ? '先肯定的 1 項具體優點' : '先感謝老師／肯定孩子的優點'}</h4>
          <p>${textOrHint(prep.strengthFirst, '例如：主動舉手派簿、口頭講解很有創意…')}</p>
        </div>
        <div class="profile-box">
          <h4>2. 建議開場句</h4>
          <p>${textOrHint(prep.openingLine, '可按上方「帶入此場景建議開場句」自動填入')}</p>
        </div>
        <div class="profile-box full">
          <h4>3. 核心想溝通的 1–2 項重點／訴求</h4>
          <p>${textOrHint(prep.keyTopics, '聚焦具體可見的 1–2 件事，避免一次過列舉太多問題')}</p>
        </div>
        <div class="profile-box full">
          <h4>4. 期望共同跟進的一小步與下次聯絡</h4>
          <p>${textOrHint(prep.nextStep, '例如：未來兩星期試行分段溫習，下月再用陽光電話對焦進度')}</p>
        </div>
      </div>

      <div class="profile-sheet-footer">
        <span>小學全校參與融合教育支援平台 · ${escapeHtml(title)}</span>
        <span>私隱防線：請勿填入學生全名、學號或醫療診斷</span>
      </div>
    `;
  }

  function updatePrepPreview() {
    const el = container.querySelector('#comm-prep-sheet');
    if (el) el.innerHTML = renderPrepSheetInner();
  }

  function render() {
    const filtered = getFiltered();
    const active = scriptMap.get(activeId) || filtered[0] || scripts[0];
    if (active && active.id !== activeId) activeId = active.id;

    const heading = isTeacher ? '教師版・家校正向面談話術庫（8 大場景）' : '家長版・與學校正向溝通話術庫（6 大場景）';
    const subheading = isTeacher
      ? '從陽光電話正面報喜到呈分試紅線解說，附粵語實戰話術、避雷句及可製作 PDF 的面談準備單。'
      : '溫和、有理有節地表達孩子需要與訴求，將對話由對立轉為家校協作夥伴。';

    const col1Title = isTeacher ? '① 三明治溝通步驟' : '① 溫和破冰開場句';
    const col1Items = active ? (isTeacher ? active.communicationSteps : active.openingIcebreakers) || [] : [];
    const col2Title = isTeacher ? '② 建議粵語實戰話術' : '② 具體表達訴求（粵語話術）';
    const col3Title = isTeacher ? '③ 切忌踩雷句' : '③ 避免造成對立的說法';
    const col4Title = isTeacher ? '合規與實務小貼士' : '面談前可準備的小物／小貼士';
    const col4Items = active ? (isTeacher ? active.complianceOrPracticalTips : active.prepItems) || [] : [];

    const channelOptions = isTeacher
      ? ['陽光電話', '家長日面談', '個別約見／SENCO', 'IEP 檢討會議', '手冊／電郵回覆']
      : ['約見班主任面談', '家長日面談', '致電班主任', '約見 SENCO／支援組', '手冊溫和留言'];

    container.innerHTML = `
      <section class="mb-3" aria-label="${escapeAttr(heading)}">
        <div class="flex-wrap-gap mb-2" style="justify-content:space-between;">
          <div>
            <h2 style="margin:0;">${escapeHtml(heading)}</h2>
            <p class="form-hint" style="margin:0.2rem 0 0;">${escapeHtml(subheading)}</p>
            ${isTeacher ? `<div class="mt-1 no-print"><a href="#teacher/mindset" class="btn btn-outline btn-sm">${getIconSvg('sprout')}16 組成長型讚賞轉換卡 →</a></div>` : ''}
          </div>
          <div class="search-input-wrap" style="flex:0 1 280px;">
            ${getIconSvg('search')}
            <input type="search" id="comm-search" class="input input-search" placeholder="搜尋場景（如：轉介、呈分試、私隱…）" value="${escapeAttr(keyword)}" aria-label="搜尋話術場景">
          </div>
        </div>

        <div class="crisis-btn-grid no-print" role="group" aria-label="選擇溝通場景">
          ${filtered.length > 0 ? filtered.map((sc) => `
            <button type="button" class="crisis-btn" data-script-id="${escapeAttr(sc.id)}" aria-pressed="${active && sc.id === active.id}" style="--sc-color:${escapeAttr(sc.themeColor)};">
              <span class="crisis-btn-tag">${escapeHtml(sc.categoryTag)}</span>
              <span class="crisis-btn-title">${escapeHtml(sc.shortTitle)}</span>
            </button>
          `).join('') : `<p class="form-hint">沒有符合關鍵字的場景，請清除搜尋再試。</p>`}
        </div>

        ${active ? `
          <article class="crisis-flash-card mt-2" id="comm-active-card" style="--sc-color:${escapeAttr(active.themeColor)};">
            <div class="crisis-flash-head">
              <div>
                <span class="badge badge-neutral mb-1">${escapeHtml(active.categoryTag)}</span>
                <h3 style="margin:0;font-size:1.28rem;">${escapeHtml(active.shortTitle)}</h3>
              </div>
              <div class="flex-wrap-gap no-print">
                <button type="button" id="comm-tts-btn" class="btn btn-outline btn-sm">${getIconSvg('volume')}朗讀話術</button>
                <button type="button" id="comm-copy-btn" class="btn btn-primary btn-sm">${getIconSvg('copy')}一鍵複製話術</button>
              </div>
            </div>

            <div id="comm-copy-toast" class="copy-toast" role="status" aria-live="polite" hidden></div>

            <div class="crisis-3col">
              <div class="crisis-col col-do">
                <h4>${getIconSvg('layers')} ${escapeHtml(col1Title)}</h4>
                <ul>${col1Items.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
              </div>
              <div class="crisis-col col-say">
                <h4>${getIconSvg('message-circle')} ${escapeHtml(col2Title)}</h4>
                <ul>${(active.recommendedCantonese || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
              </div>
              <div class="crisis-col col-avoid">
                <h4>${getIconSvg('x-circle')} ${escapeHtml(col3Title)}</h4>
                <ul>${(active.avoidSaying || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
              </div>
            </div>

            <div class="crisis-aftercare">
              <strong>${escapeHtml(col4Title)}：</strong>
              <ul style="margin:0.35rem 0 0;padding-left:1.2rem;">
                ${col4Items.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
              </ul>
              ${(active.relatedLinks || []).length > 0 ? `
                <div class="flex-wrap-gap mt-1 no-print">
                  ${active.relatedLinks.map((lk) => `
                    <a href="${escapeAttr(lk.href)}" class="btn btn-outline btn-sm">${escapeHtml(lk.label)} ${getIconSvg('arrow-right')}</a>
                  `).join('')}
                </div>
              ` : ''}
            </div>
          </article>
        ` : ''}
      </section>

      <!-- Collapsible Zero-PII 3-Minute Prep Sheet -->
      <section class="card" aria-label="3 分鐘面談準備單">
        <div class="flex-wrap-gap" style="justify-content:space-between;">
          <div>
            <h3 style="margin:0;">${getIconSvg('edit')} ${isTeacher ? '教師面談／陽光電話 3 分鐘準備單' : '家長面談 3 分鐘備忘卡'}（無 PII・可製作 PDF）</h3>
            <p class="form-hint" style="margin:0.2rem 0 0;">僅於本機瀏覽器即時編輯，方便電話前或家長日照讀，關閉分頁即自動清除。</p>
          </div>
          <button type="button" id="comm-prep-toggle" class="btn btn-outline btn-sm no-print" aria-expanded="${showPrep}">
            ${showPrep ? '收合準備單' : '展開填寫 3 分鐘準備單'}
            ${getIconSvg('chevron')}
          </button>
        </div>

        ${showPrep ? `
          <div class="mt-2">
            ${renderZeroPiiBanner('comm-clear-all')}
            ${renderPreviewJumpBar('comm-prep-sheet', '查看準備單 A4 預覽 ↓')}

            <div class="builder-layout">
              <div class="tool-form-panel no-print">
                <div class="grid-3 mb-2">
                  <div class="form-field" style="margin-bottom:0;">
                    <label for="cp-code">學生暱稱／代號（勿填全名）</label>
                    <input id="cp-code" class="input" type="text" maxlength="16" placeholder="例如：小星、B生" value="${escapeAttr(prep.studentCode)}">
                  </div>
                  <div class="form-field" style="margin-bottom:0;">
                    <label for="cp-channel">溝通形式</label>
                    <select id="cp-channel" class="select">
                      ${channelOptions.map((c) => `<option value="${escapeAttr(c)}" ${prep.channel === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
                    </select>
                  </div>
                  <div class="form-field" style="margin-bottom:0;">
                    <label for="cp-date">預計下次跟進時間</label>
                    <input id="cp-date" class="input" type="text" maxlength="24" placeholder="例如：下月頭、2 星期後" value="${escapeAttr(prep.followUpDate)}">
                  </div>
                </div>

                <div class="form-field">
                  <label for="cp-strength">${isTeacher ? '先肯定的 1 項具體優點（三明治第一層）' : '想先感謝老師／肯定孩子的一件事'}</label>
                  <textarea id="cp-strength" class="textarea" style="min-height:66px;" placeholder="例如：今天主動幫忙整理桌面、對動物好有認識…">${escapeHtml(prep.strengthFirst)}</textarea>
                </div>

                <div class="form-field">
                  <div class="flex-wrap-gap" style="justify-content:space-between;margin-bottom:0.25rem;">
                    <label for="cp-opening" style="margin:0;">建議開場句</label>
                    ${active ? `<button type="button" id="comm-fill-opening" class="btn btn-outline btn-sm">帶入此場景建議開場句</button>` : ''}
                  </div>
                  <textarea id="cp-opening" class="textarea" style="min-height:70px;" placeholder="可直接按右上按鈕帶入上方場景開場句…">${escapeHtml(prep.openingLine)}</textarea>
                </div>

                <div class="form-field">
                  <label for="cp-topics">核心想溝通的 1–2 項重點／訴求</label>
                  <textarea id="cp-topics" class="textarea" style="min-height:74px;" placeholder="只聚焦最關鍵的 1–2 件事，用客觀事實描述…">${escapeHtml(prep.keyTopics)}</textarea>
                </div>

                <div class="form-field">
                  <label for="cp-next">期望共同跟進的一小步</label>
                  <textarea id="cp-next" class="textarea" style="min-height:66px;" placeholder="例如：試行分段溫習 2 星期、約定使用冷靜卡暗號…">${escapeHtml(prep.nextStep)}</textarea>
                </div>
              </div>

              <div class="preview-sticky">
                <div class="flex-wrap-gap mb-1 no-print" style="justify-content:space-between;">
                  <strong style="color:var(--text-main);">即時 A4 預覽</strong>
                  ${renderBackToFormButton('.tool-form-panel')}
                  <div class="flex-wrap-gap">
                    <button type="button" id="comm-prep-copy" class="btn btn-secondary btn-sm">${getIconSvg('copy')}複製純文字</button>
                    <button type="button" id="comm-prep-print" class="btn btn-primary btn-sm">${getIconSvg('file-pdf')}製作 A4 PDF</button>
                  </div>
                </div>
                <div id="comm-prep-copy-toast" class="copy-toast" role="status" aria-live="polite" hidden></div>
                <div id="comm-prep-sheet" class="profile-sheet" style="--sheet-accent:${isTeacher ? '#15803D' : '#C2410C'};--sheet-tint:${isTeacher ? '#F0FDF4' : '#FFF7ED'};"></div>
              </div>
            </div>
          </div>
        ` : ''}
      </section>
    `;

    // Bind search
    const searchEl = container.querySelector('#comm-search');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        keyword = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = container.querySelector('#comm-search');
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch {}
        }
      });
    }

    container.querySelectorAll('[data-script-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeId = btn.dataset.scriptId;
        render();
      });
    });

    const ttsBtn = container.querySelector('#comm-tts-btn');
    if (ttsBtn && active) {
      ttsBtn.addEventListener('click', () => {
        const firstCol = isTeacher ? (active.communicationSteps || []) : (active.openingIcebreakers || []);
        const text = [
          active.shortTitle,
          `${col1Title}：${firstCol.join('。')}`,
          `${col2Title}：${(active.recommendedCantonese || []).join('。')}`,
          `${col3Title}：${(active.avoidSaying || []).join('。')}`
        ].join('。');
        speakText(text, active.shortTitle);
      });
    }

    const copyBtn = container.querySelector('#comm-copy-btn');
    if (copyBtn && active) {
      copyBtn.addEventListener('click', async () => {
        const ok = await copyTextToClipboard(buildScriptPlainText(active));
        const toast = container.querySelector('#comm-copy-toast');
        if (toast) {
          toast.hidden = false;
          toast.textContent = ok
            ? `已複製「${active.shortTitle}」完整話術！`
            : '瀏覽器未能自動複製，請手動選取文字複製。';
          setTimeout(() => { toast.hidden = true; }, 4000);
        }
        announce(ok ? '已複製話術文字' : '複製失敗');
      });
    }

    const prepToggle = container.querySelector('#comm-prep-toggle');
    if (prepToggle) {
      prepToggle.addEventListener('click', () => {
        showPrep = !showPrep;
        render();
      });
    }

    if (showPrep) {
      updatePrepPreview();
      bindPreviewJumpBars(container);
      const bind = (id, key) => {
        const el = container.querySelector(`#${id}`);
        if (!el) return;
        el.addEventListener('input', () => { prep[key] = el.value; updatePrepPreview(); });
        el.addEventListener('change', () => { prep[key] = el.value; updatePrepPreview(); });
      };
      bind('cp-code', 'studentCode');
      bind('cp-channel', 'channel');
      bind('cp-date', 'followUpDate');
      bind('cp-strength', 'strengthFirst');
      bind('cp-opening', 'openingLine');
      bind('cp-topics', 'keyTopics');
      bind('cp-next', 'nextStep');

      const fillBtn = container.querySelector('#comm-fill-opening');
      if (fillBtn && active) {
        fillBtn.addEventListener('click', () => {
          const sample = isTeacher
            ? (active.recommendedCantonese || [])[0] || ''
            : (active.openingIcebreakers || [])[0] || '';
          prep.openingLine = sample;
          const ta = container.querySelector('#cp-opening');
          if (ta) ta.value = sample;
          updatePrepPreview();
          announce('已帶入建議開場句');
        });
      }

      const prepCopy = container.querySelector('#comm-prep-copy');
      if (prepCopy) {
        prepCopy.addEventListener('click', async () => {
          const ok = await copyTextToClipboard(buildPrepPlainText());
          const toast = container.querySelector('#comm-prep-copy-toast');
          if (toast) {
            toast.hidden = false;
            toast.textContent = ok ? '已複製 3 分鐘準備單純文字！' : '瀏覽器未能自動複製，請改用製作 A4 PDF。';
            setTimeout(() => { toast.hidden = true; }, 4000);
          }
          announce(ok ? '已複製準備單文字' : '複製失敗');
        });
      }

      const prepPrint = container.querySelector('#comm-prep-print');
      if (prepPrint) {
        prepPrint.addEventListener('click', () => exportScopedPdf('comm-prep-a4', { triggerButton: prepPrint }));
      }

      const clearBtn = container.querySelector('#comm-clear-all');
      if (clearBtn) {
        clearBtn.addEventListener('click', () => {
          prep = createEmptyPrep();
          render();
          announce('已清空面談準備單所有輸入');
        });
      }
    }
  }

  render();
}
