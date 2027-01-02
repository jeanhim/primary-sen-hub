/**
 * calmPlanCard.js — 「以人為本冷靜計劃卡」生成器
 * Supports A4 wall poster mode and 2-up foldable desk card mode.
 * ZERO PII: Pure in-memory state — NEVER writes to localStorage.
 */

import { escapeHtml, escapeAttr, getIconSvg, renderZeroPiiBanner, announce, renderPreviewJumpBar, renderBackToFormButton, bindPreviewJumpBars } from '../utils.js';
import { exportScopedPdf } from '../pdfExporter.js';

const TRIGGERS = [
  '課室很嘈雜', '臨時轉堂／改行程', '功課太多太難', '寫錯字要擦改',
  '被誤會或批評', '等待輪候太久', '小組爭執', '考試測驗壓力'
];

const SIGNALS = [
  '心跳加快', '握緊拳頭', '咬牙／皺眉', '掩耳或低頭',
  '說話變大聲', '身體發熱出汗', '想哭或發呆', '肚痛／頭痛'
];

const CALM_METHODS = [
  '深呼吸 5 次（聞花吹蠟燭）', '喝一口水', '數 1 到 10', '去冷靜角休息 3 分鐘',
  '握壓力球／伸展雙手', '在白紙畫畫塗鴉', '默唸：「我可以慢一點」', '戴上降噪耳筒'
];

const HELPERS = [
  '班主任', '科任老師', '輔導主任／社工', '學生支援老師',
  '爸爸／媽媽', '信任的好朋友', '舉起求助提示卡'
];

function createInitialState() {
  return {
    nickname: '',
    layout: 'a4', // 'a4' | 'desk'
    triggers: ['課室很嘈雜', '臨時轉堂／改行程'],
    customTrigger: '',
    signals: ['心跳加快', '握緊拳頭'],
    customSignal: '',
    methods: ['深呼吸 5 次（聞花吹蠟燭）', '喝一口水', '去冷靜角休息 3 分鐘'],
    customMethod: '',
    helpers: ['班主任', '舉起求助提示卡'],
    customHelper: ''
  };
}

export function renderCalmPlanCard(container) {
  let state = createInitialState();

  function mergeItems(list, custom) {
    const trimmed = String(custom || '').trim();
    const out = [...list];
    if (trimmed) {
      trimmed.split(/[、,，;；\n]+/).forEach((part) => {
        const clean = part.trim();
        if (clean) out.push(clean);
      });
    }
    return out;
  }

  function renderSingleCard(isDesk = false) {
    const name = state.nickname.trim() || '我';
    const triggers = mergeItems(state.triggers, state.customTrigger);
    const signals = mergeItems(state.signals, state.customSignal);
    const methods = mergeItems(state.methods, state.customMethod);
    const helpers = mergeItems(state.helpers, state.customHelper);

    const pills = (arr, emptyMsg) => arr.length > 0
      ? arr.map((item) => `<li class="calm-pill">${escapeHtml(item)}</li>`).join('')
      : `<li class="calm-pill" style="opacity:0.65;">${escapeHtml(emptyMsg)}</li>`;

    return `
      <article class="calm-card-sheet ${isDesk ? 'is-desk' : ''}">
        <div class="calm-card-head">
          <div>
            <h3>${escapeHtml(name)}的冷靜計劃卡</h3>
            <span>當情緒像火山準備爆發時，我可以按步驟照顧自己</span>
          </div>
          ${getIconSvg('heart-handshake')}
        </div>

        <div class="calm-quad-grid">
          <div class="calm-quad q-trigger">
            <h4>1. 甚麼容易令我不開心／緊張？</h4>
            <ul class="calm-pill-list">${pills(triggers, '未選擇觸發點')}</ul>
          </div>
          <div class="calm-quad q-signal">
            <h4>2. 我的身體會出現甚麼警號？</h4>
            <ul class="calm-pill-list">${pills(signals, '未選擇身體警號')}</ul>
          </div>
          <div class="calm-quad q-calm">
            <h4>3. 可以幫我慢慢冷靜的方法</h4>
            <ul class="calm-pill-list">${pills(methods, '未選擇冷靜方法')}</ul>
          </div>
          <div class="calm-quad q-helper">
            <h4>4. 需要幫忙時，我可以找誰？</h4>
            <ul class="calm-pill-list">${pills(helpers, '未選擇求助對象')}</ul>
          </div>
        </div>

        ${isDesk
          ? `<div class="calm-fold-guide">┈ ┈ 沿此虛線摺疊，放於書桌角落或手冊袋內 ┈ ┈</div>`
          : `<div class="profile-sheet-footer"><span>小學全校參與融合教育支援平台 · 以人為本冷靜計劃卡</span><span>請以平和、接納的語氣與孩子一起練習使用</span></div>`
        }
      </article>
    `;
  }

  function updatePreview() {
    const sheet = container.querySelector('#calm-preview-sheet');
    if (!sheet) return;
    if (state.layout === 'desk') {
      sheet.innerHTML = `
        ${renderSingleCard(true)}
        <div class="calm-cut-guide">✂ ── 剪裁線（A4 一頁印製 2 張書桌摺疊小卡，方便班房與家中各備一張）── ✂</div>
        ${renderSingleCard(true)}
      `;
    } else {
      sheet.innerHTML = renderSingleCard(false);
    }
  }

  function renderChipGroup(key, items) {
    return items.map((item) => {
      const selected = state[key].includes(item);
      return `
        <button type="button" class="icon-chip" data-group="${escapeAttr(key)}" data-val="${escapeAttr(item)}" aria-pressed="${selected}">
          ${selected ? getIconSvg('check') : ''}
          <span>${escapeHtml(item)}</span>
        </button>
      `;
    }).join('');
  }

  function render() {
    container.innerHTML = `
      ${renderZeroPiiBanner('calm-clear-all')}
      ${renderPreviewJumpBar('calm-preview-sheet', '查看即時預覽 ↓')}

      <div class="builder-layout">
        <section class="card tool-form-panel no-print" aria-label="冷靜計劃卡設定">
          <div class="flex-wrap-gap mb-2" style="justify-content:space-between;">
            <h3 style="margin:0;">設計我的冷靜計劃卡</h3>
            <button type="button" id="calm-print-btn" class="btn btn-primary btn-sm">
              ${getIconSvg('file-pdf')}製作並下載 PDF
            </button>
          </div>

          <div class="grid-2">
            <div class="form-field">
              <label for="cp-nickname">學生暱稱（勿填全名）</label>
              <input id="cp-nickname" class="input" type="text" maxlength="16" placeholder="例如：小晴、Ming" value="${escapeAttr(state.nickname)}">
            </div>
            <div class="form-field">
              <label>PDF 版式</label>
              <div class="role-pill-group" role="group" aria-label="切換版式" style="width:100%;">
                <button type="button" class="role-pill" style="flex:1;" data-layout="a4" aria-pressed="${state.layout === 'a4'}">A4 牆貼版</button>
                <button type="button" class="role-pill" style="flex:1;" data-layout="desk" aria-pressed="${state.layout === 'desk'}">書桌小卡 (一頁2張)</button>
              </div>
            </div>
          </div>

          <div class="form-field">
            <label>1. 壓力觸發點（可多選）</label>
            <div class="icon-chip-grid">${renderChipGroup('triggers', TRIGGERS)}</div>
            <input id="cp-custom-trigger" class="input mt-1" type="text" placeholder="自訂其他觸發點（可用逗號分隔）" value="${escapeAttr(state.customTrigger)}">
          </div>

          <div class="form-field">
            <label>2. 身體警號（可多選）</label>
            <div class="icon-chip-grid">${renderChipGroup('signals', SIGNALS)}</div>
            <input id="cp-custom-signal" class="input mt-1" type="text" placeholder="自訂其他身體警號" value="${escapeAttr(state.customSignal)}">
          </div>

          <div class="form-field">
            <label>3. 有效冷靜方法（可多選）</label>
            <div class="icon-chip-grid">${renderChipGroup('methods', CALM_METHODS)}</div>
            <input id="cp-custom-method" class="input mt-1" type="text" placeholder="自訂其他冷靜方法" value="${escapeAttr(state.customMethod)}">
          </div>

          <div class="form-field">
            <label>4. 求助對象（可多選）</label>
            <div class="icon-chip-grid">${renderChipGroup('helpers', HELPERS)}</div>
            <input id="cp-custom-helper" class="input mt-1" type="text" placeholder="自訂其他可信任的大人或朋友" value="${escapeAttr(state.customHelper)}">
          </div>
        </section>

        <section class="preview-sticky" aria-label="冷靜計劃卡預覽">
          <div class="flex-wrap-gap mb-1 no-print" style="justify-content:space-between;">
            <strong style="color:var(--text-main);">即時預覽（${state.layout === 'desk' ? '書桌摺疊小卡版・一頁 2 張' : 'A4 牆貼版'}）</strong>
            ${renderBackToFormButton('.tool-form-panel')}
            <span class="form-hint">一鍵本機製作 PDF，完整保留柔和色塊與剪裁摺疊線</span>
          </div>
          <div id="calm-preview-sheet" class="calm-preview-shell"></div>
        </section>
      </div>
    `;

    updatePreview();
    bindPreviewJumpBars(container);

    const bind = (id, key) => {
      const el = container.querySelector(`#${id}`);
      if (!el) return;
      el.addEventListener('input', () => {
        state[key] = el.value;
        updatePreview();
      });
    };
    bind('cp-nickname', 'nickname');
    bind('cp-custom-trigger', 'customTrigger');
    bind('cp-custom-signal', 'customSignal');
    bind('cp-custom-method', 'customMethod');
    bind('cp-custom-helper', 'customHelper');

    container.querySelectorAll('[data-layout]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.layout = btn.dataset.layout;
        render();
      });
    });

    container.querySelectorAll('[data-group]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.group;
        const val = btn.dataset.val;
        const idx = state[key].indexOf(val);
        if (idx >= 0) {
          state[key].splice(idx, 1);
          btn.setAttribute('aria-pressed', 'false');
          btn.innerHTML = `<span>${escapeHtml(val)}</span>`;
        } else {
          state[key].push(val);
          btn.setAttribute('aria-pressed', 'true');
          btn.innerHTML = `${getIconSvg('check')}<span>${escapeHtml(val)}</span>`;
        }
        updatePreview();
      });
    });

    const clearBtn = container.querySelector('#calm-clear-all');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        state = {
          nickname: '',
          layout: state.layout,
          triggers: [],
          customTrigger: '',
          signals: [],
          customSignal: '',
          methods: [],
          customMethod: '',
          helpers: [],
          customHelper: ''
        };
        try {
          Object.keys(localStorage).forEach((k) => {
            if (k.startsWith('sen_profile_') || k.startsWith('sen_calm_')) localStorage.removeItem(k);
          });
          sessionStorage.clear();
        } catch {}
        render();
        announce('已清空冷靜計劃卡的所有輸入資料');
      });
    }

    const printBtn = container.querySelector('#calm-print-btn');
    if (printBtn) {
      printBtn.addEventListener('click', () => {
        exportScopedPdf(state.layout === 'desk' ? 'calm-desk' : 'calm-a4', { triggerButton: printBtn });
      });
    }
  }

  render();
}
