/**
 * udlToolbar.js — Global Universal Design for Learning (UDL) Reading Bar
 * Font Scale (100/115/130%), Line Height (1.6/1.9/2.2), Themes (white/ivory/high-contrast),
 * and Cantonese Speech Synthesis (prefers zh-HK with smooth fallback).
 *
 * Only visual & TTS speed preferences are saved in localStorage (Zero PII).
 */

import { getIconSvg, announce } from './utils.js';

const STORAGE_KEY = 'primary_sen_hub_udl_v1';

const DEFAULT_PREFS = {
  fontScale: '100',
  lineHeight: '1.6',
  theme: 'white',
  rate: 1.0
};

let prefs = { ...DEFAULT_PREFS };
let speechSupported = false;
let speechState = 'idle'; // 'idle' | 'speaking' | 'paused'
let chunkQueue = [];
let chunkIndex = 0;
let currentVoice = null;
let toolbarEl = null;

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (['100', '115', '130'].includes(parsed.fontScale)) prefs.fontScale = parsed.fontScale;
    if (['1.6', '1.9', '2.2'].includes(parsed.lineHeight)) prefs.lineHeight = parsed.lineHeight;
    if (['white', 'ivory', 'high-contrast'].includes(parsed.theme)) prefs.theme = parsed.theme;
    if (parsed.rate === 0.8 || parsed.rate === 1.0) prefs.rate = parsed.rate;
  } catch {
    // Ignore storage errors (private browsing, etc.)
  }
}

function savePrefs() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

function applyVisualPrefs() {
  const html = document.documentElement;
  html.setAttribute('data-font-scale', prefs.fontScale);
  html.setAttribute('data-line-height', prefs.lineHeight);
  html.setAttribute('data-theme', prefs.theme);
}

function pickBestCantoneseVoice() {
  if (!speechSupported) return null;
  try {
    const voices = window.speechSynthesis.getVoices() || [];
    if (voices.length === 0) return null;
    const checks = [
      (v) => v.lang && v.lang.toLowerCase() === 'zh-hk',
      (v) => v.lang && v.lang.toLowerCase().startsWith('yue'),
      (v) => (v.name || '').toLowerCase().includes('cantonese') || (v.name || '').includes('粵') || (v.name || '').includes('香港'),
      (v) => v.lang && v.lang.toLowerCase().startsWith('zh-tw'),
      (v) => v.lang && v.lang.toLowerCase().startsWith('zh')
    ];
    for (const fn of checks) {
      const found = voices.find(fn);
      if (found) return found;
    }
    return null;
  } catch {
    return null;
  }
}

function splitIntoChunks(text, maxLen = 150) {
  const cleaned = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];
  const sentences = cleaned.split(/(?<=[。！？；\n.!?;])/);
  const chunks = [];
  let buf = '';
  for (const s of sentences) {
    const part = s.trim();
    if (!part) continue;
    if ((buf + part).length <= maxLen) {
      buf = buf ? `${buf} ${part}` : part;
    } else {
      if (buf) chunks.push(buf);
      if (part.length > maxLen) {
        for (let i = 0; i < part.length; i += maxLen) {
          chunks.push(part.slice(i, i + maxLen));
        }
        buf = '';
      } else {
        buf = part;
      }
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
}

function updateSpeechUi(statusText = '') {
  if (!toolbarEl) return;
  const playBtns = toolbarEl.querySelectorAll('[data-tts="play"]');
  const pauseBtn = toolbarEl.querySelector('[data-tts="pause"]');
  const stopBtn = toolbarEl.querySelector('[data-tts="stop"]');
  const statusEl = toolbarEl.querySelector('#udl-tts-status');

  if (!speechSupported) {
    playBtns.forEach((b) => { b.disabled = true; });
    if (pauseBtn) pauseBtn.disabled = true;
    if (stopBtn) stopBtn.disabled = true;
    if (statusEl) statusEl.textContent = '此瀏覽器不支援語音朗讀';
    return;
  }

  playBtns.forEach((playBtn) => {
    playBtn.setAttribute('aria-pressed', speechState === 'speaking' ? 'true' : 'false');
    playBtn.innerHTML = `${getIconSvg('volume')}<span>${speechState === 'speaking' ? '朗讀中' : '朗讀本頁'}</span>`;
  });
  if (pauseBtn) {
    pauseBtn.disabled = speechState === 'idle';
    pauseBtn.innerHTML = speechState === 'paused'
      ? `${getIconSvg('play')}<span>繼續</span>`
      : `${getIconSvg('pause')}<span>暫停</span>`;
  }
  if (stopBtn) {
    stopBtn.disabled = speechState === 'idle';
  }
  if (statusEl) {
    if (statusText) {
      statusEl.textContent = statusText;
    } else if (speechState === 'speaking') {
      const voiceTag = currentVoice && currentVoice.lang ? currentVoice.lang : '預設語音';
      statusEl.textContent = `朗讀中（${prefs.rate}x · ${voiceTag}）`;
    } else if (speechState === 'paused') {
      statusEl.textContent = '已暫停';
    } else {
      statusEl.textContent = currentVoice && currentVoice.lang && currentVoice.lang.toLowerCase().includes('hk')
        ? '粵語就緒'
        : '語音就緒';
    }
  }
}

function speakNextChunk() {
  if (!speechSupported || speechState !== 'speaking') return;
  if (chunkIndex >= chunkQueue.length) {
    speechState = 'idle';
    chunkQueue = [];
    chunkIndex = 0;
    updateSpeechUi('朗讀完畢');
    return;
  }
  try {
    const utter = new SpeechSynthesisUtterance(chunkQueue[chunkIndex]);
    utter.lang = currentVoice ? currentVoice.lang : 'zh-HK';
    if (currentVoice) utter.voice = currentVoice;
    utter.rate = prefs.rate;
    utter.onend = () => {
      if (speechState !== 'speaking') return;
      chunkIndex += 1;
      speakNextChunk();
    };
    utter.onerror = () => {
      // Smooth fallback — never throw uncaught errors
      speechState = 'idle';
      updateSpeechUi('語音暫不可用');
    };
    window.speechSynthesis.speak(utter);
  } catch {
    speechState = 'idle';
    updateSpeechUi('語音暫不可用');
  }
}

export function stopSpeaking() {
  if (!speechSupported) return;
  speechState = 'idle';
  chunkQueue = [];
  chunkIndex = 0;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore
  }
  updateSpeechUi();
}

export function speakText(text, label = '內容') {
  if (!speechSupported) {
    updateSpeechUi('此瀏覽器不支援語音朗讀');
    return;
  }
  const clean = String(text || '').trim();
  if (!clean) {
    updateSpeechUi('未有可朗讀文字');
    return;
  }
  stopSpeaking();
  currentVoice = pickBestCantoneseVoice();
  chunkQueue = splitIntoChunks(clean);
  chunkIndex = 0;
  speechState = 'speaking';
  updateSpeechUi();
  announce(`開始朗讀${label}`);
  speakNextChunk();
}

export function speakMainContent() {
  const main = document.getElementById('app-main');
  if (!main) return;
  const clone = main.cloneNode(true);
  clone.querySelectorAll('.no-print, script, style, button, select, input, textarea, [hidden]').forEach((el) => el.remove());
  speakText(clone.innerText || clone.textContent || '', '當前頁面');
}

function togglePauseResume() {
  if (!speechSupported || speechState === 'idle') return;
  try {
    if (speechState === 'speaking') {
      window.speechSynthesis.pause();
      speechState = 'paused';
      updateSpeechUi();
    } else if (speechState === 'paused') {
      window.speechSynthesis.resume();
      speechState = 'speaking';
      updateSpeechUi();
    }
  } catch {
    stopSpeaking();
  }
}

const THEME_SHORT_LABELS = {
  white: '純白',
  ivory: '象牙色',
  'high-contrast': '高對比'
};

function syncPressedButtons() {
  if (!toolbarEl) return;
  toolbarEl.querySelectorAll('[data-font-scale]').forEach((btn) => {
    btn.setAttribute('aria-pressed', btn.dataset.fontScale === prefs.fontScale ? 'true' : 'false');
  });
  toolbarEl.querySelectorAll('[data-line-height]').forEach((btn) => {
    btn.setAttribute('aria-pressed', btn.dataset.lineHeight === prefs.lineHeight ? 'true' : 'false');
  });
  toolbarEl.querySelectorAll('[data-theme]').forEach((btn) => {
    btn.setAttribute('aria-pressed', btn.dataset.theme === prefs.theme ? 'true' : 'false');
  });
  toolbarEl.querySelectorAll('[data-rate]').forEach((btn) => {
    btn.setAttribute('aria-pressed', Number(btn.dataset.rate) === prefs.rate ? 'true' : 'false');
  });
  const summaryEl = toolbarEl.querySelector('#udl-compact-summary');
  if (summaryEl) {
    summaryEl.textContent = `${prefs.fontScale}% · ${THEME_SHORT_LABELS[prefs.theme] || '純白'}`;
  }
}

export function initUdlToolbar() {
  loadPrefs();
  applyVisualPrefs();

  speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  if (speechSupported) {
    currentVoice = pickBestCantoneseVoice();
    if (typeof window.speechSynthesis.addEventListener === 'function') {
      window.speechSynthesis.addEventListener('voiceschanged', () => {
        currentVoice = pickBestCantoneseVoice();
        if (speechState === 'idle') updateSpeechUi();
      });
    }
  }

  toolbarEl = document.getElementById('udl-toolbar');
  if (!toolbarEl) return;

  toolbarEl.innerHTML = `
    <div class="udl-compact-bar">
      <button type="button" class="udl-btn udl-btn-primary" data-tts="play" aria-pressed="false">
        ${getIconSvg('volume')}<span>朗讀本頁</span>
      </button>
      <span id="udl-compact-summary" class="udl-compact-summary" aria-hidden="true"></span>
      <button type="button" id="udl-collapse-toggle" class="udl-btn" aria-expanded="false" aria-controls="udl-controls-panel">
        <span>閱讀設定</span>
        <span class="udl-toggle-caret" aria-hidden="true">▾</span>
      </button>
    </div>

    <div id="udl-controls-panel" class="container udl-inner udl-controls-panel">
      <div class="udl-group" role="group" aria-label="字體大小">
        <span class="udl-label">${getIconSvg('font')}<span>字體</span></span>
        <button type="button" class="udl-btn" data-font-scale="100" aria-pressed="true" aria-label="標準字體 100%">100%</button>
        <button type="button" class="udl-btn" data-font-scale="115" aria-pressed="false" aria-label="放大字體 115%">115%</button>
        <button type="button" class="udl-btn" data-font-scale="130" aria-pressed="false" aria-label="特大字體 130%">130%</button>
      </div>

      <div class="udl-group" role="group" aria-label="行距切換">
        <span class="udl-label">行距</span>
        <button type="button" class="udl-btn" data-line-height="1.6" aria-pressed="true" aria-label="行距 1.6">1.6</button>
        <button type="button" class="udl-btn" data-line-height="1.9" aria-pressed="false" aria-label="行距 1.9">1.9</button>
        <button type="button" class="udl-btn" data-line-height="2.2" aria-pressed="false" aria-label="行距 2.2">2.2</button>
      </div>

      <div class="udl-group" role="group" aria-label="視覺主題">
        <span class="udl-label">主題</span>
        <button type="button" class="udl-btn" data-theme="white" aria-pressed="true">純白</button>
        <button type="button" class="udl-btn" data-theme="ivory" aria-pressed="false">象牙色</button>
        <button type="button" class="udl-btn" data-theme="high-contrast" aria-pressed="false">高對比</button>
      </div>

      <div class="udl-group" role="group" aria-label="粵語語音朗讀">
        <button type="button" class="udl-btn udl-btn-primary" data-tts="play" aria-pressed="false">
          ${getIconSvg('volume')}<span>朗讀本頁</span>
        </button>
        <button type="button" class="udl-btn" data-tts="pause" disabled>
          ${getIconSvg('pause')}<span>暫停</span>
        </button>
        <button type="button" class="udl-btn" data-tts="stop" disabled aria-label="停止朗讀">
          ${getIconSvg('stop')}<span>停止</span>
        </button>
        <button type="button" class="udl-btn" data-rate="0.8" aria-pressed="false" aria-label="語速 0.8 倍">0.8x</button>
        <button type="button" class="udl-btn" data-rate="1.0" aria-pressed="true" aria-label="語速 1.0 倍">1.0x</button>
        <span id="udl-tts-status" class="udl-status" aria-live="polite"></span>
      </div>
    </div>
  `;

  syncPressedButtons();
  updateSpeechUi();

  const toggleBtn = toolbarEl.querySelector('#udl-collapse-toggle');
  const panelEl = toolbarEl.querySelector('#udl-controls-panel');

  function setPanelOpen(open) {
    if (!toggleBtn || !panelEl) return;
    panelEl.classList.toggle('is-open', open);
    toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggleBtn.innerHTML = open
      ? `<span>收合設定</span><span class="udl-toggle-caret" aria-hidden="true">▴</span>`
      : `<span>閱讀設定</span><span class="udl-toggle-caret" aria-hidden="true">▾</span>`;
  }

  toolbarEl.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;

    if (btn.id === 'udl-collapse-toggle') {
      const nextOpen = !panelEl.classList.contains('is-open');
      setPanelOpen(nextOpen);
      return;
    }

    if (btn.dataset.fontScale) {
      prefs.fontScale = btn.dataset.fontScale;
      applyVisualPrefs();
      savePrefs();
      syncPressedButtons();
      announce(`字體已切換至 ${prefs.fontScale}%`);
    } else if (btn.dataset.lineHeight) {
      prefs.lineHeight = btn.dataset.lineHeight;
      applyVisualPrefs();
      savePrefs();
      syncPressedButtons();
      announce(`行距已切換至 ${prefs.lineHeight}`);
    } else if (btn.dataset.theme) {
      prefs.theme = btn.dataset.theme;
      applyVisualPrefs();
      savePrefs();
      syncPressedButtons();
      const labels = { white: '純白', ivory: '護眼象牙色', 'high-contrast': '高對比黑底黃字' };
      announce(`視覺主題已切換至 ${labels[prefs.theme]}`);
    } else if (btn.dataset.rate) {
      prefs.rate = Number(btn.dataset.rate);
      savePrefs();
      syncPressedButtons();
      announce(`朗讀語速已設為 ${prefs.rate} 倍`);
      if (speechState === 'speaking') {
        const remaining = chunkQueue.slice(chunkIndex).join(' ');
        speakText(remaining, '餘下內容');
      }
    } else if (btn.dataset.tts === 'play') {
      speakMainContent();
    } else if (btn.dataset.tts === 'pause') {
      togglePauseResume();
    } else if (btn.dataset.tts === 'stop') {
      stopSpeaking();
      announce('已停止朗讀');
    }
  });

  // Keyboard shortcut: Esc stops active TTS and closes expanded mobile/tablet UDL drawer
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (speechState !== 'idle') {
        stopSpeaking();
        announce('已按 Esc 停止朗讀');
      }
      if (panelEl && panelEl.classList.contains('is-open')) {
        setPanelOpen(false);
        if (toggleBtn) toggleBtn.focus();
      }
    }
  });

  window.addEventListener('beforeunload', () => stopSpeaking());
}
