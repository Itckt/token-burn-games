# 萬宜東壩實景版：資料來源、授權同重建界線

資料核對日期：2026-11-26。遊戲完全離線；下面嘅網址只供讀者查證，遊戲唔會連線請求資料。所有三維造型、畫面、招牌設計同程式都係本 project 嘅原創繪製，冇使用 Google Maps 或 Street View 圖片。

## 1. 真實路線：香港政府開放資料

- 提供者：香港特別行政區政府，漁農自然護理署。
- 平台：空間數據共享平台（CSDI）／DATA.GOV.HK。
- 資料集：[郊野公園遠足路徑](https://data.gov.hk/en-data/dataset/hk-afcd-afcdlist-hikingtrailscp)。
- 識別：`afcd_rcd_1665568199103_4360`；地物 `TRAIL_ID=oth_55`，萬宜地質步道東壩段。
- [原始向量查詢](https://portal.csdi.gov.hk/server/rest/services/common/afcd_rcd_1665568199103_4360/MapServer/0/query?f=geojson&where=TRAIL_ID%3D%27oth_55%27&outFields=%2A&outSR=4326&returnGeometry=true&returnZ=true)。
- [CSDI 使用條款](https://portal.csdi.gov.hk/csdi-webpage/doc/TNC)：容許免費商業及非商業下載、重製及分發，並要求識別政府、CSDI 來源及知識產權。完整適用條款以官方頁面為準。
- 路線資料及相關知識產權：香港特別行政區政府（漁農自然護理署）；來源：空間數據共享平台（CSDI）／DATA.GOV.HK。

`data/east-dam-trail.geojson` 保留官方 71 點 LineString，`data/east-dam-provenance.json` 記錄來源。`js/eastdam-data.js` 內嵌同一套座標，確保 `file://` 開檔無需 fetch。冇簡化或拉直官方路線。

本地座標以 22.3636534891°N、114.3742170793°E 為原點，X 向東、Z 向南，北面固定向地圖上方。短距離局部投影採用該緯度 WGS84 每度弧長；一遊戲米等於一平面米。官方路線水平長約 1,401.96 米，核心區 528 × 528 米。呢個係局部投影，唔係地籍級測繪系統。

**官方資料係二維，冇測量高程。** 高度另由原創造型錨點插值；原始 GeoJSON 唔會加入假裝實測嘅高度。所有 profile、飛行高度、坡度、模型水深同陰影遮擋都由示意地形計算。佢哋唔係現場讀數。壩頂、下坡路、岩柱腳、壩腳及木棧道保留真實平面轉折；步道寬度、岸線、山坡同設施外形則係藝術重建。

## 2. 地標、工程尺寸同岩石

| 官方資料 | 遊戲用途 |
| --- | --- |
| [漁護署：萬宜地質步道東壩段](https://www.hiking.gov.hk/trail/info/id/ZFNQcUI3R0toMzhFWHAwbUdQNXBwZz09) | 核實六角岩柱、S 形岩柱、木棧道同海蝕洞等路線內容；官方頁面來回約 2.8 公里，單程向量約 1.4 公里。 |
| [漁護署：S 形六角形岩柱](https://www.hiking.gov.hk/promote/info/id/VkxUMG1za3hybXBtOEFJZ0h1VUltQT09) | 官方地標位置 22.3640982222°N、114.37497°E；模型高度另行示意。 |
| [水務署：萬宜水庫工程單張](https://www.wsd.gov.hk/filemanager/common/pdf/PublicRelation/High%20Island%20Reservoir.pdf) | 東壩長 485 米、結構高度 106 米；藍色錨形紀念碑、雙 T 型消波塊、S 形岩柱及深色岩脈。106 米係結構高度，唔係壩頂海拔。 |
| [水務署：萬宜水庫新版資料](https://www.wsd.gov.hk/filemanager/en/content_1884/G23-124%20High%20Island%20Reservoir_0511.pdf) | 約 7,000 件、每件約 25 公噸嘅消波塊；遊戲只繪製代表性數量，唔聲稱逐件重建。 |
| [水務署：水塘資料](https://www.wsd.gov.hk/en/water-matters/harvesting-water/02/) | 萬宜水庫滿庫水位 +60.96 mHKPD，容量 281,124,000 立方米。容量屬整個水庫，唔係遊戲核心區計算結果。 |
| [漁護署：西貢東郊野公園地圖](https://www.afcd.gov.hk/english/country/cou_vis/cou_vis_cam/cou_vis_cam_cam/files/m17.pdf)／[地質公園：2025 東壩單張](https://geopark.gov.hk/sites/default/files/web/type/leaflet/pdf/2025-05/17_East%20Dam.pdf) | 核對北向、水庫與海灣方向、道路／消波堤／地標之間關係；圖像只作參考，冇放入遊戲。 |
| [地質公園：High Island 步道單張](https://www.geopark.gov.hk/sites/default/files/web/type/leaflet/pdf/2021-11/11-E-leaflet-High-Island-jest.pdf) | 地標沿途次序、木棧道觀洞終點及地貌關係。 |
| [地質公園：香港柱狀岩石](https://www.geopark.gov.hk/en/about_us/news/columnar-rock-HKGP-selected-1-first-100-iugs) | 淺色、富矽流紋質火山岩，約 1.4 億年；柱徑約 1.2 米、較大可達 3 米，作岩柱造型尺度同色系依據。 |
| [土木工程拓展署：High Island Formation](https://www.cedd.gov.hk/eng/about-us/organisation/geo/pub_info/memoirs/geology/vol/kkh/index.html) | 核實流紋質凝灰岩同柱狀節理背景。 |

岸線、紀念碑位置、消波堤外形、海蝕洞洞口同招牌係依官方圖文作原創概括，唔係全套建築測量。畫面採用淺啡岩柱、深灰岩脈、藍色錨形紀念碑、混凝土消波塊、棕底白字中英郊野指示牌。招牌文字同排版係本遊戲設計，唔係逐字複製現場招牌。

**水面分區：** 西北面水庫採用 +60.96 mHKPD 滿庫參考平面；東南面海灣採用 0 mHKPD 作畫面示意基準，唔代表平均海平面、當日潮汐或者當日水庫存水量。兩個高度各自有獨立範圍、倒影同碰撞，唔會將高水位鋪滿整個地圖。

**裁切範圍：** 只重建東壩步道核心區。破邊洲、標尖角山頂同消波堤西南端位於範圍外，冇壓縮距離塞入場景。全長工程尺寸作知識資料，唔代表每部分都喺核心區可遊玩。

## 3. 香港時間、太陽同氣候

- [香港天文台：時間服務基本名詞](https://www.hko.gov.hk/en/gts/time/item_list.htm)：香港標準時間 UTC+8。
- [NOAA General Solar Position Calculations](https://www.gml.noaa.gov/grad/solcalc/solareqns.PDF)：太陽位置用官方簡式，按固定日期 2026-11-26、東壩座標同 UTC+8 離線計算均時差、赤緯、時角、方位及高度。程式用 UTC 日期運算，唔受玩家電腦時區影響。
- [香港天文台：2026 年 11 月月曆](https://www.hko.gov.hk/en/gts/astron2026/files/2026cal11.pdf)：11 月 26 日官方參考日出 06:43、中天 12:10、日落 17:38。呢組係天文台參考位置，唔係東壩實測。
- [香港天文台：2026 年年曆](https://www.hko.gov.hk/en/gts/astron2026/files/HKO_almanac_2026.pdf)：官方天文參考以總部位置、平均海平面及無遮擋地平線為基準。
- [香港天文台：11 月日氣候常態 1991–2020](https://www.hko.gov.hk/en/cis/normal/1991_2020/dnormal11.htm)：11 月 26 日平均氣溫 20.9°C、相對濕度 73%、雲量 59%。係 30 年資料中以該日為中心嘅 5 日平均，**唔係 2026 年 11 月 26 日嘅觀測或者預報**。

簡式估算東壩日出約 06:42、日落約 17:38，中天約 12:10。日出／日落用太陽中心高度 −0.833° 門檻；地形觀測站嘅直射窗口則係太陽中心越過模型山脊嘅時刻，定義唔同。呢個簡式有約分鐘級偏差，唔代替專業星曆。

同一太陽向量驅動主畫面、兩層水面倒影、地形陰影同 Ridge observatory。固定日期日夜循環可以重播；唔會暗中跟玩家時區跳日期。59% 雲量作獨立雲層視覺參考，唔會轉成濃霧。晴、海霧、驟雨可自行揀；雨量、能見度、夜空、月亮同星星唔係實測模擬。

## 4. 授權整理

- 官方向量資料：按 CSDI 使用條款附來源及知識產權聲明；畫面、README、程式資料註解同 data 文件都有署名。
- 官方網頁／PDF：用作事實查證及原創造型參考；冇打包網頁相片、地圖圖像或者 PDF。
- 冇使用 OpenStreetMap 資料，因此呢版唔涉及 OSM 資料授權或署名要求。日後加入 OSM 時，必須喺遊戲畫面同 README 顯示「© OpenStreetMap contributors」。
- 冇使用 Google Maps／Street View 圖片、外部模型、外部字體、CDN、外部 JavaScript library 或執行時網絡請求。
