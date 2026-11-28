# 真實九龍版｜交付驗證

驗證日期：**2026-11-26**。呢份係今輪實際執行結果，舊 README 歷史章節及上一輪改版記錄嘅測試數唔適用於今輪。

## 完整自動化測試

環境：Node.js **v24.22.3**。全部測試只用 Node 內置功能，冇新增測試程式庫。

```sh
node tests/run.js
node tests/ride-check.js
```

| 檢查 | 實際結果 |
| --- | --- |
| 完整測試套件 | **223 通過、0 失敗、0 跳過**，約 36.7 秒。 |
| 上一輪測試 | 原有 **178 個**繼續通過；舊 ZIP 內全部 23 個測試／支援檔案逐 byte 比對不變。 |
| 新地理及地形 | 15 個：來源計數、比例／投影、原 OSM 路段連通、資料副本一致、DTM 格點中心／高程／metadata。 |
| 新地景渲染 | 9 個：凹形及內洞面積、幾何有限值、16-bit 分批、地表一致、真高程、北向、鏡頭、資源管理。 |
| 新香港天候 | 7 個：HKT 與裝置時區分離、跨日／跨月、日出日落、NOAA 光向、附送 HKO CSV 原行比對。 |
| 新四站考察 | 5 個：順序、錯誤觀察、重玩、完成及損壞儲存資料。 |
| 新頁面整合 | 9 個：延遲準備／取消、行車暫停及恢復、地圖／表單鍵盤、雙指觸控、導覽、儲存及天候套用。 |
| 完整發車／到站檢查 | 九龍塘至校園站 **1:03**，到站時鐘 00:04；信號停候、40 km/h 限速牌、車廂廣播、平穩任務及第二次發車均通過。 |

原始命令輸出隨附於 [validation/automated-tests.txt](validation/automated-tests.txt) 及 [validation/ride-check.txt](validation/ride-check.txt)。完整測試使用 production 模組、真列車物理及合成頁面事件；部分圖形單元測試使用記錄式 WebGL 介面，以下再另外執行真正圖形 API。

## 真正 GLES2 畫面驗證

使用現有 Mesa EGL 1.5／OpenGL ES 2.0、llvmpipe LLVM 19.1.7，將 production renderer 產生嘅 buffer、shader、uniform、深度及混合狀態交畀真正 GLES2 執行，再讀回像素。

- **真 DTM 街區 23 個場景**：1280 × 800，包含三種天候全景、WYS、九龍仔跑道、又一城、正午／午夜，以及鳥瞰路線各位置。
- **原有駕駛室 3 個場景**：分別套用十一月黃昏、六月雨景、一月清晨。
- 全部 vertex／fragment shader 編譯、連結成功；全部 draw 及像素讀回 **GL error 0**。
- 真地形版全景、地標同導覽中段／末段已目視核對；跑道閉環完整，道路同公園冇被另一套地形面穿過，導覽末段鏡頭冇跌入山坡。
- 最終街區共 24 個 batches、48 個 GPU buffers、1,242,890 個 vertices、463,994 個 triangles；每批最多 60,000 vertices。呢啲係幾何量，唔係 FPS 成績。
- 實際圖形測試用嘅六個 production 檔案 checksum，已同封版檔案核對一致。

逐幀結果見 [validation/district-gles2.json](validation/district-gles2.json) 同 [validation/cab-gles2.json](validation/cab-gles2.json)；被測 source checksum 見 [validation/gpu-source-sha256.json](validation/gpu-source-sha256.json)。JSON 嘅 PNG 名係開發驗證擷取名稱，圖片唔係遊戲依賴，亦冇塞入發佈包。

**驗證界線：** 上面係自動化頁面整合及真正 GLES2 離屏畫面，唔係實體手機、各款瀏覽器互動或低階硬件 FPS 測試。未執行嘅項目唔當作已通過。

## 離線同完整檔案核對

- 以前一次完整 ZIP 為基礎，全部原有 59 個檔案仍然喺專案內。
- `index.html` 保持喺 ZIP 根目錄；CSS 同所有 defer scripts 都係相對路徑、本地檔案，冇 ES module／fetch 載入要求。
- 真地理資料以本地 classic script 內嵌，另附內容一致嘅可機讀 JSON。完整全年 HKO 日出日落 CSV 同來源說明亦已包含。
- 遊戲冇 CDN、外部字型、網絡貼圖、第三方 library、安裝步驟或 build step。來源連結只喺玩家主動點擊後先開啟。
- 「© OpenStreetMap contributors」同時存在於實景畫面、README 及來源說明。
- 封裝後已檢查 ZIP CRC、解壓檔案數、每個檔案嘅完整內容，以及 HTML／CSS／說明文件引用嘅本地檔案。

**正常開啟方法：解壓完整 ZIP → 雙擊 `index.html` → 按「打開實景九龍」。** 玩遊戲唔需要 Node.js；上面兩條 Node 命令只供重跑測試。

## 真實資料使用界線

地形源自 2014–2015 航攝，原始 5 米資料規格精度 ±5 米（90% 置信水平），交付採樣約 20 米；部分橋同植被高度亦喺來源內。已知建築底部／頂部高程保留原記錄。天氣數字係 1991–2020 月氣候平均，乾／雨係選定遊戲情景。三個指定日期日出日落用 HKO 原表，光向用 NOAA 近似式。

原創列車環線繼續係虛構；新實景係可探索嘅地理場景。外牆、窗格、樹木同缺失樓高等有原創概括。完整來源、下載資料版本及授權見 [SOURCES.md](SOURCES.md) 同 [data/SOURCES.md](data/SOURCES.md)。
