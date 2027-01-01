/**
 * app.js — Application Entry, Hash Router & Global Role State
 * Primary SEN Support Hub（小學全校參與融合教育支援平台）
 */

import { loadAllData, DataLoadError } from './dataLoader.js';
import { initUdlToolbar, stopSpeaking } from './udlToolbar.js';
import { escapeHtml, getIconSvg, announce } from './utils.js';

import { renderHomeView } from './views/homeView.js';
import { renderSenLibraryView } from './views/senLibraryView.js';
import { renderTeacherZoneView } from './views/teacherZoneView.js';
import { renderParentZoneView } from './views/parentZoneView.js';
import { renderToolboxView } from './views/toolboxView.js';
import { renderResourcesView } from './views/resourcesView.js';

const APP_STATE = {
  role: 'all', // 'all' | 'teacher' | 'parent'
  route: 'home',
  subRoute: '',
  params: new URLSearchParams(),
  data: null
};

const ROUTE_TITLES = {
  home: '首頁',
  library: 'SEN 支援速查庫',
  teacher: '教師專業專區',
  parent: '家長同行專區',
  tools: '互動實用工具箱',
  resources: '校內外資源與轉介地圖'
};

function parseHash() {
  const raw = window.location.hash.replace(/^#/, '') || 'home';
  const [pathPart, queryPart = ''] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const route = segments[0] || 'home';
  const subRoute = segments[1] || '';
  const params = new URLSearchParams(queryPart);
  return {
    route: ROUTE_TITLES[route] ? route : 'home',
    subRoute,
    params
  };
}

function updateNavActive(route) {
  document.querySelectorAll('.primary-nav .nav-link, .mobile-bottom-nav .mobile-nav-link').forEach((link) => {
    if (link.dataset.nav === route) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });
}

function syncRoleButtons() {
  document.documentElement.dataset.role = APP_STATE.role;
  document.querySelectorAll('[data-role-switch]').forEach((btn) => {
    btn.setAttribute('aria-pressed', btn.dataset.roleSwitch === APP_STATE.role ? 'true' : 'false');
  });
}

export function setRole(newRole, { rerender = true } = {}) {
  if (!['all', 'teacher', 'parent'].includes(newRole)) return;
  APP_STATE.role = newRole;
  syncRoleButtons();
  const labels = { all: '全部視角', teacher: '教師視角', parent: '家長視角' };
  announce(`已切換至${labels[newRole]}`);
  if (rerender && APP_STATE.data) {
    renderCurrentRoute({ keepScroll: true });
  }
}

export function navigate(hash) {
  if (window.location.hash === hash) {
    renderCurrentRoute();
  } else {
    window.location.hash = hash;
  }
}

function populateFooter(data) {
  const privacyEl = document.getElementById('footer-privacy');
  const complianceEl = document.getElementById('footer-compliance');
  const versionEl = document.getElementById('footer-version');

  if (privacyEl && data.resourcesData && data.resourcesData.privacyAndDisclaimer) {
    privacyEl.textContent = data.resourcesData.privacyAndDisclaimer;
  }
  if (complianceEl && data.senData && data.senData.complianceNotice) {
    complianceEl.textContent = data.senData.complianceNotice;
  }
  if (versionEl && data.senData) {
    versionEl.textContent = `資料庫版本 v${data.senData.schemaVersion || '1.0'}（更新：${data.senData.lastUpdated || ''}）`;
  }
}

function renderLoadError(error) {
  const main = document.getElementById('app-main');
  if (!main) return;
  const isCors = error instanceof DataLoadError && error.isProtocolError;
  main.innerHTML = `
    <div class="container">
      <section class="error-card" role="alert">
        <h1>${getIconSvg('alert')} 未能載入資料庫檔案</h1>
        <p>${escapeHtml(error.message || '讀取 ./data/ 內的 JSON 資料庫時發生錯誤。')}</p>
        ${isCors ? `
          <p><strong>原因說明：</strong>你目前可能直接雙擊開啟了 <code>index.html</code>（網址以 <code>file://</code> 開頭）。現代瀏覽器基於安全政策，會阻擋本機網頁以 <code>fetch()</code> 讀取 JSON 資料庫。</p>
          <p><strong>解決方法（任選其一）：</strong></p>
          <ol>
            <li>於專案資料夾執行以下任一本機預覽伺服器指令，然後開啟 <code>http://localhost:8080</code>：
              <code class="code-block">python3 -m http.server 8080</code>
            </li>
            <li>使用 VS Code 的「Live Server」擴充功能按「Go Live」開啟。</li>
            <li>將整個資料夾部署至 GitHub Pages、Netlify 或 Cloudflare Pages 等靜態託管平台。</li>
          </ol>
        ` : `
          <p><strong>請檢查：</strong></p>
          <ul>
            <li>確保 <code>./data/</code> 資料夾與 <code>index.html</code> 位於同一目錄，並包含以下 4 個完整檔案：<code>sen_categories.json</code>、<code>symptoms_iceberg.json</code>、<code>assessment_rules.json</code>、<code>resources_links.json</code>。</li>
            <li>如使用靜態網站託管，請確認全部檔案名稱大小寫完全一致。</li>
          </ul>
        `}
        <button type="button" class="btn btn-primary" onclick="window.location.reload()">
          ${getIconSvg('refresh')}重新載入頁面
        </button>
      </section>
    </div>
  `;
}

function renderCurrentRoute({ keepScroll = false } = {}) {
  const main = document.getElementById('app-main');
  if (!main || !APP_STATE.data) return;

  // Stop speech automatically on route change
  stopSpeaking();

  const parsed = parseHash();
  APP_STATE.route = parsed.route;
  APP_STATE.subRoute = parsed.subRoute;
  APP_STATE.params = parsed.params;

  updateNavActive(APP_STATE.route);
  main.dataset.zone = APP_STATE.route === 'teacher' ? 'teacher' : APP_STATE.route === 'parent' ? 'parent' : 'default';
  document.title = `${ROUTE_TITLES[APP_STATE.route]}｜小學全校參與融合教育支援平台`;

  const ctx = {
    data: APP_STATE.data,
    state: APP_STATE,
    subRoute: APP_STATE.subRoute,
    params: APP_STATE.params,
    setRole,
    navigate
  };

  main.innerHTML = '';
  const container = document.createElement('div');
  container.className = 'container';
  main.appendChild(container);

  switch (APP_STATE.route) {
    case 'home':
      renderHomeView(container, ctx);
      break;
    case 'library':
      renderSenLibraryView(container, ctx);
      break;
    case 'teacher':
      renderTeacherZoneView(container, ctx);
      break;
    case 'parent':
      renderParentZoneView(container, ctx);
      break;
    case 'tools':
      renderToolboxView(container, ctx);
      break;
    case 'resources':
      renderResourcesView(container, ctx);
      break;
    default:
      renderHomeView(container, ctx);
  }

  if (!keepScroll) {
    window.scrollTo({ top: 0, behavior: 'auto' });
    main.focus({ preventScroll: true });
  }
}

async function bootstrap() {
  initUdlToolbar();
  syncRoleButtons();

  // Wire persistent role switcher
  document.querySelectorAll('[data-role-switch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setRole(btn.dataset.roleSwitch, { rerender: true });
    });
  });

  window.addEventListener('hashchange', () => renderCurrentRoute());

  try {
    APP_STATE.data = await loadAllData();
    populateFooter(APP_STATE.data);
    if (!window.location.hash) {
      window.history.replaceState(null, '', '#home');
    }
    renderCurrentRoute();
  } catch (err) {
    console.error('[Primary SEN Support Hub] Data load error:', err);
    renderLoadError(err);
  }
}

bootstrap();
