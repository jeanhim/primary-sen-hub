/**
 * onePageProfile.js — 「一頁檔案（One Page Profile）」線上生成器
 * ZERO PII: Pure in-memory state — NEVER writes to localStorage or uploads anywhere.
 */

import { escapeHtml, escapeAttr, getIconSvg, renderZeroPiiBanner, announce, renderPreviewJumpBar, renderBackToFormButton, bindPreviewJumpBars } from '../utils.js';
import { exportScopedPdf } from '../pdfExporter.js';

const AVATARS = [
  {
    id: 'star',
    label: '閃耀小星',
    svg: '<svg viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="28" fill="#FEF3C7"/><path d="M32 13l5.6 11.4 12.6 1.8-9.1 8.9 2.2 12.5L32 41.7l-11.3 5.9 2.2-12.5-9.1-8.9 12.6-1.8L32 13z" fill="#F59E0B"/><circle cx="26" cy="31" r="2.2" fill="#78350F"/><circle cx="38" cy="31" r="2.2" fill="#78350F"/><path d="M27.5 36.5c2.2 2.4 6.8 2.4 9 0" stroke="#78350F" stroke-width="2.4" stroke-linecap="round"/></svg>'
  },
  {
    id: 'sprout',
    label: '成長小苗',
    svg: '<svg viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="28" fill="#DCFCE7"/><path d="M32 48V28" stroke="#15803D" stroke-width="4" stroke-linecap="round"/><path d="M32 30c-9 0-15-6-15-14 9 0 15 6 15 14z" fill="#22C55E"/><path d="M32 28c9 0 15-6 15-14-9 0-15 6-15 14z" fill="#16A34A"/><ellipse cx="32" cy="49" rx="12" ry="4" fill="#86EFAC"/></svg>'
  },
  {
    id: 'rocket',
    label: '探索火箭',
    svg: '<svg viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="28" fill="#DBEAFE"/><path d="M32 12c8 8 10 18 10 28H22c0-10 2-20 10-28z" fill="#2563EB"/><circle cx="32" cy="29" r="5" fill="#EFF6FF"/><path d="M22 33l-7 9h7v-9zm20 0l7 9h-7v-9z" fill="#F59E0B"/><path d="M27 42h10l-5 10-5-10z" fill="#EF4444"/></svg>'
  },
  {
    id: 'cat',
    label: '微笑小貓',
    svg: '<svg viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="28" fill="#FFEDD5"/><path d="M18 28l-2-12 10 6h12l10-6-2 12c2 10-4 20-14 20s-16-10-14-20z" fill="#FB923C"/><circle cx="25" cy="33" r="2.5" fill="#431407"/><circle cx="39" cy="33" r="2.5" fill="#431407"/><path d="M29 38l3 2.5 3-2.5" stroke="#431407" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 35h7m22 0h7" stroke="#9A3412" stroke-width="1.8" stroke-linecap="round"/></svg>'
  },
  {
    id: 'book',
    label: '好奇書蟲',
    svg: '<svg viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="28" fill="#EDE9FE"/><rect x="14" y="20" width="18" height="26" rx="3" fill="#7C3AED"/><rect x="32" y="20" width="18" height="26" rx="3" fill="#8B5CF6"/><path d="M19 27h8m-8 6h8m10-6h8m-8 6h8" stroke="#F5F3FF" stroke-width="2.5" stroke-linecap="round"/><circle cx="32" cy="18" r="5" fill="#FBBF24"/></svg>'
  },
  {
    id: 'whale',
    label: '平靜小鯨',
    svg: '<svg viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="28" fill="#CFFAFE"/><path d="M14 36c0-9 8-15 20-15 9 0 16 5 17 13 0 8-7 13-18 13-11 0-19-4-19-11z" fill="#0284C7"/><path d="M46 31l7-7v14l-7-7z" fill="#0369A1"/><circle cx="24" cy="33" r="2.2" fill="#FFFFFF"/><path d="M20 40c4 2 10 2 14 0" stroke="#E0F2FE" stroke-width="2.2" stroke-linecap="round"/></svg>'
  }
];

const THEME_OPTIONS = [
  { id: 'sky', label: '晴朗天藍', accent: '#0277BD', tint: '#F0F9FF' },
  { id: 'teal', label: '溫潤青綠', accent: '#0F766E', tint: '#F0FDFA' },
  { id: 'amber', label: '陽光暖橙', accent: '#B45309', tint: '#FFFBEB' },
  { id: 'indigo', label: '柔和星辰紫', accent: '#4338CA', tint: '#EEF2FF' }
];

const SUGGESTIONS = {
  strengths: ['富有創意', '樂於助人', '觀察力強', '擅長圖像思考', '喜愛口頭分享'],
  supports: ['把指令拆成小步驟', '先作口頭預告', '給予 5 秒等待時間', '使用視覺提示卡', '讓我用電腦或畫圖表達']
};

const VARK_FALLBACK = [
  { id: 'V', shortZh: '視覺 V', icon: 'eye', profileQuickSupports: ['先給我看流程圖或示範例子', '用不同顏色標示重點步驟', '給我視覺提示卡或時間表'] },
  { id: 'A', shortZh: '聽覺 A', icon: 'ear', profileQuickSupports: ['先口頭講解重點再讓我讀文字', '容許我先講出來整理思路', '配對同學互問互答或用錄音溫習'] },
  { id: 'R', shortZh: '讀寫 R', icon: 'book-open', profileQuickSupports: ['把指示寫成簡單編號清單', '先提供關鍵字詞表或句型框', '容許我寫重點筆記幫助思考'] },
  { id: 'K', shortZh: '動覺 K', icon: 'zap', profileQuickSupports: ['用實物教具或親手操作學新概念', '每隔一段時間容許小動作或短暫轉動', '透過遊戲、示範或生活例子理解'] }
];

function createEmptyState() {
  return {
    nickname: '',
    gradeBand: 'P1-P3 初小',
    avatarId: 'star',
    themeId: 'sky',
    varkPrefs: [],
    strengths: '',
    interests: '',
    challenges: '',
    helpfulSupports: '',
    messageToAdults: ''
  };
}

export function renderOnePageProfile(container, ctx = {}) {
  // In-memory only — NEVER persisted to localStorage / sessionStorage
  let form = createEmptyState();
  const varkChannels = (ctx?.data?.varkData?.channels || []).length > 0
    ? ctx.data.varkData.channels
    : VARK_FALLBACK;

  function getVarkChannel(code) {
    return varkChannels.find((c) => c.id === code) || VARK_FALLBACK.find((c) => c.id === code);
  }

  function getTheme() {
    return THEME_OPTIONS.find((t) => t.id === form.themeId) || THEME_OPTIONS[0];
  }

  function getAvatarSvg() {
    const found = AVATARS.find((a) => a.id === form.avatarId) || AVATARS[0];
    return found.svg;
  }

  function updateVarkSupportChips() {
    const wrap = container.querySelector('#pf-vark-support-chips');
    if (!wrap) return;
    if (form.varkPrefs.length === 0) {
      wrap.hidden = true;
      wrap.innerHTML = '';
      return;
    }
    const items = [];
    const seen = new Set();
    for (const code of form.varkPrefs) {
      const ch = getVarkChannel(code);
      if (!ch) continue;
      for (const tip of (ch.profileQuickSupports || [])) {
        if (!seen.has(tip)) {
          seen.add(tip);
          items.push({ code, tip });
        }
      }
    }
    wrap.hidden = false;
    wrap.innerHTML = `
      <span class="form-hint" style="display:block;width:100%;margin-bottom:0.15rem;">根據已選 VARK 偏好推薦的快捷支援語（點一下加入上方）：</span>
      ${items.map((it) => `<button type="button" class="chip chip-sm vark-chip-${it.code.toLowerCase()}" data-append="helpfulSupports" data-val="${escapeAttr(it.tip)}">+ [${escapeHtml(it.code)}] ${escapeHtml(it.tip)}</button>`).join('')}
    `;
    wrap.querySelectorAll('[data-append]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.append;
        const val = btn.dataset.val;
        const current = form[key].trim();
        form[key] = current ? (current.includes(val) ? current : `${current}、${val}`) : val;
        const textarea = container.querySelector('#pf-supports');
        if (textarea) textarea.value = form[key];
        updatePreview();
      });
    });
  }

  function updatePreview() {
    const sheet = container.querySelector('#profile-preview-sheet');
    if (!sheet) return;
    const theme = getTheme();
    sheet.style.setProperty('--sheet-accent', theme.accent);
    sheet.style.setProperty('--sheet-tint', theme.tint);

    const displayName = form.nickname.trim() || '（請填寫暱稱／代號）';
    const textOrFallback = (val, placeholder) => val.trim() ? escapeHtml(val.trim()) : placeholder;

    const varkStripHtml = form.varkPrefs.length > 0 ? `
      <div class="profile-vark-strip" aria-label="學習感官偏好徽章">
        <span class="profile-vark-label">學習感官偏好：</span>
        ${form.varkPrefs.map((code) => {
          const ch = getVarkChannel(code);
          return `<span class="vark-pill vark-pill-sm vark-pill-${code.toLowerCase()}">${getIconSvg(ch?.icon || 'sparkles')}<span>${escapeHtml(ch?.shortZh || code)}</span></span>`;
        }).join('')}
        ${form.varkPrefs.length >= 2 ? `<span class="badge badge-neutral">多模態偏好</span>` : ''}
      </div>
    ` : '';

    sheet.innerHTML = `
      <div class="profile-sheet-header">
        <div class="profile-avatar-frame">${getAvatarSvg()}</div>
        <div>
          <h3 class="profile-sheet-title">${escapeHtml(displayName)}</h3>
          <p class="profile-sheet-subtitle">我的一頁檔案（One Page Profile） · ${escapeHtml(form.gradeBand)}</p>
        </div>
      </div>

      ${varkStripHtml}

      <div class="profile-sheet-grid">
        <div class="profile-box">
          <h4>${getIconSvg('sparkles')} 我的強項與優點</h4>
          <p>${textOrFallback(form.strengths, '例如：喜歡畫畫、主動幫老師派簿、對動物好有認識…')}</p>
        </div>
        <div class="profile-box">
          <h4>${getIconSvg('heart')} 我喜歡的事與興趣</h4>
          <p>${textOrFallback(form.interests, '例如：砌積木、聽故事、踢波、科學小實驗…')}</p>
        </div>
        <div class="profile-box">
          <h4>${getIconSvg('compass')} 我有時會覺得不容易的事</h4>
          <p>${textOrFallback(form.challenges, '例如：課室太吵會分心、抄黑板較慢、臨時轉堂會緊張…')}</p>
        </div>
        <div class="profile-box">
          <h4>${getIconSvg('heart-handshake')} 最有效幫助我的方法</h4>
          <p>${textOrFallback(form.helpfulSupports, '例如：一步一步講指令、俾我多幾秒諗、貼一張流程提示卡…')}</p>
        </div>
        <div class="profile-box full">
          <h4>${getIconSvg('message-circle')} 我想對老師／家人說的話</h4>
          <p>${textOrFallback(form.messageToAdults, '例如：如果我停筆，可以輕輕拍我張枱提醒我，唔好大聲叫我個名…')}</p>
        </div>
      </div>

      <div class="profile-sheet-footer">
        <span>小學全校參與融合教育支援平台 · 以人為本支援卡</span>
        <span>私隱提醒：僅使用暱稱，勿載入全名或敏感個人資料</span>
      </div>
    `;
  }

  function renderForm() {
    container.innerHTML = `
      ${renderZeroPiiBanner('profile-clear-all')}
      ${renderPreviewJumpBar('profile-preview-sheet')}

      <div class="builder-layout">
        <section class="card tool-form-panel no-print" aria-label="一頁檔案填寫表單">
          <div class="flex-wrap-gap mb-2" style="justify-content:space-between;">
            <h3 style="margin:0;">填寫一頁檔案（只用暱稱）</h3>
            <button type="button" id="profile-print-btn" class="btn btn-primary btn-sm">
              ${getIconSvg('file-pdf')}製作 A4 PDF
            </button>
          </div>

          <div class="grid-2">
            <div class="form-field">
              <label for="pf-nickname">學生暱稱或代號（勿填全名）</label>
              <input id="pf-nickname" class="input" type="text" maxlength="20" placeholder="例如：小星、樂樂、Alex" value="${escapeAttr(form.nickname)}">
            </div>
            <div class="form-field">
              <label for="pf-grade">年級階段</label>
              <select id="pf-grade" class="select">
                <option value="P1-P3 初小" ${form.gradeBand === 'P1-P3 初小' ? 'selected' : ''}>P1-P3 初小</option>
                <option value="P4-P6 高小" ${form.gradeBand === 'P4-P6 高小' ? 'selected' : ''}>P4-P6 高小</option>
                <option value="幼小銜接（準小一）" ${form.gradeBand === '幼小銜接（準小一）' ? 'selected' : ''}>幼小銜接（準小一）</option>
                <option value="小六升中轉銜" ${form.gradeBand === '小六升中轉銜' ? 'selected' : ''}>小六升中轉銜</option>
              </select>
            </div>
          </div>

          <div class="form-field">
            <label>選擇內置圖示頭像</label>
            <div class="avatar-picker" role="group" aria-label="頭像選擇">
              ${AVATARS.map((av) => `
                <button type="button" class="avatar-option" data-avatar="${escapeAttr(av.id)}" aria-pressed="${form.avatarId === av.id}">
                  ${av.svg}
                  <span>${escapeHtml(av.label)}</span>
                </button>
              `).join('')}
            </div>
          </div>

          <div class="form-field">
            <label>卡片柔和主題色</label>
            <div class="color-swatch-row" role="group" aria-label="主題色選擇">
              ${THEME_OPTIONS.map((t) => `
                <button type="button" class="color-swatch" data-swatch="${escapeAttr(t.id)}" style="background:${t.accent};" aria-label="${escapeAttr(t.label)}" aria-pressed="${form.themeId === t.id}">
                  ${form.themeId === t.id ? getIconSvg('check') : ''}
                </button>
              `).join('')}
            </div>
          </div>

          <div class="form-field">
            <label>學習感官偏好（VARK・選填，可複選多模態）</label>
            <div class="chip-row" role="group" aria-label="VARK 學習偏好選擇">
              ${varkChannels.map((ch) => {
                const active = form.varkPrefs.includes(ch.id);
                return `
                  <button type="button" class="chip chip-sm vark-chip-${ch.id.toLowerCase()}" data-vark-pref="${escapeAttr(ch.id)}" aria-pressed="${active}">
                    ${getIconSvg(ch.icon || 'sparkles')}<span>${escapeHtml(ch.shortZh || ch.id)}</span>
                  </button>
                `;
              }).join('')}
            </div>
            <span class="form-hint" style="display:block;margin-top:0.25rem;">僅作課堂輔助偏好參考，避免標籤化；可複選多模態或留空。</span>
          </div>

          <div class="form-field">
            <label for="pf-strengths">強項與優點</label>
            <textarea id="pf-strengths" class="textarea" placeholder="我擅長甚麼？大家讚賞我的地方…">${escapeHtml(form.strengths)}</textarea>
            <div class="chip-row mt-1">
              ${SUGGESTIONS.strengths.map((s) => `<button type="button" class="chip chip-sm" data-append="strengths" data-val="${escapeAttr(s)}">+ ${escapeHtml(s)}</button>`).join('')}
            </div>
          </div>

          <div class="form-field">
            <label for="pf-interests">興趣與喜歡的事</label>
            <textarea id="pf-interests" class="textarea" placeholder="平時最喜歡做的活動、話題或遊戲…">${escapeHtml(form.interests)}</textarea>
          </div>

          <div class="form-field">
            <label for="pf-challenges">常見挑戰與困難</label>
            <textarea id="pf-challenges" class="textarea" placeholder="甚麼情況會令我感到吃力或緊張？（切勿填寫詳細醫療診斷）">${escapeHtml(form.challenges)}</textarea>
          </div>

          <div class="form-field">
            <label for="pf-supports">最有效幫助我的方法</label>
            <textarea id="pf-supports" class="textarea" placeholder="老師與家人怎樣協助我會最舒服有效？">${escapeHtml(form.helpfulSupports)}</textarea>
            <div class="chip-row mt-1">
              ${SUGGESTIONS.supports.map((s) => `<button type="button" class="chip chip-sm" data-append="helpfulSupports" data-val="${escapeAttr(s)}">+ ${escapeHtml(s)}</button>`).join('')}
            </div>
            <div id="pf-vark-support-chips" class="chip-row mt-1" hidden></div>
          </div>

          <div class="form-field">
            <label for="pf-message">給老師／家人的話</label>
            <textarea id="pf-message" class="textarea" placeholder="一句鼓勵、小約定或悄悄話…">${escapeHtml(form.messageToAdults)}</textarea>
          </div>
        </section>

        <section class="preview-sticky" aria-label="一頁檔案即時預覽">
          <div class="flex-wrap-gap mb-1 no-print" style="justify-content:space-between;">
            <strong style="color:var(--text-main);">即時 A4 預覽</strong>
            ${renderBackToFormButton('.tool-form-panel')}
            <span class="form-hint">列印時自動隱藏表單與導覽列，保留柔和色塊</span>
          </div>
          <div id="profile-preview-sheet" class="profile-sheet"></div>
        </section>
      </div>
    `;

    updatePreview();
    updateVarkSupportChips();
    bindPreviewJumpBars(container);

    const bindInput = (id, key) => {
      const el = container.querySelector(`#${id}`);
      if (!el) return;
      el.addEventListener('input', () => {
        form[key] = el.value;
        updatePreview();
      });
      el.addEventListener('change', () => {
        form[key] = el.value;
        updatePreview();
      });
    };
    bindInput('pf-nickname', 'nickname');
    bindInput('pf-grade', 'gradeBand');
    bindInput('pf-strengths', 'strengths');
    bindInput('pf-interests', 'interests');
    bindInput('pf-challenges', 'challenges');
    bindInput('pf-supports', 'helpfulSupports');
    bindInput('pf-message', 'messageToAdults');

    container.querySelectorAll('[data-avatar]').forEach((btn) => {
      btn.addEventListener('click', () => {
        form.avatarId = btn.dataset.avatar;
        container.querySelectorAll('[data-avatar]').forEach((b) => {
          b.setAttribute('aria-pressed', b.dataset.avatar === form.avatarId ? 'true' : 'false');
        });
        updatePreview();
      });
    });

    container.querySelectorAll('[data-swatch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        form.themeId = btn.dataset.swatch;
        container.querySelectorAll('[data-swatch]').forEach((b) => {
          const active = b.dataset.swatch === form.themeId;
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
          b.innerHTML = active ? getIconSvg('check') : '';
        });
        updatePreview();
      });
    });

    container.querySelectorAll('[data-vark-pref]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const code = btn.dataset.varkPref;
        const order = ['V', 'A', 'R', 'K'];
        if (form.varkPrefs.includes(code)) {
          form.varkPrefs = form.varkPrefs.filter((c) => c !== code);
        } else {
          form.varkPrefs = [...form.varkPrefs, code].sort((a, b) => order.indexOf(a) - order.indexOf(b));
        }
        container.querySelectorAll('[data-vark-pref]').forEach((b) => {
          b.setAttribute('aria-pressed', form.varkPrefs.includes(b.dataset.varkPref) ? 'true' : 'false');
        });
        updatePreview();
        updateVarkSupportChips();
      });
    });

    container.querySelectorAll('[data-append]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.append;
        const val = btn.dataset.val;
        const current = form[key].trim();
        form[key] = current ? (current.includes(val) ? current : `${current}、${val}`) : val;
        const idMap = { strengths: 'pf-strengths', helpfulSupports: 'pf-supports' };
        const textarea = container.querySelector(`#${idMap[key]}`);
        if (textarea) textarea.value = form[key];
        updatePreview();
      });
    });

    const clearBtn = container.querySelector('#profile-clear-all');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        form = createEmptyState();
        // Scrub any stray draft keys just in case
        try {
          Object.keys(localStorage).forEach((k) => {
            if (k.startsWith('sen_profile_') || k.startsWith('sen_calm_')) localStorage.removeItem(k);
          });
          sessionStorage.clear();
        } catch {}
        renderForm();
        announce('已清空一頁檔案的所有輸入資料');
      });
    }

    const printBtn = container.querySelector('#profile-print-btn');
    if (printBtn) {
      printBtn.addEventListener('click', () => exportScopedPdf('profile-a4', { triggerButton: printBtn }));
    }
  }

  renderForm();
}
