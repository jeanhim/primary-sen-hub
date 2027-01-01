/**
 * resourcesView.js — 校內外資源與轉介地圖
 * Conditionally renders schoolBasedSupportTemplate ONLY when displaySchoolSection === true.
 * All external links carry target="_blank" rel="noopener noreferrer".
 * Hotlines provide tel: click-to-dial links.
 */

import { escapeHtml, escapeAttr, getIconSvg, sanitizeTelHref } from '../utils.js';

export function renderResourcesView(container, ctx) {
  const res = ctx.data.resourcesData || {};
  const school = res.schoolBasedSupportTemplate || {};
  const portals = res.officialPortalsAndGuidelines || [];
  const medical = res.assessmentAndMedicalServices || [];
  const hotlines = res.officialInquiryHotlines || [];

  let audienceFilter = 'all';

  function render() {
    const filteredPortals = portals.filter((p) => {
      if (audienceFilter === 'all') return true;
      return (p.audience || []).includes(audienceFilter);
    });

    container.innerHTML = `
      <div class="page-header">
        <div class="page-header-copy">
          <h1>校內外資源與轉介地圖</h1>
          <p class="page-subtitle">彙整官方融合教育核心平台、評估及醫療轉介渠道與常用查詢熱線（所有外部連結均於新分頁安全開啟）。</p>
        </div>
      </div>

      ${school.displaySchoolSection === true ? `
        <section class="school-banner" aria-labelledby="school-section-title">
          <div class="flex-wrap-gap mb-1" style="justify-content:space-between;">
            <div>
              <span class="badge badge-tier mb-1">本校融合教育支援團隊</span>
              <h2 id="school-section-title" style="margin:0;">${escapeHtml(school.schoolNameZh || '')}</h2>
            </div>
            ${school.editableNote ? `<span class="badge badge-neutral" style="max-width:440px;white-space:normal;">${escapeHtml(school.editableNote)}</span>` : ''}
          </div>
          <p class="mt-1">${escapeHtml(school.inclusivePolicySummary || '')}</p>

          <div class="grid-3 mt-2">
            ${(school.teamContacts || []).map((tc) => `
              <div class="contact-card">
                <span class="contact-role">${escapeHtml(tc.role)}</span>
                <span class="contact-name">${escapeHtml(tc.name)}</span>
                <p class="contact-scope">${escapeHtml(tc.scope)}</p>
                ${tc.phone ? `<span class="contact-meta">${getIconSvg('phone')} ${escapeHtml(tc.phone)}</span>` : ''}
                ${tc.email ? `<span class="contact-meta">電郵：${escapeHtml(tc.email)}</span>` : ''}
              </div>
            `).join('')}
          </div>
        </section>
      ` : ''}

      <section class="section-block" aria-labelledby="portals-heading">
        <div class="section-heading">
          <div>
            <h2 id="portals-heading">官方平台、法例與核心指引</h2>
            <p>教育局、平機會及考評局發布的最新正式參考文件。</p>
          </div>
          <div class="chip-row" role="group" aria-label="篩選對象">
            <button type="button" class="chip chip-sm" data-aud="all" aria-pressed="${audienceFilter === 'all'}">全部</button>
            <button type="button" class="chip chip-sm" data-aud="teacher" aria-pressed="${audienceFilter === 'teacher'}">教師適用</button>
            <button type="button" class="chip chip-sm" data-aud="parent" aria-pressed="${audienceFilter === 'parent'}">家長適用</button>
          </div>
        </div>

        <div class="grid-2">
          ${filteredPortals.map((item) => `
            <article class="resource-card">
              <div class="flex-wrap-gap" style="justify-content:space-between;">
                <span class="badge badge-conditional">${escapeHtml(item.category)}</span>
                <div class="flex-wrap-gap">
                  ${(item.audience || []).map((a) => `<span class="badge ${a === 'teacher' ? 'badge-teacher' : 'badge-parent'}">${a === 'teacher' ? '教師' : '家長'}</span>`).join('')}
                </div>
              </div>
              <h3>${escapeHtml(item.nameZh)}</h3>
              <p>${escapeHtml(item.description)}</p>
              <div class="resource-card-foot">
                <a href="${escapeAttr(item.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">
                  前往官方網站 ${getIconSvg('external')}
                </a>
              </div>
            </article>
          `).join('')}
        </div>
      </section>

      <section class="section-block" aria-labelledby="medical-heading">
        <div class="section-heading">
          <div>
            <h2 id="medical-heading">評估、醫療與專業校外支援服務</h2>
            <p>衛生署、醫院管理局及專業支援機構轉介資訊（轉介前一般須取得家長書面同意）。</p>
          </div>
        </div>

        <div class="grid-2">
          ${medical.map((srv) => `
            <article class="resource-card">
              <span class="badge badge-standard" style="align-self:flex-start;">${escapeHtml(srv.agency)}</span>
              <h3>${escapeHtml(srv.nameZh)}</h3>
              <p style="font-size:0.86rem;color:var(--text-body);"><strong>服務對象：</strong>${escapeHtml(srv.target)}</p>
              <p>${escapeHtml(srv.description)}</p>
              <div class="resource-card-foot">
                <a href="${escapeAttr(srv.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">
                  了解詳情 ${getIconSvg('external')}
                </a>
              </div>
            </article>
          `).join('')}
        </div>
      </section>

      <section class="section-block" aria-labelledby="hotlines-heading">
        <div class="section-heading">
          <div>
            <h2 id="hotlines-heading">官方查詢熱線（共 ${hotlines.length} 條）</h2>
            <p>使用手機瀏覽時，點選號碼按鈕即可一鍵撥號。</p>
          </div>
        </div>

        <div class="grid-2">
          ${hotlines.map((hl) => {
            const telHref = sanitizeTelHref(hl.phone);
            return `
              <div class="hotline-card">
                <div>
                  <div class="hotline-dept">${escapeHtml(hl.department)}</div>
                  <div class="hotline-topic">${escapeHtml(hl.topic)}</div>
                </div>
                <a href="${escapeAttr(telHref)}" class="btn btn-primary btn-sm" aria-label="撥打 ${escapeAttr(hl.department)} 電話 ${escapeAttr(hl.phone)}">
                  ${getIconSvg('phone')}${escapeHtml(hl.phone)}
                </a>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;

    container.querySelectorAll('[data-aud]').forEach((btn) => {
      btn.addEventListener('click', () => {
        audienceFilter = btn.dataset.aud;
        render();
      });
    });
  }

  render();
}
