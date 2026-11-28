# 霓虹天橋 · Rift Relay — Neon Causeway

## 九龍塘實景版 · 2026-11-26

九龍塘上空嘅雙線卡牌戰：你帶領左邊青色「街坊電路」，對住右邊粉紅色 Vanta AI。機械自動行同打，你負責出兵、守線、搶目標，同睇準時機過天橋。

本版由上一版「香港夜更版」繼續升級。七張原創機械、六種模式、廣東話教學、天橋轉線同綠燈快線全部保留；背景改成有真實經緯度嘅九龍塘浸大一帶。全部模型、卡面、光效同聲音仍由程式產生，冇用 Google Maps 或 Street View 圖片。

## 今次嘅真實場景

- **街道同樓宇有資料根據**：窩打老道、聯合道、聯福道、廣播道同浸會大學道等道路，用 OpenStreetMap 線段重建，唔係將街名貼落隨機棋盤。校園樓宇用實際平面輪廓；浸大橋、聯校運動中心嘅跑道同球場亦保留來源幾何。
- **保留地理比例**：使用同一個本地經緯度投影，地面東西、南北都係每一模型單位 20 米。北方係模型 −Z；街區檢視提供北箭嘴、會按畫面揀長度嘅米制比例尺同地標標籤。建築高度、立面同部分路幅係簡化示意，唔冒充測量資料。
- **可睇清楚真實街區**：撳「街區檢視」會暫停目前賽事，收起虛構戰術台，展示周邊道路同校園；返回戰場後維持之前進度。實景係原創遊戲嘅環境，兩條對稱作戰線係虛構設計，唔係真實道路。
- **三個香港時間場景**：十一月下晝、十一月入夜、七月驟雨。太陽方向以 NOAA 近似公式計，日出日落用天文台 2026 年曆；季節數字用天文台 1991–2020 氣候平均。所揀時間、雨勢同材質係場景設計，唔係當日實況或天氣預報。
- **香港街道視覺語言**：中英雙語路名、黑字白底本地路牌，以及有燈控制過路處嘅黃條紋，按運輸署資料重畫；冇複製地圖貼圖或者街景照片。

**地圖資料：© OpenStreetMap contributors。** OSM 衍生資料以 [Open Database License（ODbL）1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供；遊戲畫面亦持續顯示相同署名。原始節錄、資料處理方式同物件識別碼放喺 `data/`；全部資料來源同真實／示意範圍見 [SOURCES.md](SOURCES.md)。

場景資料已經隨 ZIP 收錄。切換時間、天氣、鏡頭或檢視地圖唔會發出網絡請求，亦唔會改變攻擊、移速、能源、AI 或重播結果。

## 直接開嚟玩

1. **先將成個 ZIP 解壓**到一個資料夾。
2. 雙擊同一層嘅 **index.html**，用支援 WebGL 嘅 Edge、Chrome 或其他現代瀏覽器開。
3. 保留 `style.css` 同完整 `js` 資料夾喺 `index.html` 旁邊。

遊玩唔需要 Node.js、npm、網絡、CDN、帳戶、build 或伺服器。唔好喺壓縮檔預覽入面只開 HTML，否則瀏覽器可能搵唔到旁邊嘅程式檔。

如果顯示 WebGL unavailable，開啟瀏覽器硬件加速及 WebGL 後撳 Retry graphics。遊戲保留原本嘅顯示中斷恢復機制。

## 第一局：30 秒識出手

- 你係左邊青隊；對面粉紅隊係 Vanta。
- **按 2，再按 Q**：窯爐重盾去 A 線頂前面。
- **按 3，再按 Q**：稜鏡飛蜂跟住同一線，喺後面射擊。
- 見到敵人開始集火時，**按 Z** 幫 A 線開護盾。護盾免費，唔好只顧住等能量。
- 標準戰要拆晒對方兩座塔。3 分鐘到時，先比存活塔數，再比總耐久；完全一樣就和局。

畫面頂嘅三步教學會跟住真正成功嘅操作前進。你可以收起提示，或者撳「再睇教學」。唔會因為開教學而重開一局。

想轉模式或者換卡，**喺出第一張卡之前**撳「模式 / 換卡」，揀好後撳 **Apply setup**。開局前時間唔會流失。

## 六種模式

| 模式 | 時間 | 點樣贏 |
| --- | ---: | --- |
| 電塔攻防 · Relay battle | 180 秒 | 拆晒兩座敵塔；時間到先比存活塔數，再比總耐久。 |
| **綠燈快線 · Greenlight Rush（上版新增）** | 90 秒 | 獨佔當輪綠燈線橋心 2 秒得 1 分；先到 3 分勝，時間到比分。 |
| 夜更推車 · Freight Shift | 75 秒 | 推車附近己方機械比敵方多就推得郁；先送到兩架車勝，時間到比送貨數。 |
| 保險絲回收 · Salvage Circuit | 72 秒 | 執保險絲，每 12 秒自動入庫；先到 8 分兼領先勝，否則最後入庫比分。 |
| 校園送貨 · Parcel Run | 55 秒 | 護送 A 線綠色貨車穿過送貨門；到達嗰刻仍要生存。 |
| 守夜當值 · Night Watch | 45 秒 | 守住受損 B 線電塔；第 5、16、28 秒有敵方增援。 |

限時競賽比分相同會和局。送貨／守夜係有明確成功或失敗條件嘅練習。原有五種模式都保留；回收模式同摺扇截擊本身已經存在於原檔，唔係本次新增功能。

### 天橋轉線（香港夜更版保留）

- 花 **1 能量**，由 A 或 B 線調一部己方機械去另一條線；兩個方向共用 **12 秒冷卻**。
- **C：A → B；B：B → A**。亦可以用戰場下方兩個按鈕。
- 來源線必須有距離橋中心 **2.2 格內**、存活而且未被線圈定身嘅己方機械。
- 自動揀最接近橋心嗰部；同距離就先揀較早生成嗰部。按鈕提示會顯示預計調邊一部。
- 每次只調 **一部**；雙釘孖仔亦只調其中一隻。Parcel Run 貨車唔可以過天橋。
- 轉線保留血量、貨物、攻擊冷卻同攔截屏障冷卻。已經追住佢嘅飛行彈仍然會追住，唔會因為轉線憑空消失。
- 技能成功先扣能量；冇合資格機械、冷卻中或暫停時，唔會扣錢。

用途：另一條線突然失守、下一輪綠燈轉線，或者想將一部近戰機械拉走再開新戰線。呢個係有提示光圈嘅即時調動，唔係直接操控機械行路。

### 綠燈快線（香港夜更版保留）

- 每輪 **14 秒**。開始先有 **3 秒預告**，之後係 **11 秒綠燈**；A、B 線交替。
- 綠燈線中心 **1.6 格範圍**只得自己隊伍，連續維持 **2 秒**，就取得當輪一次 **+1 分、+1 能量**。
- 有敵人入到範圍，或者範圍變空，就要重新計 2 秒。每輪只有一次連線獎勵。
- 綠燈期間，該線**雙方**機械移動快 **30%**；攞咗分仍維持加速，到轉燈先完。
- 先得 **3 分**即勝；到 90 秒比分，同分和局。電塔仍會防守，但呢個模式勝負按連線數。
- 最後一個 tick 先處理傷害、再判連線，已被毀機械唔會死後得分。

## 七張原創卡

四張出戰卡會一直留喺手牌，唔需要抽卡。兩邊都由 7 能量開始，上限 10；每秒回復 0.46 能量。每次用同一張卡後，兩線共用 0.78 秒卡牌冷卻。

| 名稱 | 能量 | 耐久 | 攻擊／週期 | 射程 | 角色 |
| --- | ---: | ---: | --- | ---: | --- |
| 電弧快腳 · Arc Strider | 2 | 108 | 18／0.66 秒 | 0.92 | 快速近戰補兵。 |
| 窯爐重盾 · Kiln Ram | 3 | 248 | 31／1.18 秒 | 1.03 | 行得慢、頂得，保住後排。 |
| 稜鏡飛蜂 · Prism Wasp | 3 | 88 | 21／1.10 秒 | 3.15 | 血少嘅遠程支援。 |
| 線圈迫擊 · Coil Mortar | 5 | 156 | 46／2.05 秒 | 4.00 | 炮彈附近敵人再食 25 濺射。 |
| 織線補手 · Loom Tender | 3 | 102 | 9／1.15 秒 | 1.85 | 優先幫 2.65 格內同線隊友補 24 耐久；冇人要修先開火。 |
| 雙釘孖仔 · Splitpin Pair | 3 | 每部 62，共兩部 | 每部 11／0.70 秒 | 0.76 | 一張卡出兩部獨立快兵。 |
| 摺扇截擊 · Pleat Skiff | 4 | 118 | 13／1.15 秒 | 2.15 | 每 4 秒擋一發 1.6 格內敵彈，包括整粒迫擊炮彈；唔擋近戰同線圈。 |

場上青／粉色外殼顯示陣營，機身細小識別燈對應卡牌顏色。每張卡會顯示「可以出牌」或所需等待秒數；所選卡有耐久、攻擊週期及射程，手機都睇到。

## 控制

| 操作 | 鍵盤／按鈕 |
| --- | --- |
| 揀卡 | 1–4，或撳卡牌 |
| 出兵 | Q 去 A；E 去 B；亦可撳戰場路線或出兵按鈕 |
| 護線盾 | Z 保護 A；X 保護 B；免費減傷一半 5 秒，共用 22 秒冷卻 |
| 線圈 | F 開／取消瞄準；←／→ 揀位置；Q／E 放到 A／B，亦可直接點戰場 |
| 天橋轉線 | C：A→B；B：B→A；或用轉線按鈕 |
| 暫停／繼續 | P |
| 戰術／斜角鏡頭 | V |
| 街區檢視／返回對戰 | G，或「街區檢視」按鈕；檢視中 Escape 亦可返回 |
| 日期／天氣場景 | 九龍塘旁邊嘅季節選單；「資料」開啟詳細來源 |
| 聲音 | M；預設靜音，聲音由 Web Audio 即場合成 |
| 完整說明 | ? 或上方「玩法」 |
| 重開一局 | 暫停後 Restart match，或完場 Play again |
| 換卡／模式 | 未出第一張卡之前，撳「模式 / 換卡」 |

線圈消耗 2 能量、共用 14 秒冷卻。放落去 0.6 秒後生效，監察 6 秒；第一批敵人入場會受 18 傷害並定身 2 秒，仍可攻擊同修理。護盾會減少線圈傷害。

標準戰同兩個練習保留原有金色能量快取：獨佔標記中心 2 秒得 2 能量；空場或爭奪會重新計時。新綠燈模式有獨立目標，唔會同時出金色快取。

## 重播、練習同暫停

- 完場後 **Watch replay** 可以拖時間軸，睇 **Key plays**，或者跳去事件前 2 秒。
- **Take command** 會由該刻開一個獨立練習分支，保留當時血量、能量、飛行彈、技能同 AI 狀態。
- **Original replay** 返回原本時間線；**Retry position** 可以再試同一位置。
- 上方「重播」保留最近三場完成賽事。檔案模式如果唔容許 localStorage，仍可玩同睇當次頁面嘅重播。
- 開說明／戰報會暫停。轉分頁會暫停，返回後由你決定幾時繼續，唔會補計背景時間。
- 上一版改咗對戰規則，保存嘅重播採用 **v2**；今次實景更新沿用相同規則版本。舊 v1 資料冇刪，但唔會用新規則重播，避免播出唔同結果。

## 程式結構

所有 JavaScript 都係本地 classic scripts；純邏輯同時支援 Node CommonJS 測試。

| 檔案 | 責任 |
| --- | --- |
| index.html / style.css | 頁面、廣東話控制台、桌面／窄畫面排版 |
| js/app.js | 輸入、HUD、聲音、暫停、畫面恢復、主循環 |
| js/coach.js | 非阻擋式三步教學、目標提示、進度保存 |
| js/roster.js / workshop.js | 七張卡定義、廣東話名稱、四卡編隊、模式設定 |
| js/battle.js / drills.js | 固定每秒 30 tick 對戰、AI、各模式勝負 |
| js/transit.js | 天橋選兵／冷卻、綠燈週期及得分 |
| js/signal.js / coils.js | 原有快取及線圈 |
| js/freight.js / salvage.js / projectiles.js | 推車、回收及飛行彈／攔截 |
| js/replay.js / shelf.js | 記錄、關鍵片段、接管練習、版本化保存 |
| js/math.js / mesh.js / models.js / arena.js | 數學、程序建模、真實輪廓嘅街區、兩線戰術台 |
| js/place.js / environment.js | 離線地理資料、比例轉換、天氣常值、香港時間及太陽方向 |
| js/scene-ui.js | 場景選擇、街區標籤、北箭嘴、比例尺、來源說明 |
| data/ / SOURCES.md | OSM 原始節錄、來源、授權及真實／示意範圍 |
| js/renderer.js | WebGL、卡面、光效、動態解像度、減少動態效果 |
| js/instruments.js / dialogs.js | 戰況顯示、控制說明、戰報、重播列表 |
| tests/ | 完整 Node 內置測試及 DOM／WebGL harness |
| docs/ORIGINAL_README.md | 原版說明，保留作歷史參考 |
| CHANGELOG.md / VALIDATION.md | 本次審查、修改原因及驗證範圍 |

## 跑測試（只供開發，遊玩唔需要）

有 Node.js 嘅環境，可以喺呢個資料夾執行：

```sh
node tests/run.js
```

唔需要 npm install，測試只用 Node 內置模組。實際驗證環境為 Node 24.22.3。今次完整測試 **182／182 通過**（原有 156 個＋新增 26 個，冇刪舊測試）。完整結果同限制請睇 VALIDATION.md。

## Round 1 (Codex)

### 208 廣播道尾班車 · Broadcast Drive Last Bus

Double-click **index.html** and choose **208 廣播道尾班車 / Last Bus**. Drive a double-decker from the northern edge of the map to RTHK Television House. Serve all three stops by bringing the bus to a standstill inside each marked bay for one second. Your card match or replay waits while you drive.

| Stop | Approximate distance along Broadcast Drive from the start |
| --- | ---: |
| 范信達道 · Fessenden Road | 33 m |
| 馬可尼道 · Marconi Road | 194 m |
| 香港電台電視大廈 · RTHK Television House | 335 m |

Tap **Depart**, then use **Space** or the large on-screen button to apply and release the brake. The bus accelerates automatically. The white pointer shows where braking now would bring you to rest. Brake as it enters the gold band. Once passengers have boarded, release the brake for the next stop. **P** pauses, **V** switches between the following camera and route overview, and **Esc** returns to the battle.

Practice gives you an 8 m allowance on either side of each stop. Timed duty gives you 60 seconds and a 4 m allowance. After an overshoot, retry the approach for a three-second penalty. The stop list records each parking error. The game keeps your fastest completed time for each duty locally when storage is available.

The three platforms carry KMB route 208 tags in the bundled OSM extract. The course joins three one-way road segments in traffic order and measures distance along their projected centrelines. The stop signs stand at their mapped coordinates. Hong Kong left-hand traffic determines the bus's lane. The duty clock, braking physics, vehicle model and painted target bays are game designs. **(c) OpenStreetMap contributors** · ODbL 1.0. [Source objects and height estimates](SOURCES.md)

### 天橋對戰 · Card battle

Before your first deployment, open **模式 / 換卡** to choose a rival. Relaxed gives you more time to react and Vanta skips snare coils. Express makes Vanta check the lanes more often. Both crews use the same energy income and card stats at every difficulty. Night Watch uses its three scheduled waves. Replay recordings include the chosen difficulty, and earlier v2 recordings use Standard.

The paired cyan and pink bars under each lane show both relays' remaining health. A threatened lane shows its guard key when the shield is ready. In the last 30 seconds of Relay Battle the scoreboard tells you who would win on time and by how many towers or hit points. Daylight and wet surfaces affect the battle lighting. On Broadcast Drive the headlights follow the bend of the road, brake lamps light while braking, and reduced-motion mode keeps the route camera fixed.

The district mesh now uses **33,157 triangles**, down from **39,315**, by omitting buried building faces and drawing flat areas once. The 107 mapped building footprints retain their sourced or estimated heights. Road paint, bus and stop bays reuse static WebGL buffers. All scripts and geometry load from this folder.

Verified with `node tests/run.js` on Node 22.22.3. **204 tests passed**, including all 182 existing tests and 22 new ones. The Node suite checks route continuity, stop accuracy, the full timed run, input, replay compatibility and WebGL draw calls. It checks the simulation at 30, 60 and 120 Hz. Hardware frame rate remains unmeasured.
