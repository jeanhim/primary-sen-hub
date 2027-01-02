# 小學全校參與融合教育支援平台（Primary SEN Support Hub）

專為香港小學教師及家長而設的無障礙純前端融合教育支援網站，涵蓋官方 9 大特殊教育需要（SEN）類別與雙重特殊資優（2E）指引、冰山原則策略配對及純本機即時 PDF 製作工具。

## 核心原則

- **純前端靜態應用程式**：無後端伺服器、無外部資料庫、無雲端上傳。
- **零學生個人資料（Zero PII）**：嚴格遵守香港《個人資料（私隱）條例》。互動工具（一頁檔案、冷靜計劃卡）僅於瀏覽器記憶體即時運算，關閉分頁即自動清除，預設**不寫入** `localStorage`（`localStorage` 僅保存外觀與朗讀語速偏好）。
- **資料庫唯讀保護**：`./data/` 目錄下原有的 4 個正式 JSON 資料庫檔案（`sen_categories.json`、`symptoms_iceberg.json`、`assessment_rules.json`、`resources_links.json`）維持原始內容零修改，新增資料獨立存放於 `./data/teacher_toolkits.json`、`./data/communication_scripts.json`、`./data/inclusive_activities.json`、`./data/vark_strategies.json`、`./data/zpd_scaffolding.json`、`./data/multisensory_mi.json`、`./data/cooperative_learning.json`、`./data/executive_functioning.json` 與 `./data/growth_mindset.json`，前端皆以 `fetch('./data/xxx.json', { cache: 'no-cache' })` 唯讀載入。

## 主要功能

- **全局無障礙閱讀工具列（UDL Bar）**：字體縮放（100% / 115% / 130%）、行距切換（1.6 / 1.9 / 2.2）、視覺主題（純白 / 護眼象牙色 `#FBF8F1` / 高對比黑底黃字）、粵語語音朗讀（優先 `zh-HK`，手機與直向平板自動收合精簡）。
- **六大模組**：首頁分流、SEN 支援速查庫（三軌篩選＋10 類完整詳情，教師視角附 ZPD／多元智能／合作學習／執行功能 EF／成長型思維一鍵跳轉）、**教師專業專區（3 大任務主軸兩層切換：日常教學與活動 6 項／行為・溝通與交接 4 項「執行功能 EF 支援／成長型思維讚賞與抗逆／30 秒突發應對卡＋ABC 表／家校面談話術庫 8 景」／評估與考務合規 4 項）**、**家長同行專區（含與學校正向溝通話術庫 6 景）**、互動實用工具箱、校內外資源與轉介地圖（含 5 條 `tel:` 熱線）。
- **互動與 PDF 製作工具（共 20 種版式，純本機生成，保留系統列印作備選）**：書桌執行技巧檢核卡 PDF（A4 一頁 4 張虛線剪裁）、EF 課堂支援計劃單 PDF（Zero PII，A4 PDF／複製）、成長型思維「仲未（Yet）」班級海報 PDF（A4 牆貼版）、教師成長型讚賞隨身卡 PDF（A4 一頁 4 張）、共融小組角色桌卡 PDF（A4 一頁 4 張虛線剪裁＋粵語協作句式）、合作學習教師設計單 PDF（A4）、多元智能作業選單 Choice Board PDF（`2×2` / `3×2` 學生版 A4）、ZPD 課堂鷹架設計單 PDF（Zero PII，A4 PDF／一鍵複製純文字）、一課多感官（VARK / UDL）備課單 PDF（Zero PII）、活動共融預案與安全檢核單 PDF（Zero PII）、雙向家校面談 3 分鐘準備單 PDF（Zero PII）、學科備課調適單 PDF（A4 PDF／一鍵複製純文字）、家校默書配合單 PDF（動態綠／琥珀合規徽章）、教師應急小卡 PDF（A4 一頁 4 張）、ABC 行為觀察速記表 PDF（Zero PII）、冰山原則策略配對器、一頁檔案（One Page Profile，支援可選 VARK 偏好徽章）A4 PDF 生成器、冷靜計劃卡 PDF 生成器（A4 牆貼版 / 書桌摺疊小卡一頁 2 張）、擬卷無障礙 11 項核對清單簽核版 PDF。
- **強制合規徽章**：自動標示 `2e` 非獨立分類紫色徽章、標準評估調適綠色徽章、豁免／另設試卷琥珀色警示徽章，並於評估分頁頂部以紅色左框警示卡呈現合規紅線。

## 本機預覽

請勿直接雙擊開啟 `index.html`（瀏覽器 `file://` 會阻擋 `fetch()` 讀取本地 JSON）。請於專案根目錄執行：

```bash
python3 -m http.server 8080
```

然後於瀏覽器開啟 `http://localhost:8080`。

## 部署至 Cloudflare（Workers & Pages Git 連動）

本儲存庫已內置 `wrangler.jsonc`、`_headers` 及 `.assetsignore`：

1. 登入 Cloudflare Dashboard → **Workers & Pages** → **Create** → **Import a repository**。
2. 選擇 `jeanhim/primary-sen-hub`（分支 `main`）。
3. 確認部署設定自動讀取 `wrangler.jsonc`（Static Assets 目錄 `.`，無需 build 指令）。
4. 完成首次部署後，每次推送至 `main` 分支即會自動更新。

亦可直接部署至 GitHub Pages、Netlify 或 Cloudflare Pages（全站採用相對路徑 `./`，支援子路徑部署）。

## 品質檢查

可於本機執行以下指令快速驗證全部檔案：

- **ES6 模組語法**：`for f in js/*.js js/views/*.js js/tools/*.js; do node --check --input-type=module < "$f"; done`
- **4 個 `./data/*.json` 格式完整性**：確認皆為有效 JSON 且未被更動。
- **CSS 與安全規範**：確認 `css/*.css` 大括號平衡、無根絕對路徑（`/css/`、`/js/`、`/data/`），以及所有 `target="_blank"` 外部連結皆包含 `rel="noopener noreferrer"`。

> 如需啟用 GitHub Actions 自動化檢查，可於 GitHub 網頁版 **Actions** 分頁直接新增 workflow 檔（因部分自動化授權 Token 不具 `workflows: write` 權限）。
