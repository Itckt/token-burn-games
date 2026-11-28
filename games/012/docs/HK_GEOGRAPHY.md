# 香港實地場景：座標、尺度及計算方法

資料核對日期：2026-11-26。程式：`js/hk-geography.js`。以下只記錄本遊戲採用嘅數值、來源同近似；所有場景圖形均由本 project 原創繪製。

## 1. 兩個真實觀星位置

| 程式 ID | 位置及原始來源 | 緯度 N | 經度 E | 高度處理 |
| --- | --- | --- | --- | --- |
| `harbour` | 香港天文台 2018 年研究簡報 T6「Viewing Deck of Cultural Centre」 | 22°17′35″ = 22.29305556° | 114°10′10″ = 114.16944444° | 採用簡報列出嘅站點 altitude 10.1 m；唔係今日重新測量嘅人眼高度 |
| `astropark` | 香港太空館官方天文公園 FAQ | 22°22′34.7″ = 22.37630556° | 114°20′9.6″ = 114.33600000° | 官方 FAQ 冇提供海拔；程式保留 `null`，需要角高度計算時明示採用 0 m 示意基準 |

文化中心視點依據當年微氣候研究站點建立，並無宣稱今日同一點可以自由進入、現場設施不變，或玩家正站喺測量標誌上。來源座標只列至整角秒；保留轉換後小數，唔代表米以下實測精度。天文公園 FAQ 無列座標測量年份，因此 `sourceYear` 保留 `null`；2026-11-26 只係本 project 查閱日期。

### HKO_2018_T6

- 發布者：香港天文台，Stephen Po-wing LAU。
- 文件：*Urban Weather Monitoring for Smart Cities*，2018-10-18，PDF 第 11 頁（零起算頁碼 10）「Site Characterization」表。
- 採用：T6 名稱、經緯度、10.1 m altitude。原始座標欄寫明係 temperature station 嘅 latitude / longitude；表格並無在該頁交代 altitude 嘅垂直基準。
- 來源：[天文台研究簡報](https://www.hko.gov.hk/tc/research_forum/files/RF2018_pwlau.pdf)

### LCSD_ASTROPARK_FAQ

- 發布者：康樂及文化事務署／香港太空館。
- FAQ「天文公園的經緯度是多少？」直接列出上述度分秒座標。
- FAQ 亦列出四台 80 mm 口徑、20 倍雙筒望遠鏡，以及約 1 m／1.3 m 高嘅望遠鏡柱墩底板。
- 來源：[天文公園常見問題](https://hk.space.museum/tc/web/spm/visit-and-facilities/astropark/faq.html)

### LCSD_ASTROPARK

- 發布者：康樂及文化事務署／香港太空館。
- 採用：公園位於西貢萬宜水庫西壩、毗鄰創興水上活動中心；面積約 1,200 m²；分天文研習、肉眼觀測、望遠鏡觀測三區。
- 來源：[天文公園介紹](https://hk.space.museum/tc/web/spm/visit-and-facilities/astropark.html)
- 公園器材位置、畫面遠山及樹木分布由畫面設計決定，唔係實測平面圖；未有用未核實嘅海拔、Bortle 等級或當晚光害數值。

### LCSD_ASTROPARK_FACILITIES

- 發布者：康樂及文化事務署／香港太空館。
- 採用：渾儀高 3.16 m、十座望遠鏡柱墩、三個設施分區。
- 來源：[天文公園設施介紹](https://hk.space.museum/tc/web/spm/visit-and-facilities/astropark/facilities.html)
- 程式欄位分別係 `armillaryHeightM: 3.16`、`telescopePierCount: 10`、`zoneCount: 3`。實際數量同器材高度可用作畫面對照，但唔代表已知十座柱墩嘅實地座標或園區完整平面。
- 場景如使用 1 m 虛擬測影杆，該杆係本遊戲教學工具，唔代表園區有一支位置、尺寸完全相同嘅器材。

## 2. 尖沙咀海旁對岸三個地標

座標直接來自政府電影取景庫各地標嘅地址連結。連結指向地政總署 GeoInfo Map，並喺 URL 列出 WGS84 latitude / longitude。程式採用嗰個代表點；冇下載或臨摹地圖圖像，亦冇聲稱代表點係建築幾何中心、最高尖頂落地點或測量控制點。

| ID | 地標 | 緯度 N | 經度 E | 本版採用建築高度 | 高度來源／限制 |
| --- | --- | --- | --- | --- | --- |
| `ifc2` | 國際金融中心二期 | 22.285317613301107 | 114.15927199283765 | 約 415 m | 政府電影取景庫；另一官方介紹用 420 m，見下文 |
| `centralPlaza` | 中環廣場 | 22.280180099393792 | 114.17361405212525 | 約 374 m | 香港旅遊發展局介紹 |
| `cheungKong` | 長江集團中心 | 22.279538137427075 | 114.16052442910531 | 約 290 m | 政府電影取景庫；並非屋頂海拔／測量標高 |

三個高度都係建築高度資料；冇核實佢哋各自地盤嘅共同垂直基準。故 `baseElevationM: 0` 係明確示意假設，`baseElevationAssumed: true` 會跟隨計算結果。**頂部仰角屬近似計算，唔可以當成測量地平線或精確遮擋判斷。** 外形闊度、立面細節、窗格、顏色及尖頂形狀屬原創視覺，冇官方量度支持嘅部分唔會當作真實角寬。

由 `harbour` 視點按本版假設計算，可用以下四捨五入結果作畫面核對。以下係本 project 嘅推算，唔係官方公布嘅實測方位／仰角：

| 地標 | 真北起順時針方位 | 球面表面距離 | 頂部近似仰角 |
| --- | --- | --- | --- |
| 國際金融中心二期 | 約 230.6°（西南） | 約 1.355 km | 約 16.6° |
| 中環廣場 | 約 163.3°（南偏東） | 約 1.495 km | 約 13.7° |
| 長江集團中心 | 約 211.4°（南偏西） | 約 1.761 km | 約 9.0° |

### FPF_IFC2 / FPF_IFC2_MAP

- 發布者：文創產業發展處電影服務統籌科，電影取景庫，地標記錄 `id=868`。
- 採用：建築名稱、約 415 m 高度、地址連結嘅 WGS84 位置。
- 資料頁：`https://fpf.ccidahk.gov.hk/en/location/detail.php?id=868`
- 官方地址連結：[GeoInfo Map：國際金融中心二期代表點](https://www.map.gov.hk/gm/s/wgs84/22.285317613301107/114.15927199283765)
- 高度差異：旅遊事務署「幻彩詠香江」介紹寫 420 m；本版唔將兩個值混合或假稱量度口徑一致，而係保留電影取景庫約 415 m 嘅選擇。
- 差異核對：[旅遊事務署國際金融中心二期介紹](https://www.tourism.gov.hk/symphony/english/participating/participating_hk_23.html)

### FPF_CENTRAL_PLAZA / FPF_CENTRAL_PLAZA_MAP

- 發布者：文創產業發展處電影服務統籌科，電影取景庫，地標記錄 `id=575`。
- 採用：建築名稱及地址連結嘅 WGS84 位置。
- 資料頁：`https://fpf.ccidahk.gov.hk/en/location/detail.php?id=575`
- 官方地址連結：[GeoInfo Map：中環廣場代表點](https://www.map.gov.hk/gm/s/wgs84/22.280180099393792/114.17361405212525)

### HKTB_CENTRAL_PLAZA

- 發布者：香港旅遊發展局。
- 採用：374 m 建築高度。
- 來源：[Central Plaza](https://www.discoverhongkong.com/eng/place-to-go/travel.guide-central-plaza.html)

### FPF_CHEUNG_KONG / FPF_CHEUNG_KONG_MAP

- 發布者：文創產業發展處電影服務統籌科，電影取景庫，地標記錄 `id=580`。
- 採用：建築名稱、290 m 高度、地址連結嘅 WGS84 位置。
- 資料頁：`https://fpf.ccidahk.gov.hk/en/location/detail.php?id=580`
- 官方地址連結：[GeoInfo Map：長江集團中心代表點](https://www.map.gov.hk/gm/s/wgs84/22.279538137427075/114.16052442910531)

## 3. 計算同 API 約定

`greatCircle(from, to)` 回傳 `{ bearingDeg, distanceM }`：

- 方位角由**真北 0° 起，順時針**；東 90°、南 180°、西 270°。唔係磁北，也唔需要玩家手機指南針。
- 距離係半徑 6,371,008.8 m 球體上嘅最短表面弧長，使用 haversine；唔係步行距離或測量級橢球距離。
- 兩點重合或恰好對蹠時冇唯一初始方向，函式按約定回傳 0°，而唔輸出 NaN。

`landmarkProjection(from, landmark)` 回傳 `bearingDeg`、`distanceM`、`elevationDeg`、`baseElevationDeg`、`heightAngleDeg` 及近似標記：

- `elevationDeg` 係建築頂部相對觀察者水平切面嘅仰角。
- `baseElevationDeg` 係假設建築底部相對同一切面嘅角度。
- `heightAngleDeg` 係頂部角減底部角。
- 計算包含球面曲率；不包含大氣折射、地形、樹木、前景建築、潮汐、光害或雲層。
- `from.elevationM` 預設當作視點高度。只有傳入 `from.eyeHeightM` 才會額外加眼高；程式冇暗中將歷史站點 altitude 再加 1.6 m。
- 未知 observer elevation 採 0 m 時，結果 `observerElevationAssumed` 必須為 true；建築地盤高度假設同理。
- 所有結果 `approximate` 都係 true。介面應使用「約」及適當四捨五入，唔顯示來源細小小數為實際測量精度。

頂部角計算：設球心角為 δ，目標高度為 h、視點高度為 hₒ、地球半徑為 R。水平分量為 `(R + h) sin δ`；垂直分量以避免大數相減嘅形式 `(h − hₒ) − 2(R + h) sin²(δ / 2)` 計算。角度係 `atan2(垂直分量, 水平分量)`。

`apparentHeightDeg(distanceM, heightM, observerElevationM = 0, baseElevationM = 0)` 可獨立計算上述頂底角差。輸入使用米同十進制度；不接受 NaN、無限大、超界經緯度或負建築高度。

## 4. 圖像、資料權屬同離線方式

本版只將少量有出處嘅數值事實整理成自己的資料記錄，並以原創 canvas / SVG 圖形示意。原始文字、照片、圖像、地圖資料匯編仍各歸其權利人；本文件唔將政府網站一概視作公共領域或開放素材庫。

- 香港天文台原始簡報屬香港特別行政區政府資料；本 project 致謝其站點資料，並保留日期及引用位置。
- 太空館網站嘅[重要告示](https://hk.space.museum/tc/web/spm/important-notice.html)對文字內容、圖像等有不同使用條件；本版唔附帶官網照片、器材設計圖或導賞影片。
- 電影取景庫版權告示：`https://fpf.ccidahk.gov.hk/en/important_notice/copyright.html`。本版唔重製網站照片、描述段落或資料庫；資料頁地址在本文件只作來源識別，唔嵌入遊戲為素材。
- GeoInfo Map 嘅條款同 IP notice 仍適用於其網站內容；本版冇下載地圖、地圖瓦片、建築模型或標誌。
- 香港旅遊發展局原文及照片版權屬其各自權利人；此處只引用地標高度事實及來源。
- **未採用 OpenStreetMap 數據、Google Maps 圖像、Street View、外部紋理或衛星照片。** 無需將 OSM attribution 誤加到本版原創圖形。

來源網址只存在於文件。遊戲 runtime 唔發出網絡要求；查閱來源需要玩家另行開網頁，正常雙擊 `index.html` 遊玩完全離線。

## 5. 驗證範圍

`tests/hk-geography.test.js` 驗證度分秒轉換、真北／四方方位、跨國際換日線、距離對稱基準、地標大致方位區間、高度及距離對視角嘅影響、未知高度標記、輸入檢查同 classic-script 載入。主要地標計算另用獨立 3D Cartesian sightline 投影交叉檢查，避免只用同一條公式測自己。

測試證明程式按記錄嘅座標同假設正確計算，唔代表已做現場測繪或核實所有天際線遮擋。此場景適合學習「真實位置 → 方位／角高度 → 觀星」，唔係導航或施工工具。
