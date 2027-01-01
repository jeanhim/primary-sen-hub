/**
 * parentZoneView.js — 家長同行專區
 * Warm, approachable interface for homework support, Do & Don't cards,
 * annual home-school timeline, and P1 / Pre-S1 transition guidance.
 */

import { escapeHtml, escapeAttr, getIconSvg, render2eBadge } from '../utils.js';
import { renderCommunicationScripts } from '../tools/communicationScripts.js';

const HOMEWORK_MOUNTAIN_STEPS = [
  { num: '第一步', title: '看清「整座山」', desc: '先將今晚全部功課列成清單，讓孩子選出最容易起步的一項先完成，減少不知從何入手的焦慮。' },
  { num: '第二步', title: '拆細成 10 分鐘小段', desc: '用視覺計時器分段工作（如做 10–15 分鐘、休息 3 分鐘），每完成一小段就打勾建立成功感。' },
  { num: '第三步', title: '多感官溫習代替死背', desc: '用顏色筆標示部首與重點、口頭講解或小遊戲認默，減少機械罰抄及親子衝突。' },
  { num: '第四步', title: '具體讚賞「過程」', desc: '讚賞孩子的努力與嘗試（如「你今日自己打開了書包開始做第一題」），而非只看分數對錯。' }
];

export function renderParentZoneView(container, ctx) {
  const { data, subRoute } = ctx;
  const categories = data.senData.categories || [];
  const timeline = data.resourcesData.schoolBasedSupportTemplate?.annualHomeSchoolTimeline || [];
  const reminders = data.assessmentRules.exemptionAndSspaRules?.governanceAndTransitionReminders || [];

  let activeCatFilter = 'all';

  function renderSubNav() {
    const isComm = subRoute === 'communication';
    const isTime = subRoute === 'timeline';
    const isTrans = subRoute === 'transition';
    return `
      <div class="page-header no-print">
        <div class="page-header-copy">
          <h1>家長同行專區</h1>
          <p class="page-subtitle">陪伴孩子成長不需要完美，只需多一份理解與合適的方法。這裡整理了溫和實用的居家策略、家校合作時間軸、銜接注意事項及溝通話術。</p>
        </div>
        <div class="page-actions">
          <a href="#parent/communication" class="btn btn-secondary btn-sm">${getIconSvg('message-circle')}與學校溝通話術</a>
          <a href="#tools/profile" class="btn btn-outline btn-sm">${getIconSvg('users')}製作一頁檔案</a>
          <a href="#tools/calm" class="btn btn-primary btn-sm">${getIconSvg('heart-handshake')}製作冷靜計劃卡</a>
        </div>
      </div>

      <div class="subtabs no-print" role="navigation" aria-label="家長專區快速導覽">
        <a href="#parent/homework" class="subtab-btn ${!isComm && !isTime && !isTrans ? 'active' : ''}">${getIconSvg('mountain')}居家功課與正向對話</a>
        <a href="#parent/communication" class="subtab-btn ${isComm ? 'active' : ''}">${getIconSvg('message-circle')}與學校正向溝通話術</a>
        <a href="#parent/timeline" class="subtab-btn ${isTime ? 'active' : ''}">全年家校協作時間軸</a>
        <a href="#parent/transition" class="subtab-btn ${isTrans ? 'active' : ''}">幼小及升中銜接（Pre-S1 HKAT）</a>
      </div>
    `;
  }

  function render() {
    if (subRoute === 'communication') {
      container.innerHTML = `${renderSubNav()}<div id="parent-comm-mount"></div>`;
      renderCommunicationScripts(container.querySelector('#parent-comm-mount'), ctx, 'parent');
      return;
    }

    const shownCats = activeCatFilter === 'all'
      ? categories
      : categories.filter((c) => c.id === activeCatFilter);

    container.innerHTML = `
      ${renderSubNav()}

      <!-- 登越功課山 -->
      <section class="section-block" id="sec-homework">
        <div class="section-heading">
          <div>
            <h2>「登越功課山」四步小秘訣</h2>
            <p>把龐大的功課量拆成看得到、做得到的小台階，保護親子關係與學習動機。</p>
          </div>
        </div>
        <div class="mountain-steps">
          ${HOMEWORK_MOUNTAIN_STEPS.map((st) => `
            <div class="mountain-step">
              <div class="mountain-step-num">${escapeHtml(st.num)}</div>
              <h3 style="font-size:1rem;">${escapeHtml(st.title)}</h3>
              <p style="font-size:0.88rem;margin:0;color:var(--text-muted);">${escapeHtml(st.desc)}</p>
            </div>
          `).join('')}
        </div>
      </section>

      <!-- 按常見需要檢視 Do & Don't 正向對話卡 -->
      <section class="section-block">
        <div class="section-heading">
          <div>
            <h2>正向溝通對話卡與居家策略精選</h2>
            <p>點選不同支援範疇，即時對照「建議多說」與「避免說」的日常回應。</p>
          </div>
        </div>

        <div class="chip-row mb-2" role="group" aria-label="按類別篩選家長對話卡">
          <button type="button" class="chip chip-sm" data-pcat="all" aria-pressed="${activeCatFilter === 'all'}">全部顯示 (10)</button>
          ${categories.map((c) => `
            <button type="button" class="chip chip-sm" data-pcat="${escapeAttr(c.id)}" aria-pressed="${activeCatFilter === c.id}">
              <span class="chip-dot" style="background:${escapeAttr(c.themeColor)};" aria-hidden="true"></span>
              ${escapeHtml(c.officialNameZh)}
            </button>
          `).join('')}
        </div>

        <div class="grid-2">
          ${shownCats.map((cat) => {
            const dd = cat.homeSupport?.dosAndDonts || null;
            return `
              <article class="card" style="border-top:4px solid ${escapeAttr(cat.themeColor)};">
                <div class="flex-wrap-gap mb-1" style="justify-content:space-between;">
                  <div class="flex-wrap-gap">
                    <span class="cat-icon-box" style="--cat-color:${escapeAttr(cat.themeColor)};width:38px;height:38px;">${getIconSvg(cat.icon)}</span>
                    <h3 style="margin:0;">${escapeHtml(cat.officialNameZh)}</h3>
                  </div>
                  ${render2eBadge(cat)}
                </div>
                <p style="font-size:0.92rem;color:var(--text-muted);">${escapeHtml(cat.summaryForParent)}</p>

                ${dd ? `
                  <div class="dos-donts-grid mb-2">
                    <div class="dd-card dd-card-do">
                      <div class="dd-label">${getIconSvg('check-circle')} 建議這樣說／做</div>
                      <p style="font-size:0.89rem;">${escapeHtml(dd.do)}</p>
                    </div>
                    <div class="dd-card dd-card-dont">
                      <div class="dd-label">${getIconSvg('x-circle')} 宜避免這樣說／做</div>
                      <p style="font-size:0.89rem;">${escapeHtml(dd.dont)}</p>
                    </div>
                  </div>
                ` : ''}

                <h4 style="font-size:0.9rem;color:var(--primary);">功課與溫習</h4>
                <ul style="font-size:0.88rem;">
                  ${(cat.homeSupport?.homeworkAndStudy || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
                </ul>
                <h4 style="font-size:0.9rem;color:var(--parent-accent);">日常與情緒照顧</h4>
                <ul style="font-size:0.88rem;margin-bottom:0.65rem;">
                  ${(cat.homeSupport?.dailyAndEmotion || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
                </ul>
                <a href="#library/${escapeAttr(cat.id)}?tab=home" class="btn btn-outline btn-sm">查看完整支援頁面 ${getIconSvg('arrow-right')}</a>
              </article>
            `;
          }).join('')}
        </div>
      </section>

      <!-- 全年家校協作時間軸 -->
      <section class="section-block" id="sec-timeline">
        <div class="section-heading">
          <div>
            <h2>全年家校協作時間軸</h2>
            <p>了解學校在每個學期階段的支援與溝通安排，提前與班主任及學生支援組配合。</p>
          </div>
        </div>
        <div class="timeline">
          ${timeline.map((item) => `
            <div class="timeline-item">
              <span class="timeline-period">${escapeHtml(item.period)}</span>
              <p style="margin:0;">${escapeHtml(item.milestone)}</p>
            </div>
          `).join('')}
        </div>
      </section>

      <!-- 幼小及小六升中轉銜備忘 -->
      <section class="section-block" id="sec-transition">
        <div class="section-heading">
          <div>
            <h2>幼小銜接與小六升中（Pre-S1 HKAT）注意事項</h2>
            <p>重要評估安排與跨階段轉銜提醒，協助孩子平穩過渡。</p>
          </div>
        </div>
        <div class="grid-2 mb-2">
          <div class="card">
            <h3>${getIconSvg('sprout')} 幼小銜接（準小一／小一）</h3>
            <ul style="margin-bottom:0;">
              <li>開學前歡迎透過「一頁檔案」分享孩子的興趣、強項及安撫小秘訣（無須提供敏感私隱於本網站）。</li>
              <li>若孩子有學前評估摘要或幼稚園轉銜資料，請透過學校正式保密渠道交予學生支援組，以利於 10 月下旬前制定「幼小銜接支援概要」。</li>
              <li>12 月至 1 月學校會進行小一《學習情況量表》觀察，及早識別並安排支援小組。</li>
            </ul>
          </div>
          <div class="card">
            <h3>${getIconSvg('compass')} 小六升中（Pre-S1 HKAT 銜接）</h3>
            <ul style="margin-bottom:0;">
              <li><strong>關鍵期限：</strong>中學學位分配結果公布當日或之前，小學須填妥「中一入學前香港學科測驗（Pre-S1 HKAT）」特別安排表格交家長轉交獲派中學。</li>
              <li>小學呈分試以標準評估調適為主（不影響評估性質，成績表不宜註明）；如涉及豁免卷別須提前經跨專業會議議決並簽署同意書。</li>
              <li>家長可主動向獲派中學的 SENCO 分享孩子的有效學習方法，延續升中支援。</li>
            </ul>
          </div>
        </div>
        <div class="card-subtle">
          <h4 class="mb-1">其他法定評估與家長知情權提醒</h4>
          <ul style="margin-bottom:0;">
            ${reminders.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}
          </ul>
        </div>
      </section>
    `;

    container.querySelectorAll('[data-pcat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCatFilter = btn.dataset.pcat;
        render();
      });
    });

    if (subRoute === 'timeline') {
      const el = container.querySelector('#sec-timeline');
      if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40);
    } else if (subRoute === 'transition') {
      const el = container.querySelector('#sec-transition');
      if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40);
    }
  }

  render();
}
