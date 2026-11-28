# 九龍實景考察：資料、座標同授權

本頁記錄 `hk-kowloon.json` 同 `../js/hk-geodata.js` 用嘅地理來源。資料下載日期係 **2026-11-26**；遊戲打開時直接用隨附副本，唔會連線下載地圖。原有 **2,352 米校園環線仍然係原創虛構路線**，唔代表真實港鐵路軌。實景考察另外使用下面嘅真實道路、建築輪廓同地點。

## 資料範圍

WGS84 範圍係西界經度 `114.172`、南界緯度 `22.3295`、東界經度 `114.191`、北界緯度 `22.344`，包括九龍塘站、又一城、香港浸會大學各校園、樂富站、聯合道公園同九龍仔運動場。

| 資料 | 隨附數量 | 原始來源 |
| --- | ---: | --- |
| 建築外圍多邊形 | 2,451 個建築記錄；保留 54 個內洞 | 香港地政總署 Building 資料集 |
| 有底部及頂部高度嘅建築 | 2,164 個 | 同一政府資料集；其餘 287 個高度差保持 `null` |
| 道路、行人路、樓梯等折線 | 2,656 條 | OpenStreetMap 原始 way 節點 |
| 公園、球場、跑道、綠地等面 | 328 個 | OpenStreetMap 閉合 way |
| 考察地點 | 11 個 | 原 OSM 節點，或者已標明係輪廓重心嘅地點 |
| A2 至浸大路線 | 約 1,004 米；87 個原節點、20 條原 way | 由 OSM 行人路連通圖求出 |
| 地形高程網格 | 134 × 117，即 15,678 個約 20 米間距取樣點 | 地政總署原始 5 米 DTM 數值 GeoTIFF；範圍外加 350 米緩衝 |

### OpenStreetMap 道路及公園

Map data © OpenStreetMap contributors. OSM 衍生部分按 [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供；版權及署名說明見 [OpenStreetMap copyright](https://www.openstreetmap.org/copyright)。本 project 嘅 OSM 選取、裁切、路線及 POI 衍生資料都保留 ODbL 1.0，隨附 JSON 係可再利用嘅資料副本。

實際使用咗以下兩個小範圍 [OSM API 0.6](https://wiki.openstreetmap.org/wiki/API_v0.6) 回應，冇下載地圖圖片、Google Maps 圖片或者 Street View：

- [北面摘錄](https://api.openstreetmap.org/api/0.6/map?bbox=114.172,22.333,114.191,22.344)
- [南面摘錄](https://api.openstreetmap.org/api/0.6/map?bbox=114.172,22.3295,114.191,22.333)

兩個回應按 feature ID 及版本合併。每個保留嘅來源有 `featureId`、`version`、`timestamp` 同原 OSM node／way 連結；下載副本嘅 SHA-256 喺 JSON 嘅 `metadata.sources.osm.files`。冇保留貢獻者用戶名、用戶 ID 或 changeset。政府建築資料獨立保存，唔會冒稱由 OSM 提供。

### 地政總署建築資料

Building data © Government of the Hong Kong SAR — Lands Department / CSDI Portal.

- [政府資料集 metadata](https://portal.csdi.gov.hk/csdi-webpage/metadata/landsd_rcd_1637211194312_35158/html)：資料集 ID `landsd_rcd_1637211194312_35158`；呢次記錄嘅更新日期係 `2026-11-19`，metadata 日期係 `2026-11-24`。
- [Building 資料規格](https://static.csdi.gov.hk/csdi-webpage/view/common/a6274d59beb11d8a5f0a10ef4ab96ea28201b600939f1868eee70ffcc5861d55)：定義建築輪廓、類別、層數、底部及頂部高度等欄位。
- [CSDI 使用條款](https://portal.csdi.gov.hk/csdi-webpage/doc/TNC)：政府資料依呢份條款提供及再分發；其知識產權仍屬政府及相關機構。條款要求清楚註明政府及 CSDI Portal 來源。呢部分唔係重新授權為 ODbL。
- [FeatureServer 原始服務](https://portal.csdi.gov.hk/server/rest/services/common/landsd_rcd_1637211194312_35158/FeatureServer/0)：請求原本 HK1980 格網（EPSG:2326）資料，以服務提供嘅 WGS84（EPSG:4326）轉換回應保存。服務列出嘅 datum transformation 係 `Hong_Kong_1980_To_WGS_1984_1`，WKID `1825`。

以下係兩次實際 query URL；JSON `metadata.sources['landsd-building'].urls` 亦有同一份記錄：

```text
https://portal.csdi.gov.hk/server/rest/services/common/landsd_rcd_1637211194312_35158/FeatureServer/0/query?f=json&where=1%3D1&geometry=114.172%2C22.333%2C114.191%2C22.344&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=%2A&returnGeometry=true&orderByFields=OBJECTID&resultRecordCount=3000
https://portal.csdi.gov.hk/server/rest/services/common/landsd_rcd_1637211194312_35158/FeatureServer/0/query?f=json&where=1%3D1&geometry=114.172%2C22.3295%2C114.191%2C22.333&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&spatialRel=esriSpatialRelIntersects&outFields=%2A&returnGeometry=true&orderByFields=OBJECTID&resultRecordCount=3000
```

兩次 query 都冇 `exceededTransferLimit`。重疊結果按 `OBJECTID` 合併；每幢保留 `OBJECTID`、`BuildingID`、`BuildingCSUID`、`DateStamp`、來源面積及原始 feature 連結。建築形狀保留凹角同內洞，冇改成手繪矩形。經緯度保留到小數點後 8 位（約毫米級數值精度；呢個精度唔代表來源測量誤差只有一毫米）。邊界上同範圍相交嘅建築保留完整輪廓。

政府建築同 OSM 道路／公園係可分開辨認嘅資料集合；請再分發時一併保留以上兩份署名及各自嘅條款連結。

### 地政總署數值地形模型（DTM）

Terrain data © Government of the Hong Kong SAR — Lands Department / CSDI Portal. 地形同樣按 [CSDI 使用條款](https://portal.csdi.gov.hk/csdi-webpage/doc/TNC) 提供。

- [DATA.GOV.HK 原始資料入口](https://data.gov.hk/en-data/dataset/hk-landsd-openmap-5m-grid-dtm/resource/d696b7ac-20e4-4ffe-a5cf-cf97334d974a)
- [CSDI DTM metadata](https://portal.csdi.gov.hk/csdi-webpage/metadata/landsd_rcd_1638158088368_93806/html)：資料集 ID `landsd_rcd_1638158088368_93806`。
- [地政總署規格頁](https://www.landsd.gov.hk/en/spatial-data/open-data/kf_dtm.html)：原始網格 5 × 5 米，高程以香港主水平基準表示；原標示精度為 ±5 米、90% 信心水平。
- [實際下載嘅官方數值 GeoTIFF ZIP](https://static.csdi.gov.hk/csdi-webpage/download/common/e9a836d098a3a9ccf55a7f61f69a93e71923c722fb94ddf7b36be83a67b99140)：`Digital_Terrain_Model_DTM_GEOTIFF.zip`，24,206,651 bytes。
- [官方 Elevation and Depth 資料規格](https://static.csdi.gov.hk/csdi-webpage/download/common/fb780f95f32ee58f2d58dd41152e9fb833d35b2f73a3ae5000145092fafd26ce)

下載 ZIP 嘅 SHA-256 係 `6dbcdfb50bbc4bc520828eec574e5235c887b02cfeaff3dd24d85e87621bd1af`。入面 `Digital Terrain Model.tif` 係 **12,751 × 9,601、單頻道 Int32 數值資料**，原始 HK1980 格網（EPSG:2326），nodata 為 `-9999`；唔係用顯示地圖嘅色階估高度。

呢份 DTM 以 2014 年 1／2 月及 2015 年 1 月航攝資料製作，2017 年發布，2019 年 3 月修訂。下載日期係 2026-11-26，但**唔代表地形係 2026 年重新測量**。來源明確包括部分高架道路、橋樑，同被植被覆蓋嘅位置會反映植被高度；所以唔可以稱為純裸地模型。

準備資料時用環境原有 GDAL 3.10.3，將原 5 米數值頻道以 bilinear 方法重採樣到 WGS84 規則網格，唔使用 overview，亦唔做垂直基準轉換。保留嘅間距約為東西 `19.980 m`、南北 `19.876 m`，以原地圖範圍外加 350 米，覆蓋越過裁切邊界嘅完整建築。`terrain.cols/rows` 係**取樣頂點數**，唔係 cell 數；`origin` 係西北第一個取樣中心，`step` 向東／向南為正，`heights` 由北至南逐行排列。GDAL 像素外框同 sample 中心嘅半格偏移有明確處理，首末 sample 座標就係 `terrain.bounds`。

15,678 個值全部有效，冇用樓宇基底補值，亦冇對來源高度做削平。JSON 保留到 `0.01 m` 只係儲存精度，唔表示測量精度有一厘米。遊戲用共用網格三角形插值來畫地面／道路；細過 20 米嘅現地變化未必保留。原本用樓宇基底推算地勢嘅方法只保留喺 renderer 嘅缺省分支；隨附實景資料使用呢份真正 DTM。

獨立用 `gdallocationinfo` 向原 5 米 GeoTIFF 抽查：九龍塘站 `22 mPD`、A2 `22 mPD`、WYS `31 mPD`、樂富 `30 mPD`、九龍仔運動場 `36 mPD`。約 20 米網格喺同一位置嘅插值分別約 `22.29`、`22.03`、`31.00`、`30.73`、`35.17 mPD`，符合重採樣後嘅合理差距；呢啲係地形模型值，唔係大樓樓高。

## 高度、座標同畫面代表咩

所有座標都係 `[經度, 緯度]`。本地米制原點係 OSM 九龍塘站節點 `[114.1758588, 22.3370021]`。`hk-geography.project()` 以 WGS84 橢球於原點嘅子午線及卯酉圈半徑作局部線性化，回傳 `[向東米數, 向北米數]`；renderer 以北方為 `-z`。直線距離及方位由呢套坐標計算，唔係路程／行車時間，亦唔係測量級格網。`unproject()` 做相反轉換。

`baseHeight` 同 `topHeight` 係政府資料規格所指嘅**約略香港主水平基準以上高度（mPD）**。`height` 係兩者相減，唔可以將 `topHeight` 再當樓高加一次。資料缺失時保留 `null`，唔會冒充有量度過。例：WYS 底部 `30.3 mPD`、頂部 `94.0 mPD`，高度差係 `63.7 m`，唔係一幢 94 米高嘅樓。

建築外牆、窗、顏色、材質、標籤同缺失高度時嘅概括外形由遊戲繪畫；唔係測繪立面或攝影重建。路闊只喺 OSM 有數值 `width` 時先寫入資料，其餘畫面闊度係示意。道路本身包括橋、隧道、服務路及私人路，會保留已知標籤；呢啲資料存在唔等於導覽路線會通過。地表來自上述官方 DTM 嘅約 20 米重採樣，保留歷史年份、精度同非裸地限制。

道路同公園喺範圍邊界經幾何裁切；裁切點由原線段相交計算。公園只使用有完整閉合 way 嘅面，冇自行補完缺少成員嘅 relation。`kind=pitch/track/playground` 等保留球場／跑道用途，唔會一律當樹林；畫面顯示仍受簡化模型影響。

## 可以核對嘅主要地點

| ID | 名稱 | WGS84 `[經度, 緯度]` | 原始定位依據 |
| --- | --- | --- | --- |
| `kowloon-tong` | 九龍塘站 | `[114.1758588, 22.3370021]` | [OSM node 1634974083](https://www.openstreetmap.org/node/1634974083) |
| `kowloon-a2` | 九龍塘站 A2 出口 | `[114.1779842, 22.3368890]` | [OSM node 3924716021](https://www.openstreetmap.org/node/3924716021) |
| `hkbu-wys` | 伍宜孫博士大樓 | `[114.1824158003, 22.3364919595]` | [政府 OBJECTID 293980](https://portal.csdi.gov.hk/server/rest/services/common/landsd_rcd_1637211194312_35158/FeatureServer/0/293980) 輪廓重心；唔係大門 |
| `lok-fu` | 樂富站 | `[114.1872330, 22.3380228]` | [OSM node 13415026713](https://www.openstreetmap.org/node/13415026713) |
| `kowloon-tsai-ground` | 九龍仔運動場 | `[114.1841229776, 22.3304977108]` | [OSM way 99728337](https://www.openstreetmap.org/way/99728337) 輪廓重心；唔係入口 |

[浸大物業處 2026-05-28 公告](https://eo.hkbu.edu.hk/news-and-announcements/Announcements/2026-05-28-Signage-and-Acronym-Update---Dr--Wu-Yee-Sun-Building--WYS----previously-known-as-Academic-and-Administration-Building--AAB--.html) 確認原 AAB 現名係 **Dr. Wu Yee Sun Building（WYS）／伍宜孫博士大樓**；本次政府記錄亦用新名，層數欄為 `13`。舊 OSM 名稱唔用作現名。

[康文署九龍仔運動場資料](https://www.lcsd.gov.hk/clpss/en/webApp/Facility/Details.do?did=4&ftid=38) 列出 **8 線、400 米跑道**及 **11 人天然草足球場**。400 米係官方場地規格，唔係用 OSM 外圈多邊形周長估出嚟；路線考察答案取自呢份規格。呢兩份網頁只用作文字事實核對，冇複製網頁圖片。

## A2 至浸大嘅步行線索

`walkRoute` 從原 A2 節點出發，沿沙福道旁行人路、窩打老道、聯合道、浸大橋同校園架空通道，最後停喺原始 [OSM node 13136320581](https://www.openstreetmap.org/node/13136320581)，座標 `[114.1823904, 22.3365179]`。末點距 WYS 輪廓重心約 4 米；該節點冇 `entrance` 標記，所以唔聲稱佢係大門，亦冇加一條自行繪畫嘅重心接線。

呢條路線經行人路連通圖搜尋得出，每一段都係同一 OSM way 內嘅相鄰原始節點。route 保留 `nodeIds`、每段 `edgeWayIds`、20 個 `sourceWayIds`、原 node 定位／標籤／版本，以及分段來源。已逐段排除已知 `access` 或 `foot` 為 `no/private/customers/delivery` 嘅情況，並核對路線節點冇同類限制；唔用車道中心線、地下隧道或明示室內路段去硬接路。

後段包括樓梯同 `level=3` 架空通道，中途亦有冇標線嘅過路處。**呢條係遊戲內嘅地理線索，唔係無障礙路線或實時導航。** 冇限制標籤唔等於已確認全天開放；校園通行安排同現地路況可以改變。平面座標係來源資料，行人路面高度則冇量度。導覽鳥瞰鏡頭同金色線高度係示意，唔應用嚟推算橋面高度。

總長 `1003.926 m` 由本地米制折線計算。`cumulativeMetres` 保留每個節點累計距離；`segments` 有索引、起止米數、原 street name、中文顯示標籤、橋／樓層／樓梯及 access 資訊。冇名稱嘅 way 會標記 `labelSource` 為位置說明，唔會將自訂標籤冒充 OSM 道路名。`routeSample(metres)` 只喺兩個相鄰原節點之間插值，唔增添新捷徑。

## 離線副本同核對方法

`hk-kowloon.json` 係完整、可機讀嘅資料摘錄；`../js/hk-geodata.js` 只係同一份 JSON 加一個 browser／Node wrapper，令 `file://` 打開時唔需要 `fetch()`。`metadata` 包含來源、下載日期、版本、SHA-256、授權同處理方法。上游 API 會持續更新，今日再請求同一 URL 可以得到唔同版本；隨附 JSON 先係本遊戲呢個版本用嘅固定快照。

執行以下指令可核對資料同投影、地點來源、政府面積對照、空缺高度、DTM 網格方向／間距／原檔抽查值、原路段連續性、route 插值、browser 離線載入同 runtime／JSON 一致性：

```sh
node tests/hk-geography.test.js
node tests/run.js
```

遊玩本身唔使 Node、Python、npm 或 build。上面只係開發者測試指令，唔會重新下載地圖。
