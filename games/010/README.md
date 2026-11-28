# 半刻茶餐廳 · Half Past Tea · 油麻地實景資料版

**榕樹有蔭，茶有回甘。** 用上一輪「下午茶開更版」繼續升級，將原創「半刻」小店放入有真實資料根據嘅油麻地背景。可以自由探索，亦可以接客單、沖奶茶、整西多士、找續；保留原有店貓、卡位、風扇、原創收音機音樂、集印同明信片。

半刻係虛構茶餐廳，唔係真實商戶。今輪嘅實際街道座標、廟群建築特徵、香港時間、官方日出／日落同氣候正常值都有列明來源；窗外係原創插畫，唔係現場相片或精確全景重建。

## 點開

1. 解壓成個 ZIP 去同一個資料夾。
2. 雙擊 **index.html**，用有 WebGL 嘅桌面瀏覽器開。
3. 保留 ZIP 內嘅整個目錄結構：`index.html`、`style.css`、`js`、`data`、文件同測試。

**唔使 npm、唔使開 server、唔使安裝套件，亦唔使上網。** 仍然係普通 HTML + CSS + classic JavaScript scripts；冇加任何第三方 dependency。唔好只喺 ZIP 預覽視窗抽一個 HTML 出嚟開。

若裝置冇 WebGL，畫面會提供圖像後備介面：下方十件小物、沖茶、整西多、找續、兩個新玩法及明信片仍然用得。3D 模型、貼圖、招牌、插畫同樂曲都由 project 內原有程式產生。

## 今輪：真實街區、真實時間資料

### 1. 榕樹頭比例街圖

撳場景上方 **「睇真實街圖」**。街圖係以 OpenStreetMap 座標即時計算嘅本地向量圖，北向上，涵蓋約 **300 × 300 米**，有同投影嘅 **50 米比例尺**。

- 畫出廟街、上海街、眾坊街、街市街、彌敦道嘅真實彎折同位置關係，保留各段原始道路幾何。
- 保留廟街南北兩段之間嘅空隙，唔會畫一條馬路穿過廟前花園。
- 顯示天后廟組群用地同休憩花園面；六個地點可以直接點圖，亦可用文字按鈕／鍵盤選擇。
- 選點會顯示座標、地方細節同距天后廟嘅約略直線距離。呢個唔係步行導航，亦唔會讀取 GPS。
- 路線寬度、文字同標記係可讀性設計，唔代表實測馬路闊度。花園點係多邊形計算展示中心；街市街 × 彌敦道點喺西側行人道。

**© OpenStreetMap contributors** — 地理資料按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 分發，詳見 [OpenStreetMap 版權頁](https://www.openstreetmap.org/copyright)。離線精選幾何、原物件 ID／版本／時間戳記保留於 `data/yau-ma-tei-osm.json`；可查 [data/README.md](data/README.md)。遊戲畫面同地圖圖面亦有同一署名。

### 2. 窗外嘅真實建築細節

參考古物古蹟辦事處、政府評估、東華三院等資料，重畫日／夜窗景：五座相連廟宇、較大嘅中央天后廟、綠釉瓦、簡化雙龍爭珠／鰲魚屋脊、花崗岩入口、紅磚圍牆、竹節形欄杆，同榕樹樹冠／氣根。

原創街牌用繁體中文加英文：前景上海街，面向廟群時左邊北向眾坊街、右邊南向街市街。牌位係導覽式排版，唔係實際路牌位置。米色住宅、夜間暖窗、廚具舖、長凳同燈保留手作茶餐廳風格。全部由程式畫，冇使用 Google Maps／Street View 圖片、外部相片、地圖圖磚或遠端字型。

### 3. 香港時間、季節日照同掛鐘

預設 **2026-11-26、15:30 HKT**。拖時間掣或撳「朝早 09:00」「三點三」「傍晚 18:00」「今日嘅日落」，就會同步頁首時間、3D 掛鐘、掛鐘插圖、窗外明暗、近似太陽方向同日間陰影。時間由你選擇，唔會偷偷跟裝置鐘行，亦唔會改動三分鐘挑戰嘅倒數。

| 預設 | 日期 | 官方日出 HKT | 官方日落 HKT |
| --- | --- | --- | --- |
| 夏至 | 2026-06-21 | 05:40 | 19:10 |
| 秋日 | 2026-11-26 | 06:43 | 17:38 |
| 冬至 | 2026-12-22 | 06:59 | 17:45 |

上表逐項來自 [香港天文台年曆 2026](https://www.hko.gov.hk/en/gts/astron2026/almanac2026_index.htm)。畫面嘅太陽高度／方向另用 [NOAA 近似公式](https://gml.noaa.gov/grad/solcalc/solareqns.PDF)，參考點係香港天文台，唔會混稱為現場觀測。

**試法：先撳「傍晚 18:00」，再切換夏至同秋日。** 同一鐘數，夏季仍有日光，十一月接近完成暮光。太陽落到地平線以下就停止直射日光；夜間使用店內暖燈。陰影只喺有需要嘅主動時間改動時重新計算，閒置唔會不停重建場景。

### 4. 氣候正常值同自選雨窗

日期旁會顯示所選月份嘅平均氣溫、相對濕度同月總雨量，資料來自 [香港天文台 1991–2020 正常值](https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm)。例如六月平均氣溫 28.3°C、月總雨量 491.5 mm；十一月為 22.2°C、39.3 mm。

**呢啲係三十年統計，唔係即時天氣或所選日期嘅預報。** 月雨量唔會當成當刻雨勢。你可以獨立開關「雨窗」，包括夜雨；舊「午後／陣雨／入夜」按鈕仍可快捷用，分別跳到三點三晴天、三點三陣雨、當日官方日落後 45 分鐘。

新明信片改為油麻地郵戳，並印上你揀嘅日期同 HKT 時間。來源、精度範圍同地理資料授權完整列於 [SOURCES.md](SOURCES.md)。

原創日景、夜景同地圖嘅離線預覽見 [docs/README.md](docs/README.md)；呢啲係 Canvas 程序繪圖，唔係實地相片或 GPU 截圖。

## 第一次玩

撳頁首 **「第一次玩？帶我沖杯茶」**。教學會跟住你實際落咗幾多材料更新：

1. 撳 `+ Tea` 落三格茶。
2. 撳 `+ Milk` 落一格奶。
3. 撳 `Serve cup` 交杯。

落錯可以 `Undo` 逐格撤回。完成會得到「第一杯靚茶」獎章，再撳「開更試吓」接正式客單。教學可以隨時關閉，重新撳入口再做。

## 新玩法一：下午茶開更

招呼三位原創街坊：阿玲、趕堂同學、小巴司機。每人都要一杯奶茶、一件西多士，同埋正確找續。

- **悠閒開更：** 冇時間壓力，適合先熟習工位。
- **三分鐘挑戰：** 有 180 秒速度加分時間；到鐘後仍然可以完成，唔會鎖死或強制重開。
- 三個工位可以自由揀次序；每人三項都完成，先可以接下一位。
- 撳工位按鈕會開相應操作同近鏡。操作面板放喺 3D 場景上方，毋須先捲過場景。
- 奶茶按客單比例沖四格；西多按要求揀切法及配料；找續按已付款減總數逐粒放硬幣。
- 一個茶餐 $46，三位客人分別畀 $50、$60、$70，所以要找 $4、$14、$24。每張單都可以用抽屜現有散銀完成。
- 每個成功工位只計分一次。做錯可以修改再交，唔會卡死。

### 計分

| 項目 | 規則 |
| --- | --- |
| 完成一個工位 | 100 分 |
| 連續正確完成 | 每項另加 20 × min(連續數 − 1, 4) 分 |
| 每位客人小費 | $6 起，每次錯誤提交減 $2，最少 $0；每 $1 小費另加 10 分 |
| 挑戰模式速度加分 | 全部完成後，剩餘整秒 × 2 分 |
| 三星 | 全部提交正確，而且挑戰模式未加時 |
| 兩星 | 完成後準確率至少 75% |
| 一星 | 完成全局，其餘情況 |

完整悠閒更全對可得 1600 分。挑戰模式嘅速度加分另計；兩種模式最佳成績分開保存。

### 暫停同重玩

撳 **「暫停」** 會停鐘並鎖住工位輸入，避免暫停中交杯而遺漏計分。開啟說明、明信片、切換視窗或隱藏分頁，都會停鐘；回來後只計繼續玩嘅時間，唔會一次扣返離開期間。

客人之間同結果頁唔計時。完成後可「再開一更」。**「返去自由探索」會結束今更，恢復原有練習單；未完成一更唔會跨重新載入保存。**

## 新玩法二：街坊集印

親手揀模型、圖釘、物件卡，或者用客單翻頁，收集十件小物印章。初始自動顯示奶茶唔會免費送印。

- 每個新印都有一段廣東話小故事。
- 「俾個尋物提示」會提示一件未搵到嘅小物，並打開圖釘。
- 十件全齊得到「熟客留位」。
- 另外可以解鎖「第一杯靚茶」、「新伙記上手」、「金牌伙記」。
- 最佳成績、集印同獎章只存喺呢個瀏覽器。如果瀏覽器限制本地檔案儲存，遊戲會照常運作，並提示本次未能保存。

## 保留嘅原有玩法

自由探索時，**Tea bench** 可循環練三款茶；揀 **西多士** 可練切法配料；揀 **收銀機** 可練四張原有賬單。**Take a ticket** 係原有三張尋物客單，完成順序會另存。正式開更期間，呢個尋物客單入口會停用，以免兩套訂單混埋。

揀店貓可以叫佢行去三個位置；揀收音機可以切換三首原創樂曲，撳 **Listen** 先開始聲音；揀窗邊卡位可以調百葉簾。天氣、燈光、紅頂小巴、風扇蒸氣同 PNG 明信片仍然保留。

## 操作

| 動作 | 滑鼠 / 觸控 | 場景有鍵盤焦點時 |
| --- | --- | --- |
| 轉鏡頭 / 抬頭低頭 | 拖曳 | 按住方向鍵，逐幀平滑轉動 |
| 縮放 | 滾輪、雙指或 + / − | + / − |
| 揀小物 | 點模型、圖釘或物件卡 | 1–9；0 係第 10 件收銀機 |
| 自動運鏡 | Auto-orbit | Space |
| 重設視角 | 圓形箭嘴 | R / Home |
| 展開場景 | 四角按鈕 | F；Escape 返回 |
| 坐低 | Take a seat | V 換位；Space 企返起身 |
| 近鏡 / 遠鏡 | Close-up / Wide view | C |
| 窗景快捷 | 午後 / 陣雨 / 入夜 | W |
| 日期／時間／雨窗 | 場景上方日期選單、時間滑桿同按鈕 | Tab 移焦；選單／滑桿用方向鍵 |
| 街區探索 | 睇真實街圖 → 地圖標記或六個地點按鈕 | Tab 揀地點按鈕，Enter / Space 開啟 |
| 風扇速度 | Fan | B |
| 明信片 | Postcard → Save PNG | P |

滑鼠拖曳門檻維持 5px；touch / pen 改為 8px，減少輕微手震被當成拖鏡頭。縮放時會停低自動運鏡；放開方向鍵、離開場景焦點、切換視窗或開對話框，都唔會留低卡住嘅長按。

系統開咗「減少動態」時，自動運鏡預設暫停，蒸氣、風扇等保持靜止；玩家主動操作仍然有效。

## 程式結構

| 檔案 | 用途 |
| --- | --- |
| `index.html`、`style.css` | 廣東話遊戲入口、工位、客單、集印冊、響應式版面 |
| `js/app.js` | 場景整合、持續按鍵、選物、焦點及 graphics context recovery |
| `js/experience.js` | 新手教學、開更 UI、停鐘、成果、最佳成績與集印 UI |
| `js/shift.js` | 三位客人、任意工位順序、分數、時間與星級純邏輯 |
| `js/discovery.js` | 集印、獎章及存檔驗證純邏輯 |
| `js/tea.js`、`tea-bench.js` | 奶茶配方、份量、工位與出餐 callback |
| `js/toast.js`、`till.js`、`table-service.js` | 西多、找續、自訂客單與自由練習 |
| `js/orders.js`、`counter.js` | 原有尋物客單 |
| `js/math.js`、`mesh.js`、`world.js` | 原創幾何、十件小物及場景 |
| `js/art.js`、`prints.js` | 本地生成貼圖及插畫；奶茶插圖跟隨杯量／茶奶比例 |
| `js/ymt-art.js` | 油麻地廟群、榕樹、導覽街牌嘅原創日夜程序繪畫 |
| `js/neighbourhood.js`、`data/yau-ma-tei-osm.json` | 同步嘅離線 OSM 精選資料、米制投影、直線距離 |
| `js/hk-climate.js` | 天文台正常值／年曆、HKT 時間同 NOAA 近似太陽計算 |
| `js/place-context.js` | 比例街圖、六個選點、日期／時間／雨窗控制 |
| `js/simulation.js`、`gestures.js`、`seating.js`、`sightlines.js` | 鏡頭、手勢、座位及遮擋 |
| `js/shaders.js`、`renderer.js` | WebGL 1 光影、按需更新太陽陰影／掛鐘貼圖、蒸氣及 picking |
| `SOURCES.md`、`data/README.md` | 實際來源、版本／時間戳、數據精度同地理資料授權 |
| 其餘 `js` 檔案 | 原有店貓、風扇、百葉簾、街景、收音機、明信片 |
| `tests` | Node 原生測試；冇第三方測試套件 |

## 驗證

喺 project 資料夾執行：

```sh
node tests/run.js
```

本次完整結果：**175／175 通過，0 失敗**。上一輪完成版嘅 **142 項測試**全套保留；今輪新增 **33 項**地理、資料、日照、時間控制、美術同 renderer 回歸。詳見 `TESTING.md`，改動同原版弱點見 `CHANGELOG.md`。

**驗證界線：** 已跑程式整合、實際 UI 事件流程、CPU 深度 picking、幾何及插圖驗證。本次環境未能開本地 HTML 做真正瀏覽器／GPU 試玩，所以唔代表已驗證所有顯示卡、手機或實際 FPS。原有直接開檔入口、classic script 載入及全本地資產規則已保留並通過測試。

## Round 1 (Codex)

**街坊送茶 · Temple Street Tea Run** opens at the delivery desk. Pick **學徒 · Guided** and press **接單出發 / Ride**. The bike pedals automatically. Tap **Brake**, tap the street model, or press **Space** when the needle enters the green band. Deliver all three cups to finish the round. **入舖沖茶** takes you to the café counter and the indoor games.

| Cup | Handoff | Street distance from the previous stop |
| --- | --- | ---: |
| 1 | 街市街 × 廟街 · Market Street at Temple Street | 46 m from the Nathan Road pavement |
| 2 | 眾坊街 × 上海街 · Public Square Street at Shanghai Street | 139 m |
| 3 | 眾坊街 × 廟街 · Public Square Street at northern Temple Street | 49 m |

The **234 m** round follows consecutive node pairs in the bundled OpenStreetMap ways. It goes around the west side of the garden between the two ends of Temple Street. The bilingual street plate names the road under the bike. Local east and south coordinates are measured in metres from the mapped Tin Hau Temple point. Completing the round earns the **街坊送茶員** stamp in the café's collection.

- **Handling and scoring.** Each handoff has a higher cruising speed and a narrower target. Guided tolerances are ±3.4, ±2.8 and ±2.2 m. Express gives the rider the remaining metres and braking distance, with tolerances of ±2.5, ±1.9 and ±1.4 m. The game models braking at 2.4 m/s². An early or late stop shows the error in metres and lets you retry the approach. Each cup earns 100 points, up to 100 for precision and 50 for a first attempt. The closing receipt itemises a maximum of 750 points. Best scores are stored separately for each difficulty.
- **Camera and light.** The follow camera moves in as the bike sets off. **跟車** switches back to the wide view. Reduced-motion mode starts wide. Tap the HKT clock to switch between afternoon sun and lit shop windows after sunset. The model and café share the selected date, time and solar direction. Leaving the delivery desk or opening help pauses a moving bike. Press **Resume** to continue.
- **Map and architecture.** All 32 road ways and both site polygons come from the shipped extract. It contains the Tin Hau Temple compound and rest-garden boundaries. Individual building footprints, measured roof heights and station geometry are absent. The five green-roofed halls fit inside the compound. The bays, shopfronts, heights, banyans and red-roof minibus are illustrative. Map data **(c) OpenStreetMap contributors**, ODbL 1.0. [Offline source records and licence](data/README.md)
- **Rendering.** A 0.35 m simplification tolerance reduces 174 road vertices to 95. Under steady lighting, the WebGL town, active route and bicycle use three indexed draws per riding frame, with at most 10,134 triangles together. The static sunlight shadow map updates when the daylight direction changes. A projected 2D plan supports the same controls and scoring during WebGL loss.

**Verification.** `node tests/run.js` passed all 200 tests, including the 175 original tests and 25 new checks for the mapped route, handling, visibility, rendering, controls and saved results. Verification used Node only. Physical GPU frame rate remains unmeasured.

## Round 1 (API)

**Startup repair.** The delivery cards had been split into `js/delivery-routes.js`. Node loaded that dependency through `require`, but the page skipped it and stopped at `routes.outbound` before either game could start. `index.html` now loads the local route definitions before their consumers, using the same deferred classic scripts as the rest of the game.

**Try the 認路 · Market card** in the delivery docket before pressing Ride. The original 234 m Direct card is still the default. Market starts on Public Square Street by Nathan Road: deliver first at northern Temple Street, then at Shanghai Street, then at Market Street by the southern section of Temple Street. The garden separates the two sections; there is no shortcut through it.

On Market, the bike stops for directions at three junctions. Read the customer's clue, compare the north-up lettered exits, and choose the matching bilingual street button. A wrong exit stays crossed out; try another without restarting the order. Each first-choice exit earns 50 extra points **when that cup is delivered**, for a possible 900 on the card. Bests are separate by card and difficulty; old Direct scores still work. The exits follow the bundled OSM ways, but the customers and letter signs are game prompts, not real signs or cycling directions.

The docket, stop pins, bike, follow camera and paper fallback now use the selected card's distances. The fallback repaints when the route ink changes (overview, leg or junction), not for each pedal stroke. `tests/delivery-routes.test.js` covers mapped exits, a complete fallback round, score restoration and changing graphics context at a junction. Run the suite with `node tests/run.js`.
