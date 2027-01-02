/**
 * homeView.js — 首頁（角色分流、全校參與五大原則、6 個常見情景快捷鍵）
 */

import { escapeHtml, escapeAttr, getIconSvg } from '../utils.js';

const FIVE_PRINCIPLES = [
  { num: '1', title: '及早識別', desc: '透過小一觀察、量表及日常表現，儘早察覺學生的學習或適應需要。' },
  { num: '2', title: '及早支援', desc: '無須等待診斷標籤，即時於第一層課堂啟動無障礙設計與調適。' },
  { num: '3', title: '全校參與', desc: '融合教育是全校責任，由管理層、班主任、科任至支援團隊攜手同行。' },
  { num: '4', title: '家校合作', desc: '建立雙向互信與一致的溝通語言，讓課堂與居家支援彼此呼應。' },
  { num: '5', title: '跨界別協作', desc: '與教育心理學家、言語治療師、醫護及社區機構緊密協作跟進。' }
];

const QUICK_SCENARIOS = [
  { tag: 'writing_avoidance', shortTitle: '逃避書寫・停筆慢抄' },
  { tag: 'dictation_difficulty', shortTitle: '默書溫極忘記・漏字' },
  { tag: 'distractible', shortTitle: '容易分心・難以專注' },
  { tag: 'transition_meltdown', shortTitle: '轉堂或突變・情緒失控' },
  { tag: 'missed_verbal_instruction', shortTitle: '聽漏口頭指示・答非所問' },
  { tag: 'high_oral_low_written', shortTitle: '口頭出色・紙筆落差大 (2E)' }
];

export function renderHomeView(container, ctx) {
  const { data, setRole, navigate } = ctx;
  const catCount = (data.senData.categories || []).length;
  const scenarioCount = (data.icebergData.scenarios || []).length;

  const shortcutCards = QUICK_SCENARIOS.map((item) => {
    const sc = data.scenarioByTag.get(item.tag);
    const dom = sc ? data.domainById.get(sc.domain) : null;
    if (!sc) return '';
    return `
      <a href="#library?tag=${escapeAttr(item.tag)}" class="scenario-shortcut-card">
        <span class="scenario-shortcut-domain">${escapeHtml(dom ? dom.labelZh : '常見情景')}</span>
        <p class="scenario-shortcut-text">${escapeHtml(item.shortTitle)}</p>
        <span class="scenario-shortcut-cta">點選篩選對應表徵與策略 ${getIconSvg('arrow-right')}</span>
      </a>
    `;
  }).join('');

  container.innerHTML = `
    <section class="hero-panel" aria-labelledby="home-hero-title">
      <span class="hero-eyebrow">${getIconSvg('heart-handshake')} 香港小學融合教育・無障礙共融平台</span>
      <h1 id="home-hero-title" class="hero-title">每位孩子都值得被看見、被理解、被支持</h1>
      <p class="hero-lead">
        整合官方 9 大特殊教育需要（SEN）類別與雙重特殊資優（2E）指引（共 ${catCount} 類・${scenarioCount} 個冰山觀察表徵）、評估調適紅線及即時 PDF 製作工具。純本機瀏覽器運行，嚴守<strong>零學生個人資料（Zero PII）</strong>原則。
      </p>

      <div class="role-entry-grid">
        <button type="button" class="role-cta-card role-cta-teacher" id="home-btn-teacher">
          <span class="role-cta-icon">${getIconSvg('teacher')}</span>
          <span class="role-cta-title">我是教師</span>
          <p class="role-cta-desc">三大任務主軸：日常教學與活動（含 ZPD 鷹架、VARK 多感官、合作學習、5 科分層及全校活動共融）、行為・溝通（含執行功能 EF 與成長型思維），以及評估合規工具。</p>
          <span class="role-cta-arrow">進入教師專業專區 ${getIconSvg('arrow-right')}</span>
        </button>

        <button type="button" class="role-cta-card role-cta-parent" id="home-btn-parent">
          <span class="role-cta-icon">${getIconSvg('home')}</span>
          <span class="role-cta-title">我是家長</span>
          <p class="role-cta-desc">以溫和易讀方式查看居家功課支援、正向對話卡、與學校溝通話術庫、家校協作時間軸及銜接注意事項。</p>
          <span class="role-cta-arrow">進入家長視角與同行專區 ${getIconSvg('arrow-right')}</span>
        </button>
      </div>
    </section>

    <section class="section-block" aria-labelledby="principles-heading">
      <div class="section-heading">
        <div>
          <h2 id="principles-heading">全校參與融合教育五大原則</h2>
          <p>以「三層支援模式」及「以人為本」理念，照顧每位學生的學習多樣性。</p>
        </div>
        <a href="#resources" class="btn btn-outline btn-sm">查看校內外資源與轉介地圖</a>
      </div>
      <div class="grid-5">
        ${FIVE_PRINCIPLES.map((p) => `
          <div class="principle-card">
            <span class="principle-num" aria-hidden="true">${p.num}</span>
            <h3>${escapeHtml(p.title)}</h3>
            <p>${escapeHtml(p.desc)}</p>
          </div>
        `).join('')}
      </div>
    </section>

    <section class="section-block" aria-labelledby="shortcuts-heading">
      <div class="section-heading">
        <div>
          <h2 id="shortcuts-heading">6 個常見情景快捷鍵</h2>
          <p>不知道孩子屬於哪一類？直接點選日常觀察到的表現，立即跳轉並篩選對應表徵與支援策略。</p>
        </div>
        <a href="#tools/iceberg" class="btn btn-secondary btn-sm">${getIconSvg('compass')}打開完整冰山配對器 (40 項)</a>
      </div>
      <div class="grid-3">${shortcutCards}</div>
    </section>

    <section class="section-block" aria-labelledby="toolbox-preview-heading">
      <div class="section-heading">
        <div>
          <h2 id="toolbox-preview-heading">互動實用工具箱（即開即用・一鍵製作 PDF）</h2>
          <p>所有個人化卡面僅於本機瀏覽器即時生成 PDF，關閉分頁即自動清除。</p>
        </div>
      </div>
      <div class="grid-3">
        <a href="#teacher/ef" class="tool-mini-card">
          <strong>${getIconSvg('brain')} 執行功能 EF 支援（Dawson &amp; Guare / Barkley）</strong>
          <span>12 項課堂快檢、24 項環境減負與訓練策略，及 4 張可剪裁書桌檢核卡。</span>
        </a>
        <a href="#teacher/mindset" class="tool-mini-card">
          <strong>${getIconSvg('sprout')} 成長型思維讚賞與抗逆（Carol Dweck）</strong>
          <span>16 組粵語讚賞轉換卡（附朗讀）、8 項微練習，及「仲未 Yet」班級海報／隨身卡。</span>
        </a>
        <a href="#teacher/coop" class="tool-mini-card">
          <strong>${getIconSvg('users')} 合作學習與共融小組（Kagan / J&amp;J）</strong>
          <span>五大要素檢核、12 種結構化合作策略及 A4 一頁 4 張粵語角色桌卡。</span>
        </a>
        <a href="#teacher/vark" class="tool-mini-card">
          <strong>${getIconSvg('eye')} 多感官 (VARK/OG) 與多元智能</strong>
          <span>12 項觀察快測、16 項 OG 四感官語文操練及 8 大智能 A4 作業選單生成器。</span>
        </a>
        <a href="#teacher/zpd" class="tool-mini-card">
          <strong>${getIconSvg('mountain')} ZPD 近側發展區鷹架設計</strong>
          <span>3 區間定位器、5 級提示撤架階梯與 32 項 GRR 策略，匯出 Zero-PII A4 設計單。</span>
        </a>
        <a href="#teacher/activities" class="tool-mini-card">
          <strong>${getIconSvg('trophy')} 非學術與全校活動共融（5 大場景）</strong>
          <span>涵蓋體育課與陸運會、視藝、音樂集會、旅行及小息午膳，附安全紅線與零成本貼士。</span>
        </a>
        <a href="#teacher/subject" class="tool-mini-card">
          <strong>${getIconSvg('layers')} 學科分層調適（5 科）</strong>
          <span>涵蓋中、英、數、小學人文科及科學科，支援 VARK 感官篩選，一鍵匯出 A4 備課單 PDF 或複製純文字。</span>
        </a>
        <a href="#teacher/dictation" class="tool-mini-card">
          <strong>${getIconSvg('edit')} 默書調適方案生成器</strong>
          <span>中英文獨立策略庫、動態切換綠／琥珀合規徽章，一鍵製作家校配合單 PDF。</span>
        </a>
        <a href="#teacher/crisis" class="tool-mini-card">
          <strong>${getIconSvg('bolt')} 課堂突發 30 秒應對卡</strong>
          <span>9 大高頻場景粵語金句秒讀，附 A4 一頁 4 張小卡 PDF 與無 PII ABC 速記表。</span>
        </a>
        <a href="#tools/profile" class="tool-mini-card">
          <strong>${getIconSvg('users')} 一頁檔案（One Page Profile）</strong>
          <span>內置可愛 SVG 頭像與 VARK 學習偏好徽章，右側即時預覽並一鍵製作下載 A4 PDF。</span>
        </a>
        <a href="#tools/calm" class="tool-mini-card">
          <strong>${getIconSvg('heart-handshake')} 以人為本冷靜計劃卡</strong>
          <span>支援切換「A4 牆貼版」或「書桌摺疊小卡版（一頁 2 張）」，一鍵匯出 PDF 保留柔和色塊。</span>
        </a>
      </div>
    </section>
  `;

  container.querySelector('#home-btn-teacher').addEventListener('click', () => {
    setRole('teacher', { rerender: false });
    navigate('#teacher');
  });
  container.querySelector('#home-btn-parent').addEventListener('click', () => {
    setRole('parent', { rerender: false });
    navigate('#parent');
  });
}
