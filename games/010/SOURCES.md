# 香港場景、地理同氣候資料來源

本文件記錄呢個版本實際用咗嘅資料，同佢哋喺程式入面嘅用途。所有下列來源嘅讀取日期均為 **2026-11-26**；呢個日期只代表今次取閱／下載，唔代表來源資料喺當日更新。

「半刻」係原創虛構茶餐廳，店內擺設、人物、玩法同故事亦屬原創設計。新版以油麻地天后廟、榕樹頭同附近街道作地理背景，並用官方氣候／天文參考去驅動遊戲時間同光線；並冇聲稱半刻係某間真實商戶，亦冇指定一個經實地測繪嘅茶餐廳地址或窗外視點。

## 1. 地圖資料：OpenStreetMap

**地圖資料：© OpenStreetMap contributors**  
地理資料授權：[Open Data Commons Open Database License（ODbL）1.0](https://opendatacommons.org/licenses/odbl/1-0/)。另見 [OpenStreetMap 版權頁](https://www.openstreetmap.org/copyright) 同 [OSMF attribution guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines)。

| 來源 | 本作使用範圍 | 對應檔案 |
| --- | --- | --- |
| [OpenStreetMap API 0.6：油麻地小範圍地圖](https://api.openstreetmap.org/api/0.6/map?bbox=114.1688,22.3087,114.1722,22.3113) | 廟街、上海街、眾坊街、街市街、彌敦道嘅道路折線；天后廟用地同休憩花園範圍；五個原始地標／交點。保留選用物件嘅 ID、版本、原有 timestamp 同座標。 | `data/yau-ma-tei-osm.json`、`js/neighbourhood.js` |
| [天后廟地標：node/5507224221](https://www.openstreetmap.org/node/5507224221) | 地圖投影原點 `[114.1706942, 22.3099136]`，座標次序係經度、緯度。 | `origin`、`places` |
| [天后廟用地：way/198547890](https://www.openstreetmap.org/way/198547890) | 簡化地圖入面嘅廟群用地面，唔係五座建築嘅實測立面或逐座輪廓。 | `features`／JSON `areas` |
| [油麻地社區中心休憩花園：way/198547887](https://www.openstreetmap.org/way/198547887) | 花園面；「榕樹頭一帶」可點擊標記係由呢個面計出嘅展示中心，唔係另一個 OSM 實測地標。 | `features`、`places` |

今次只將實用嘅 **34 個 ways（32 段道路、2 個區域）同 5 個 nodes** 整理入細型離線資料檔，唔會喺遊玩時呼叫 API，亦冇使用 OSM 圖磚。`js/neighbourhood.js` 內嵌同一份資料，確保直接開 `index.html` 都讀得到；JSON 係隨 project 分發、可檢查同重用嘅資料副本。完整物件版本／時間表、六個標記嘅性質、投影公式見 [data/README.md](data/README.md)。

`js/place-context.js` 用呢份幾何畫出正北向上、約 **300 × 300 米** 嘅街圖，50 米比例尺同道路座標用同一個米制投影。道路線寬、標記大小、文字擺位同色彩係為可讀性而設計，唔代表實測闊度。廟街南北兩段分開畫，唔會穿過花園連成一條路。選點顯示嘅距離係距離天后廟地標嘅近似直線距離，唔係步行路線或步行時間。遊戲冇讀取 GPS 定位。

### 資料授權範圍

`data/yau-ma-tei-osm.json` 同 `js/neighbourhood.js` 入面由 OSM 整理、組合或計算而成嘅地理資料，包括道路／區域幾何、來源地標同衍生展示中心，按 **ODbL 1.0** 分發。呢個 project 一併提供可讀 JSON、原始來源連結、物件 ID 同署名，方便查核同再利用。地圖本身亦顯示 **© OpenStreetMap contributors**。

以上係地理資料嘅授權範圍；OSM 冇創作本作嘅遊戲邏輯、UI、Canvas 插畫、店內模型或故事。原創程式同美術嘅既有權利／授權唔會因為使用呢份地理資料而喺本文件被重新指定。其他官方來源亦唔係 OSM 資料，唔應混稱為 ODbL 內容。

## 2. 街區位置核對

| 官方來源 | 核對內容 | 對應使用 |
| --- | --- | --- |
| [古物古蹟辦事處：油麻地天后廟及其毗連建築物圖則（plan_126.pdf）](https://www.amo.gov.hk/filemanager/amo/common/form/plan/plan_126.pdf) | 廟群、花園同周邊道路嘅相對位置，協助核對地圖拓樸。 | `js/neighbourhood.js` 嘅 `source.officialPlanUrl`；街圖／外觀構圖核對。 |
| [民政事務總署「香港好去處」：油麻地天后廟](https://www.gohk.gov.hk/en/spots/spot_detail.php?spot=Tin+Hau+Temple%2C+Yau+Ma+Tei) | 天后廟位處廟街近眾坊街、榕樹頭一帶嘅地方背景。 | `source.officialContextUrl`、地點介紹。 |

官方圖則只用作核對，冇被掃描貼入遊戲；可點擊街圖嘅座標幾何來源係上節列明嘅 OSM 資料。

## 3. 建築同街景：官方描述 → 原創程序插畫

`js/ymt-art.js` 以 Canvas 2D 自行繪畫，再由遊戲美術／場景程式使用。以下資料支持嘅係建築特徵同街區元素，唔係畫面每粒像素、各樓高度或相機位置。

| 來源 | 參考特徵 | 實作用途 |
| --- | --- | --- |
| [古物古蹟辦事處：油麻地天后廟及其毗連建築物](https://www.amo.gov.hk/en/historic-buildings/monuments/kowloon/monuments_126/index.html) | 五座相連建築；中央天后廟較大；兩進三開間、中庭、花崗岩入口構件／鼓台、石灣陶塑屋脊。 | 五座屋頂構圖、中央廟門、石色入口柱同簡化屋脊。 |
| [政府 2020 年法定古蹟評估文件](https://www.heritage.gov.hk/filemanager/heritage/News/en/upload/72/LegCo_Brief_Antiquities_and_Monuments_Declaration_of_Monuments_and_Historical_Buildings_Consolidation_Amendment_2020_EN.pdf) | PDF 第 32–33 頁（Annex B 印頁 24–25）描述綠釉瓦、紅磚外牆、竹節形欄杆連瓦頂、雙龍爭珠同鰲魚；PDF 第 31 頁可核對中央「天后古廟」牌匾。 | 綠色瓦面、紅磚／竹節欄杆、原創簡化雙龍及鰲魚剪影、中央文字。 |
| [東華三院：油麻地天后古廟及觀音古廟](https://rho.tungwah.org.hk/tc/built-heritage/4) | 五座建築、硬山式屋頂及鰲魚等特色。 | 屋頂輪廓同五連棟配置參考。 |
| [City in Time：Yau Ma Tei Tin Hau Temple, ca. 1955](https://www.cityintime.hk/en/article/yau-ma-tei-tin-hau-temple-ca-1955/)；[計劃主辦／製作介紹](https://www.cityintime.hk/en/about-2023/) | 旅遊事務署呈獻、香港城市大學製作嘅地方介紹，記述廟前榕樹形成「榕樹頭」嘅背景。 | 原創榕樹冠、氣根同廟前休憩空間。冇重用該網站嘅歷史相片、現場相片或插畫。 |
| [香港旅遊發展局：Shanghai Street kitchenware](https://www.discoverhongkong.com/eng/place-to-go/travel.guide-shanghai-street-kitchenware.html) | 上海街嘅鑊、竹蒸籠等廚具文化。 | 原創廚具舖細節，唔代表某一間真實舖頭嘅招牌或外觀。 |

### 插畫嘅準確範圍

畫面採用面向廟群／榕樹頭前庭嘅原創構圖；前景道路代表上海街，廟同花園喺佢東面。畫面左方「眾坊街」、右方「街市街」係協助理解北／南方向嘅導覽式排版，前景「上海街」亦係解說用文字；全部都**唔係真實路牌安裝位置**，亦唔係投影到相片上嘅地理標記。

各座建築嘅比例、高度、屋瓦數量、榕樹數量同位置、後方住宅、燈、長凳、廚具舖、窗外視點都係原創取捨。室內格局、餐牌、物件、食物、裝飾同所有色碼亦係原創詮釋，冇當作現場量度、原色採樣、精確立面或全景重建。旁翼冇任意加上可能因歷史／現用而有異嘅名稱。

## 4. 氣候、香港時間同太陽位置

數據同計算集中喺 `js/hk-climate.js`；`js/place-context.js` 負責日期／時間／陣雨操作、資料展示同將光線傳入場景。

| 來源 | 實際使用數據／規則 | 對應程式 |
| --- | --- | --- |
| [香港天文台：香港每月氣象正常值（1991–2020）](https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm) | 香港天文台站；表 2 月總雨量（mm）同每日雨量 ≥0.1 mm 嘅平均雨日數；表 4 平均氣溫（°C）；表 5 平均相對濕度（%）；表 6 平均雲量（%）。 | `normalRows`、`months`、`summary().climate`。 |
| [香港天文台年曆 2026](https://www.hko.gov.hk/en/gts/astron2026/almanac2026_index.htm) | 下表三個預設日期嘅香港時間日出／日落。 | `presets`、`sunriseText`、`sunsetText`、`dayLengthMinutes`。 |
| [香港天文台：時間服務的基本知識](https://www.hko.gov.hk/en/gts/time/item_list.htm) | 香港標準時間 HKT = UTC + 8 小時。 | `timeZone`、畫面上嘅 HKT 標示。 |
| [香港天文台：互動太陽路徑圖](https://www.hko.gov.hk/en/gts/astronomy/SunPathDay3_ue.htm) | 天文台參考點北緯 22.3020°、東經 114.1743°、海平面。 | `referencePoint`；太陽計算用嘅固定位置。 |
| [NOAA：General Solar Position Calculations](https://gml.noaa.gov/grad/solcalc/solareqns.PDF) | 年內日數、均時差、太陽赤緯及時角近似式；以東經為正，方位角由真北順時針計。 | `solarPosition()`，計算近似高度／方位及光線方向。 |
| [NOAA：Solar Calculator Glossary](https://gml.noaa.gov/grad/solcalc/glossary.html) | 民用曙暮光界線係太陽高度 −6°。 | 0° 至 −6° 嘅視覺混合區間參考；混合曲線及顏色由本作自行設計。 |

### 內嵌日出／日落值

以下時間逐項由對應月份官方年曆抄錄，**唔係**用本作嘅 NOAA 近似式計出：

| 遊戲日期 | 日出（HKT） | 日落（HKT） | 原始月份文件 |
| --- | --- | --- | --- |
| 2026-06-21（夏至） | 05:40 | 19:10 | [2026 年 6 月](https://www.hko.gov.hk/en/gts/astron2026/files/2026cal06.pdf) |
| 2026-11-26（秋日預設） | 06:43 | 17:38 | [2026 年 11 月](https://www.hko.gov.hk/en/gts/astron2026/files/2026cal11.pdf) |
| 2026-12-22（冬至） | 06:59 | 17:45 | [2026 年 12 月](https://www.hko.gov.hk/en/gts/astron2026/files/2026cal12.pdf) |

### 數據同遊戲情景嘅分別

1991–2020 氣候正常值係三十年統計，唔係即時天氣，亦唔係所選日期嘅天氣預報；每月平均雨日數唔等於當日落雨機率。玩家手動開關嘅「陣雨情景」係遊戲視覺選擇，冇由平均雨量推斷當日有冇落雨。

日期／時間由玩家選擇，預設係 2026-11-26、15:30 HKT，唔會跟住裝置時間同步，亦冇讀取使用者位置。太陽近似式用天文台參考點，並非油麻地地圖原點或虛構茶餐廳嘅實測位置。公式冇模擬樓宇遮擋、地形或大氣折射；年曆嘅官方日出／日落，同畫面嘅近似太陽高度保持分開。

光線強度、天空／瓦面／室內色碼、暮光過渡、雨滴同反光都係原創美術，唔係量測光譜、實況天空或精確物理採光模擬。

## 5. 資產同離線使用

遊戲所需幾何、統計值、日期時間、Canvas 繪圖同樣式已包喺 project 入面，開啟遊戲毋須連線或下載新 dependency。來源連結只喺使用者主動點擊時先去相應網站。

本作冇使用 Google Maps／Street View 影像，亦冇下載外部相片、地圖圖磚、第三方插畫或遠端字型作遊戲資產。官方網頁／圖則／年曆作資料同特徵核對，唔作貼圖；字型用系統可用嘅 fallback。程式產生嘅建築、物件同場景美術，仍然保留原創香港茶餐廳風格。
