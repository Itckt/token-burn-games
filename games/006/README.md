# Nightline｜九龍夜更

一隻原創、香港風格嘅 3D 列車駕駛遊戲。你坐喺首卡駕駛位，穿過馬賽克月台、屋邨樓群、高架橋、天台三對三球場同街角茶檔。

**今輪加入「實景九龍」：用真街道、地政建築輪廓及香港天文資料，另開一個可以探索、考察同沿線鳥瞰嘅立體街區。上一輪嘅教學、五站夜更、集章同駕駛功能全部保留。**

路線係虛構嘅 **2.352 km 九龍環線**：

**九龍塘 → 校園站 → 聯合道 → 樂富 → 獅子山 → 九龍塘**

車站名、雙語告示同街景取材自香港生活，但遊戲並非官方港鐵產品，路線亦唔代表真實港鐵走線。

## 點開嚟玩

1. **先解壓成個 ZIP**，唔好只抽出 HTML。
2. 雙擊資料夾入面嘅 **`index.html`**。`styles.css`、`js/`、`data/` 同說明文件要放返喺旁邊。
3. 瀏覽器要支援 JavaScript 同 WebGL。**唔使 npm、唔使安裝 dependency、唔使開本地伺服器，亦唔使上網。** 畫面、字牌、人物同音效都由專案本身產生。

Node.js 只係開發者跑測試先需要；正常玩遊戲唔需要 Node.js。

## 今輪點玩：實景九龍

喺主畫面按 **「打開實景九龍」**。第一次會顯示準備街區嘅提示；之後重開會沿用已載入嘅立體模型。打開實景時，原有列車、夜更計時同音效會暫停；關閉後由原位繼續。

### 一個真比例嘅街區

範圍包括九龍塘站、A2 出口、又一城、浸大 WYS、區樹洪紀念圖書館、邵逸夫大樓、李兆基傳理視藝樓、樂富站、聯合道公園、九龍仔公園同運動場，共 **11 個考察地標**。

- **2,451 個政府建築輪廓**，保留凹角同 54 個內洞；其中 **2,164 個**用政府底部／頂部高程差，其餘 287 個清楚屬概括高度。
- **2,656 段真道路／步徑**，同 **328 個公園、球場、跑道及綠地等多邊形**，位置同方向源自 OSM 原座標。
- **政府數值地形**：由地政總署原始 5 米高程 GeoTIFF 裁出街區及邊界，重採樣為約 20 米、134 × 117 格點，地勢用實際高程資料；唔再靠樓宇基底推算山坡。
- 點地標會放大、顯示經緯度、距九龍塘站嘅直線距離／方位，以及已知建築嘅高程資料。WYS 用 2026 年現名；九龍仔運動場用康文署 8 線 400 米規格。
- 指北針同米制比例尺跟鏡頭更新。藍底白邊中英街名標籤參考香港方向牌風格。

拖曳轉動、滾輪／雙指縮放、Shift 拖曳平移；亦有觸控轉動、放大、縮細同全景掣。聚焦地圖畫面後，可用方向鍵轉動、`+`／`−` 縮放、`Home` 回全景。**N 指北掣**會回北向全景；呢個係畫面按鈕，唔係駕駛室嘅 N 切時段鍵。

### 四站考察

按「開始四站考察」後，地標名會暫時收埋，跟線索搵九龍塘站、WYS、樂富站同九龍仔運動場。揀一個地標，睇清位置同資料，再按 **「記低呢個觀察」**。

揀錯可以再試，唔會扣走之前完成嘅筆記；唔計時。完成四站會解鎖「九龍觀察員」，可以繼續自由探索或重玩。完成過嘅筆記會嘗試保留喺同一瀏覽器。

### A2 至浸大：沿真步徑鳥瞰

按「開始導覽」，或者直接拖路線位置滑桿。鏡頭沿 **約 1,004 米、87 個原始節點、20 條 OSM way** 嘅連續步徑前進：A2 → 沙福道旁行人路 → 窩打老道 → 聯合道 → 浸大橋 → WYS 附近。

呢段係加快鳥瞰，約半分鐘睇完，唔係模擬真步行速度。你可以中途停低、轉鏡頭、揀地標；手動操作鏡頭會暫停導覽。隱藏分頁唔會跳過路段，完成後可以重新播。路線有樓梯及架空通道，末點唔冒稱係大門；金色線係導覽標記，唔表示橋高，亦唔係即時導航。

### 用香港真日期睇光線

三個離線情景用天文台資料配 NOAA 太陽計算。你可以拖時間滑桿，比較日出前、正午、日落同夜晚。

| 情景日期 | HKT 日出 | HKT 日落 | 月均氣溫 | 月均濕度 | 月平均雨量 |
| --- | --- | --- | ---: | ---: | ---: |
| 2026-01-15 冬日清晨 | 07:05 | 18:00 | 16.5°C | 74% | 33.2 mm |
| 2026-06-21 夏至雨景 | 05:40 | 19:10 | 28.3°C | 82% | 491.5 mm |
| 2026-11-26 秋日黃昏 | 06:43 | 17:38 | 22.2°C | 72% | 39.3 mm |

**天氣數字係 1991–2020 月氣候平均，乾／雨係遊戲情景，唔係當日實況或預報。** 香港時間固定 UTC+8，唔會跟錯裝置時區。太陽方向、日夜強度、窗燈、雨景反光同霧感會隨設定改變。

按 **「用呢個天候，返回駕駛室」**，會將所選香港日期、時刻同乾／雨套用到原有列車；過午夜日期會一齊前進。按原有 **N** 可以回到原創行車時段；雨景繼續由 **T** 控制。完整三維太陽方向喺實景街區使用，原駕駛室沿用原有美術化天空同相容光向。

### 真資料與原創外觀

真座標、輪廓、高程差同官方數字已落到畫面及互動入面。外牆顏色、窗格、樹木、缺失高度、未標闊度嘅路段及簡化地表仍然有明確嘅模型近似，唔係逐棟攝影重建。原有列車環線維持虛構，唔會硬套成真港鐵走線。

數值地形嘅來源航攝係 **2014–2015 年**，政府規格原始網格為 5 米、精度 ±5 米（90% 置信水平）；遊戲採用約 20 米取樣。來源包括部分橋同植被高度，唔係純裸地模型，亦唔係 2026 年地形測量。已知樓宇高程仍照各自建築記錄保留，冇用地形值取代。

**© OpenStreetMap contributors**。OSM 衍生資料以 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供；[OSM 版權資料](https://www.openstreetmap.org/copyright)。建築資料 **© Government of the Hong Kong SAR — Lands Department / CSDI Portal**，依 [CSDI 條款](https://portal.csdi.gov.hk/csdi-webpage/doc/TNC)。兩份署名都有放喺實景畫面。

全部實際參考、原始資料網址、日期、授權及精度界線見 **[SOURCES.md](SOURCES.md)** 同 **[data/SOURCES.md](data/SOURCES.md)**。今輪冇使用 Google Maps／Street View 圖片，冇新增 library、CDN、伺服器要求或 build step。

## 第一次玩：先揸一個站

- 跟畫面嘅「新手第一程」逐步做；可以按「跳過教學」，之後喺「你嘅駕駛台」按「新手教學」重開。
- 起點喺九龍塘。按 **D** 開門上客，再用教學按鈕「設定 60 km/h」出發；亦可以 **↑／W** 每次加 10 km/h，自己揀速度。等車門鎖好就會開出。
- 預設係**自動停站**。你揀速度，列車會喺下一站煞停、對位、開門。
- 按 **V** 望右邊月台，睇乘客上落；按 **R** 返正前駕駛視角。
- 想留喺站頭，按 **Space** 將目標速度設成 0。想慢慢睇風景，按 **P** 暫停；仍然可以轉視角同蓋印。

自動上落客係**最少等 5 秒，再等可以上落嘅乘客完成交換先關門**。乘客會先落後上；滿載時剩低候車乘客會留喺月台，唔會令列車無限等。目標速度會帶去下一程，所以唔想即刻開車就先設成 0。

主畫面保留常用駕駛控制，其他功能收納喺「進階駕駛」。唔需要一次學晒全部掣；自動停站同自由行車一直都可以用。

## 新玩法一：五站夜更

喺任何月台開始一轉夜更，**連續完成五程，返到出發站就結算**。唔需要重新載入遊戲，亦唔會將你傳送返九龍塘。

每程最多 **100 分**，全圈 **500 分**：

| 項目 | 滿分 | 點計 |
| --- | ---: | --- |
| 準時 | 40 | 行車時間同本程 booked time 相差不多於 5 秒就滿分；超出部分每秒扣 2 分，最低 0。 |
| 平穩 | 30 | 最大煞車減速度 ≤1.60 m/s²、最大側向加速度 ≤1.05 m/s²，各佔 15 分；超出逐步扣分。 |
| 慳電 | 30 | 淨耗電量唔超過本程目標就滿分。目標按路程計：每 360 m 配 1 kWh，首段 432 m 即係 1.20 kWh。兩倍目標得 15 分，三倍或以上得 0。 |

分數會取整數。淨耗電係牽引用電減再生煞車回收量；所有數值都係遊戲嘅首卡模型，方便比較自己嘅駕駛策略。行車計時包含中途停車同自動對位，唔計月台等候、暫停、按鍵指南／集章冊開啟期間同背景分頁時間。畫面內嘅逐步教學會陪住列車運行，唔會自動暫停。

| 總分 | 結果 |
| --- | --- |
| 450–500 | 九龍金牌司機 |
| 380–449 | 九龍銀牌司機 |
| 300–379 | 九龍銅牌司機 |
| 0–299 | 見習夜更完成 |

第五程到站會將目標速度歸零，先睇清楚結算，再揀重玩或繼續自由行車。未完成嘅一局唔會當成最高分。

**想試慳電：** 自動停站下，用 80 km/h 目標開出，行咗約 100 m 之後按 **C** 滑行。睇住行車時間同剩餘路程，必要時再按 C 恢復牽引。唔使全程踩盡先有好成績。

舊有嘅三張逐程 duty card 仍然保留；佢哋同五站夜更係兩套目標。尤其 **Steady carriage** 舊卡要求側向加速度 ≤0.85 m/s²，比夜更滿分門檻更嚴格。開 **Z** 彎道限速可以幫手，但唔保證每一程都過到舊卡；需要時再減目標速度。

## 新玩法二：沿線集章

行車途中留意集章提示，對準景物，按 **F** 或畫面嘅蓋印按鈕。要到啱位置、望啱方向先計；撳咗視角掣之後，要等鏡頭轉到位。集章係遊戲內紀念章，唔會匯出相片。

| 紀念章 | 喺邊度、點睇 |
| --- | --- |
| 九龍塘出發 | 停靠九龍塘，按 **V** 望右邊月台。 |
| 天台三對三 | 由九龍塘開出，第一段高架橋中前段，望正前至右前方嘅天台球場。 |
| 放學食西多 | 停靠校園站，按 **V** 望右邊月台同街坊海報。 |
| 擦身而過 | 高架橋上按 **L** 望左邊，等校園接駁車駛到身旁。 |
| 獅子山下 | 由樂富開出上高架橋，望正前至右前方嘅山景。 |

**可以按 P 暫停再蓋印。** 唔使一邊急住揸車、一邊搵掣；錯過咗都可以下一圈再嚟。每個章只收集一次，五個都會保留。

## 常用操作

| 按鍵／操作 | 功能 |
| --- | --- |
| **↑／W** | 目標速度加 10 km/h；可按住重複，最高 80 km/h。 |
| **↓／S** | 目標速度減 10 km/h。 |
| **Space** | 煞車，並將目標速度設成 0。 |
| **C** | 行車時滑行／恢復所選目標速度。 |
| **D** | 月台開門、關門，或反轉車門動作。 |
| **P** | 暫停／繼續。 |
| **F** | 喺目前視角嘗試蓋印。 |
| **V** | 正前駕駛視角／右邊月台視角。 |
| **L** | 望左邊窗，留意接駁車。 |
| **I** | 坐去車廂乘客位。 |
| **R** | 回到駕駛位並望正前。 |
| **←／→** | 按住轉頭。 |
| **拖動畫面** | 滑鼠、觸控筆或觸控拖曳望四周。 |
| **H／?** | 開／關按鍵指南。**Esc** 關閉指南。 |

開聲要按頂部音效掣；初始靜音。全螢幕掣會按瀏覽器支援情況提供。畫面按鈕亦提供主要駕駛操作；加／減速按鈕支援按住連續調整，滑鼠同觸控都可以用，放手、暫停或切走分頁就會停止連按。

## 進階操作

| 按鍵／功能 | 用途 |
| --- | --- |
| **M** | 喺月台切換自動／手動停站。 |
| **G** | 喺月台切換信號監管。 |
| **Z** | 喺月台切換彎道限速監管。 |
| **J** | 喺月台切換車長發車程序。 |
| **B** | 車長模式下，乘客交換完成、車門鎖好之後打鐘發車。 |
| **N** | 切換黃昏、尾班車、頭班車時段及天空。 |
| **T** | 開／關落雨。 |
| **X** | 雨撥掃一次；落雨濕窗時亦會自動掃。 |
| **Duty card** | 揀滑行、平穩車廂、精準停站，或者自由行車。 |
| **Run sheet** | 睇最近五程到站記錄、時間、耗能、停位及行車曲線。 |

### 精準停站唔需要再按多次 M

揀 **Precision stop** 任務時，遊戲已經自動切去手動停站。望住 **S** 停車牌同煞車提示，按 Space，目標係停喺牌前後 1 m 之內。

**揀完 Precision stop 唔使再按 M。** 如果喺月台按 M 返自動停站，遊戲會同時退出 Precision stop，避免留住一張無法完成嘅任務卡。

停喺牌前後 8 m 內會自動慢慢對位；任務仍然計你**第一次停低嘅位置**。停得太早就輕輕加速行前再煞；過站保護會最遲喺牌後 8 m 制停。車門會喺對位完成之後先解鎖。

### 車長發車模式

開 **J** 後，等乘客交換完成，按 **D** 關門；車門確認鎖好再按 **B**。如果車廂已滿，唔使等所有月台候車者都上車。平時嘅自動上落客流程則唔需要打鐘。

## 保存咩資料

同一瀏覽器、同一開啟位置下，遊戲會嘗試用本機儲存保留：

- 完成五站夜更嘅**最高分**。
- **已收集嘅紀念章**。
- **教學偏好**，例如已完成或略過教學。
- **四站考察筆記同完成紀錄**，同列車最高分分開保存；重新開頁唔會自動開始未完考察。

**唔會儲存行車中嘅位置、速度、乘客或未完夜更。** 重新開遊戲會由起點重新開始行車。

如果瀏覽器禁止本機儲存、使用私密視窗，或者儲存失敗，遊戲仍然可以玩；資料會先留喺今次開啟嘅頁面，關頁之後可能唔會保留。更換瀏覽器或移動檔案位置亦可能用唔返之前嘅本機紀錄。

## 測試方法

喺專案資料夾，以已安裝嘅 Node.js 執行：

```sh
node tests/run.js
```

亦可以跑完整發車／到站整合檢查：

```sh
node tests/ride-check.js
```

測試使用 Node.js 內置 `node:test`，**冇額外測試 dependency**。內容包括列車物理、上落客、手動停站、輸入、五站計分、集章、畫面資料結構、音效事件、離線頁面載入及圖形資源恢復。測試通過數目請以今次命令實際輸出為準。

Node 圖形測試會檢查 mesh、shader 介面、draw call、可見方向同 buffer 重用；佢唔等於實際瀏覽器 FPS 測試。遊戲亦應直接雙擊 `index.html`，實際檢查畫面、操作、教程同新玩法。

詳細改動同建議覆核流程見 **[UPDATE_NOTES.md](UPDATE_NOTES.md)**。

今輪地理、天候、路線、考察、頁面輸入同真實圖形核對結果見 **[VALIDATION.md](VALIDATION.md)**。原有測試保留，新測試一樣只用 Node 內置功能；唔使重新下載任何資料。

## 專案結構

| 檔案 | 用途 |
| --- | --- |
| `index.html`、`styles.css` | 3D 視窗、駕駛介面、教學、夜更結算、集章冊及響應式排版。 |
| `js/app.js`、`js/experience.js` | 輸入、幀調度、新手流程、挑戰／集章 UI、本機保存。 |
| `js/journey.js` | 五站夜更計分、有限流程、集章位置／視角判定及保存資料驗證。 |
| `js/hk-geodata.js`、`js/hk-geography.js`、`data/` | 隨附真地理快照、本地米制投影、來源、約 1 km 真步徑同位置插值。 |
| `js/hk-scene.js` | 按真多邊形生成立體街區、WebGL shader、地標選取、比例尺、鏡頭及沿線鳥瞰。 |
| `js/hk-environment.js` | HKO 氣候／日出日落快照、HKT 日期、NOAA 太陽近似計算。 |
| `js/hk-fieldwork.js`、`js/hk-experience.js` | 四站考察規則、筆記、天候 UI、原列車模式整合及觸控操作。 |
| `js/math.js`、`js/camera.js` | 向量／矩陣、隨機種子及平滑鏡頭。 |
| `js/route.js`、`js/ride.js` | 虛構路線、軌道形狀、固定 60 Hz 物理及停站。 |
| `js/boarding.js`、`js/passengers.js`、`js/commuters.js` | 車門互鎖、上落客、乘客目的地及人物幾何。 |
| `js/service.js`、`js/instruments.js`、`js/run-sheet.js` | 計時、行車紀錄、儀表及回顧。 |
| `js/traction.js`、`js/weather.js`、`js/daylight.js` | 牽引／回收電力、雨水雨撥及時段光線。 |
| `js/signals.js`、`js/line-speed.js`、`js/recorder.js` | 信號、彎道限速及行車曲線。 |
| `js/comfort.js`、`js/duties.js`、`js/saloon.js` | 車廂擺動、逐程任務及雙語車廂告示。 |
| `js/mesh.js`、`js/world.js`、`js/viaduct.js`、`js/shuttle.js` | 原創列車、月台、街景、高架橋及接駁車模型。 |
| `js/surfaces.js`、`js/shaders.js`、`js/renderer.js` | 程序貼圖、GLSL 材質、燈光及原生 WebGL 渲染。 |
| `js/icons.js`、`js/audio.js`、`js/dom.js` | 自製圖示、合成音效及 DOM 工具。 |
| `tests/` | 自動化測試及頁面／WebGL 模擬測試工具。 |

## 原版開發歷史

以下保留原 project 嘅 Round 2–4 開發記錄，方便追溯原有功能。**當中嘅 149 tests、繪圖數、三角形數、耗能及時間都係當時版本嘅歷史測量，唔係今次改版嘅測試報告。** 現行操作以本 README 前面章節為準；精準停站同上落客規則已按新版修正。

### Round 2（舊版歷史）

**Two windows onto Kowloon.** College Viaduct starts 80 m out of Kowloon Tong. Apartment windows light up against the dusk sky, and a rooftop three-a-side court comes into view on the right on the way to Campus Gate. Foothill Viaduct opens onto a sparser skyline between Lok Fu and Lion Rock. At each tunnel mouth the cab lighting changes gradually and, with sound enabled, the wheel noise softens in open air.

**Manual stops.** At a station, use **M** or **Manual stops** to take over braking if assisted stops are currently selected. In the current version, choosing the **Precision stop** duty already switches to manual stops: do not press **M** again, as that returns to assisted stops and clears the precision duty. Approach the black-and-amber **S** board on the left. The cab shows how far you can travel before applying **Space**. On the final approach, the gauge predicts where the train would stop if you braked now. Aim for the green band, within 1 m either side of the board.

A standstill within 8 m of the mark starts automatic levelling with the doors locked. If you stop further short, press **↑** to move up and **Space** to try again. Overrun protection stops the train at most 8 m past the board. Once aligned, both sets of doors open and your original stopping error goes on the run sheet. Select a target to depart again, or press **M** while berthed to return to assisted stops.

**Run sheet.** The route monitor pairs your elapsed time with the booked time for the leg. The clock starts at departure and stops when the next platform doors unlock. It includes stops between stations and levelling time. Platform waits, pauses, time in the key guide and graphics interruptions are excluded. Open **Run sheet** below the controls for the latest five arrivals and the total stop count for this session. Runs within five seconds of their allowance, to the nearest second, count as on time.

**Live cab screen.** The display on the sloping desk shows your speed in illuminated digits, the bilingual station sign and its position on the line. It shows the current station at a berth and the upcoming station in motion. The screen uses the local texture atlas and updates without rebuilding geometry.

**Repairs and verification.** Releasing a drag now preserves held keyboard controls. An assisted stop a fraction of a millimetre short of the mark can finish berthing at zero target. The Node suite drives both modes, checks early stops and overruns, times multi-lap services and traces sight lines through the cab glass. Across all 147 streaming boundaries, the recording WebGL host measured at most 24 draws and 40,854 triangles in a frame.

### Round 3（舊版歷史）

**Watch the platform exchange.** At Kowloon Tong, press **V** to look through the right-hand doors and **D** to let the queue aboard. Six people are already in the 18-place front carriage. The route monitor shows the load and how many riders want the next stop. At Campus Gate, look for three teammates travelling to Lok Fu for their evening three-a-side game.

Passengers alight at their destination before anyone boards. Each person takes 0.6 seconds to cross. If you close early, the person in the doorway clears it while the leaves are still wide apart. Reopen at the same berth to pick up where you left off. Once the carriage is full, the remaining riders wait on the platform.

**Drive a leg on momentum.** Press **C** to cut traction and roll against air and wheel resistance. Press **C** again to return to your target speed, or use a speed or brake key to take over. Assisted stops and manual overrun protection can still apply the brakes. The signed line-power meter shows energy drawn from the supply in amber and regenerative braking in green. The two kWh totals measure front-carriage traction, include the passenger load, and stay on the instruments until the next departure. The run sheet keeps both figures for each arrival.

Try an assisted departure at 80 km/h and press **C** with 332 m left to Campus Gate. In the Node simulation, that coast took 43 seconds and used 0.93 kWh net. Holding the target took 38 seconds and used 1.90 kWh net with the same starting load.

**Take the viaduct in the rain.** Press **T** or the rain button before departing. As you leave the tunnel, the ridge fades into cloud, light catches the wet deck and drops run down the windscreen. With sound enabled you can hear the rain on the exposed spans. The wiper sweeps automatically when the glass wets. Press **X** for a single sweep at any time during service. Water collects again inside the cleared arc in rain and dries gradually under cover.

**Repairs and verification.** Releasing **W** while **↑** is still held keeps the accelerator highlighted. Releasing one of two opposing look keys resumes the turn even from a parked cab. Passenger exchange, energy accounting and weather now have independent simulation modules. Node tests exercise full loads, interrupted crossings, coasting to rest, regenerative braking, wet portals, wiper parking and graphics restoration. Rays through the uploaded triangles check the rider passing between both doors and the blade behind the glass. The recording WebGL host measured at most 25 draws, 41,922 triangles and 50 resident buffers across all 147 track sections.

### Round 4（舊版歷史）

**Take a passenger seat.** Press **I** or click **Saloon** to move from the desk to the left rear bench. Look across the aisle, through the doors or forward to the illuminated bilingual display. Dragging turns your head from the seat. **R** takes you back to the controls.

**Read the carriage announcements.** The overhead display and a text caption show the next station, a red-signal wait, the approach and each door movement. With sound enabled, a three-note chime marks the last 80 m once per leg. When the doors open at Campus Gate, the display points the way to the HKBU exit.

**Feel the bend.** All ten handstraps hang from fixed pivots. They swing aft under traction, forward under braking and towards the outside of a curve. The run sheet records the peak braking and sideways acceleration for each leg. On the first run to Campus Gate, holding a 40 km/h target produced a sideways peak of 0.61 m/s². An 80 km/h target produced 2.28 m/s² on the same track.

**Pick a duty card.** Choose a card below the driving controls while berthed. It stays selected for successive legs. The card shows progress in motion and the result at arrival. Open **Run sheet** and select a recorded leg to review its result later.

| Duty | How to complete it |
| --- | --- |
| Coasting | Roll freely for at least a quarter of the leg and arrive no more than ten seconds late, using the run sheet's rounded time. On the first leg, press **C** with 332 m to go at an 80 km/h target. The reference run coasted 274 m and arrived in 43 seconds. |
| Steady carriage | Keep peak braking at or below 1.60 m/s² and peak sideways acceleration at or below 0.85 m/s², measured to the nearest hundredth. Posted curve limits with **Z** can help, but do not guarantee this stricter duty on every leg; lower the target further where necessary. |
| Precision stop | Choosing this duty now enables manual stops automatically. Stop within 1 m of the board. The card uses your first stopping position, before levelling. Pressing **M** to return to assisted stops also clears this duty. |

**Repairs and verification.** Holding a look key at the end of head travel now lets a parked renderer sleep. Stop errors just beyond 1 m have a distinct readout. The headlight beams stay on the train as you change seats. The carriage display uses a small static lettering atlas and the handstraps reuse the carriage mesh. The Node suite traces sight lines to the sign and swinging grips, checks successful and missed duties, and exercises muted announcements, reverse levelling, pause and context restoration. Run `node tests/ride-check.js` for a complete guarded trip through the page and recording WebGL host.

**Historical Round 4 result, not the current release test count:** all 149 tests passed on Node 22.22.3. Across the 147 streaming boundaries, the recording host measured peaks of 27 draws per frame, 42,130 triangles and 54 resident mesh buffers.

## Round 1 (Codex)

**Signal Run · 九龍塘 → 樂富** is a playable 1.19 km section of the Kwun Tong line. Double-click `index.html`, choose **駕駛短途 / Drive** on the green line map, and press **W** to depart. Match the speed band as the nose of the train passes each of two street crossings. Bring the nose to a standstill at the gold mark in Lok Fu to earn the third punch on your service ticket.

| Shift | Waterloo Road 窩打老道 · 325 m | Junction Road 聯合道 · 1,091 m | Lok Fu 樂富 · 1,190 m |
| --- | --- | --- | --- |
| 黃昏練習 / Dusk | 46–58 km/h | 25–37 km/h | Stop within ±8 m |
| 雨夜當值 / Rain | 49–55 km/h | 28–34 km/h | Stop within ±3 m |

Tap a handle once to select it. **W / ↑** applies power, **C** coasts, **Space / ↓** applies the service brake, and **P** pauses. The same handles are on screen. Watch the green band under the speed instruction. At the last approach the cab shows how much further you can travel before braking. If you stop short, use a little power to draw forward. Passing the far end of the stopping zone closes the ticket.

Each crossing prints your measured speed. The **♪** button enables a short chime when a check is scored. The final ticket records your running time and the distance from the stop mark at standstill or overrun. A perfect ticket can set a local best for its shift. The camera switches from a whole-line map to a moving two-car model at departure. The map button switches views during play. Opening the service suspends the original loop. A hidden tab or interrupted graphics context pauses the short run until you resume.

**Geography.** The compact course uses seven consecutive vertices of the bundled OSM rail trace and its two station records. The game converts the extract’s east/south metre coordinates back to longitude and latitude, then projects them into the district’s WGS84 local metre grid. The stop marks are the nearest points on the rail to the station records. The resulting polyline measures **1,189.6 m**. The two gates sit at intersections with OSM ways **98687207** and **249552414**. Speeds, braking rates and stopping tolerances are game rules. [Rail extract](data/osm-mtr.js) · [District sources](data/SOURCES.md)

**Street model and light.** The cutaway displays the underground alignment on a level base amid **394 street segments, 103 park and sports areas, and 381 building footprints**. Of those buildings, **350** have supplied height differences. The others use storey counts or an estimated height. The model retains upper blocks over podiums and simplifies small outline details. WYS and Festival Walk use their mapped footprints. The shifts depart at **17:28 HKT on 26 November 2026** and **19:33 HKT on 21 June 2026**. Sun direction and lighting advance with each simulated minute. The June shift is a simulated rainy evening with longer braking distances, illuminated windows and wet street reflections. [Environment and source notes](SOURCES.md)

Map and rail data **(c) OpenStreetMap contributors** under ODbL 1.0. Building and terrain data **© Government of the Hong Kong SAR — Lands Department / CSDI Portal**. [Local attribution and licence details](data/SOURCES.md)

**Node verification.** Run `node tests/run.js` for the full suite and `node tests/ride-check.js` for the original cab trip. New tests exercise the source trace and intersections, both complete services, missed checks, overrun, replay, saved times and graphics recovery. The Node WebGL recorder submits **29,094 triangles in three draw calls** per short-run frame and reuses the uploaded buffers. Actual frame rate depends on the device.
