# 油麻地離線地理資料

## 資料同授權

**地圖資料：© OpenStreetMap contributors**  
本目錄嘅 `yau-ma-tei-osm.json` 係由 OpenStreetMap 整理出嚟嘅小型地理資料集，按 [Open Data Commons Open Database License（ODbL）1.0](https://opendatacommons.org/licenses/odbl/1-0/) 分發。來源署名同授權解釋見 [OpenStreetMap 版權頁](https://www.openstreetmap.org/copyright)；呈現位置參照 [OSMF attribution guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines)。

同一份 OSM 衍生地理資料亦內嵌喺 `../js/neighbourhood.js`，包括道路／區域幾何、地標、分組同計算出嚟嘅花園展示中心；嗰部分資料同樣按 ODbL 1.0 分發。可讀 JSON 連同來源 ID、版本、時間同連結一齊交付，方便查核、抽取同修改。原創遊戲程式、美術同故事唔係 OSM 嘅創作；本文件唔會重新指定佢哋嘅既有權利／授權。

## 取得方法同時間

- 讀取／下載日期：**2026-11-26**。
- 原始服務：OpenStreetMap API 0.6。
- [實際下載 URL](https://api.openstreetmap.org/api/0.6/map?bbox=114.1688,22.3087,114.1722,22.3113)：`https://api.openstreetmap.org/api/0.6/map?bbox=114.1688,22.3087,114.1722,22.3113`。
- 查詢範圍次序：最西經度、最南緯度、最東經度、最北緯度；本次係 `[114.1688, 22.3087, 114.1722, 22.3113]`，全部都係東經／北緯。
- 座標格式：WGS84 十進制度數，陣列一律係 **`[longitude, latitude]`／`[經度, 緯度]`**。

來源係一次 API snapshot，唔係連線導航服務。`retrieved` 只表示下載日期；每個已選 way／地標 node 嘅 `timestamp` 同 `version` 都保留 API 原值，冇改成今日。Way timestamp 係嗰個 way 物件版本嘅時間，唔等於每個組成頂點嘅最後改動時間；精簡檔並冇另存全部頂點嘅 node 版本 metadata。頂點 ID 同當次回傳座標仍然保留喺 `nodeIds`／`coordinates`，五個直接用作地標嘅 nodes 另有完整版本記錄。

原 API 回傳嘅完整資料量較大，亦包括唔需要嘅物件。本檔只保留 5 條具名街道共 **32 段 road ways**、天后廟用地同花園 **2 個 area ways**、**5 個地標 nodes**；34 個 ways 共 185 個座標位置、152 個不重複頂點 ID。畫面有 6 個標記，因為花園標記係由區域計出，唔係額外下載嘅 node。

選用道路類別包括 `primary`、`secondary`、`tertiary`、`residential` 同 `pedestrian`；冇將獨立 `footway` 當作另一條主街。API 會回傳完整 ways，所以部分折線超出畫面嘅 300 米範圍；保留完整折線可避免任意截斷來源，繪圖時再 clip 到顯示框。

## 檔案結構同執行方式

| 欄位 | 內容 |
| --- | --- |
| `source` | 來源機構、署名、ODbL URL、下載日期／URL／bbox、座標系統、限制，同官方核對圖則連結。 |
| `origin` | 天后廟 OSM 地標 `[114.1706942, 22.3099136]`。 |
| `bounds` | 米制顯示框，x／y 各由 −150 至 +150，共 300 × 300 米。 |
| `projection` | 局部投影方法、方向、單位同球體半徑。 |
| `roads` | 5 條街道嘅中英文名及所屬 `wayIds`。 |
| `ways` | 34 個來源物件，含 `sourceId`、`sourceUrl`、`version`、`timestamp`、標籤、`nodeIds` 同原始座標。 |
| `areas` | 2 個封閉區域面，同相應來源 way ID。 |
| `places` | 6 個遊戲選點；包含座標、來源 ID、文字同 `locationKind`。 |
| `nodes` | 5 個來源地標 node 嘅 ID、原始版本／時間同座標。 |

`../js/neighbourhood.js` 對瀏覽器公開 `PocketPlaces.neighbourhood`，同時可由 Node `require()`。佢內嵌呢份 JSON 嘅同值資料，冇用 `fetch()`，所以原本雙擊 `index.html` 嘅離線開法唔需要本地伺服器。`../tests/neighbourhood.test.js` 會核對 JSON 同內嵌資料完全一致，以及來源、幾何、選點、投影、距離同廟街分段。

## 米制投影、比例同方向

原點採用 [node/5507224221](https://www.openstreetmap.org/node/5507224221)，東經 114.1706942°、北緯 22.3099136°。`project([lon, lat])` 用局部等距圓柱近似，回傳 `[x, y]`，單位係米：

```text
R = 6,371,000 米
x = R × cos(lat0) × (lon − lon0)
y = −R × (lat − lat0)
```

公式入面嘅角度差同 `lat0` 要先轉弧度。**x 向東為正；y 向南為正，所以正北喺畫面上方。** 呢個係小範圍地圖用嘅球體近似，唔係香港測量格網，亦唔係專業地籍測量。

`../js/place-context.js` 將 −150 至 +150 米映射到正方形 canvas 嘅內框，x／y 用相同比例；50 米比例尺由同一個投影跨度計出。來源座標有多位小數只係保留原始資料精度，唔代表每個點都經厘米級測量。街道線寬、名稱位置、地標圓點同填色係示意符號，唔係實測路闊、建物高度或現場色碼。

`distance(a, b)` 同樣接收兩組 `[經度, 緯度]`，用半徑 6,371,000 米嘅 haversine 公式計近似地表直接距離。遊戲顯示成「約…米直線距離」並四捨五入到整米；呢個唔係可步行路線、行程時間或穿越障礙物嘅指示。程式冇 GPS、冇使用者定位，亦冇計路線。

## 六個展示點

以下座標列出資料檔原值，方便對照；唔應將小數位數解讀成測量準確度。

| 遊戲 ID／地點 | 經度（E） | 緯度（N） | 來源同含義 |
| --- | --- | --- | --- |
| `temple`／天后廟 | 114.1706942 | 22.3099136 | [node/5507224221](https://www.openstreetmap.org/node/5507224221)，OSM 地標，同時係投影原點。 |
| `garden`／榕樹頭一帶 | 114.1703031 | 22.3098359 | [way/198547887](https://www.openstreetmap.org/way/198547887) 嘅局部平面面積重心，轉返經緯度後保留 7 位小數；只係展示中心，唔係獨立 OSM node。 |
| `public-shanghai`／眾坊街 × 上海街 | 114.1699530 | 22.3100905 | [node/1636768897](https://www.openstreetmap.org/node/1636768897)，共用道路頂點。 |
| `public-temple`／眾坊街 × 廟街 | 114.1704199 | 22.3101776 | [node/1636768900](https://www.openstreetmap.org/node/1636768900)，共用道路頂點。 |
| `market-temple`／街市街 × 廟街 | 114.1706293 | 22.3096132 | [node/1625210063](https://www.openstreetmap.org/node/1625210063)，共用道路頂點。 |
| `market-nathan`／街市街 × 彌敦道 | 114.1710694 | 22.3096727 | [node/6550976193](https://www.openstreetmap.org/node/6550976193)，街市街到彌敦道**西側行人道**嘅共用點，唔係行車線中心。 |

天后廟嘅用地面來自 [way/198547890](https://www.openstreetmap.org/way/198547890)；佢唔係五座廟宇逐座嘅精細建築輪廓。花園面位於廟群西面、上海街東面；「榕樹頭一帶」標記表示呢個地方背景，唔代表一棵特定榕樹嘅樹幹位置。

## 拓樸同相對位置

眾坊街喺廟群北面，街市街喺南面，上海街喺花園西面，彌敦道喺廟群東面。廟街喺花園／廟群一帶分為兩段：北段來源係 [way/101166569](https://www.openstreetmap.org/way/101166569)，南段係 [way/149555160](https://www.openstreetmap.org/way/149555160)。繪圖保留兩條獨立路徑，冇將首尾硬接，亦冇畫一條路穿過花園。

位置核對另參考 [古物古蹟辦事處 plan_126.pdf](https://www.amo.gov.hk/filemanager/amo/common/form/plan/plan_126.pdf) 同 [民政事務總署油麻地天后廟介紹](https://www.gohk.gov.hk/en/spots/spot_detail.php?spot=Tin+Hau+Temple%2C+Yau+Ma+Tei)，同樣讀取於 2026-11-26。佢哋用嚟核對地點關係；本檔數值幾何直接來自 OSM，冇由官方圖則自行假造高精度座標，亦冇嵌入任何圖則掃描、地圖圖磚、Google Maps 或 Street View 影像。

## 原始物件版本／時間記錄

以下全部 timestamp 係來源回傳嘅 UTC 原值（`Z`），唔係下載日期。表格由本資料檔逐項列出。各道路所屬 ways 以 `roads[].wayIds` 為準；同一道路可以有多段，亦可能包含分隔行車道或短連接段。

### Ways

| OSM 物件 | 名稱 | 版本 | 原始 timestamp（UTC） |
| --- | --- | ---: | --- |
| [way/101166569](https://www.openstreetmap.org/way/101166569) | 廟街 | 4 | 2024-07-24T09:54:02Z |
| [way/149555160](https://www.openstreetmap.org/way/149555160) | 廟街 | 6 | 2021-12-06T23:03:19Z |
| [way/102454129](https://www.openstreetmap.org/way/102454129) | 上海街 | 14 | 2025-11-21T08:26:21Z |
| [way/102506140](https://www.openstreetmap.org/way/102506140) | 上海街 | 19 | 2025-11-15T13:36:41Z |
| [way/441937732](https://www.openstreetmap.org/way/441937732) | 上海街 | 6 | 2024-07-24T09:54:02Z |
| [way/492704915](https://www.openstreetmap.org/way/492704915) | 上海街 | 7 | 2026-02-02T13:02:28Z |
| [way/1473607977](https://www.openstreetmap.org/way/1473607977) | 上海街 | 1 | 2026-02-02T13:02:28Z |
| [way/102506128](https://www.openstreetmap.org/way/102506128) | 眾坊街 | 17 | 2025-08-30T10:53:22Z |
| [way/102506141](https://www.openstreetmap.org/way/102506141) | 眾坊街 | 6 | 2026-01-10T08:25:40Z |
| [way/102506142](https://www.openstreetmap.org/way/102506142) | 眾坊街 | 15 | 2024-10-20T22:51:48Z |
| [way/150801669](https://www.openstreetmap.org/way/150801669) | 眾坊街 | 11 | 2025-06-08T08:46:26Z |
| [way/396721288](https://www.openstreetmap.org/way/396721288) | 眾坊街 | 8 | 2025-11-15T13:36:41Z |
| [way/441937730](https://www.openstreetmap.org/way/441937730) | 眾坊街 | 9 | 2025-11-15T13:36:41Z |
| [way/888280008](https://www.openstreetmap.org/way/888280008) | 眾坊街 | 4 | 2024-10-20T22:51:48Z |
| [way/102640467](https://www.openstreetmap.org/way/102640467) | 街市街 | 10 | 2020-03-07T07:14:15Z |
| [way/149555137](https://www.openstreetmap.org/way/149555137) | 街市街 | 4 | 2020-05-26T18:45:25Z |
| [way/102506130](https://www.openstreetmap.org/way/102506130) | 彌敦道 | 15 | 2026-11-17T23:56:58Z |
| [way/102506132](https://www.openstreetmap.org/way/102506132) | 彌敦道 | 18 | 2025-12-15T13:15:29Z |
| [way/102506133](https://www.openstreetmap.org/way/102506133) | 彌敦道 | 17 | 2025-12-15T13:25:35Z |
| [way/102640426](https://www.openstreetmap.org/way/102640426) | 彌敦道 | 18 | 2023-10-05T16:45:39Z |
| [way/436371172](https://www.openstreetmap.org/way/436371172) | 彌敦道 | 11 | 2025-12-15T13:25:35Z |
| [way/987256894](https://www.openstreetmap.org/way/987256894) | 彌敦道 | 2 | 2026-01-10T08:25:40Z |
| [way/987256896](https://www.openstreetmap.org/way/987256896) | 彌敦道 | 3 | 2026-01-10T08:25:40Z |
| [way/987256897](https://www.openstreetmap.org/way/987256897) | 彌敦道 | 2 | 2026-01-10T08:25:40Z |
| [way/987256898](https://www.openstreetmap.org/way/987256898) | 彌敦道 | 2 | 2026-01-10T08:25:40Z |
| [way/987256901](https://www.openstreetmap.org/way/987256901) | 彌敦道 | 2 | 2026-01-10T08:25:40Z |
| [way/987256902](https://www.openstreetmap.org/way/987256902) | 彌敦道 | 3 | 2026-01-10T08:25:40Z |
| [way/987256903](https://www.openstreetmap.org/way/987256903) | 彌敦道 | 3 | 2025-12-15T13:25:35Z |
| [way/987256904](https://www.openstreetmap.org/way/987256904) | 彌敦道 | 5 | 2025-12-15T13:25:35Z |
| [way/987256905](https://www.openstreetmap.org/way/987256905) | 彌敦道 | 2 | 2026-01-10T08:25:40Z |
| [way/987256906](https://www.openstreetmap.org/way/987256906) | 彌敦道 | 2 | 2026-01-10T08:25:40Z |
| [way/1079007233](https://www.openstreetmap.org/way/1079007233) | 彌敦道 | 2 | 2025-12-15T13:25:35Z |
| [way/198547890](https://www.openstreetmap.org/way/198547890) | 油麻地天后廟 | 5 | 2023-10-21T07:19:48Z |
| [way/198547887](https://www.openstreetmap.org/way/198547887) | 油麻地社區中心休憩花園 | 9 | 2026-07-29T06:43:28Z |

### 直接選用嘅地標 nodes

| OSM 物件 | 對應遊戲選點 | 版本 | 原始 timestamp（UTC） |
| --- | --- | ---: | --- |
| [node/5507224221](https://www.openstreetmap.org/node/5507224221) | 天后廟 | 4 | 2020-03-07T07:05:59Z |
| [node/1636768897](https://www.openstreetmap.org/node/1636768897) | 眾坊街 × 上海街 | 6 | 2019-09-29T16:52:14Z |
| [node/1636768900](https://www.openstreetmap.org/node/1636768900) | 眾坊街 × 廟街 | 4 | 2019-09-29T08:56:30Z |
| [node/1625210063](https://www.openstreetmap.org/node/1625210063) | 街市街 × 廟街 | 3 | 2017-08-24T19:27:07Z |
| [node/6550976193](https://www.openstreetmap.org/node/6550976193) | 街市街 × 彌敦道 | 3 | 2023-09-01T02:22:49Z |

其他建築、氣候、太陽位置同原創插畫嘅完整來源見 [SOURCES.md](../SOURCES.md)。
