# 西環離線地理資料

**© OpenStreetMap contributors**。原始資料抽取及衍生地理資料同樣以 [Open Database License（ODbL）1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供；參見 [OSM 版權說明](https://www.openstreetmap.org/copyright) 同 [本機授權聲明](LICENSE-OSM.txt)。資料係完整 project 一部分，毋須額外下載。

## 檔案與日期

- `osm-western-source.json`：724 個選取嘅 OSM nodes／ways／relations。保留被使用物件同所有所需節點、ID、version、timestamp、tags；移除無關物件同 contributor account 欄位。
- `../src/site-data.js`：可直接以普通本機 `<script>` 載入嘅衍生資料、座標轉換函數同來源 metadata。內含 64 段道路、7 個路名、9 個地標、碼頭邊界／水域／陸地輪廓。
- 取得日期：**2026-11-26**。物件本身可能喺更早日期更新；版本日期以各 object 為準，唔當成 2026-11-26 即時測量。

## 官方 API 抽取範圍

原下載網址、byte size 同 SHA-256 保存喺 JSON 嘅 `provenance.sources`：

1. 西區碼頭／街道：`https://api.openstreetmap.org/api/0.6/map.json?bbox=114.130,22.2865,114.1370,22.2900`
2. 西南接路：`https://api.openstreetmap.org/api/0.6/map.json?bbox=114.1282,22.2850,114.1310,22.2874`
3. 青洲：`https://api.openstreetmap.org/api/0.6/map.json?bbox=114.109,22.282,114.115,22.286`
4. 燈塔節點：`https://api.openstreetmap.org/api/0.6/node/5701459927.json`

以上網址只記錄製作時嘅資料來源；**遊戲沒有任何執行期網絡請求**。JSON 中原下載 SHA-256 對應製作時未刪選嘅 API 回應，唔係目前精簡 JSON 嘅檔案 hash。

## 幾何處理

所有經緯度來自官方 OSM API 節點，冇描摹 Google Maps、Street View 或政府地圖圖片。

- 西區公眾貨物裝卸區：way `343471180`。呢個 landuse 外框包含港池，唔會整塊填做陸地。
- 水域：way `912162259`；港池：way `912162257`。
- `landRings[0]`：用場地邊界與水域共享邊作差集，消除完全相同嘅海上邊，接回原有節點，得到 62 點陸地輪廓。未添加手畫填海線。
- 青洲：relation `16171714`；將兩個 outer member ways `9559553` 同 `1195595963` 喺共同端點拼合，得到 148 點閉合島形，全部原節點保留。
- 東北延伸岸線只保留需要範圍內嘅連續原節點；`geometryNote` 記錄裁段方式。
- 3D 背景將實際輪廓裁到可見範圍後三角化。路線位置取原座標；車道寬度、支柱間距、未有標註嘅建築高度同物料屬示意。

## 座標、比例同真北

WGS84 座標順序係 `[longitude, latitude]`，唔係倒轉。

| 參數 | 值 |
|---|---|
| 場景中心 | `[114.13143381986896, 22.28723136869954]` |
| 中心由來 | 從來源岸線 node `8473527456` 向內陸移 18 m，屬設計定位 |
| 沿岸 +X 方位 | `226.09498184526342°`，真北起順時針，朝西南 |
| 向海 +Z 方位 | `316.0949818452634°`，朝西北 |
| 地理背景比例 | `2 metres / game unit` |
| 原創對戰切片 | `54.8 × 32.6 m`，即原來 `27.4 × 16.3` 遊戲單位 |
| 地圖投影 | 以場景緯度修正經度距離嘅本地等距近似；地圖東西／南北共用米制比例 |

經緯度轉本地米制使用平均地球半徑 `6371008.8 m`；`localMetres`／`geographic` 可互相轉換。測試另外以 haversine 距離交叉核對，而唔係只用同一公式自我驗證。呢個係小範圍場景投影，唔係測量級地圖或航海圖。

## 數據與美術分開

青洲頂 `ele=89` 係 OSM 山頂海拔標記；青洲燈塔 `height=17.5` 係 OSM 塔高標記。唔可以將兩個值當成同一基準嘅高度。實景圖顯示呢啲原標記，遠處地標冇被搬近以填滿背景。

機械、篷貨、貨櫃、渡輪、角色同競技場由程式原創建模。設備類型同色彩參考政府場地照片，但擺位、車船尺寸、屋頂高度、比賽牌名等並非實測。

完整政府／天文台／USNO／NOAA／路政署資料及用途見 [SOURCES.html](../SOURCES.html)。
