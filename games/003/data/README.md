# 九龍塘／浸大街景資料

呢個資料夾保留場景用過嘅 OpenStreetMap（OSM）原始座標、來源版本同處理方法。遊戲直接讀 `js/place.js` 入面嘅離線資料，唔會連地圖 API，亦唔使 build。呢個係有選取範圍嘅立體示意場景，唔係完整導航圖。

## 來源同授權

**© OpenStreetMap contributors · ODbL 1.0**

- 地理資料擷取日期：**2026-11-26**。
- 原始 API 請求：<https://api.openstreetmap.org/api/0.6/map?bbox=114.1778,22.3358,114.1858,22.3425>。
- OSM 版權／署名說明：<https://www.openstreetmap.org/copyright>。
- Open Database License 1.0 全文：<https://opendatacommons.org/licenses/odbl/1-0/>。
- 本資料夾嘅地理資料同 `js/place.js` 內嵌嘅衍生地理資料按 ODbL 1.0 提供；遊戲程式同自行製作嘅程序材質係分開嘅作品。

`osm-hkbu-selected.osm` 保留選取過嘅原始 OSM nodes、ways、跑道 relation，同每項嘅 `id`、`version`、`timestamp`、原始 tags。無關呈現嘅 user／uid／changeset 欄位已移除；所有 way 引用嘅 node 都有保留，亦保留跨出顯示範圍嘅完整線段以便查證。

`osm-hkbu-selected.json` 係同一批要素嘅易讀座標記錄；`kind` 係本項目加嘅場景分類，唔係 OSM 原生 tag。`provenance.json` 有方法、數量、完整來源清單同兩個資料檔案嘅 SHA-256。

## 範圍、方向同比例

- 顯示邊界：西界 114.1783°E、東界 114.1842°E、南界 22.3363°N、北界 22.3420°N（全部 WGS84）。
- 原點：經度 **114.18145**、緯度 **22.33915**，聯合道近聯福道。
- **1 world unit = 20 米**；+X 向東、+Z 向南，北向係 −Z。
- 局部等距圓柱投影：`x = (lon − lon0) × π/180 × R × cos(lat0) / 20`、`z = (lat0 − lat) × π/180 × R / 20`，`R = 6378137 m`。
- 模型約 **607.49 米 × 634.52 米**；呢個數值由投影計出，唔係實地測量。

道路沿 OSM 中心線建立，超出模型邊界嘅線段會裁切。樓宇保留完整嘅來源輪廓，使用可處理凹多邊形嘅 ear-clipping 三角化，唔會為遊戲棋盤挖空校園。西南面一般背景樓宇都按公開 OSM footprint 顯示；冇加入個別建築嘅遊戲任務或特殊標籤。

資料內有五段地下／室內通道。凡 `tunnel=yes`、`layer<0` 或 `indoor=yes`，都保留原始紀錄但唔會畫成地面行人路；包括 OSM way 1462492669 嘅地下鐵路通道。戶外樓梯對應線段會保留。

## 可逐項查證嘅校園幾何

| 場景要素 | OSM 來源 |
| --- | --- |
| 逸夫行政樓 Shaw Tower | way 236995986 |
| 區樹洪紀念圖書館 | way 922423550 |
| 永隆銀行商學大樓 | way 494091223 |
| 思齊樓 David C. Lam Building | way 494091224 |
| 大學會堂 | way 493843924 |
| 查濟民科學大樓 | way 493838899 |
| 偉衡體育中心 | way 293754623 |
| 伍宜孫博士大樓 | way 294536429 |
| 浸大橋主線／北面接駁 | ways 152360107、293754624 |
| 聯校運動中心邊界 | way 38314650 |
| 田徑跑道 | relation 2352074；外環 way 176184919、內環 way 176184921 |
| 足球場 | way 176184944 |
| 聯合道 × 聯福道交點 | node 7821587813 |

跑道用來源外環同內環建立，唔係憑印象畫嘅橢圓。足球場四角嘅局部投影邊長約 **100.52 × 63.80 米**；呢個係 OSM 座標推算值，唔係官方球場測量。白線粗幼、中心圈嘅樣式為遊戲畫面而簡化。

樓宇中英文名稱以浸大 **2026 年 8 月**校園圖核對，包括 WYS 伍宜孫博士大樓、OEE 溫仁才大樓東翼，以及 WHS 偉衡體育中心。原始 OSM 舊名／錯字仍留喺 raw 檔案，方便比較。

## 乜嘢係示意，乜嘢係來源數據

座標、道路走向、樓宇 footprint、跑道輪廓、橋樑平面路線，同標記過嘅行人過路位置來自 OSM。OSM 本身可能有遺漏或誤差，今次冇做實地測量。

樓高優先用 OSM `height`，並標示未經本項目獨立核證；有 `building:levels` 而冇樓高就用 **每層 3.4 米**嘅示意換算；兩者都冇就用已披露嘅模型高度。場景地形係平面。道路寬度（無來源 width 時）、行車線虛線、天橋高度／欄杆、窗戶分格、鋪地、巴士站設施、燈柱，同每棵花園樹嘅位置高度，全部係示意模型。

舊校園暖灰、灰綠同淡粉色材質參考政府電影拍攝場地資料庫嘅**舊照片**，但係全新程序顏色，冇複製照片、貼圖，亦冇聲稱係目前外牆顏色。行人過路黃線參考運輸署資料；只有 OSM 標記嘅位置先畫過路設施，尺寸係示意。

## 官方核對資料（只存連結，冇附受版權保護地圖／照片）

- 浸大地理位置／前往方法：<https://www.hkbu.edu.hk/en/quick-links/campus-map.html>。
- 浸大物業處校園圖，2026 年 8 月：<https://eo.hkbu.edu.hk/content/dam/eo-assets/campus-map/kowloon-tong-campus.pdf>。
- 地政總署道路中心線 metadata：<https://portal.csdi.gov.hk/csdi-webpage/metadata/landsd_rcd_1637310758814_80061/html>。只用作路名核對，冇混入政府地理資料。
- 運輸署地面行人過路設施：<https://www.td.gov.hk/en/transport_in_hong_kong/pedestrians/pedestrian_crossing_facilities/at_grade_pedestrian_crossings/index_t.html>。
- 運輸署資訊標誌：<https://www.td.gov.hk/en/road_safety/road_users_code/index/chapter_8_the_language_of_the_road/signs_giving_information_/?print=1>。
- 香港政府電影拍攝場地資料庫，浸大：<https://fpf.ccidahk.gov.hk/en/location/detail.php?id=1109>。材質色彩觀察參考 `01109a.jpg` 同 `01109d.jpg`，照片冇附喺項目內。

要檢查資料同幾何，用原有 Node 測試命令就得：`node --test tests/place.test.js`；遊玩本身唔需要 Node。

## 維護時同步離線資料

更新來源時，先更新 `.osm` 同 `.json` 原始記錄，保留來源 ID／version／timestamp，再同步 `js/place.js` 內兩個 `EMBEDDED OSM DATA` 標記之間嘅 `DATA`。每個 feature 一行，方便直接睇差異；唔好只改 JSON 而漏咗 classic-script 快照。同步後亦要重算 `provenance.json` 嘅兩個 SHA-256、來源日期同數量。資料日期同 `Place.sources` 內嘅參考版本要按實際核對結果更新。

`tests/place.test.js` 會對比內嵌 DATA 同 JSON 原始資料逐項一致，並驗證 XML node 引用、檔案 hash、地理方向、投影比例、凹樓宇三角化同鏡頭範圍。維護步驟唔影響玩家雙擊 `index.html` 嘅開啟方法。
