# 香港街景篇：資料來源、使用條款同示意範圍

呢份文件對應隨 project 附上嘅離線資料及程式，核對／取得日期為 **2026-11-26**。資料取得日、資料集修訂日、氣候統計時段同場景日期各有意思，下面分開列明。遊戲唔會連線更新天氣、道路、交通或地標資料。

## 1. 地理資料歸屬及使用條款

**資料來源：香港特別行政區政府地政總署及發展局古物古蹟辦事處，經 CSDI 空間數據共享平台提供。資料及其副本的知識產權屬政府及相關機構。**

Source data: Lands Department and Antiquities and Monuments Office, Development Bureau, Hong Kong Special Administrative Region Government, via the CSDI Portal. Intellectual property rights in the source data and copies belong to the Government and the relevant organisations.

[CSDI 使用條款](https://portal.csdi.gov.hk/csdi-webpage/doc/TNC)容許按條款免費瀏覽、下載、分發及複製資料，包括商業及非商業用途；須清楚標示政府及 CSDI 來源，並承認政府及相關機構對資料及副本嘅知識產權。資料按提供時狀況供應，平台唔保證完整、即時或適合特定用途。呢個 project 保留上述歸屬、資料集識別碼、原始匯出快照及取得日期；再分發資料時亦應保留。完整條款以連結原文為準。

呢度冇將政府資料改標成 MIT、CC0 或其他開源授權。HKO、路政署同地標介紹網站各有自己嘅條款，唔會因為同屬政府網站而自動套用 CSDI 條款。下面另列相關通知。

## 2. 道路中線：真實座標及街道名稱

| 項目 | 來源／內容 |
| --- | --- |
| 資料提供者 | 香港特別行政區政府地政總署測繪處。 |
| 資料集 | [Road Centreline／道路中線](https://portal.csdi.gov.hk/csdi-webpage/dataset/landsd_rcd_1637310758814_80061)，識別碼 `landsd_rcd_1637310758814_80061`。 |
| 版本資料 | [官方 metadata](https://portal.csdi.gov.hk/csdi-webpage/metadata/landsd_rcd_1637310758814_80061/html)所列修訂日 **2026-11-10**；本 project 取得日 **2026-11-26**。 |
| 官方服務 | [CSDI FeatureServer](https://portal.csdi.gov.hk/server/rest/services/common/landsd_rcd_1637310758814_80061/FeatureServer)。 |
| 本地快照 | `data/hk-roads-source.geojson`：所選範圍共 775 條道路要素，保留中英街名、識別碼同座標。唔係全香港道路資料庫。 |
| 執行時資料 | `js/hk-geography.js`：地圖用道路、五段路線、街口、地標輪廓同純函數；classic script 直接載入，唔需要 `fetch()`。 |

官方 metadata 將呢套中線資料定位為大概地理位置查詢及地圖註釋；佢源自比例 1:1000 嘅土地信息系統地形資料。呢個來源比例唔等於遊戲畫面、線寬或 3D 建築具有相同測繪精度。

本次[實際道路查詢 URL](https://portal.csdi.gov.hk/server/rest/services/common/landsd_rcd_1637310758814_80061/FeatureServer/0/query?where=1%3D1&geometry=114.105%2C22.31%2C114.19%2C22.385&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=OBJECTID%2CSTREETCENTRELINEID%2CSTREETCODE%2CSTREETTYPE%2CENGLISHSTREETNAME%2CCHINESESTREETNAME%2CShape__Length&outSR=4326&f=geojson&resultRecordCount=3000&orderByFields=OBJECTID&geometryPrecision=7)要求輸出 WGS84／EPSG:4326、GeoJSON 格式，座標次序係 **[經度, 緯度]**；查詢範圍為東經 114.105–114.190、北緯 22.310–22.385。完整查詢亦保存在 `data/hk-geography-sources.json`。日後同一 URL 嘅結果可能隨資料集更新，所以本地快照先係呢個版本嘅重現依據。

### 五段旅程點樣計

起點係浸大附近嘅 **聯合道 × 禧福道**，座標 `[114.1818287, 22.3391008]`。五站依次用以下官方道路交界定位；各段接住上一段終點。

| 站 | 路線終點 | 本段所選道路 | 中線幾何長度，約 |
| --- | --- | --- | ---: |
| 1 九龍塘 | 聯合道 × 窩打老道 | 聯合道 | 273 m |
| 2 太子 | 太子道西 × 彌敦道 | 窩打老道、太子道西 | 2.53 km |
| 3 旺角 | 彌敦道 × 亞皆老街 | 彌敦道 | 0.53 km |
| 4 深水埗 | 長沙灣道 × 欽州街 | 彌敦道、長沙灣道 | 1.73 km |
| 5 荃灣 | 沙咀道 × 眾安街 | 長沙灣道、葵涌道、青山公路－葵涌段、青山公路－荃灣段、眾安街 | 9.24 km |

未四捨五入總長為 14,298.9557 m，介面顯示約 **14.30 km**。呢個係本 project 沿所選中線逐段相加嘅衍生幾何值，唔係政府提供嘅建議路線距離。全程用到 91 條不同來源道路要素；部分路段重用，所以各段要素數相加唔等於 91。

每段外賣挑戰仍然係 **3 秒壓縮節奏**，長短段用相同遊戲時間。圖上紅點按該段累積幾何距離推進，唔代表真實速度、交通狀況或到達時間。呢條順序有折返，亦冇驗證單程路、禁止轉彎、天橋／地面接駁、行人路連通或封路；**唔可以當駕駛／步行導航或最短路線**。

### 座標同幾何處理

- 原始 GeoJSON 由官方服務轉為 WGS84 經緯度。本地地圖用以 `[114.15, 22.35]` 為原點嘅局部等距圓柱近似；經度每度 103,006.8412566 m，緯度每度 110,735.0256741 m，係由北緯 22.35° 嘅 WGS84 曲率尺度推得。
- 地圖 X／Y 用同一米對像素比例，北向朝上。線寬用嚟分辨道路及遊戲路線，唔代表實際路闊；街口／全程各自有比例尺。
- 周邊道路用 Douglas–Peucker 簡化，容差 **1.5 m**。遊戲主線保留來源頂點；校園附近一個少於 **0.1 m** 嘅共同端點數位化差距作對齊，以保持路線連續。
- 古蹟／建築範圍輪廓簡化容差 **0.5 m**。地標標記用輪廓衍生中心點，唔係量度入口；資料內嘅地標至道路連線只係方向參照，唔係已核實步行路徑。
- `sampleRoute()` 按線段累積長度插值，地圖移動點沿已選中線前進；唔會用地標間直線假扮行車路線。

## 3. 地標輪廓：邊界唔一定係樓身

三個多邊形都係 CSDI 官方匯出。取得日期為 **2026-11-26**；呢個日期唔代表古蹟地界、樓宇或網站剛喺當日更新。

| 地標 | 官方資料集及識別 | 輪廓喺呢個 project 代表咩 |
| --- | --- | --- |
| 雷生春 | [法定古蹟](https://portal.csdi.gov.hk/csdi-webpage/dataset/devb_wb_rcd_1639040299687_46105)，`OBJECTID 114`，`FILE_REF AM99-0998`。 | 受保護範圍嘅平面輪廓；用作三角街角形狀參考，**唔係經量度嘅樓身外牆平面**。 |
| 美荷樓 | [已評級歷史建築](https://portal.csdi.gov.hk/csdi-webpage/dataset/devb_wb_rcd_1639040388709_10687)，`OBJECTID 567`，`FILE_REF AM01-1641(05)`。 | 官方已評級建築範圍，保留 H 形平面；可作建築輪廓參考，樓高及立面仍屬示意。 |
| 三棟屋村 | [法定古蹟](https://portal.csdi.gov.hk/csdi-webpage/dataset/devb_wb_rcd_1639040299687_46105)，`OBJECTID 82`，`FILE_REF AM77-0012`。 | 包括場地嘅古蹟劃定地界，**只喺地圖顯示，唔當成一整塊屋頂或樓身擠出**。 |

原始三個要素及來源資料集識別碼保存在 `data/hk-landmarks-source.geojson`。來源欄位可能帶官方相片 URL，但 project 冇下載、嵌入或執行時載入嗰啲相片。

## 4. 建築及街區介紹：採用咗邊啲事實

| 原始介紹來源 | 採用內容 | 自行繪製及限制 |
| --- | --- | --- |
| [古物古蹟辦事處：雷生春](https://www.amo.gov.hk/en/historic-buildings/monuments/kowloon/monuments_131/index.html) | 1931 年落成、四層唐樓、三角形街角地段。 | 以官方受保護界線作平面參考；外廊、層板、窗及轉角外觀簡化。冇聲稱完整重建曲面立面。 |
| [活化歷史建築：美荷樓](https://www.heritage.gov.hk/en/revitalisation-scheme/batch-i-of-revitalisation-scheme/virtual-tour-on-batch-i-historic-buildings/mei-ho-house/index.html)；[古物諮詢委員會歷史建築評估](https://www.aab.gov.hk/filemanager/aab/common/historicbuilding/en/507_Appraisal_En.pdf)；[項目介紹](https://www.heritage.gov.hk/en/about-us/revitalisation-scheme/mei-ho-house/index.html) | 1954 年、六層、兩翼由中間連接部分組成 H 形。 | 官方已評級範圍提供平面；每層高度、窗距、顏色及附近環境由程式示意。 |
| [非物質文化遺產辦事處：三棟屋博物館](https://www.icho.hk/en/web/icho/sam_tung_uk_museum.html)；[古物古蹟辦事處：三棟屋村](https://www.amo.gov.hk/en/historic-buildings/monuments/new-territories/monuments_10/index.html) | 1786 年建村；入口、中廳、祠堂沿中軸，中央四間房舍，兩旁及後方房舍圍合。 | 3D 以三進中軸及院落關係重畫，**唔使用古蹟場地邊界當屋頂**；唔係測繪重建或逐間屋等比例複製。 |
| [香港浸會大學物業處：Campus Map](https://eo.hkbu.edu.hk/eo-services/campus-map.html) | 九龍塘善衡校園嘅地理語境。 | 定位採聯合道附近官方道路交界；校舍、庭院、樹木係原創示意，冇採用校園邊界／入口測量，也冇複製校園地圖圖片。 |
| [民政事務總署：Mong Kok Flower Market](https://www.gohk.gov.hk/en/spots/spot_detail.php?spot=Mong+Kok+Flower+Market) | 花墟位於花墟道及附近街道嘅街區語境。 | 地標以地政總署花墟道中線定位；條子簷篷、花盆及店面由程式原創繪製，唔代表指定店舖或全個花墟範圍。 |

地標同路測終點係兩套標記。雷生春、美荷樓同三棟屋未必貼住主線；畫面嘅地標距離係街口至標記點嘅直線參照，唔係建議前往路徑。

### 3D 微縮場景嘅變換

`js/streetscape.js` 對美荷樓及雷生春嘅來源輪廓作局部平面近似，移到中心、按主要方向旋轉，再以統一縮放塞入各自嘅微縮舞台。層高、外廊退縮、窗洞、鄰樓、植物及配色係原創視覺設計。美荷樓保留 H 形；雷生春只借用受保護地界作平面參照。三棟屋另由中軸廳堂及房舍關係建立示意模型。

街區舞台冇保留地圖北向、真實樓高或全城一致比例；舞台前景道路亦係構圖。**杯麵刻意放大觀察，3D 杯、建築及 SVG 地圖唔係同一比例。** 因此建築外形可以用嚟認識特徵，唔適合量度現場尺寸、遮陽、視線或無障礙路徑。

## 5. 氣候：1991–2020 月平均，唔係當日天氣

來源：[香港天文台《Monthly Meteorological Normals for Hong Kong (1991–2020)》](https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm)，表 2 雨量、表 4 平均氣溫、表 5 平均相對濕度；核對日期 **2026-11-26**。

| 場景參考 | 月平均氣溫 | 月平均相對濕度 | 月平均總雨量 |
| --- | ---: | ---: | ---: |
| 11 月・秋日 `autumn` | 22.2°C | 72% | 39.3 mm |
| 6 月・雨季 `summer` | 28.3°C | 82% | 491.5 mm |

氣溫及濕度引用天文台月平均值；雨量係一個月嘅總雨量平均。佢哋唔係某個街口或所選鐘點嘅實測，也唔會隨時間拉桿變成逐小時預報。特別係 **mm／月唔等於 mm／小時**；程式冇將月雨量換算成雨勢、暴雨警告、雨滴數或濕滑程度。

## 6. 日出日落：固定日期嘅香港時間

以下取自天文台 2026 年曆各月 PDF 第 1 頁；核對日期 **2026-11-26**。全部係 **HKT／UTC+8**，唔跟玩家電腦所在時區轉換。

| 場景固定日期 | 日出 | 太陽中天 | 日落 | 原始來源 |
| --- | --- | --- | --- | --- |
| 2026-11-26 | 06:43 | 12:10 | 17:38 | [2026 年曆：11 月](https://www.hko.gov.hk/en/gts/astron2026/files/2026cal11.pdf) |
| 2026-06-21 | 05:40 | 12:25 | 19:10 | [2026 年曆：6 月](https://www.hko.gov.hk/en/gts/astron2026/files/2026cal06.pdf) |

[天文台太陽路徑圖](https://www.weather.gov.hk/en/gts/astronomy/SunPathDay3_ue.htm)提供嘅參考位置係北緯 22.3020°、東經 114.1743°、平均海平面。遊戲只用上述時間做可重現嘅光照參考，冇實作逐街口天文方位角／高度角計算。

`js/hk-weather.js` 用日出、日落前後各 30 分鐘嘅平滑函數調整光暗；日出日落附近另加暖色。呢啲係美術過渡，**唔係天文學暮光分類或實景照度**。背景、杯同窗光用同一組場景參數；陰影方向、長短及反光都係示意。時間可選 06:00–23:00，預設 19:30；「日中」跳到該日中天，「日落」跳到表列日落，「宵夜」返到 19:30。

「雨景示意」係玩家獨立開關，內部視覺參數只係 0 或 0.8，冇物理單位。佢會改變雨紋、背景氣氛及濕潤觀感，唔會改氣候數字、接杯判定、計分或麵杯熱力學，也唔表示現場正在落雨。

## 7. 中英街名牌：路政署尺寸參考

來源：[路政署標準圖 H 2206D，Street Name Plate with Building Numbers](https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2206d.pdf)，第 1 頁；D 版修訂 **2022-11**，核對日期 **2026-11-26**。

| 圖則規格 | 遊戲採用方式 |
| --- | --- |
| 高 324 mm；長 750–2000 mm，以 50 mm 遞增 | SVG 採 **1500 × 324** 嘅長闊比例；會隨畫面縮放，唔係螢幕上真實 1500 mm。 |
| 白底、黑字、黑框；圓角半徑 25 mm | 自行繪製白底黑字街名牌。 |
| 英文 Transport Medium；大楷高 70 mm、小楷及門牌數字 50 mm；中文字高 98 mm，指定全真粗黑字型 | 保留中英雙語資訊，但用裝置系統字型代替；冇附專用字型檔。 |

牌上中英街名來自道路資料。遊戲牌係比例示意，冇複製官方 PDF 圖面、冇補造門牌號碼，亦唔聲稱係符合所有製作規格嘅實體路牌。店舖招牌文字同杯身包裝屬遊戲原創設計，唔係現實商店嘅識別圖案。

## 8. 其他來源嘅知識產權通知

- **天文台：** 資料及相關內容嘅知識產權屬香港特別行政區政府或相關權利人。本 project 引用天文台網站嘅少量氣候數值及年曆時間，並明示來源、日期及非即時性；冇附整張氣候表圖片、年曆 PDF、商標或天氣圖。[天文台網站知識產權通知](https://www.hko.gov.hk/en/readme/readme.htm)、[非商業使用條件](https://www.hko.gov.hk/en/appweb/applink.htm)及[刊物通知](https://www.hko.gov.hk/en/publica/iprightsnotice.htm)另有具體要求。網站條款要求商業使用先取得書面授權，詳見[商業使用條件](https://www.hko.gov.hk/en/appweb/commercial.htm)。本 project 冇聲稱獲得額外商業授權。
- **路政署：** 圖則及網站內容由政府保有版權；本 project 只以列明嘅尺寸、顏色等事實作自行繪製參考。[路政署 Important Notices](https://www.hyd.gov.hk/en/notices/index.html)列出個人／機構內部等允許使用方式、準確複製及標示來源條件；冇附原圖、照片或專用字型，也冇將圖則授權擴大到整個 project。
- **地標及校園介紹：** 上述 AMO、Heritage、ICH、HKBU 及 GoHK 網頁用作建築／地點事實依據；本 project 嘅 3D 係原創程式網格，冇複製佢哋嘅相片、平面圖圖片、文章全文或商標。CSDI 匯出嘅數碼輪廓仍按第 1 節保留政府及資料提供者權利。

呢個遊戲包含從天文台及其他列明機構資料引用嘅資訊；引用及連結唔代表上述機構同本 project 有合作、推薦或認可關係。資料用途、準確性及再利用條件以各來源原文為準。

## 9. 離線資產同資料完整性

遊戲圖案、3D 網格、SVG 地圖、店舖字樣及提示音由本地程式生成；冇使用 OpenStreetMap 資料、Google Maps／Street View 圖像、其他地圖圖磚、外置相片、CDN 或遠端字型。來源連結只供人查閱，開遊戲唔會自動開啟佢哋。

`data/hk-geography-sources.json` 保存來源、取得日、道路修訂日、查詢參數、處理容差、歸屬及以下 SHA-256，方便核對隨包附上嘅快照：

| 檔案 | SHA-256 |
| --- | --- |
| `data/hk-roads-source.geojson` | `77a4c95e2b60409d07785f88e4a075d4013c21a75416b946fcc628ebba06d1bd` |
| `data/hk-landmarks-source.geojson` | `548c2fd6f2238fb7476ec831b12d75f8be5b71ed202a705d336f5aa1e6c43cbd` |

`tests/geography.test.js` 會比對來源識別、主線連續性、中線貼合、簡化容差、距離及快照雜湊；`tests/hk-weather.test.js` 檢查固定數值、單位、時間界限及光照連續性；`tests/streetscape.test.js` 檢查網格、地面繪畫次序及來源輪廓使用範圍；`tests/world.test.js` 檢查地圖比例、沿線移動、操作同後備畫面。呢啲係可重跑嘅程式驗證，唔係對道路合法可行性、實物量測或瀏覽器像素效果嘅認證。
