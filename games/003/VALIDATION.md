# 驗證紀錄

日期：**2026-11-26**。基礎版本：上一輪交付嘅「香港夜更版」。Node 環境：**24.22.3**。

## 完整結果

- 修改前重新驗證上一版：**156／156 通過**。
- 今次九龍塘實景版：**182／182 通過，0 failed、0 skipped、0 cancelled**。
- 原有 17 個 `*.test.js` 檔案內容全部保持不變；新增三個測試檔、共 **26 個測試**。
- 完整執行命令：`node tests/run.js`。測試只用 Node 內置模組，唔需要 npm install。
- 本次完整原始輸出：`docs/test-results.txt`；上一版重新驗證輸出：`docs/test-results-hk-upgraded.txt`。
- 上一輪原版 130 測試、玩法策略抽查同較早限制紀錄，保留喺 `docs/VALIDATION_HK_UPGRADED.md`。

## 新增測試覆蓋

| 測試檔 | 數量 | 具體檢查 |
| --- | ---: | --- |
| `tests/place.test.js` | 11 | WGS84 方向與 20 米比例、可逆投影、原始輪廓座標與來源版本、現行校園名稱、道路裁切、地底／室內通道過濾、實際跑道內外環、球場長闊、凹多邊形面積與封閉體積、手機及闊畫面 framing、幾何預算、XML 引用完整性、資料 hash、JSON／內嵌資料同步。 |
| `tests/environment.test.js` | 6 | 天文台月常值與示意天氣分別、HKT 固定時間、NOAA 近似太陽方向與 HKO 獨立日出／上中天／日落表相符、閏年與錯誤輸入、唔讀即時時鐘或 RNG、風嘅來向、街區與戰術台 depth 次序、街區 picking 停用、雨 mesh 快取與即時減少動態設定。 |
| `tests/scene-ui.test.js` | 9 | 切換預設唔改對戰或 RNG、檢視期間阻止戰鬥指令、進出檢視還原 ready／playing／paused／replay、資料視窗唔意外恢復、投影北向與比例尺、窄畫面雙語標籤及優先次序、OSM 署名及數據說明、背景分頁／顯示中斷恢復、實際 HTML script 入口。 |

## 原有行為保留

對戰核心、模式、AI、卡牌、技能、重播同其他相關嘅 **17 個既有 JS 模組**已同上一版逐 byte 比較，內容一致；原有 `board()` 幾何同戰鬥鏡頭矩陣亦完全一致。環境更新集中於街區、照明同檢視介面。

原有完整測試繼續驗證七卡、六模式、天橋轉線、綠燈計分、線圈、推車、回收、攔截、同時傷害、限時勝負、輸入、顯示恢復同教學。重播仍包含 **35 副四卡組 × 6 模式 = 210 場**完整錄製／重播一致性檢查。今次沿用 v2 規則同保存格式。

## 真實資料與幾何核對

- 顯示範圍約 **607.49 × 634.52 米**，水平兩軸使用同一比例。
- 可見模型有 **107 個樓宇輪廓、123 段道路、135 段戶外步道、12 段橋樑**。
- 原始資料有 47 個過路節點；只有明確標示有路面標記嘅 28 個位置繪畫黃條紋，未標示／無標線位置冇憑空加斑馬線。
- 五段地下／室內路徑留喺原始資料，但不會畫成地面路線。
- 跑道外環／內環保留來源幾何。足球場角點換算約 **100.52 × 63.80 米**；呢個係 OSM 映射尺寸，唔係測量保證。
- 城市 **39,315 triangles**；城市加原有棋盤 **57,443 triangles**，低於原有 **70,000** 靜態幾何上限。雨另外用 1,024 triangles、單次快取繪畫，唔會因切換預設反覆建立 mesh。
- 原始 `.osm`／`.json` 嘅 SHA-256、資料日期同來源清單放喺 `data/provenance.json`；來源同示意範圍見 `SOURCES.md`。

## 實際離屏繪圖驗證

除原有 DOM／WebGL contract harness，今次亦使用系統已有 **Mesa EGL** 建立原生 OpenGL ES context，重播遊戲實際 `Renderer` 發出嘅 WebGL API 呼叫。冇改寫成另一套渲染器，冇安裝套件。

| 項目 | 實際結果 |
| --- | --- |
| Renderer | llvmpipe（LLVM 19.1.7，256 bits） |
| Context | OpenGL ES 3.2，Mesa 25.0.7-2+deb13u1 |
| Shader | 5 組 program 全部實際 compile／link 通過 |
| API 呼叫／draws | 1,455／97 |
| Framebuffer | 完整性檢查全部通過 |
| GL errors | 0 |
| 像素檢查 | 900 × 480 嘅十一月日景、十一月夜景、七月雨景、正常夜景對戰 |

目視檢查後已提高夜景街區環境亮度、加粗可見雨線，以及提高球場線喺縮細模型嘅可辨識度。完整數據摘要放喺 `docs/native-render-check.txt`。離屏檢查工具同系統圖像套件唔係遊戲或 Node 測試 dependency，冇放入 project 嘅執行路徑。

## 離線入口與完整交付

- `index.html` 以相對路徑載入全部 **24 個**本地 classic scripts，每個只載入一次。
- 冇 module script、runtime fetch、XHR、WebSocket、CDN、外部字體下載或者 CSS `@import`。
- 場景座標同天氣常值內嵌喺本地 JS；來源連結只供玩家主動開啟查閱，唔係遊玩依賴。
- 冇 package.json、lockfile、node_modules 或 build step。玩家解壓完整 ZIP，再雙擊 `index.html` 即沿用原有啟動方式。
- 完整 ZIP 保留上一版每一個相對檔案路徑，新增源資料、測試與說明。交付時檢查 ZIP CRC，並逐個解壓內容同已驗證檔案比較。

## 驗證嘅實際界線

實際 GLSL、framebuffer 同 canvas 像素已做離屏檢查；DOM harness 亦會按真正 `index.html` 嘅載入次序執行遊戲。**呢啲唔等同真實瀏覽器嘅 HTML／CSS 排版、手機觸控，或者 Windows／Edge 顯示卡實機測試。** 當前環境未有可用瀏覽器執行檔，今次冇聲稱完成呢幾項。

北向、比例尺、標籤邊界同手機尺寸有數學／結構測試；未做實際 FPS benchmark。場景屬有真實平面資料嘅原創低多邊形重建，樓高、平地、材質、照明同天氣效果嘅精度界線已喺遊戲資料面板及 `SOURCES.md` 說明。
