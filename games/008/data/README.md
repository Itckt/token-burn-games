# 萬宜水庫東壩：資料、比例同重用聲明

呢個場景嘅**平面步道路線係真實政府向量資料**。山體、壩體、六角岩柱、消波塊、木棧道同海蝕洞入口就係本項目自行繪製嘅示意幾何；唔係航空測量、數碼地形模型，亦唔係洞穴內部重建。

## 隨項目附上嘅官方資料

- `east-dam-trail.geojson`：漁農自然護理署「郊野公園遠足路徑」資料集，萬宜地質步道東壩段，`TRAIL_ID=oth_55`、`OBJECTID=125`，全部 **71 個原始平面頂點**。
- `east-dam-provenance.json`：取用日期、確實查詢 URL、座標系統、重用條款、資料檔 SHA-256 同模型改動。
- `../js/eastdam-data.js`：同一條路線嘅離線 JavaScript 版本。普通 `<script>` 可以直接讀，唔需要 `fetch`、伺服器、API key 或網絡。

資料取用日期：**2026-11-26**。呢個日期只表示本項目取到資料嘅日子，唔係聲稱來源喺當日更新。官方服務冇喺呢次回應提供原始測量日期或更新日期。

來源：[香港政府 DATA.GOV.HK 資料集目錄](https://data.gov.hk/en-data/dataset/hk-afcd-afcdlist-hikingtrailscp)、[CSDI 官方資料集](https://portal.csdi.gov.hk/geoportal/?datasetId=afcd_rcd_1665568199103_4360&lang=en)、[可重現嘅 GeoJSON 查詢](https://portal.csdi.gov.hk/server/rest/services/common/afcd_rcd_1665568199103_4360/MapServer/0/query?f=geojson&where=TRAIL_ID%3D%27oth_55%27&outFields=%2A&outSR=4326&returnGeometry=true&returnZ=true)。

## 比例同精確度

| 項目 | 做法 |
| --- | --- |
| 平面座標 | 官方服務由 HK1980 Grid 轉成 WGS 84 經緯度；保留全部 71 個頂點，冇簡化線形。 |
| 場景原點 | 北緯 22.3636534891°、東經 114.3742170793°。 |
| 核心區 | 528 × 528 米；東為 +X，北為 −Z，地圖北向上。 |
| 水平比例 | 1:1 局部米制；每度經度 102996.80395974917 米，每度緯度 110735.21228310942 米。係原點嘅 WGS 84 橢球局部比例，唔係將地圖縮細塞入場景。 |
| 路線長度 | 官方 `Shape_Length` 約 1401.959 米；本地米制計算約 1401.954 米。差約 5 毫米唔代表來源測量達到毫米精度。 |
| 平面路線範圍 | 約 519.918 × 388.274 米，所以完整路線可以放入原有 528 米核心。 |
| 高程 | 官方 CSDI 路線只有 2D，冇提供海拔。遊戲以六個原創造型錨點，按平面路程插值成步道高度。`rawTrail` 第三欄保持 `null`，`trailElevation` 明確標成 `illustrative`。 |
| 地標位置 | 路線首尾係官方線形端點；S 形岩柱用漁護署網頁公開地圖標記。其他建築、石塊同洞口細節係示意位置，唔當作逐件實測。 |

水務署介紹嘅東壩長度約 485 米，係**工程壩體長度**；本路線喺壩頂嘅一段約 452 米，係另一個量度對象。東壩 106 米係**結構高度**，唔可以當成壩頂海拔。水塘最高容量水位資料係 +60.96 mHKPD，海面採用模型嘅 0 米基準；遊戲唔模擬當日潮汐或即時水位。

## 重用條款同署名

**路線資料及相關知識產權：香港特別行政區政府（漁農自然護理署）；來源：空間數據共享平台（CSDI）／DATA.GOV.HK。**

Route data and related intellectual property: the Government of the Hong Kong Special Administrative Region, Agriculture, Fisheries and Conservation Department. Source: CSDI Portal / DATA.GOV.HK.

[CSDI 使用條款](https://portal.csdi.gov.hk/csdi-webpage/doc/TNC)第 3 條准許按條款免費下載、分發、複製及作商業或非商業用途，並要求清楚標明政府與 CSDI 來源、確認政府及相關機構嘅知識產權；請保留呢份聲明同資料內嘅署名。完整責任及其他條件以連結內條款為準。呢個授權唔係 Creative Commons 授權，請唔好自行改標成 CC。

本項目冇打包 hiking.gov.hk 嘅 GPX、官方地圖圖像、單張圖片、Google 圖像、OSM 地圖或政府標誌。CSDI 路線以外嘅建模、標示及玩法係本項目自行製作。政府提供來源資料唔代表支持或認可本遊戲。

## 景點內容嘅一手參考

- [漁護署：萬宜地質步道 — 東壩段](https://www.hiking.gov.hk/trail/info/id/ZFNQcUI3R0toMzhFWHAwbUdQNXBwZz09)：火山岩、S 形岩柱、木棧道觀洞，官方步道頁列 2.8 公里來回路程。
- [香港地質公園：High Island 地質步道單張](https://www.geopark.gov.hk/sites/default/files/web/type/leaflet/pdf/2021-11/11-E-leaflet-High-Island-jest.pdf)：單程約 1.4 公里；沿途地質展示至木棧道海蝕洞觀景點。只用嚟核對地貌同路線順序，冇複製單張圖像。
- [漁護署：S 形六角形岩柱](https://www.hiking.gov.hk/promote/info/id/VkxUMG1za3hybXBtOEFJZ0h1VUltQT09)：網頁具名地圖標記位於北緯 22.364098222222225°、東經 114.37497°。地圖標記唔等同專業測量控制點。
- [水務署：萬宜水庫工程資料](https://www.wsd.gov.hk/filemanager/en/content_1884/G23-124%20High%20Island%20Reservoir_0511.pdf)：東壩約 485 米長、結構高度 106 米，外側約 7000 件每件約 25 公噸嘅錨形消波塊。
- [水務署：水塘資料](https://www.wsd.gov.hk/en/water-matters/harvesting-water/02/)：萬宜水庫最高容量水位 +60.96 mHKPD。

所有來源連結只供查證；遊戲本身唔會連線讀取佢哋。
