/**
 * senLibraryView.js — SEN 支援速查庫（三軌篩選器 ＋ 完整類別詳情視圖）
 * Strictly binds to sen_categories.json and symptoms_iceberg.json.
 * Handles homeSupport.dosAndDonts as { do: string, dont: string }.
 */

import {
  escapeHtml,
  escapeAttr,
  getIconSvg,
  render2eBadge,
  renderAccommodationBadge,
  renderComplianceAlerts,
  renderTierBadges,
  TOOL_META
} from '../utils.js';
import { exportScopedPdf } from '../pdfExporter.js';
import { speakText } from '../udlToolbar.js';

export function renderSenLibraryView(container, ctx) {
  const { subRoute } = ctx;
  if (subRoute && ctx.data.categoryById.has(subRoute)) {
    renderCategoryDetail(container, ctx, ctx.data.categoryById.get(subRoute));
    return;
  }
  renderLibraryList(container, ctx);
}

function renderLibraryList(container, ctx) {
  const { data, state, params, setRole } = ctx;
  const categories = data.senData.categories || [];
  const domains = data.icebergData.domains || [];
  const scenarios = data.icebergData.scenarios || [];

  // Initialize filters from URL params
  let selectedCatId = params.get('cat') || 'all';
  let selectedGrade = ['P1-P3', 'P4-P6'].includes(params.get('grade')) ? params.get('grade') : 'all';
  let selectedTag = params.get('tag') && data.scenarioByTag.has(params.get('tag')) ? params.get('tag') : '';
  let keyword = params.get('q') || '';
  let activeDomain = domains[0]?.id || '';
  let showTagCloud = Boolean(selectedTag);

  if (selectedTag) {
    const sc = data.scenarioByTag.get(selectedTag);
    if (sc) activeDomain = sc.domain;
  }

  function filterCategories() {
    const q = keyword.trim().toLowerCase();
    return categories.filter((cat) => {
      if (selectedCatId !== 'all' && cat.id !== selectedCatId) return false;
      if (selectedTag && !(cat.symptomTags || []).includes(selectedTag)) return false;
      if (selectedGrade !== 'all') {
        const hasGrade = (cat.classroomStrategies?.tier1 || []).some((s) => (s.grades || []).includes(selectedGrade));
        if (!hasGrade) return false;
      }
      if (q) {
        const hay = [
          cat.officialNameZh,
          cat.officialNameEn,
          cat.id,
          cat.summaryForTeacher,
          cat.summaryForParent,
          cat.classificationNote || '',
          ...(cat.subtypes || []).map((s) => `${s.nameZh} ${(s.keyFeatures || []).join(' ')}`),
          ...(cat.strengths || []),
          ...(cat.classroomStrategies?.tier1 || []).map((s) => `${s.title} ${s.action} ${s.dimension}`),
          ...(cat.homeSupport?.homeworkAndStudy || []),
          ...(cat.homeSupport?.dailyAndEmotion || []),
          cat.homeSupport?.dosAndDonts?.do || '',
          cat.homeSupport?.dosAndDonts?.dont || ''
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderCardsHtml(list) {
    if (list.length === 0) {
      return `
        <div class="empty-state">
          <p>沒有符合目前篩選條件的類別。</p>
          <button type="button" class="btn btn-primary btn-sm" id="lib-reset-empty">${getIconSvg('refresh')}重設全部篩選</button>
        </div>
      `;
    }

    const role = state.role;
    return `
      <div class="grid-2">
        ${list.map((cat) => {
          const tier1Filtered = (cat.classroomStrategies?.tier1 || []).filter(
            (s) => selectedGrade === 'all' || (s.grades || []).includes(selectedGrade)
          );
          const tagMatchedTier1 = selectedTag
            ? tier1Filtered.filter((s) => (s.tags || []).includes(selectedTag))
            : tier1Filtered;
          const previewStrategies = (tagMatchedTier1.length > 0 ? tagMatchedTier1 : tier1Filtered).slice(0, 2);

          const dd = cat.homeSupport?.dosAndDonts || null;
          const alertCount = (cat.assessmentSupport?.complianceAlerts || []).length;
          const showTeacherFirst = role === 'teacher';
          const showParentFirst = role === 'parent';

          return `
            <article class="category-card" style="--cat-color: ${escapeAttr(cat.themeColor)};">
              <div class="category-card-top">
                <span class="cat-icon-box" style="--cat-color: ${escapeAttr(cat.themeColor)};">${getIconSvg(cat.icon)}</span>
                <div>
                  <h2 class="cat-title-zh">${escapeHtml(cat.officialNameZh)}</h2>
                  <span class="cat-title-en">${escapeHtml(cat.officialNameEn)}</span>
                </div>
              </div>

              <div class="cat-badges">
                ${render2eBadge(cat)}
                ${renderTierBadges(cat.tierGuidance?.typicalTiers)}
                ${alertCount > 0 ? `<span class="badge badge-exempt">${getIconSvg('alert')}${alertCount} 項評估合規警示</span>` : ''}
              </div>

              ${showParentFirst ? `
                <p class="cat-summary"><span class="cat-summary-label">家長視角</span>${escapeHtml(cat.summaryForParent)}</p>
                ${dd ? `
                  <div class="dos-donts-grid">
                    <div class="dd-card dd-card-do" style="padding:0.65rem 0.8rem;">
                      <div class="dd-label">${getIconSvg('check-circle')} 建議多說</div>
                      <p style="font-size:0.86rem;">${escapeHtml(dd.do)}</p>
                    </div>
                    <div class="dd-card dd-card-dont" style="padding:0.65rem 0.8rem;">
                      <div class="dd-label">${getIconSvg('x-circle')} 避免說</div>
                      <p style="font-size:0.86rem;">${escapeHtml(dd.dont)}</p>
                    </div>
                  </div>
                ` : ''}
              ` : showTeacherFirst ? `
                <p class="cat-summary"><span class="cat-summary-label">教師視角</span>${escapeHtml(cat.summaryForTeacher)}</p>
                <div class="cat-preview-box">
                  <strong>第一層課堂支援焦點${selectedGrade !== 'all' ? `（${escapeHtml(selectedGrade)}）` : ''}：</strong>
                  <ul>
                    ${previewStrategies.map((s) => `<li><strong>${escapeHtml(s.title)}</strong>：${escapeHtml(s.action.slice(0, 56))}${s.action.length > 56 ? '…' : ''}</li>`).join('')}
                  </ul>
                </div>
              ` : `
                <p class="cat-summary"><span class="cat-summary-label">教師</span>${escapeHtml(cat.summaryForTeacher)}</p>
                <p class="cat-summary"><span class="cat-summary-label">家長</span>${escapeHtml(cat.summaryForParent)}</p>
                <div class="cat-preview-box">
                  <strong>代表強項：</strong>${escapeHtml((cat.strengths || []).slice(0, 2).join('；'))}
                </div>
              `}

              <div class="cat-card-footer">
                <span class="form-hint">${(cat.subtypes || []).length} 項細分表現 · ${(cat.symptomTags || []).length} 個關聯表徵</span>
                <a href="#library/${escapeAttr(cat.id)}" class="btn btn-primary btn-sm">查看完整詳情 ${getIconSvg('arrow-right')}</a>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  }

  function render() {
    const filtered = filterCategories();
    const activeScenario = selectedTag ? data.scenarioByTag.get(selectedTag) : null;
    const domainScenarios = data.scenariosByDomain.get(activeDomain) || [];

    container.innerHTML = `
      <div class="page-header">
        <div class="page-header-copy">
          <h1>SEN 支援速查庫</h1>
          <p class="page-subtitle">透過「角色視角 × 10 類及年級 × 40 個冰山表徵與關鍵字」三軌篩選，快速找到貼身支援策略與評估合規提示。</p>
        </div>
        <div class="page-actions">
          <a href="#tools/iceberg" class="btn btn-outline btn-sm">${getIconSvg('compass')}冰山策略配對器</a>
        </div>
      </div>

      <section class="filter-panel no-print" aria-label="三軌篩選面板">
        <!-- 軌道 1：角色視角切換 -->
        <div class="filter-track">
          <div class="filter-track-header">
            <span class="filter-track-label">軌道 1：角色視角切換（與頁首同步）</span>
          </div>
          <div class="chip-row" role="group" aria-label="角色視角">
            <button type="button" class="chip chip-sm" data-lib-role="all" aria-pressed="${state.role === 'all'}">全部內容</button>
            <button type="button" class="chip chip-sm" data-lib-role="teacher" aria-pressed="${state.role === 'teacher'}">教師視角（課堂策略・評估調適）</button>
            <button type="button" class="chip chip-sm" data-lib-role="parent" aria-pressed="${state.role === 'parent'}">家長視角（居家支援・正向對話卡）</button>
          </div>
        </div>

        <!-- 軌道 2：10 類 SEN ＋ 年級篩選 -->
        <div class="filter-track">
          <div class="filter-track-header">
            <span class="filter-track-label">軌道 2：10 類支援範疇與年級篩選</span>
            <div class="chip-row" role="group" aria-label="年級篩選">
              <button type="button" class="chip chip-sm" data-grade="all" aria-pressed="${selectedGrade === 'all'}">全部年級</button>
              <button type="button" class="chip chip-sm" data-grade="P1-P3" aria-pressed="${selectedGrade === 'P1-P3'}">P1-P3</button>
              <button type="button" class="chip chip-sm" data-grade="P4-P6" aria-pressed="${selectedGrade === 'P4-P6'}">P4-P6</button>
            </div>
          </div>
          <div class="chip-row" role="group" aria-label="SEN 類別篩選">
            <button type="button" class="chip chip-sm" data-cat="all" aria-pressed="${selectedCatId === 'all'}">全部類別 (10)</button>
            ${categories.map((cat) => `
              <button type="button" class="chip chip-sm" data-cat="${escapeAttr(cat.id)}" aria-pressed="${selectedCatId === cat.id}">
                <span class="chip-dot" style="background:${escapeAttr(cat.themeColor)};" aria-hidden="true"></span>
                ${escapeHtml(cat.officialNameZh)}
              </button>
            `).join('')}
          </div>
        </div>

        <!-- 軌道 3：即時搜尋 ＋ 5 大範疇 40 個表徵標籤 -->
        <div class="filter-track">
          <div class="filter-track-header">
            <span class="filter-track-label">軌道 3：即時關鍵字搜尋與冰山表徵標籤（5 大範疇・共 ${scenarios.length} 項）</span>
            <button type="button" class="btn btn-outline btn-sm" id="toggle-tag-cloud" aria-expanded="${showTagCloud}">
              ${showTagCloud ? '收合表徵標籤' : '展開全部 40 個表徵標籤'}
              ${getIconSvg('chevron')}
            </button>
          </div>
          <div class="search-row">
            <div class="search-input-wrap">
              ${getIconSvg('search')}
              <input id="lib-search" type="search" class="input input-search" placeholder="輸入關鍵字（例如：默書、讀屏器、點字、2E、焦慮、執行功能、步驟分…）" value="${escapeAttr(keyword)}" aria-label="搜尋 SEN 支援庫">
            </div>
            ${(selectedCatId !== 'all' || selectedGrade !== 'all' || selectedTag || keyword) ? `
              <button type="button" id="lib-reset-all" class="btn btn-outline btn-sm">${getIconSvg('refresh')}重設篩選</button>
            ` : ''}
          </div>

          ${showTagCloud ? `
            <div class="mt-1">
              <div class="domain-tabs" role="group" aria-label="表徵範疇">
                ${domains.map((dom) => {
                  const cnt = (data.scenariosByDomain.get(dom.id) || []).length;
                  return `<button type="button" class="domain-tab" data-domain-tab="${escapeAttr(dom.id)}" aria-pressed="${activeDomain === dom.id}">${escapeHtml(dom.labelZh)} (${cnt})</button>`;
                }).join('')}
              </div>
              <div class="chip-row" role="group" aria-label="選擇表徵標籤">
                ${domainScenarios.map((sc) => `
                  <button type="button" class="chip chip-sm chip-tag" data-symptom-tag="${escapeAttr(sc.tag)}" aria-pressed="${selectedTag === sc.tag}">
                    ${escapeHtml(sc.observableBehaviour)}
                  </button>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      </section>

      ${activeScenario ? `
        <div class="iceberg-strip">
          <div class="iceberg-strip-head">
            <span class="badge badge-conditional">已篩選表徵：${escapeHtml(data.domainById.get(activeScenario.domain)?.labelZh || '')}</span>
            <div class="flex-wrap-gap">
              <a href="#tools/iceberg?tag=${escapeAttr(activeScenario.tag)}" class="btn btn-secondary btn-sm">${getIconSvg('compass')}打開冰山水面下反思</a>
              <button type="button" class="btn btn-outline btn-sm" id="clear-active-tag">清除表徵篩選</button>
            </div>
          </div>
          <p style="font-weight:700;margin:0 0 0.35rem;color:var(--text-main);">${escapeHtml(activeScenario.observableBehaviour)}</p>
          <p style="margin:0;font-size:0.9rem;"><strong>即時小貼士：</strong>${escapeHtml((activeScenario.immediateQuickTips || []).join(' ／ '))}</p>
        </div>
      ` : ''}

      <div class="results-meta">
        <span>顯示 <strong>${filtered.length}</strong> / ${categories.length} 個類別${selectedGrade !== 'all' ? ` · 年級：${escapeHtml(selectedGrade)}` : ''}</span>
        ${state.role === 'teacher' ? '<span class="badge badge-teacher">教師視角優先顯示</span>' : state.role === 'parent' ? '<span class="badge badge-parent">家長視角優先顯示</span>' : ''}
      </div>

      ${renderCardsHtml(filtered)}
    `;

    // Bind events
    container.querySelectorAll('[data-lib-role]').forEach((btn) => {
      btn.addEventListener('click', () => setRole(btn.dataset.libRole, { rerender: true }));
    });
    container.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedCatId = btn.dataset.cat;
        render();
      });
    });
    container.querySelectorAll('[data-grade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedGrade = btn.dataset.grade;
        render();
      });
    });
    container.querySelectorAll('[data-domain-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeDomain = btn.dataset.domainTab;
        render();
      });
    });
    container.querySelectorAll('[data-symptom-tag]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = btn.dataset.symptomTag;
        selectedTag = selectedTag === t ? '' : t;
        render();
      });
    });
    const toggleBtn = container.querySelector('#toggle-tag-cloud');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        showTagCloud = !showTagCloud;
        render();
      });
    }
    const clearTagBtn = container.querySelector('#clear-active-tag');
    if (clearTagBtn) {
      clearTagBtn.addEventListener('click', () => {
        selectedTag = '';
        render();
      });
    }
    const searchEl = container.querySelector('#lib-search');
    if (searchEl) {
      searchEl.addEventListener('input', (e) => {
        keyword = e.target.value;
        const pos = e.target.selectionStart;
        render();
        const next = container.querySelector('#lib-search');
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch {}
        }
      });
    }
    const resetFn = () => {
      selectedCatId = 'all';
      selectedGrade = 'all';
      selectedTag = '';
      keyword = '';
      render();
    };
    const rAll = container.querySelector('#lib-reset-all');
    if (rAll) rAll.addEventListener('click', resetFn);
    const rEmpty = container.querySelector('#lib-reset-empty');
    if (rEmpty) rEmpty.addEventListener('click', resetFn);
  }

  render();
}

function renderCategoryDetail(container, ctx, cat) {
  const { data, state, params } = ctx;
  const requestedTab = params.get('tab');
  let activeTab = requestedTab || (state.role === 'parent' ? 'home' : 'overview');
  let tier1GradeFilter = 'all';

  const tabs = [
    { id: 'overview', label: '概覽與優勢' },
    { id: 'classroom', label: '課堂三層支援' },
    { id: 'home', label: '居家支援與對話卡' },
    { id: 'assessment', label: `評估調適與紅線 (${(cat.assessmentSupport?.complianceAlerts || []).length})` },
    { id: 'referral', label: '識別轉介與資源' }
  ];

  function render() {
    const as = cat.assessmentSupport || {};
    const cs = cat.classroomStrategies || {};
    const hs = cat.homeSupport || {};
    const dd = hs.dosAndDonts || null;
    const ir = cat.identificationAndReferral || {};

    const tier1List = (cs.tier1 || []).filter(
      (st) => tier1GradeFilter === 'all' || (st.grades || []).includes(tier1GradeFilter)
    );

    const relatedScenarios = (cat.symptomTags || [])
      .map((t) => data.scenarioByTag.get(t))
      .filter(Boolean);

    container.innerHTML = `
      <div class="page-actions mb-2 no-print" style="justify-content:space-between;">
        <a href="#library" class="btn btn-outline btn-sm">${getIconSvg('arrow-left')}返回速查庫</a>
        <div class="flex-wrap-gap">
          <button type="button" id="detail-tts-btn" class="btn btn-outline btn-sm">${getIconSvg('volume')}朗讀摘要</button>
          <button type="button" id="detail-print-btn" class="btn btn-primary btn-sm">${getIconSvg('file-pdf')}製作摘要 PDF</button>
        </div>
      </div>

      <section class="detail-hero detail-print-section" style="--cat-color:${escapeAttr(cat.themeColor)};">
        <div class="detail-hero-top">
          <div class="detail-title-group">
            <span class="cat-icon-box" style="--cat-color:${escapeAttr(cat.themeColor)};">${getIconSvg(cat.icon)}</span>
            <div>
              <h1 style="margin:0;">${escapeHtml(cat.officialNameZh)}</h1>
              <p class="form-hint" style="margin:0.15rem 0 0.45rem;font-size:0.95rem;">${escapeHtml(cat.officialNameEn)}</p>
              <div class="cat-badges">
                ${render2eBadge(cat)}
                ${renderTierBadges(cat.tierGuidance?.typicalTiers)}
              </div>
            </div>
          </div>
        </div>
        ${cat.classificationNote ? `<div class="classification-note">${getIconSvg('info')} <strong>分類備註：</strong>${escapeHtml(cat.classificationNote)}</div>` : ''}
        <p class="mt-2" style="margin-bottom:0;font-size:0.92rem;color:var(--text-muted);">
          <strong>升層準則：</strong>${escapeHtml(cat.tierGuidance?.escalationCriteria || '')}
        </p>
      </section>

      <div class="subtabs no-print" role="tablist" aria-label="類別詳細內容分頁">
        ${tabs.map((t) => `
          <button type="button" class="subtab-btn" role="tab" data-detail-tab="${escapeAttr(t.id)}" aria-selected="${activeTab === t.id}">${escapeHtml(t.label)}</button>
        `).join('')}
      </div>

      <!-- 概覽與優勢 -->
      <section class="detail-tab-panel" data-print-title="概覽與優勢" ${activeTab !== 'overview' ? 'hidden' : ''}>
        <div class="grid-2 mb-2">
          <div class="card role-card-teacher">
            <h3 style="color:var(--teacher-accent);">${getIconSvg('teacher')} 給教師的重點概述</h3>
            <p style="margin:0;">${escapeHtml(cat.summaryForTeacher)}</p>
          </div>
          <div class="card role-card-parent">
            <h3 style="color:var(--parent-accent);">${getIconSvg('home')} 給家長的溫和說明</h3>
            <p style="margin:0;">${escapeHtml(cat.summaryForParent)}</p>
          </div>
        </div>

        <div class="card mb-2">
          <h3>細分類型與核心特徵</h3>
          <div class="grid-2 mt-1">
            ${(cat.subtypes || []).map((st) => `
              <div class="card-subtle">
                <h4 style="color:var(--text-main);">${escapeHtml(st.nameZh)}</h4>
                <ul style="margin-bottom:0;">
                  ${(st.keyFeatures || []).map((f) => `<li>${escapeHtml(f)}</li>`).join('')}
                </ul>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="grid-2">
          <div class="card">
            <h3>${getIconSvg('sparkles')} 常見優勢與強項</h3>
            <ul style="margin-bottom:0;">
              ${(cat.strengths || []).map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
            </ul>
          </div>
          <div class="card">
            <h3>關聯冰山表徵（點擊進入配對器）</h3>
            <div class="chip-row">
              ${relatedScenarios.map((sc) => `
                <a href="#tools/iceberg?tag=${escapeAttr(sc.tag)}" class="chip chip-sm chip-tag" style="text-decoration:none;">
                  ${escapeHtml(sc.observableBehaviour)}
                </a>
              `).join('')}
            </div>
          </div>
        </div>
      </section>

      <!-- 課堂三層支援 -->
      <section class="detail-tab-panel" data-print-title="課堂三層支援" ${activeTab !== 'classroom' ? 'hidden' : ''}>
        ${state.role !== 'parent' ? `
          <div class="card-subtle mb-2 no-print zpd-crosslink-banner">
            <div class="flex-wrap-gap" style="justify-content:space-between;align-items:center;">
              <div style="flex:1 1 260px;min-width:0;">
                <strong style="color:var(--teacher-accent);">需要為「${escapeHtml(cat.officialNameZh)}」學生設計課堂鷹架、執行技巧或成長回饋？</strong>
                <p class="form-hint" style="margin:0.15rem 0 0;">直接帶入此類別進入教學支援工具，一鍵組裝 A4 備課單或可剪裁桌卡。</p>
              </div>
              <div class="flex-wrap-gap">
                <a href="#teacher/zpd?sen=${escapeAttr(cat.id)}" class="btn btn-primary btn-sm">
                  ${getIconSvg('mountain')}開啟 ZPD 鷹架設計 →
                </a>
                <a href="#teacher/vark?panel=mi&amp;sen=${escapeAttr(cat.id)}" class="btn btn-outline btn-sm">
                  ${getIconSvg('palette')}多元智能潛能發掘 →
                </a>
                <a href="#teacher/coop?sen=${escapeAttr(cat.id)}" class="btn btn-outline btn-sm">
                  ${getIconSvg('users')}共融小組合作策略 →
                </a>
                <a href="#teacher/ef?sen=${escapeAttr(cat.id)}" class="btn btn-outline btn-sm">
                  ${getIconSvg('brain')}執行功能 EF →
                </a>
                <a href="#teacher/mindset?sen=${escapeAttr(cat.id)}" class="btn btn-outline btn-sm">
                  ${getIconSvg('sprout')}成長型思維 →
                </a>
              </div>
            </div>
          </div>
        ` : ''}
        <div class="card mb-2">
          <div class="flex-wrap-gap mb-2" style="justify-content:space-between;">
            <h3 style="margin:0;">第一層支援（全班日常優化教學）</h3>
            <div class="chip-row no-print" role="group" aria-label="篩選策略年級">
              <button type="button" class="chip chip-sm" data-t1-grade="all" aria-pressed="${tier1GradeFilter === 'all'}">全部</button>
              <button type="button" class="chip chip-sm" data-t1-grade="P1-P3" aria-pressed="${tier1GradeFilter === 'P1-P3'}">P1-P3</button>
              <button type="button" class="chip chip-sm" data-t1-grade="P4-P6" aria-pressed="${tier1GradeFilter === 'P4-P6'}">P4-P6</button>
            </div>
          </div>
          ${tier1List.length > 0 ? tier1List.map((st) => `
            <div class="strategy-card">
              <div class="strategy-meta">
                <span class="badge badge-tier">${escapeHtml(st.dimension)}</span>
                ${(st.grades || []).map((g) => `<span class="badge badge-neutral">${escapeHtml(g)}</span>`).join('')}
              </div>
              <p class="strategy-title">${escapeHtml(st.title)}</p>
              <p class="strategy-action">${escapeHtml(st.action)}</p>
            </div>
          `).join('') : `<p class="form-hint">此年級暫無獨立標註的第一層策略。</p>`}
        </div>

        <div class="grid-2">
          <div class="card">
            <h3>第二層支援（小組加強輔導）</h3>
            ${(cs.tier2 || []).map((st) => `
              <div class="strategy-card tier2">
                <p class="strategy-title">${escapeHtml(st.title)}</p>
                <p class="strategy-action">${escapeHtml(st.action)}</p>
              </div>
            `).join('')}
          </div>
          <div class="card">
            <h3>第三層支援（個別化支援 IEP）</h3>
            ${(cs.tier3 || []).map((st) => `
              <div class="strategy-card tier3">
                <p class="strategy-title">${escapeHtml(st.title)}</p>
                <p class="strategy-action">${escapeHtml(st.action)}</p>
              </div>
            `).join('')}
          </div>
        </div>
      </section>

      <!-- 居家支援與正向對話卡 -->
      <section class="detail-tab-panel" data-print-title="居家支援與正向對話" ${activeTab !== 'home' ? 'hidden' : ''}>
        ${dd ? `
          <div class="card mb-2">
            <h3 class="mb-1">正向溝通對話對比卡（Do &amp; Don't）</h3>
            <div class="dos-donts-grid">
              <div class="dd-card dd-card-do">
                <div class="dd-label">${getIconSvg('check-circle')} 建議這樣說／這樣做</div>
                <p>${escapeHtml(dd.do)}</p>
              </div>
              <div class="dd-card dd-card-dont">
                <div class="dd-label">${getIconSvg('x-circle')} 宜避免這樣說／這樣做</div>
                <p>${escapeHtml(dd.dont)}</p>
              </div>
            </div>
          </div>
        ` : ''}

        <div class="grid-2">
          <div class="card">
            <h3>${getIconSvg('book-open')} 居家功課與溫習策略</h3>
            <ul style="margin-bottom:0;">
              ${(hs.homeworkAndStudy || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
            </ul>
          </div>
          <div class="card">
            <h3>${getIconSvg('heart')} 日常生活與情緒照顧</h3>
            <ul style="margin-bottom:0;">
              ${(hs.dailyAndEmotion || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
            </ul>
          </div>
        </div>

        <div class="card-subtle mt-2 no-print flex-wrap-gap" style="justify-content:space-between;">
          <span>想為孩子製作一張專屬的溝通與冷靜支援小卡？</span>
          <div class="flex-wrap-gap">
            <a href="#tools/profile" class="btn btn-outline btn-sm">${getIconSvg('users')}一頁檔案生成器</a>
            <a href="#tools/calm" class="btn btn-primary btn-sm">${getIconSvg('heart-handshake')}冷靜計劃卡生成器</a>
          </div>
        </div>
      </section>

      <!-- 評估調適與紅線（complianceAlerts 必須置頂） -->
      <section class="detail-tab-panel" data-print-title="評估調適與合規紅線" ${activeTab !== 'assessment' ? 'hidden' : ''}>
        ${renderComplianceAlerts(as.complianceAlerts)}

        <div class="card mb-2">
          <h3>默書調適建議</h3>
          <ul style="margin-bottom:0;">
            ${(as.dictationAdjustments || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
          </ul>
        </div>

        <div class="card mb-2">
          <h3>標準評估調適項目（Standard Accommodations）</h3>
          ${(as.standardAccommodations || []).map((acc) => `
            <div class="acc-item">
              <div class="acc-item-head">
                <span class="acc-item-title">${escapeHtml(data.getSeaLabel(acc.seaCategoryId))}</span>
                ${renderAccommodationBadge(acc)}
              </div>
              <p style="margin:0;">${escapeHtml(acc.detail)}</p>
            </div>
          `).join('')}
        </div>

        <div class="card">
          <h3>豁免或另設試卷（Exemptions / Modified Papers）</h3>
          ${(as.exemptionsOrModifications || []).length > 0 ? as.exemptionsOrModifications.map((ex) => `
            <div class="acc-item">
              <div class="acc-item-head">
                <span class="acc-item-title">改動考核性質／範圍或另設試卷</span>
                ${renderAccommodationBadge(ex)}
              </div>
              <p style="margin:0;">${escapeHtml(ex.detail)}</p>
              ${ex.governanceRule ? `<div class="acc-gov-rule"><strong>治理與呈報要求：</strong>${escapeHtml(ex.governanceRule)}</div>` : ''}
            </div>
          `).join('') : `
            <p class="form-hint" style="margin:0;">此類別一般<strong>不建議直接豁免或降低課程考核要求</strong>，應優先落實上述標準評估調適，並按實際並存功能缺損由跨專業會議議決。</p>
          `}
        </div>
      </section>

      <!-- 識別轉介與資源 -->
      <section class="detail-tab-panel" data-print-title="識別轉介與官方資源" ${activeTab !== 'referral' ? 'hidden' : ''}>
        <div class="grid-2 mb-2">
          <div class="card">
            <h3>校內篩查與觀察工具</h3>
            <ul style="margin-bottom:0;">
              ${(ir.schoolScreeningTools || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
            </ul>
          </div>
          <div class="card">
            <h3>專業評估人員／轉介機構</h3>
            <ul style="margin-bottom:0;">
              ${(ir.assessmentProfessionals || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
            </ul>
          </div>
        </div>
        <div class="card">
          <h3>官方核心參考文件</h3>
          <ul>
            ${(cat.officialResources || []).map((r) => `<li>${escapeHtml(r)}</li>`).join('')}
          </ul>
          <a href="#resources" class="btn btn-outline btn-sm">${getIconSvg('external')}前往校內外資源與轉介地圖取得官方連結</a>
        </div>
      </section>
    `;

    container.querySelectorAll('[data-detail-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.detailTab;
        render();
      });
    });

    container.querySelectorAll('[data-t1-grade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tier1GradeFilter = btn.dataset.t1Grade;
        render();
      });
    });

    const ttsBtn = container.querySelector('#detail-tts-btn');
    if (ttsBtn) {
      ttsBtn.addEventListener('click', () => {
        const text = [
          cat.officialNameZh,
          cat.classificationNote || '',
          state.role === 'parent' ? cat.summaryForParent : cat.summaryForTeacher,
          (cat.assessmentSupport?.complianceAlerts || []).length
            ? `重要合規警示：${cat.assessmentSupport.complianceAlerts.join('。')}`
            : ''
        ].filter(Boolean).join('。');
        speakText(text, cat.officialNameZh);
      });
    }

    const printBtn = container.querySelector('#detail-print-btn');
    if (printBtn) {
      printBtn.addEventListener('click', () => exportScopedPdf('category-summary', { triggerButton: printBtn }));
    }
  }

  render();
}
