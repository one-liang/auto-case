# 切版案件雷達

每天台灣時間 20:00 自動搜尋前端切版外包案，用 Claude 分級後整理成一頁清單：

**https://one-liang.github.io/auto-case/**

## 來源

| 來源 | 狀態 | 抓法 |
|---|---|---|
| Tasker 出任務 | 啟用 | `/cases?keyword=` 搜尋頁，列表卡片就有完整說明 |
| PTT CodeJob | 停用 | Atom feed 加關鍵字搜尋，只收 `[發案]`，標題寫已徵到、已結案的不收 |

PTT 會擋 GitHub Actions 的 IP（每個請求都回 HTTP 403），所以先停用；程式保留，之後要打開見下方「開關來源」。

臉書社團、104、518、1111、Upwork 等平台需要登入或擋自動化工具，沒有收。

## 分級

1. 用 [`config/keywords.json`](config/keywords.json) 的 `search` 關鍵字到各平台搜尋。
2. 粗篩：至少出現一個前端相關字、而且沒有 `exclude` 裡的字，才交給 Claude（Haiku 5.5）判斷。
3. Claude 給出分級、設計稿格式、預算、時程、一句話摘要和標籤：
   - ★★★ 提供 Figma 設計稿的切版、前端實作
   - ★★ 切版、HTML/CSS、RWD、Vue/React 畫面實作，設計稿格式不明或是 XD、PSD、圖片
   - ★ 描述不清的網站製作、要自己設計再切版、WordPress／Shopify 等平台套版
   - 排除：後端、App、純設計、行銷、硬體、教學等
4. 沒有設定 API key 或 Claude 呼叫失敗時，改用 `fallback` 關鍵字分級，卡片上會標「未經 AI 判斷」，下次 Claude 可用時再重判。

每次最多送 100 則給 Claude。判斷過的案件會記下來，不會重複送。

## 設定

### Claude API key

在 repo 的 Settings → Secrets and variables → Actions 新增 `ANTHROPIC_API_KEY`，或在專案資料夾執行：

```powershell
gh secret set ANTHROPIC_API_KEY
```

### 開關來源

編輯 [`config/sources.json`](config/sources.json)，`true` 是啟用、`false` 是停用，沒寫到的來源預設啟用。停用的來源不會抓取，頁面上也不會顯示它的狀態；之前抓到的案件會留到 60 天後自然清掉。

### 改關鍵字

直接在 GitHub 網頁上編輯 [`config/keywords.json`](config/keywords.json)，合併進 `main` 後的下一次排程就會生效：

- `search`：拿去各平台搜尋的字
- `exclude`：標題或內文出現就直接排除的字
- `fallback`：沒有 Claude 時的關鍵字分級規則

## 運作方式

- [`.github/workflows/daily.yml`](.github/workflows/daily.yml) 每天 UTC 12:00 執行：抓取 → 分級 → 把 `cases.json` commit 到 `data` 分支 → build 頁面 → 部署到 GitHub Pages。
- 也可以在 Actions 頁面手動執行「每日抓案」。推送到 `main` 時只重新部署頁面，不會重新抓取。
- 有來源抓取失敗或 Claude 金鑰有問題時，頁面照常更新，但這次執行會標成失敗，GitHub 會寄信通知。
- 資料保留 60 天；每次執行會往回找 30 天內的案件。
- 公開資料不含內文原文，也會遮掉 Email、電話、LINE ID 和網址。
- 「有興趣／已應徵／略過」的標記只存在你瀏覽器的 localStorage，不同裝置不會同步。

## 本機開發

需要 Node.js 24 以上。

```powershell
npm install
npm run scrape   # 抓取並分級，結果存在 .data/
npm run dev      # 開發伺服器：http://localhost:5173/auto-case/
npm test
```

本機沒有設定 `ANTHROPIC_API_KEY` 時會用關鍵字分級。
