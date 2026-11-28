# 深水埗場景：地理資料、比例同來源

呢個場景以香港政府公開嘅道路中線同建築物覆蓋範圍做底。鴨寮街、北河街、福華街、欽州街、基隆街、桂林街同汝州街嘅相對位置，來自以下資料快照。招牌、窗戶、冷氣機、排檔外觀、配色、道路顯示闊度，同架喺街道上面嘅彈珠軌道，係原創遊戲設計。

所有場景資料已經放入項目，遊戲開啟時唔會向地圖伺服器下載任何嘢。直接開 `index.html` 就會讀取預先產生嘅 `js/district-data.js`，唔需要安裝、編譯或者開伺服器。

## 1. 原始資料同授權標示

**地理資料來源：香港特別行政區政府、地政總署及空間數據共享平台（CSDI Portal）。本項目承認政府及相關資料提供者對數據所擁有嘅知識產權。** 地址參考點由香港政府地址搜尋服務（Address Lookup Service，ALS）提供。遊戲玩法同額外美術細節由本項目創作。

資料於 **2026-11-26** 擷取。CSDI 使用條款准許按條款免費下載、複製及分發數據，包括商業及非商業用途；副本須清楚標示政府及 CSDI 來源並承認數據權利。完整條款見 [CSDI Terms and Conditions of Use](https://static.csdi.gov.hk/csdi-webpage/doc/TNC)。呢個係政府公開資料嘅條款，唔係 OpenStreetMap 嘅授權。

| 資料 | 官方來源 | 用喺邊度 |
| --- | --- | --- |
| Road Centreline，道路中線 | [LandsD / CSDI 資料集](https://portal.csdi.gov.hk/csdi-webpage/metadata/landsd_rcd_1637310758814_80061/html) | 真實道路線形、街道名、接點、來源 ID；資料集 revision 2026-11-10 |
| Building，建築物 | [LandsD / CSDI 資料集](https://portal.csdi.gov.hk/csdi-webpage/metadata/landsd_rcd_1637211194312_35158/html) | 覆蓋範圍、多邊形、名稱、建築部分類型、頂部及底部標高；資料集 revision 2026-11-19 |
| 建築物欄位定義 | [CSDI Building 簡易數據規格](https://static.csdi.gov.hk/csdi-webpage/view/common/bb278f600bab3a0d532e8830786ae6fb4ceb575af68c32c077cfbcf334e64204) | 確認 `BaseHeight`、`TopHeight` 係香港主水平基準以上嘅大約米數 |
| 地址搜尋服務 | [政府 ALS 資料集](https://data.gov.hk/en-data/dataset/hk-dpo-als_01-als) | 街市同電腦商場區域嘅建築物地址參考點 |
| 北河街街市地址 | [食環署設施位置 XML](https://www.fehd.gov.hk/english/map/fehd_map_e.xml) | 確認北河街市政大廈、基隆街 333 號及獨立設施地圖標記 |
| 黃金／高登商場 | [香港旅遊發展局](https://www.discoverhongkong.com/tc/place-to-go/travel.guide-golden-computer-centre-and-arcade.html) | 地區背景同名稱、地址對照 |
| 部分時間行人專用街道 | [運輸署：深水埗](https://www.td.gov.hk/tc/transport_in_hong_kong/pedestrians/pedestrianisation/sham_shui_po/index.html) | `pedestrian` 標記所指嘅官方街段；唔係即時封路狀態 |
| 鴨寮街排檔特色 | [政府電影推廣服務科場地資料](https://fpf.ccidahk.gov.hk/en/location/detail.php?id=485) | 桂林街至南昌街一段嘅電子零件、電器、音響及二手貨排檔背景 |

資料集整體更新日期同個別 feature 嘅更新日期可以唔同。每個 feature 嘅原始 `LASTUPDATEDATE` 或 `DateStamp` 都保留喺快照，唔會將整個資料集 revision 當成每幢樓嘅測量日期。

## 2. 範圍、座標同一致比例

| 項目 | 值 |
| --- | --- |
| 平面座標 | EPSG:2326，Hong Kong 1980 Grid；陣列次序係 `[Easting, Northing]`，單位米 |
| 場景原點 | 鴨寮街 × 北河街嘅來源接點：`[834770.6875, 821211.3125]` |
| 原點 WGS84 對照 | 經度 `114.16234040249844`、緯度 `22.329940967575865`，由同一 CSDI feature 輸出 |
| 顯示矩形 | 西南 `[834500, 821090]`，東北 `[834915, 821530]` |
| 平面範圍 | 415 × 440 米 |
| 統一比例 | **4 真實米 = 1 遊戲單位**；X、Y、Z 同一比例 |
| 朝向 | 東係 `+X`，北係 `−Z`；上係 `+Y` |
| 顯示地面 | HKPD 4 米嘅平面；係為遊戲揀嘅平面基準，唔係實測街道地形 |

轉換公式：

```text
x = (Easting - 834770.6875) / 4
z = -(Northing - 821211.3125) / 4
y = (HKPD height - 4) / 4
```

場景冇將街道扭成一個正南北棋盤。按原始平面座標計，北河街由基隆街去鴨寮街嘅 grid bearing 約 39.94°；鴨寮街由北河街去桂林街約 309.90°。呢兩個方向由原始接點計出，唔係美術估算。

來源標稱比例為 1:1000。JavaScript 將原生座標四捨五入至 0.00001 米，只係移除 REST JSON 浮點尾數雜訊，唔代表資料具有微米級測量精度。WGS84 GeoJSON 保留原回應嘅完整座標數值。

## 3. 快照包含啲乜

- `data/ssp-roads.geojson`：**54 個原始道路 features**，標準 WGS84 GeoJSON，座標次序 `[longitude, latitude]`。保留完整來源線形，所以部分線段會伸出顯示矩形。
- `data/ssp-buildings.geojson`：**498 個完整建築物部分**，標準 WGS84 GeoJSON。全部係來源狀態 `Active`、覆蓋面積至少 20 平方米，而且完整輪廓喺顯示矩形之內。冇切開建築物，亦冇將凹多邊形改成凸包。
- `data/ssp-native.json`：以上同一批 features 嘅原生 EPSG:2326 座標及原始屬性。呢個檔案**唔係 GeoJSON**；檔案內明確標示 CRS、單位及欄位意義。
- `data/ssp-landmarks.json`：兩個完整 ALS 回應，同北河街街市嘅食環署設施記錄摘錄。
- `js/district-data.js`：可直接以普通 `<script>` 載入嘅預先產生場景資料，亦支援 CommonJS 測試；無網絡要求。

顯示資料將道路中線裁到顯示矩形，略去短過 8 米嘅邊界碎段，最後得到 **55 條可畫嘅 paths**。一條無名道路穿出再進入矩形，分成兩段，ID 加 `:1`／`:2`，兩段同時保留原本 `sourceId`。所有遊戲路線用到嘅道路均保留原本整段及原始方向，冇被裁切。

原始大範圍道路查詢先用 WGS84 rectangle `[114.159, 22.327, 114.165, 22.333]`；建築物查詢用 `[114.1596, 22.3289, 114.1636, 22.3328]`。之後按上面嘅原生座標顯示矩形挑選。原生米數座標係用 WGS84 回應內明確嘅 `OBJECTID` 再向同一資料集擷取，逐個 ID 配對；唔係用近似經緯度投影或手工描圖。

道路中線資料**冇提供實測路面闊度**。顯示闊度係按街道層級揀嘅遊戲估算：長沙灣道 26 米、欽州街及南昌街 16 米、其餘 10 米。每條道路有 `widthSource` 註明，唔會將估算扮成測量數據。

## 4. 建築高度同上下層關係

`BaseHeight` 同 `TopHeight` 都係**香港主水平基準（HKPD）以上嘅大約標高**，唔可以直接將 `TopHeight` 當成樓高。每個部分嘅厚度係 `TopHeight - BaseHeight`，而起點必須保留 `BaseHeight` 相對顯示地面嘅位置。

例如黃金中心平台嘅來源底部係 5.2 米、頂部係 16.8 米；黃金大廈幾座上蓋部分由 16.8 米去到 44.4 米。上蓋應該由平台頂開始畫，唔可以將所有塔樓放返落地。資料同場景轉換都保留呢個關係。

498 個部分之中，有 **2 個來源類型為 `Temporary Structure` 嘅部分冇底部／頂部數值**。佢哋使用明確標示嘅 3 米遊戲外殼，並設 `heightFallback: true`，唔會聲稱係量度結果：

| BuildingID | 來源 OBJECTID | 替代值 |
| --- | --- | --- |
| 1108226567 | 152825 | `baseHeight=4`、`topHeight=7` |
| 1108226475 | 211664 | `baseHeight=4`、`topHeight=7` |

其他 496 個部分使用來源標高。來源以「建築物部分」記錄；唔應只憑其中一個有名部分，就推斷整個設施嘅總層數。例如標為北河街市政大廈嘅來源 feature 記錄係底部 4.2 米、頂部 8.9 米，場景忠於呢個記錄，冇自行加一個冇資料支持嘅樓高。

## 5. 地標點代表咩

| 場景標籤 | EPSG:2326 點 | 依據與限制 |
| --- | --- | --- |
| 北河街街市 | `[834646, 821134]` | ALS 北河街市政大廈、基隆街 333 號地址參考點；GeoAddress `3464621134T20050430`。唔係入口坐標 |
| 黃金／高登商場 | `[834741, 821443]` | ALS 地址參考點、GeoAddress `3474121443P20060311`，對應 CSDI 黃金中心平台。標籤指商場區域，唔係某間店或某一道門 |
| 鴨寮街排檔 | `[834726.4375, 821248.3125]` | 道路段 `1810264538` 嘅算術中點，用作街段標籤；唔係某個排檔嘅測量位置 |

食環署北河街街市 `mapID=651` 嘅設施地圖標記係緯度 `22.32952`、經度 `114.16100`；ALS 建築物地址參考點係緯度 `22.32924`、經度 `114.16113`。兩個來源用唔同用途嘅參考點，冇將佢哋混成同一個「準確入口」。

黃金／高登嘅英中名稱喺官方資料之間亦有差異：ALS 將福華街 146–152 號記為 `Golden Computer Centre / 高登電腦中心`；旅發局將福華街 146–152 號列作黃金、欽州街 94A 列作高登。CSDI 又獨立列出 `Golden Computer Arcade / 黃金電腦商場` 嘅覆蓋範圍（BuildingID `1108225871`）。場景因此採用清楚嘅合併區域名，唔擅自指定店門。

呢個快照冇加入未核對坐標嘅港鐵出口。

## 6. 兩條可追溯道路鏈

`id` 使用來源 `STREETCENTRELINEID`，`objectId` 另行保留。`forward` 表示沿來源點陣列次序走，`reverse` 表示倒轉；同一路線相鄰段端點完全相同。呢個係道路中線距離，遊戲圓角軌道長度會稍有不同。

| 道路鏈 | 有序來源段 |
| --- | --- |
| 鴨寮街 → 北河街 → 基隆街 | `1810264457 reverse` → `1810264538 reverse` → `1810264573 forward` → `1810264629 forward` → `1810264630 forward` |
| 欽州街 → 福華街 → 北河街北段 | `1810264376 forward` → `1810264319 forward` → `1810264351 reverse` → `1810264431 reverse` → `1810264430 reverse` |

來源冇提供北河街由鴨寮街橫過長沙灣道連到福華街嘅道路中線。場景保留呢個資料缺口，第二條道路鏈經欽州街繞上福華街，冇畫一條假接駁線。

## 7. 重現資料轉換

以下係可選嘅開發工具，**玩家唔需要執行**：

```sh
python tools/build-district-data.py
```

工具只用 Python 標準函式庫，讀取已包含嘅 `data/ssp-native.json`，重新產生 `js/district-data.js`。唔會下載任何套件或數據，亦唔係啟動遊戲嘅步驟。

需要向官方伺服器核對個別原始 feature，可以用以下兩個 API，並從快照取得原本 `OBJECTID`：

- [RoadCentreLine FeatureServer / layer 0](https://portal.csdi.gov.hk/server/rest/services/common/landsd_rcd_1637310758814_80061/FeatureServer/0/query)
- [Building FeatureServer / layer 0](https://portal.csdi.gov.hk/server/rest/services/common/landsd_rcd_1637211194312_35158/FeatureServer/0/query)

查詢參數係 `objectIds=<逗號分隔ID>`、`outFields=*`、`returnGeometry=true`。原生快照用 `outSR=2326&f=json`；標準 GeoJSON 用 `outSR=4326&f=geojson`。請分批查詢，避免過長 URL；日後官方資料更新後，回應未必同呢個有日期嘅快照完全相同。
