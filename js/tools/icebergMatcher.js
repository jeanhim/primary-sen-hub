/**
 * icebergMatcher.js — 冰山原則策略配對器
 * Reads all 5 domains and 40 observable scenarios from symptoms_iceberg.json
 * and auto-expands matched SEN categories + Tier 1 classroom strategies.
 */

import { escapeHtml, escapeAttr, getIconSvg, render2eBadge, TOOL_META } from '../utils.js';
import { speakText } from '../udlToolbar.js';

export function renderIcebergMatcher(container, ctx, initialTag = '') {
  const { data } = ctx;
  const domains = data.icebergData.domains || [];
  const scenarios = data.icebergData.scenarios || [];

  let activeDomain = 'all';
  let keyword = '';
  let selectedTag = initialTag && data.scenarioByTag.has(initialTag) ? initialTag : scenarios[0]?.tag || '';

  if (selectedTag) {
    const sc = data.scenarioByTag.get(selectedTag);
    if (sc) activeDomain = sc.domain;
  }

  function getFilteredScenarios() {
    const q = keyword.trim().toLowerCase();
    return scenarios.filter((sc) => {
      const domOk = activeDomain === 'all' || sc.domain === activeDomain;
      if (!domOk) return false;
      if (!q) return true;
      return (
        sc.observableBehaviour.toLowerCase().includes(q) ||
        sc.tag.toLowerCase().includes(q) ||
        (sc.icebergUnderlyingQuestions || []).some((t) => t.toLowerCase().includes(q)) ||
        (sc.immediateQuickTips || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }

  function renderResultPanel(scenario) {
    if (!scenario) {
      return `<div class="empty-state"><p>請先在上方點選一個觀察到的表徵，系統會即時呈現「冰山水面下反思問題」與對應支援策略。</p></div>`;
    }
    const dom = data.domainById.get(scenario.domain);
    const matchedCategories = (scenario.relatedCategoryIds || [])
      .map((id) => data.categoryById.get(id))
      .filter(Boolean);

    const toolsHtml = (scenario.recommendedToolIds || [])
      .map((tid) => {
        const meta = TOOL_META[tid];
        if (!meta) return '';
        return `<a href="${escapeAttr(meta.href)}" class="btn btn-outline btn-sm">${getIconSvg(meta.icon)}${escapeHtml(meta.label)}</a>`;
      })
      .join('');

    const categoriesHtml = matchedCategories.map((cat) => {
      const matchingTier1 = (cat.classroomStrategies?.tier1 || []).filter(
        (st) => (st.tags || []).includes(scenario.tag)
      );
      const strategiesToShow = matchingTier1.length > 0
        ? matchingTier1
        : (cat.classroomStrategies?.tier1 || []).slice(0, 2);

      return `
        <article class="card" style="border-top: 4px solid ${escapeAttr(cat.themeColor)};">
          <div class="category-card-top mb-1">
            <span class="cat-icon-box" style="--cat-color: ${escapeAttr(cat.themeColor)};">${getIconSvg(cat.icon)}</span>
            <div>
              <h4 class="cat-title-zh">${escapeHtml(cat.officialNameZh)}</h4>
              <span class="cat-title-en">${escapeHtml(cat.officialNameEn)}</span>
            </div>
          </div>
          <div class="cat-badges mb-1">${render2eBadge(cat)}</div>
          <p class="cat-summary mb-2">${escapeHtml(ctx.state.role === 'parent' ? cat.summaryForParent : cat.summaryForTeacher)}</p>
          <h5 class="mb-1" style="font-size:0.9rem;color:var(--primary);">關聯第一層課堂支援策略</h5>
          ${strategiesToShow.map((st) => `
            <div class="strategy-card">
              <div class="strategy-meta">
                <span class="badge badge-tier">${escapeHtml(st.dimension)}</span>
                ${(st.grades || []).map((g) => `<span class="badge badge-neutral">${escapeHtml(g)}</span>`).join('')}
              </div>
              <p class="strategy-title">${escapeHtml(st.title)}</p>
              <p class="strategy-action">${escapeHtml(st.action)}</p>
            </div>
          `).join('')}
          <div class="mt-1">
            <a href="#library/${escapeAttr(cat.id)}" class="btn btn-primary btn-sm">查看「${escapeHtml(cat.officialNameZh)}」完整詳情 ${getIconSvg('arrow-right')}</a>
          </div>
        </article>
      `;
    }).join('');

    return `
      <div class="iceberg-visual" id="iceberg-result">
        <div class="iceberg-surface">
          <div class="flex-wrap-gap" style="justify-content:space-between;">
            <span class="badge badge-conditional">${escapeHtml(dom ? dom.labelZh : scenario.domain)}</span>
            <button type="button" class="btn btn-outline btn-sm no-print" id="iceberg-tts-btn">
              ${getIconSvg('volume')}朗讀此配對結果
            </button>
          </div>
          <h3 class="mt-1" style="color:#0C4A6E;">水面可見表徵</h3>
          <p style="font-size:1.1rem;font-weight:700;margin:0;">${escapeHtml(scenario.observableBehaviour)}</p>
        </div>
        <div class="iceberg-waterline">▲ 可見行為　｜　水面分界線　｜　▼ 探索成因與支援</div>
        <div class="iceberg-underwater">
          <h3>冰山水面下：反思可能的成因</h3>
          <ul>
            ${(scenario.icebergUnderlyingQuestions || []).map((q) => `<li>${escapeHtml(q)}</li>`).join('')}
          </ul>
          <div class="iceberg-tip-box">
            <h4>${getIconSvg('sparkles')} 即時小貼士（可立即於課堂或家中試行）</h4>
            <ul style="margin-bottom:0;">
              ${(scenario.immediateQuickTips || []).map((tip) => `<li>${escapeHtml(tip)}</li>`).join('')}
            </ul>
          </div>
        </div>
      </div>

      ${toolsHtml ? `
        <div class="card mt-2">
          <h4 class="mb-1">建議搭配工具</h4>
          <div class="flex-wrap-gap">${toolsHtml}</div>
        </div>
      ` : ''}

      <div class="mt-3">
        <h3 class="mb-2">自動關聯類別與第一層課堂策略（${matchedCategories.length} 類）</h3>
        <div class="grid-2">${categoriesHtml}</div>
      </div>
    `;
  }

  function render() {
    const filtered = getFilteredScenarios();
    const activeScenario = selectedTag ? data.scenarioByTag.get(selectedTag) : null;

    container.innerHTML = `
      <div class="card mb-2">
        <p class="form-hint mb-1">${escapeHtml(data.icebergData.sourcePrinciple || '')}</p>
        <div class="search-row mb-2">
          <div class="search-input-wrap">
            ${getIconSvg('search')}
            <input type="search" id="iceberg-search" class="input input-search" placeholder="搜尋觀察到的行為（如：逃避書寫、忘記指示、掩耳、發音不清…）" value="${escapeAttr(keyword)}" aria-label="搜尋表徵">
          </div>
          ${keyword ? `<button type="button" id="iceberg-clear-search" class="btn btn-outline btn-sm">清除搜尋</button>` : ''}
        </div>

        <div class="domain-tabs" role="group" aria-label="依範疇篩選表徵">
          <button type="button" class="domain-tab" data-domain="all" aria-pressed="${activeDomain === 'all'}">全部範疇 (${scenarios.length})</button>
          ${domains.map((d) => {
            const count = (data.scenariosByDomain.get(d.id) || []).length;
            return `<button type="button" class="domain-tab" data-domain="${escapeAttr(d.id)}" aria-pressed="${activeDomain === d.id}">${escapeHtml(d.labelZh)} (${count})</button>`;
          }).join('')}
        </div>

        <div class="chip-row mt-2" role="group" aria-label="選擇觀察到的困難表徵">
          ${filtered.length > 0 ? filtered.map((sc) => `
            <button type="button" class="chip chip-sm chip-tag" data-tag="${escapeAttr(sc.tag)}" aria-pressed="${selectedTag === sc.tag}">
              ${escapeHtml(sc.observableBehaviour)}
            </button>
          `).join('') : `<p class="form-hint">沒有符合關鍵字的表徵，請嘗試其他搜尋詞。</p>`}
        </div>
      </div>

      <div id="iceberg-output">
        ${renderResultPanel(activeScenario)}
      </div>
    `;

    // Bind events
    const searchInput = container.querySelector('#iceberg-search');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        keyword = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = container.querySelector('#iceberg-search');
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch {}
        }
      });
    }
    const clearBtn = container.querySelector('#iceberg-clear-search');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        keyword = '';
        render();
      });
    }
    container.querySelectorAll('[data-domain]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeDomain = btn.dataset.domain;
        render();
      });
    });
    container.querySelectorAll('[data-tag]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedTag = btn.dataset.tag;
        render();
        const out = container.querySelector('#iceberg-result');
        if (out) out.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
    const ttsBtn = container.querySelector('#iceberg-tts-btn');
    if (ttsBtn && activeScenario) {
      ttsBtn.addEventListener('click', () => {
        const text = [
          `水面可見表徵：${activeScenario.observableBehaviour}`,
          `冰山水面下反思問題：${(activeScenario.icebergUnderlyingQuestions || []).join('。')}`,
          `即時小貼士：${(activeScenario.immediateQuickTips || []).join('。')}`
        ].join('。');
        speakText(text, '冰山配對結果');
      });
    }
  }

  render();
}
