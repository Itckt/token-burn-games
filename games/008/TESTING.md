# 測試結果 — 萬宜東壩實景版

日期：2026-11-26（香港時間）

## 完整回歸

```sh
node tests/run.js
```

執行環境：Node.js v24.22.3；只用 Node 內建 test runner 同標準函式庫，冇新增 dependency。玩家開遊戲唔需要 Node。

**222 個測試全部通過：0 失敗、0 略過。** 上一輪 184 個測試全部保留，今輪增加 38 個。上一輪 ZIP 內 23 個測試相關檔案（測試、runner 及 helpers）逐檔比對一致，冇修改或刪除原有測試去遷就新功能。完整執行紀錄見 `tests/last-run.txt`。

真實地點採用獨立 `T.SITES`，原有五個程序生成地形保留 `T.PRESETS`。原本「seed 要改變地形」及「沿河路線向單一方向前進」等測試，繼續完整驗證原有地形；新實景測試則驗證官方路線固定、可折返、兩個水位同香港日照。

## 新增 38 項測試

| 測試檔 | 數量 | 主要驗證 |
| --- | ---: | --- |
| `tests/eastdam-geometry.test.js` | 8 | 官方 71 點／1:1 比例、種子唔會移動地理位置、兩個水面分隔、窄路地形碰撞、地標定位來源、洞口整個範圍唔穿模、三角形／法線／winding。 |
| `tests/eastdam-cartography.test.js` | 6 | 原始 GeoJSON 同內嵌資料一致、專屬預覽圖、分區水位唔會淹到另一邊、乾地遮罩、路線／地標／北向／比例尺、舊地圖統計。 |
| `tests/eastdam-integration.test.js` | 7 | 新舊場景註冊、真路線長度／轉折／飛行安全高度、探測器／小艇讀正確水面、衍生網格、兩個倒影／同一太陽、FBO fallback／資源釋放、真實三站與固定路線紀錄。 |
| `tests/eastdam-page.test.js` | 4 | 用正式 HTML 同實際鍵鼠事件飛完三站；經緯度與觀測站互不干擾；舊場景及水位恢復；圖像中斷／恢復；冇 2D 或 WebGL 嘅降級路徑。 |
| `tests/hk-sun.test.js` | 13 | 官方天文及氣候參考、太陽向量、日出日落、午間方向、時區獨立、舊日照結果、地理座標光線／觀測站、區域水面飛行與小艇邊界。 |

現有測試仍覆蓋舊地形 deterministic 結果、三步教學、X 煞停、觸控輸入、暫停／失焦、卡頓時計時一致、集章儲存、穿圈、划艇、風化、水位、測量工具、圖像資源釋放，以及本地入口所有 script／CSS／圖示引用。

## 原生圖像驗證

另外將實際 `renderer.js` 嘅 buffer、texture、shader、uniform、attribute、FBO、clear 及 draw 指令記錄，喺系統 **EGL／OpenGL ES、Mesa llvmpipe 軟件渲染器**執行。採用正式 144 × 144 cells 地形網格及實際生產 mesh，唔需要喺遊戲加入任何工具或 library。

| 項目 | 結果 |
| --- | --- |
| Shader | 7／7 組編譯及連結成功；14／14 stages，編譯／連結紀錄無錯誤。 |
| Framebuffer | 4／4 完整，包括兩個不同高度嘅水面反射及陰影 target。 |
| 繪製 | 10 張 960 × 640 畫面，共 212 次 draw；每條重播 GL 指令後檢查，0 個 GL errors。 |
| 人工視覺檢查 | 開場、12:10／16:30 光線、岩柱、岩脈、消波塊、紀念碑、海蝕洞及木棧道。 |
| 已由畫面發現並修正 | 海蝕洞中央穿入嘅地形尖峰、棧道被地形遮住、洞口過於規整嘅石拱形態，以及開場鏡頭未完整顯示主要地貌。 |

截圖檔案：`docs/eastdam-overview.png`、`docs/eastdam-columns.png`、`docs/eastdam-cave.png`。機器報告及來源 SHA-256 見 `docs/native-gles-report.json`。雨、徑流同關卡光圈有 shader 編譯驗證；以上清晰場景預覽冇畫出呢啲可選效果。

## 驗證範圍

Node 頁面整合測試用正式 HTML／JS，加記錄式 DOM、Canvas 及 WebGL 接口，可以檢查真實輸入流程同遊戲狀態。原生 GLES 測試補上實際 shader 編譯、深度遮擋、倒影及像素輸出。

**未做真實桌面／手機瀏覽器完整 UI 驗收，亦冇量度實機 FPS。** 本機 Chromium binary 不可用，cloud browser 無法開本地 `file://` 入口。手機版面以 CSS 尺寸／優先次序／結構檢查；已修正場名大小覆蓋同署名遮住探測器嘅問題。圖像截圖屬原生 GLES 場景輸出，唔冒充瀏覽器 screenshot。

## 解壓交付檢查

完整 ZIP 已重新解壓到乾淨目錄，檢查 CRC、檔案清單、所有本地引用，再由解壓後嘅正式 `index.html` 載入測試頁，確認可以進入東壩、繪製兩層水面、開始集章同切回舊地形。冇外部 JavaScript library、CDN、執行時網絡請求或 build step。

## 開嚟試玩

解壓 → 雙擊 `index.html` →「萬宜東壩」→「山海集章」或 Tour。拖動香港時間滑桿比較日照；開 Ridge observatory 用 Face the sun 望向同一個太陽。舊有五個場景仍然喺場景列，揀返佢哋就可以用完整水塘實驗工具。
