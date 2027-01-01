/**
 * toolboxView.js — 互動實用工具箱
 * Hosts 4 tools via sub-tabs:
 *   - iceberg: 冰山原則策略配對器
 *   - profile: 一頁檔案（One Page Profile）線上生成器
 *   - calm: 以人為本冷靜計劃卡生成器
 *   - checklist: 擬卷與評估調適核對清單
 */

import { escapeHtml, escapeAttr, getIconSvg } from '../utils.js';
import { renderIcebergMatcher } from '../tools/icebergMatcher.js';
import { renderOnePageProfile } from '../tools/onePageProfile.js';
import { renderCalmPlanCard } from '../tools/calmPlanCard.js';
import { renderPaperChecklist } from '../tools/assessmentTools.js';

const TOOL_TABS = [
  { id: 'iceberg', label: '冰山原則策略配對器', icon: 'compass' },
  { id: 'profile', label: '一頁檔案生成器 (A4)', icon: 'users' },
  { id: 'calm', label: '冷靜計劃卡生成器', icon: 'heart-handshake' },
  { id: 'checklist', label: '擬卷無障礙核對清單', icon: 'clipboard' }
];

export function renderToolboxView(container, ctx) {
  const { subRoute, params } = ctx;
  const activeTool = TOOL_TABS.some((t) => t.id === subRoute) ? subRoute : 'iceberg';

  container.innerHTML = `
    <div class="page-header no-print">
      <div class="page-header-copy">
        <h1>互動實用工具箱</h1>
        <p class="page-subtitle">所有工具均於純本機瀏覽器即時運行，無須登入、不上傳資料，支援一鍵列印成清晰的 A4 或書桌小卡。</p>
      </div>
    </div>

    <div class="subtabs no-print" role="tablist" aria-label="工具箱切換">
      ${TOOL_TABS.map((t) => `
        <a href="#tools/${escapeAttr(t.id)}" class="subtab-btn ${activeTool === t.id ? 'active' : ''}" role="tab" aria-selected="${activeTool === t.id}">
          ${getIconSvg(t.icon)}${escapeHtml(t.label)}
        </a>
      `).join('')}
    </div>

    <div id="toolbox-mount"></div>
  `;

  const mount = container.querySelector('#toolbox-mount');
  switch (activeTool) {
    case 'iceberg':
      renderIcebergMatcher(mount, ctx, params.get('tag') || '');
      break;
    case 'profile':
      renderOnePageProfile(mount, ctx);
      break;
    case 'calm':
      renderCalmPlanCard(mount, ctx);
      break;
    case 'checklist':
      renderPaperChecklist(mount, ctx, { showSignOff: true });
      break;
    default:
      renderIcebergMatcher(mount, ctx, '');
  }
}
