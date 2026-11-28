# 真實九龍版：參考資料同畫面解讀

呢一版嘅資料核對及下載日期係 **2026-11-26**。資料已隨 project 固定保存，雙擊 `index.html` 就直接讀本地 JavaScript，唔會喺遊戲途中下載地圖、天氣、相片、字型或程式。

**© OpenStreetMap contributors**

Building and terrain data **© Government of the Hong Kong SAR — Lands Department / CSDI Portal**.

原創 **2.352 km 九龍環線**繼續係虛構駕駛玩法。新增嘅「實景九龍」先係按下面嘅真座標、道路同建築資料建立；兩個模式有清楚標示，唔會將虛構「校園站」當成真港鐵站。

## 1. 真街道、地標、建築同尺度

| 來源 | 實際用咗乜 | 喺遊戲點用 |
| --- | --- | --- |
| [OpenStreetMap 原始地理資料](https://www.openstreetmap.org/copyright) | 九龍塘至樂富一帶 node／way 座標、道路種類、橋／樓梯／通行標籤、公園同運動場輪廓 | 2,656 段道路／行人路、328 個公園／運動設施等多邊形；真車站同 A2 出口位置；約 1,004 米行人路線。 |
| [地政總署 Building 資料集](https://portal.csdi.gov.hk/csdi-webpage/dataset/landsd_rcd_1637211194312_35158) | 原多邊形、內洞、建築名、層數、底部／頂部高程、原記錄 ID | 2,451 個建築輪廓，保留 54 個內洞；2,164 個有可用高度差，其餘 287 個明確係概括高度。 |
| [Building 欄位規格](https://static.csdi.gov.hk/csdi-webpage/view/common/a6274d59beb11d8a5f0a10ef4ab96ea28201b600939f1868eee70ffcc5861d55) | `BaseHeight`／`TopHeight` 係約略香港主水平基準以上米數（mPD） | 樓高＝頂部減底部，唔會將屋頂海拔當成樓高再加一次。 |
| [地政總署數值地形 DTM](https://data.gov.hk/en-data/dataset/hk-landsd-openmap-5m-grid-dtm/resource/d696b7ac-20e4-4ffe-a5cf-cf97334d974a)及[原始規格](https://www.landsd.gov.hk/en/spatial-data/open-data/kf_dtm.html) | 原始 5 米、Int32 單波段高程 GeoTIFF，香港主水平基準；2014–2015 航攝來源 | 裁出街區及 350 米邊界，約 20 米、134 × 117 個格點。山坡用真正數值地形，冇將彩色地圖圖片當高度。 |
| [香港浸會大學校園地圖／交通指引](https://www.hkbu.edu.hk/en/quick-links/campus-map.html) | A2 出口、沙福道、窩打老道北行、聯合道，官方步行估計約 10–15 分鐘 | 地點卡同沿線導覽背景。遊戲快速鳥瞰嘅播放速度係方便觀察嘅模擬速度，唔係真步速。 |
| [浸大 2026-05-04 新聞稿](https://www.hkbu.edu.hk/zh_hk/whats-new/press-release/2026/0504-hkbu-hosts-naming-ceremony-for-dr-wu-yee-sun-building-in-gratitude-for-wu-yee-sun-charitable-foundations-donation-to-advance-chinese-medicine-development.html)及[物業處 2026-05-28 公告](https://eo.hkbu.edu.hk/news-and-announcements/Announcements/2026-05-28-Signage-and-Acronym-Update---Dr--Wu-Yee-Sun-Building--WYS----previously-known-as-Academic-and-Administration-Building--AAB--.html) | AAB 已於 2026-05-04 命名為伍宜孫博士大樓／Dr. Wu Yee Sun Building（WYS），樓高 13 層 | 使用現名、新縮寫同考察線索。政府記錄亦保留呢幢樓嘅真輪廓及高程。 |
| [康文署九龍仔運動場](https://www.lcsd.gov.hk/clpss/tc/webApp/Facility/Details.do?fid=48) | 延文禮士道 13 號、8 線 400 米標準跑道、天然草地足球場 | 跑道位置及方向按 OSM，場地規格用官方資料核對；400 米唔係由外圍周長猜出嚟。 |
| [港鐵路綫圖](https://www.mtr.com.hk/en/customer/services/system_map.html) | 九龍塘交匯兩綫、九龍塘與樂富係觀塘綫相鄰站 | 四站考察嘅真鐵路地點線索，並清楚分開原創環線。 |

經緯度使用 WGS84，資料順序係 `[經度, 緯度]`。遊戲以九龍塘站為原點，按當地 WGS84 橢球尺度轉成向東／向北嘅米數，建築、道路同鏡頭共用同一比例。比例尺代表畫面中心附近嘅水平距離；指北針用實際鏡頭投影計方向。

例子：九龍塘站至 WYS 輪廓重心嘅本地平面直線距離約 **678 米**；A2 至 WYS 附近嘅原節點路線約 **1,004 米**。兩個數字嘅起點、終點同量度方式唔同，唔應混用成鐵路距離或真步行時間。WYS 政府高程係底部 **30.3 mPD**、頂部 **94.0 mPD**，高度差 **63.7 米**。

詳細原始 query、feature ID、版本、下載 SHA-256、投影、範圍及處理方法，全部放喺 **[data/SOURCES.md](data/SOURCES.md)**；可再利用嘅摘錄係 **[data/hk-kowloon.json](data/hk-kowloon.json)**。`js/hk-geodata.js` 同 JSON 內容一致，只加咗離線 script wrapper。

### 真數值地形

地形取自 CSDI 嘅[原始高程 GeoTIFF ZIP](https://static.csdi.gov.hk/csdi-webpage/download/common/e9a836d098a3a9ccf55a7f61f69a93e71923c722fb94ddf7b36be83a67b99140)，資料集 ID `landsd_rcd_1638158088368_93806`。下載原包 24,206,651 bytes，SHA-256 `6dbcdfb50bbc4bc520828eec574e5235c887b02cfeaff3dd24d85e87621bd1af`。原檔係 5 米、單波段 Int32 高程；冇用 MapServer 嘅 8-bit 顯示圖片去估高度。

製作時以環境已有嘅 GDAL 裁切及雙線性重採樣，轉成 WGS84 規則格點；唔做垂直基準轉換，仍然係 mPD。遊戲內只有約 20 米嘅 **15,678 個本地數值**，冇加入 GDAL、地圖套件或執行時轉換程序。格點起點係像素中心、列由北向南；渲染再以同一三角網格內插，使道路同公園表面同地勢一致。

政府規格：航攝於 **2014 年 1／2 月及 2015 年 1 月**，2017 年發佈、2019 年 3 月修訂；原 5 米資料精度 **±5 米、90% 置信水平**。呢個資料包括部分高架道路、橋，以及植被覆蓋地區嘅植被高度，唔應稱為裸地模型或 2026 年現況。遊戲重採樣亦減少細節；保留小數只係儲存精度，唔代表厘米準確。

本版本冇用建築基底高度去製造或覆寫呢份格網；2,451 個建築嘅已知底部／頂部高程亦保持原來源。地形來源 metadata、原包 checksum、取樣範圍、缺值檢查同處理紀錄喺 JSON 嘅 `terrain` 欄。

### 真步徑鳥瞰

約 1,004 米路線由 **87 個原始 OSM 節點、20 條來源 way** 組成。每一段都核對為來源 way 內相鄰點，冇手繪捷徑。末點係 WYS 附近原始行人通道節點，唔係建築重心接線，亦冇冒稱係大門。

後段有樓梯同架空行人通道。金線係地圖導覽標記，鏡頭係加快嘅沿線鳥瞰，兩者高度都唔表示實測橋高。呢個模式用嚟認識地理，唔係即時或無障礙導航；資料嘅通行標籤唔等於現場開放安排。

## 2. 香港日期、氣候同太陽

### 天文台氣候平均

來源：[香港天文台 1991–2020 月氣候平均](https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm)，採用 Observatory 嘅平均氣溫、相對濕度、月雨量同平均雲量，冇混用其他氣象站嘅欄位。

| 情景 | 月均氣溫 | 月均相對濕度 | 月平均雨量 | 月均雲量 |
| --- | ---: | ---: | ---: | ---: |
| 一月清晨 | 16.5 °C | 74% | 33.2 mm | 62% |
| 六月雨景 | 28.3 °C | 82% | 491.5 mm | 77% |
| 十一月黃昏 | 22.2 °C | 72% | 39.3 mm | 58% |

呢啲係三十年統計平均，**唔係 2026 年某日嘅實況、預報或當刻雨勢**。月雨量唔會被當成每小時雨量。乾／雨係遊戲情景選擇；月均雲量只作實景光線嘅視覺起點。模組有同一來源全部十二個月嘅呢四個數字，令列車跨月後唔會用錯月份。

### 指定日期日出日落

來源：[政府開放資料目錄：2026 日出、日中天、日落](https://data.gov.hk/en-data/dataset/hk-hko-rss-times-of-sunrise-suntransit-sunset/resource/65e96ebd-956c-492e-9152-080422764487)，直接讀取[天文台官方 CSV](https://data.weather.gov.hk/weatherAPI/opendata/opendata.php?dataType=SRS&year=2026&rformat=csv)。隨附 **[data/hko-sun-2026.csv](data/hko-sun-2026.csv)** 保留官方全年表，遊戲內嵌以下三行。

| 日期 | 日出 | 日中天 | 日落 | 遊戲預設開始 |
| --- | --- | --- | --- | --- |
| 2026-01-15 | 07:05 | 12:33 | 18:00 | 06:50，日出前 15 分鐘 |
| 2026-06-21 | 05:40 | 12:25 | 19:10 | 18:40，日落前 30 分鐘 |
| 2026-11-26 | 06:43 | 12:10 | 17:38 | 17:18，日落前 20 分鐘 |

全部係 **HKT＝UTC+8**，按[天文台香港時間說明](https://www.hko.gov.hk/en/gts/time/basicterms-localtime.htm)。唔依賴開遊戲嗰部電腦嘅時區，亦唔會套用其他地方嘅夏令時間。列車鐘過午夜會連香港日期一齊前進；暫停、實景視窗、指南及背景分頁期間唔補行時間。

### 太陽方向計法

光向以 [NOAA General Solar Position Calculations](https://www.gml.noaa.gov/grad/solcalc/solareqns.PDF) 嘅 fractional-year 近似式計：按日期求赤緯及均時差，再用經度、HKT 同時角求方向。參考位置採[天文台太陽路徑圖](https://www.hko.gov.hk/en/gts/astronomy/SunPathDay3_ue.htm)嘅 **22.3020°N、114.1743°E**。

實景 3D 座標係東 `+X`、上 `+Y`、北 `−Z`，太陽向量完整映射過去。夏冬光線會隨真日期變化，唔再單純假設每日都係 06:00 日出、18:00 日落。以上三日期嘅計算事件同 HKO 表有測試比對，容許 3 分鐘差；畫面顯示嘅指定日期日出／日落仍採 HKO 原表，唔用近似值取代。

原創列車模式沿用原有天空 shader，套用真日期嘅日夜強度及相容光向；完整三維方位模型喺實景模式使用。其他日期（例如列車跨午夜後）嘅天文事件會標記為計算近似，唔冒充已下載嘅 HKO 表格行。光線亮度、黃昏色溫、窗燈同濕地反光係美術效果，唔係照度量測；模型亦冇逐棟計算真實遮陽。

## 3. 香港招牌風格同原創畫面

[運輸署《道路使用者守則》方向指示標誌](https://www.td.gov.hk/en/road_safety/road_users_code/index/chapter_8_the_language_of_the_road/direction_signs_/index.html) 說明，一般主要方向牌多用**藍底白邊**，快速公路牌則用綠色。實景街道標籤用原 OSM 中英文街名，配藍底、白字同白邊，重新以 HTML／CSS 畫出。

呢啲係跟真道路位置投影嘅**遊戲地圖標籤**，唔聲稱每塊實體路牌就立喺同一點。未標 road width 嘅路段闊度、樹木位置、外牆窗格、玻璃、屋頂材質同缺失樓高均有原創概括。政府多邊形拉高保留真平面同已知高程，唔等於逐層建築模型；懸挑、簷篷及立面細節未逐件重建。

**冇使用 Google Maps 或 Street View 圖片，亦冇使用衛星圖、街景截圖、外鏈貼圖或者 CDN。** 本次讀取嘅官方校園、交通同場地網頁只用作事實核對，冇複製網頁圖片入遊戲。

## 4. 署名及再分發

- **OSM 部分：© OpenStreetMap contributors**。摘錄、路線及其他 OSM 衍生資料按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供，隨附可機讀資料副本。畫面角落有可點嘅 OSM 署名，README 亦有同一句。
- **政府地理部分：© Government of the Hong Kong SAR — Lands Department / CSDI Portal**。保留政府及相關機構知識產權，按 [CSDI 使用條款](https://portal.csdi.gov.hk/csdi-webpage/doc/TNC) 提供。唔會將政府資料改稱 OSM 或一律改掛 ODbL。
- **氣象及天文表：香港天文台**。表格欄位、下載日期及官方連結隨 project 保存；數值未被描述成即時天氣。
- **太陽算法：NOAA 官方公開計算說明**。由本 project 以普通 JavaScript 實作，冇加入外部太陽／地圖程式庫。
- **遊戲程式、介面同程序美術**繼續使用原 project 自有內容；上述資料授權說明適用於各自嘅資料部分。

測試同交付核對記錄見 **[VALIDATION.md](VALIDATION.md)**。
