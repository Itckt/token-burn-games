# CURL CLUB 宵夜研究所

**一杯麵，大有學問。** 喺原有 3D 杯麵研究模型上，加入香港街坊訂單同外賣節奏挑戰；可以先玩，再返去睇杯底空隙、杯壁承托同加水原理。香港街景篇再加入政府道路資料繪成嘅離線地圖、五站旅程、建築微縮場景，同可切換嘅日夜雨景。

## 點開：照樣雙擊 index.html

1. 先將成個 ZIP **解壓縮／全部擷取**到同一個資料夾。
2. 保留 `index.html`、`style.css`、`js`、`data` 同其餘檔案嘅相對位置，唔好只抽起一個 HTML。
3. 喺 Windows 雙擊 `index.html`。如果開咗其他程式，右擊 → 開啟方式 → Microsoft Edge 或 Google Chrome。
4. 撳 **開檔接單**直接開始，或者跟住上面嘅 **新手開檔**做三個小動作。

**唔使安裝、唔使 npm、唔使開 server、唔使 build，玩嘅時候唔需要網絡。** 遊戲冇加入新 dependency、CDN、遠端字型或地圖服務要求；圖案、3D 網格、字型選擇同提示音都由本地檔案及瀏覽器內置功能處理。道路及氣候快照已包喺 project，唔會開頁先上網攞資料。Node.js 只係畀開發者跑測試，唔係玩遊戲嘅要求。

唔好直接喺 ZIP 預覽入面單獨開 `index.html`：瀏覽器需要讀埋旁邊嘅 `js` 同 CSS。所有檔案一齊解壓就得。

## 三個入口

| 畫面入口 | 可以做咩 |
| --- | --- |
| **宵夜挑戰** | 玩「茶記裝杯接單」同「外賣路測」，有即時結果、得分同重玩。 |
| **45 秒睇原理** | 保留原有五章動畫，新增廣東話重點；可以暫停、倒帶、逐章觀察。 |
| **自由實驗** | 保留原有六件工具，自由改麵餅直徑、杯壁斜度、加水量、切片位置等。 |

新手指引係可跳過、可重開嘅三步：**睇杯底 → 試配麵 → 開檔接單**。撳右上角 **新手指引**，隨時由第一步再睇。指引唔會自動替你交單，亦唔會鎖住其他模式。

## 香港街景篇：睇地圖、揀街區、轉日夜

「外賣路線地圖」係用[地政總署道路中線](https://portal.csdi.gov.hk/csdi-webpage/dataset/landsd_rcd_1637310758814_80061)離線繪製，北向朝上，橫直方向用同一座標比例；街口同全程畫面都有比例尺。道路資料修訂日為 **2026-11-10**，本地快照取得日為 **2026-11-26**。

| 想睇咩 | 操作及效果 |
| --- | --- |
| 預覽一個地方 | 撳 **九龍塘／太子／旺角／深水埗／荃灣**其中一站；地圖及 3D 背景切到嗰個街區，暫時取消跟隨遊戲。 |
| 睇附近／成段旅程 | **街口**係近景；**全程**睇五段中線關係。切換只改地圖範圍。 |
| 回到進行中嘅訂單或路測 | 撳 **跟隨遊戲進度**。訂單跟相應街區，路測紅點會沿所選道路中線移動。 |
| 比較季節 | 「氣候參考」揀 **11 月・秋日**或 **6 月・雨季**。 |
| 比較光線 | 拉「場景時間」06:00–23:00，或者撳 **日中／日落／宵夜**；預設係 19:30 香港時間。 |
| 睇雨景 | 撳 **雨景示意：關／開**，切換雨紋同場景氣氛。 |

預覽地方、調節季節／時間／雨景會停低正在進行嘅路測，等你睇完再明確撳 **繼續路測**；唔會喺探索畫面期間偷偷用晒接杯時間。

### 有實際道路走向嘅五站旅程

旅程由浸大附近 **聯合道 × 禧福道**出發，先沿聯合道到九龍塘站，再依次去太子、旺角、深水埗、荃灣。各站係道路交界，區內地標另有標記。

| 站 | 路測終點 | 本段中心線長度，約 | 區內場景／地標 |
| --- | --- | ---: | --- |
| 九龍塘 | 聯合道 × 窩打老道 | 273 m | 善衡校園附近嘅校舍及樹蔭示意。 |
| 太子 | 太子道西 × 彌敦道 | 2.53 km | 花墟道、花盆同店舖示意。 |
| 旺角 | 彌敦道 × 亞皆老街 | 0.53 km | 雷生春。 |
| 深水埗 | 長沙灣道 × 欽州街 | 1.73 km | 美荷樓。 |
| 荃灣 | 沙咀道 × 眾安街 | 9.24 km | 三棟屋村。 |

全程所選中線幾何長度約 **14.30 km**，由同一份本地座標逐段量度。每段玩法仍然係 **3 秒**：呢個係壓縮節奏，唔係實際車程；較長嘅地理路段唔會改變接杯指針嘅節奏或判定窗口。路線冇驗證單程、轉彎限制、行人通道或交通狀況，**唔係駕駛／步行導航**。地標亦未必貼住主線，地標距離只係直線位置參照。

### 建築、路牌同杯麵各有比例

美荷樓嘅 H 形平面參考官方已評級建築範圍；雷生春借用官方受保護地界作平面參考，唔當作經量度嘅外牆輪廓；三棟屋嘅古蹟地界只喺地圖顯示，3D 另用三進中軸、院落及房舍關係重畫。層高、窗、外廊、顏色、校舍、花店同鄰樓都係微縮示意，唔係測繪重建。

中英街名牌按[路政署 H 2206D](https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2206d.pdf)嘅白底黑字及 **1500 × 324 mm 比例**自行繪製，用裝置系統字型代替專用路牌字型。牌上係真實街名，商店字樣及杯身包裝則係原創。

**杯麵刻意放大，3D 街區、杯同地圖唔係同一比例。** 地圖線寬用嚟分辨類別，唔代表道路實際闊度。詳細來源、建築身份、輪廓變換及限制見 [SOURCES.md](SOURCES.md)。

### 氣候係參考，雨景由你揀

顯示數值來自[香港天文台 1991–2020 氣候常值](https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm)：11 月月平均氣溫 **22.2°C**、相對濕度 **72%**、月平均總雨量 **39.3 mm**；6 月分別係 **28.3°C、82%、491.5 mm**。呢啲係月平均，唔係當日或每個街口嘅即時天氣，亦唔會跟時間拉桿變成逐小時氣象讀數。

秋日場景用 [2026-11-26 年曆時間](https://www.hko.gov.hk/en/gts/astron2026/files/2026cal11.pdf)：日出 06:43、日落 17:38；夏日用 [2026-06-21](https://www.hko.gov.hk/en/gts/astron2026/files/2026cal06.pdf)：日出 05:40、日落 19:10。全部係香港時間 UTC+8。明暗同暖色喺日出日落附近平滑過渡，屬視覺示意，唔係太陽方位／陰影測量。

**月總雨量唔係每小時雨勢。** 雨景係獨立開關，唔代表當時真係落雨，亦唔會改接杯判定、計分或杯麵物理。來源及條款集中喺 [SOURCES.md](SOURCES.md)；冇使用 OSM、Google Maps 或 Street View 圖像。

## 玩法一：茶記裝杯接單

喺 **宵夜挑戰 → 01 裝杯接單**，按訂單要求調整麵餅。兩個讀數都達標先撳 **交單驗收**；收貨後撳 **接下一張單**。呢個模式**唔計時**，可以慢慢拖、用方向鍵逐 1 mm 微調。

| 訂單 | 麵底空間容量至少 | 麵頂剩餘空位至少 |
| --- | --- | --- |
| 九龍塘 · 趕堂同學 | 70 mL | 40 mm |
| 旺角 · 夜更店員 | 120 mL | 30 mm |
| 荃灣 · 收工街坊 | 180 mL | 20 mm |

麵餅越闊，喺斜杯壁上通常坐得越高：麵底空間增加，麵頂空間就減少。兩個目標要一齊滿足。**杯壁角度（進階）**可以改變杯形；初次玩保留原裝斜壁已經有解。

每張單滿分 **100 分、3 粒星**，三張合共最高 **300 分、9 粒星**。失敗交單每次扣該單 15 分；用提示扣該單 10 分，同一張單重複睇提示唔會再扣。成功交單最少仍有 40 分。只係拖拉試數值唔會扣分。

```text
該單得分 = max(40, 100 − 15 × 失敗交單次數 − 提示扣分)
提示扣分 = 用過提示就 10，未用就 0
100 分：★★★    70–99 分：★★    40–69 分：★
```

數值顯示四捨五入至小數一位，驗收會用完整精度，所以貼住門檻時要留意旁邊嘅 **達標／仲差幾多**提示。完整規則喺 `js/challenges.js` 同 `js/arcade.js`。

## 玩法二：外賣路測

喺 **宵夜挑戰 → 02 外賣路測**撳 **開始路測**。由浸大附近出發，五段依次到九龍塘、太子、旺角、深水埗，最後送到荃灣；上面嘅地圖會跟住遊戲進度。

每段路嘅指針會喺 **3 秒**內由左去右，再返左邊。佢入到中間目標區時，撳 **托穩！**或者空白鍵。每段只計第一次接杯；唔使連撳。3 秒都冇接就算失手。

| 結果 | 指針喺軌道上嘅位置 | 基本分 |
| --- | --- | --- |
| 完美接穩 | 43%–57%，中間金色區；包括邊界 | 100 |
| 接得住 | 32%–68%，綠色區內而金色區外；包括邊界 | 60 |
| 失手 | 其他位置，或者超時 | 0，扣一個機會 |

開局有 **3 個機會**。連續成功會加連擊分：第一下 +0，之後 +10、+20、+30、最高 +40；失手會清連擊。五段都完美接穩，就係 **100 + 110 + 120 + 130 + 140 = 600 分**。仍有機會並完成五段就成功送到；用晒三個機會會提早完結，可以重新開始。

**暫停**可以隨時停低。離開遊戲、開操作說明或切換視窗時，路測會暫停；返嚟睇到暫停提示，準備好再撳 **繼續路測**。呢個模式用實際時間推進，唔會因為漏咗畫面更新而無限重播同一段。

## 操作同回饋

| 想做咩 | 操作 |
| --- | --- |
| 轉個杯睇 | 喺模型上拖動；鍵盤 A／D 轉向，W／S 改俯視角度。 |
| 放大／縮小 | 模型右下角 +／−、滑鼠滾輪、觸控縮放，或者鍵盤 +／−。 |
| 睇完整杯身／剖面 | **Exterior／Cutaway**，或者 C。 |
| 重設鏡頭 | 模型右下角重設按鈕，或者 R。 |
| 外賣接杯 | **托穩！**或者空白鍵。 |
| 微調拉桿 | 先點選拉桿，再用方向鍵；拉桿保留瀏覽器原生鍵盤操作。 |
| 開操作說明 | 右上角 **操作**，或者 ?；Esc 關閉。 |
| 開關聲音 | 挑戰模式右上角 **聲音：關／開**。預設關閉。 |

提示音由瀏覽器即場合成，冇外置音檔；聲音唔可用時仍然可以照玩。分數、星星、達標狀態、接杯結果同剩餘機會都有文字顯示，唔需要靠聲音分辨。

瀏覽器容許本地儲存時，會記住兩種玩法各自嘅**最佳成績**，同新手指引已完成／已略過嘅狀態。三張訂單完成或路測完結後先記錄成績；唔會保存未完成嗰局。私人瀏覽、儲存權限被拒絕、紀錄損壞等情況唔會令遊戲開唔到；畫面會提示成績暫時儲存唔到。

## 原有教學同實驗一樣喺度

原有英語技術內容保留；五章教學多咗廣東話重點，方便先理解再研究英文標籤。

| 章節開始 | 原有章名 | 廣東話重點 |
| --- | --- | --- |
| 0:00 | The air gap | 睇麵餅下面預留咗幾多空間。 |
| 0:08 | The snug fit | 睇斜杯壁點樣托住麵餅，唔使另加一層托架。 |
| 0:17 | In transit | 睇杯底輕微變形時會用到邊段空隙。 |
| 0:25 | The pour | 睇水穿過麵條，喺底部聚集再升高。 |
| 0:36 | The steep | 睇軟化麵條伸入原本嘅空隙。 |

六件工具仍然包括 **Fit、Support forces、Slice scanner、Metered pour、Transit test、Fit finder**。章節選擇、0.25× 至 2× 播放速度、Repeat step、Observation stops、Trace immersion、逐條麵追蹤同三題理解練習亦保留。下面英文參考列出完整操作及模型定義。

## 模型數值代表啲咩

訂單嘅 mL 係**乾麵餅最低點以下嘅空間容量**，唔係建議落幾多熱水煮麵。杯深 100 mm 係呢個示意模型嘅參考尺度；45 秒係壓縮咗嘅教學時間，唔係真實浸麵時間。

外賣路測嘅節奏、機會同連擊係遊戲規則，唔係真實包裝抗撞測試或麵餅損壞預測。原有承托力工具亦用咗剛性麵餅、光滑對稱杯壁等簡化假設；可以用嚟比較設計關係，唔應當成實物安全認證。

WebGL 啟動唔到或者中途斷線時，會用剖面圖繼續顯示；連 Canvas 2D 都唔可用，就提供文字讀數。圖形效果同流暢程度仍然受裝置及瀏覽器影響。

## 完整 project 包咗啲咩

| 檔案／資料夾 | 用途 |
| --- | --- |
| `index.html` | 原有入口；所有模式由呢度開。 |
| `style.css` | 介面、響應式排版、教學卡同挑戰畫面。 |
| `js/` | 完整本地 JavaScript 原始碼，包括模型、工具、教學、兩個玩法、地理資料、天氣場景及街區網格。 |
| `data/` | 官方道路／地標 GeoJSON 快照、來源 metadata、取得日期、處理參數及完整性雜湊。 |
| `tests/` | 原有測試、支援工具，同玩法／指引／地理／氣候／街景嘅回歸測試。 |
| `README.md` | 呢份開啟方法、遊戲規則同原有英文技術參考。 |
| `CHANGES.md` | 讀碼診斷、改動原因、修正範圍同驗證方法。 |
| `SOURCES.md` | 逐項來源 URL、歸屬／使用條款、資料日期、幾何變換、模型比例同局限。 |

## 開發者驗證

如電腦已有 Node.js，可以喺 project 資料夾執行：

```sh
node tests/run.cjs
```

測試使用 Node 內置 runner，唔需要安裝測試套件。**2026-11-26 最後完整執行：185／185 通過，0 失敗、0 略過。** 上一輪 153 項全部保留，既有測試檔冇改動；今輪新增 32 項：地理 7、氣候 7、街景 6、地圖／場景介面 12。

原有覆蓋包括模型／播放／離線資源、訂單可解性、未四捨五入嘅驗收門檻、接杯邊界、計分、失手、重複輸入及新手指引嘅儲存失敗。新測試檢查路線貼合原始中線、五段連續性、座標投影、距離、簡化容差、來源快照雜湊、日夜時間邊界同街區網格。部分介面及繪圖測試使用 **mock DOM／WebGL 呼叫記錄器**，驗證程式流程，唔係真實瀏覽器像素驗收。實際執行結果以測試輸出及 [CHANGES.md](CHANGES.md)嘅對應日期紀錄為準。

---

## 原有英文技術參考 / English technical reference

以下保留原有教學、工具同模型說明。頁面頂部入口已加廣東話名稱：**Guided lesson 對應「45 秒睇原理」；Packing bench 對應「自由實驗」**。原有工具內嘅英文標籤仍然一致。原版提到嘅 Node 版本係當時嘅驗證記錄，唔代表遊戲需要該版本或需要 Node 先開得。

### Inside the noodle cup

A 45-second interactive 3D lesson about a small packaging decision. A cutaway exposes the dry noodle block, the tapered wall that holds it, and the air beneath it. Follow that pocket through a bump in transit, a pour of hot water, and the loosening of individual strands.

#### Run the lesson

Keep `index.html`, `style.css`, and the `js` folder together. Double-click **index.html** in a browser with WebGL enabled, then choose **Play lesson**. The page opens paused so you can inspect the first cutaway. Everything loads from the folder, including the original cup artwork. No installation, server, or build step is required.

If WebGL is unavailable, the page explains the problem and keeps the five captions, labeled cross-section diagrams, timeline, and chapter controls available.

#### What to watch

| Start | Chapter | Detail to look for |
| --- | --- | --- |
| 0:00 | The air gap | The bracket spans the space between the floor and the underside of the dry block. |
| 0:08 | The snug fit | The block lifts and settles. Follow the seating line to see where the narrowing walls catch its edges. |
| 0:17 | In transit | The block moves with the cup. A knock flexes the base into the clearance below the brittle strands. |
| 0:25 | The pour | Water trickles through the curls into the lower pocket. The rising level wets the underside before covering the top. |
| 0:36 | The steep | The curls hydrate and spread into the former air gap. Watch the strand label follow the same noodle as it moves. |

The timeline compresses the changes so they are easy to compare. The heights, motions, and water flow illustrate this tapered cup design.

#### Controls

| Action | Mouse or touch | Keyboard |
| --- | --- | --- |
| Play, pause, or replay | Playback button | Space |
| Change chapter | Chapter card or previous/next button | Left / Right arrow or 1–5 |
| Seek within a chapter | Drag the progress slider | Focus the slider and use its arrow keys |
| Orbit the model | Drag across the cup | A / D to turn, W / S to tilt |
| Zoom | Scroll or pinch | − / + |
| Inspect the wrapper | Select **Exterior** or **Cutaway** | C |
| Return to the current chapter’s camera angle | Reset button on the model | R |
| Open or close help | **Controls** or the close button | ? to open, Esc to close |

Manual framing carries across chapter changes. Opening help or switching to another tab holds the lesson clock. The camera respects the reduced-motion setting.

#### Run the tests

From this folder, run the following command with Node.js. It uses the built-in test runner in a single process and works in shells that restrict child processes.

```sh
node tests/run.cjs
```

The suite exercises the actual page scripts with a small event and graphics-call recorder in Node. It checks the five captions, a complete 60 Hz playback, scrubbing, mouse and touch controls, context loss and restoration, and the illustrated fallback. Geometry tests check strand-to-wall contact, clearance, hydration, camera framing, and a sight line through the opening. Rendering tests check shader source structure, precision agreement, buffer bounds, drawing order, and local asset references. Verification uses Node 22.22.3 and runs entirely from the command line.

#### How the model works

- `js/math.js` implements the vector operations, column-major transforms, camera projection, and damping.
- `js/meshes.js` builds the paper shell, curled foil, swept noodle strands, toppings, and water. Each strand has corresponding dry and hydrated positions and normals.
- `js/lesson.js` maps a time to a caption, water level, impact, and hydration state. Scrubbing backward reproduces the same physical pose.
- `js/renderer.js` uploads the meshes once per graphics context, generates the sleeve texture locally, and blends the two strand poses in a WebGL vertex shader. Capped pixel density and on-demand frames support the 60 fps target. Actual frame rate depends on the device.
- `js/diagram.js` draws the chapter cross sections. `js/app.js` handles playback, projected labels, input, and the responsive canvas.

#### Round 2

##### Try a different block

Choose **Packing bench** or press **B**. The slider changes the diameter of the dry noodle block in a fixed cup. The bench measures the generated strands and lowers the whole block until a curl touches the lining or the floor. The contact line and clearance bracket show where it stops. The model uses a floor-to-rim depth of 100 mm as its reference scale.

| Block diameter | Clearance below | First support |
| --- | --- | --- |
| 72 mm | 0.0 mm | Cup floor |
| 88 mm | 34.0 mm | Sloping wall |
| 94 mm | 51.5 mm | Sloping wall |

Use the slider’s arrow keys for 1 mm changes. **Guided lesson** returns to the same playhead, camera angle, and model view. Playback resumes if it was running when you entered the bench.

##### Trace the rising pool

In **The pour** or **The steep**, choose **Trace immersion** or press **T**. Amber strands sit above the mean waterline. Teal strands sit below it. A curl can show both colours along its length. **Underside** and **Top** turn on the trace and pause at the instant the pool reaches the lowest or highest dry curl. This traces immersion in the pooled water. The falling stream can wet the top earlier.

The cross section now follows the playhead through the lift, base flex, pour, and steep. Scrub backward to compare two instants. If WebGL is unavailable or interrupted, the same live drawing moves into the main stage. Both the slider experiment and the waterline stops work there.

##### Check an explanation against the model

Below the chapters, **Check your understanding** has three questions about fit, transit, and immersion. Each answer gives specific feedback. Use **Try the narrow block**, **Freeze the bump**, or **Trace the waterline** to inspect the evidence. Answers stay with their questions while you explore. After all three are correct, **Try all three again** clears the answers.

##### Implementation and verification

`js/packing.js` derives the seating transform and cross-sectional outline from the dry mesh. Moving the slider reuses the uploaded meshes. `js/callouts.js` handles projected labels, and `js/checks.js` manages the questions. The diagram reuses its canvas between frames, and the player stops scheduling frames when a paused view settles.

The expanded Node suite checks every selectable diameter against the strand vertices, the transition between floor and wall support, and the two waterline stops against the fill curve. It exercises quiz retries, evidence buttons, hidden-tab timing, graphics loss during a drag, and restoration from the enlarged diagram. Mesh builders now reject invalid indices and malformed strand paths before they can produce broken triangles.

Run `node tests/run.cjs` from this folder. The tests exercise the shipped scripts and inspect recorded graphics calls entirely in Node.

#### Round 3

##### Look through a horizontal slice

Choose **Scan the air gap** in the opening chapter, or open **Packing bench → Slice scanner**. Move the violet sheet from the floor to the rim in 1 mm increments. **Mid-gap** passes underneath the suspended block. **Mid-block** reveals gold contours wherever the plane crosses a dry noodle.

The plan and side views share a 20 mm scale bar. The plan traces intersections with the same triangles you see in 3D. The side view locates the sheet against the fitted block and tapered wall. Try holding the sheet at 51 mm and changing the block diameter from 88 to 94 mm. The section goes from noodles to air as the larger block seats higher.

##### Measure how much water fits underneath

Open **Packing bench → Metered pour**. Add water in 1 mL increments, or choose **Fill to underside** to reach the exact first contact, including the last fraction of a millilitre. The meter measures the space from the cup floor to the lowest dry curl. Water can rise between strands beyond that point in the guided pour.

| Dry diameter | Depth at first contact | Water below the lowest curl |
| --- | --- | --- |
| 72 mm | 0.0 mm | 0.0 mL |
| 77 mm | 1.8 mm | 6.9 mL |
| 88 mm | 34.0 mm | 148.9 mL |
| 94 mm | 51.5 mm | 243.1 mL |

For a quick HKBU field note, try the same 50 mL dose with the 88 mm and 94 mm blocks. Both pools reach 12.5 mm because the cup is the same. The wider block leaves more air above the pool. If you narrow the block until the pocket holds less than your dose, the meter stops at its new capacity.

##### Replay a movement at study speed

The **Speed** menu offers ¼×, ½×, 1× and 2× playback. **Repeat step** or **L** loops the current chapter. Selecting a different chapter or scrubbing into it moves the loop there. In **In transit**, **Repeat the bump at ¼×** opens the cutaway and replays the movement slowly enough to follow the flexing base. Help, the packing bench and a hidden tab all hold the lesson clock.

##### Implementation and checks

`js/slices.js` intersects the seated dry mesh with a horizontal plane. `js/packing.js` computes the volume of the tapered pocket and inverts it to find the water height for a dose. The bench controls now live in `js/bench.js`. The renderer, illustrated instruments and restored graphics context share one measured noodle specimen. Moving either instrument reuses the uploaded geometry.

The diagram now updates its labels as soon as a pour or wall contact changes, and the timeline thumb stays inside the active chapter through its last frame. If Canvas 2D is unavailable, text gives the instrument reading and a striped sleeve keeps the WebGL model usable. If WebGL is interrupted, the enlarged drawing follows the selected instrument.

Run `node tests/run.cjs` for the full suite. It checks slice intersections against transformed noodle triangles, calibrates both diagram views against the ruler, and verifies the meter against an independent volume calculation at all 23 diameters. Playback and interface tests cover repeat boundaries, fractional doses, floor contact, graphics recovery and the text fallback.

#### Round 4

##### See how the walls carry the weight

In **The snug fit**, choose **See the support forces**, or open **Packing bench → Support forces**. The arrows on the cutaway show the directions of weight and support. The cross section resolves the support into upward and inward forces, measured in newtons. Its two bars share a scale.

This experiment treats the block as rigid and the two opposing walls as smooth, symmetric supports. With the original taper and an 88 mm block on the bench, an 80 g test mass weighs 0.78 N. Each wall pushes with 2.56 N, of which 0.39 N points upward. The inward components cancel and the upward components carry the weight. Straighten the walls and the block settles on the floor, which supplies the full upward reaction.

For an HKBU lunch-break check, halve the test mass to 40 g. Both force bars shrink by half while the seating height stays the same.

##### Measure where the softened curls go

In **The steep**, choose **Inspect the steep → Original air gap**. A dashed line on the lining marks the packed underside. Hatching appears on the parts of each curl that descend below it. The bracket measures the deepest reach into the former pocket. The waterline trace can stay on during this comparison.

| Pose | Reach into the original gap | Clearance left above the floor |
| --- | --- | --- |
| Packed | 0.0 mm | 34.3 mm |
| Half the gap | 17.2 mm | 17.2 mm |
| Loosened | 29.7 mm | 4.6 mm |

These are rounded readings from the guided specimen. **Half the gap** pauses at the first instant any strand surface reaches half the original depth. Scrub backward and the same curls cross the mark in reverse.

##### Pause at the evidence

Turn on **Observation stops** or press **O**. A diamond on the timeline marks the current chapter’s stop. Playback pauses at the empty pocket, the return to the seating line, a flex of the floor, the pool’s first contact with the underside, and the halfway crossing during the steep. Each stop has a caption with a measurement from the model. **Continue lesson** resumes playback. **Go to stop** jumps there directly. With **Repeat step** on, the stop returns on the next lap.

##### Implementation and verification

The playback controls now share one clock for speed, repeat and observation stops. The force diagram and other bench instruments share the seated-block outline. The guided mesh flattens protruding dry curls against the lining, and the flexing floor has interior rings so the surface follows the bracket during a bump. The scanner uses finer increments for sub-millimetre pockets. The wall map and transit test display **<0.1 mm** for a small positive clearance.

Run `node tests/run.cjs` from this folder. The Node tests check force balance across every selectable fit, compare the steep readings with the animated mesh, and exercise slow playback, long frames, repeat boundaries, scrubbing and graphics recovery. The instruments and observations also work in the illustrated and text-only fallbacks.

## Round 1 (Codex)

**Last Orders · 最後一轉** opens at the top of `index.html`. Drive the last block of five noodle deliveries. Choose **Start shift · 開車**, then watch the gold diamond. It shows where the van would stop if you braked now. Tap **Brake · 煞車** or press **Space** as the diamond enters the striped loading bay. The van slows to a halt, and the receipt shows your distance from the centre. **P** pauses the drive. **Cup lab** opens the original games, lesson and experiments further down the page.

金色菱形入咗條紋收貨位，就撳一次煞車。停早咗，下一轉就遲啲撳。送齊五單就收工，手上有兩份後備外賣。

| Order | Street and nearby landmark | Approach | Regular bay length |
| --- | --- | ---: | ---: |
| 1 · Mong Kok | Lai Chi Kok Road, Lui Seng Chun 雷生春 | 52 m | 10.0 m |
| 2 · Prince Edward | Flower Market Road, flower stalls 花墟 | 61 m | 8.6 m |
| 3 · Kowloon Tong | Junction Road, near HKBU Ho Sin Hang Campus 善衡校園 | 65 m | 7.6 m |
| 4 · Sham Shui Po | Berwick Street, Mei Ho House 美荷樓 | 71 m | 6.4 m |
| 5 · Tsuen Wan | Sai Lau Kok Road, Sam Tung Uk Village 三棟屋村 | 76 m | 5.6 m |

Each ticket starts a separate local approach. Cruise speed rises from 27 to 39.6 km/h. The game uses constant deceleration during braking, so stopping distance in metres is `v² / (2a)` for speed in m/s and deceleration in m/s². The van’s centre determines the score. Stopping within 1 m of the middle earns 100 points. The rest of the bay earns 70. Each successive delivery adds 10 more streak points, up to a 600-point perfect shift. A miss uses a spare and resets the streak. A third miss ends the shift. **Easy pace** reduces speed by 22% and widens each bay by 35%. Each pace has its own best score when local storage is available.

**Geography and lighting.** The supplied `data/` snapshot credits the Hong Kong SAR Government Lands Department for road centrelines and the Antiquities and Monuments Office for heritage polygons. It contains no OSM layer, station survey or measured building heights. The OSM attribution reference for this edition reads **(c) OpenStreetMap contributors**. The original data owners, feature IDs, source dates and terms are recorded in [the snapshot metadata](data/hk-geography-sources.json) and [SOURCES.md](SOURCES.md).

The street scenes use the existing WGS84 projection at 22.35° N, with separate east and north metres-per-degree factors. Each approach joins named road features, measures distance along their bends, and clips nearby centrelines to the visible block. The street and plan views put the van on the left and follow the same measured stopping point. The source-derived street lines use a 1.5 m simplification tolerance.

Mei Ho House uses its mapped H-shaped boundary. Lui Seng Chun uses the protected corner site as a plan reference. The six and four documented storeys respectively use an illustrative 3.2 m per floor. Sam Tung Uk's site contains three separate hall roofs and open courtyards. Neighbouring shops, heights, lane widths, loading bays and customers are game scenery. The shift starts at the bundled Hong Kong Observatory sunset of **17:38 HKT on 26 November 2026**. Subsequent stops move into twilight and lamplight.

**Offline rendering and controls.** Raw WebGL draws a static street mesh, the bay, the van and its stopping marker in at most four draws per frame. The van carries a rooftop noodle cup. Headlamps light the tarmac, shop signs use local lettering, and a successful delivery reveals the landmark with a short field note. A street plan with a north arrow and a 20 m scale is available throughout play and takes over if WebGL is interrupted. Reduced-motion mode holds the camera still during the drive. A paused shift waits for an explicit resume after a tab switch or visit to the lab.

Run `node tests/run.cjs` for the original suite and the new driving, map and rendering tests. These check source geometry, braking at different frame rates, bay boundaries, scoring, retries, input timing, graphics recovery and static mesh budgets. Round 1 verification covers **201 Node tests** (185 original and 16 new). The largest driving frame across both paces submits **4,264 triangles in four draw calls**. Device frame rate requires a GPU measurement.

## Round 1 (API)

**Startup repair.** The five delivery courses called `streetSun` before the weather module supplied it. The browser and CommonJS now use the same implementation. The unfinished rainy-junction variant, which had no matching cab controls or map selection, has been rolled back. Last Orders keeps its one-button dusk shift, two paces and existing score records. The cup lab’s rain toggle is unchanged.

**Read the retry receipt.** On Lai Chi Kok Road the regular van cruises at 7.5 m/s. Stop 7.5 m short and the receipt tells you to tap **1.0 s later** on the retry. The braking distance is the same on both attempts, so the correction is the signed miss distance divided by cruise speed, with the direction reversed. The live **Brake now** cue takes priority once the marker enters the bay. Driving through without tapping gives no invented timing correction. These are game timings, not road-driving advice.

**Dusk has a bearing.** At the opening stop the late-November sky is brightest towards the west-southwest (about 247° from true north), not towards a fixed side of the screen. Each delivery rotates that light into the same local axes as its street plan. The estimate uses the bundled HKO rise, transit and set times, the Observatory reference latitude of 22.3020° N, a solar hour angle of 15° per hour and a level-horizon rise/set altitude of −0.833° for the solar centre. After sunset the horizon glow fades into city lighting; building shadows remain illustrative. Street-name textures use the black lettering and white background of the bundled HyD plate specification.

The direction is calculated once per course. It needs no clock lookup, network access, extra geometry or draw pass. `tests/dusk-shift.test.js` checks the two seasons’ solar bearings, the five road rotations, the light received by WebGL and the retry hints in the no-graphics fallback. Run the full suite with `node tests/run.cjs`.
