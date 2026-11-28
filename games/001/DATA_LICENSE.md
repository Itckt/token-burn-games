# 資料來源與授權

## OpenStreetMap

**© OpenStreetMap contributors**

本 project 使用 OpenStreetMap 衍生嘅地標座標。原始資料由 OpenStreetMap contributors 提供，按照 **Open Data Commons Open Database License 1.0（ODbL 1.0）** 使用。

- 著作權及歸屬說明：https://www.openstreetmap.org/copyright
- ODbL 1.0：https://opendatacommons.org/licenses/odbl/1-0/
- 可編輯數值資料：`data/harbour-anchors.json`
- 遊戲內嵌資料及轉換函數：`src/harbour-data.js`

上述新增海濱地理資料集，包括本作加入嘅估算佈局欄位，以 ODbL 1.0 提供。你可以從 JSON 取得本作實際使用嘅地標座標、來源物件 ID、局部米制座標、海岸頂點、道路同估算外框，再按 ODbL 條款使用、修改同分享。呢個資料授權唔會將原 project 嘅其他程式碼、原創校園或第三方網站內容重新授權。

本次未取得 OSM 原始 XML 地圖匯出；數字係從明示 OSM 物件 ID 嘅 Mapcarta／GeoView 公開索引讀取。索引更新日期未必等於本次查閱日期。`SOURCES.md` 逐項列出實際使用嘅頁面及 OSM 物件。星光大道西段參考點來自 GeoNames 6951519，唔冒稱 OSM 座標。

「© OpenStreetMap contributors」會喺實景遊戲畫面底部、實景資料視窗、匯出嘅實景明信片同 README 顯示。實景資料視窗亦連到 OSM 著作權頁。

### 九龍塘小巴街圖

**(c) OpenStreetMap contributors** · ODbL 1.0。九龍塘場景使用一同分發嘅 [OSM 米制快照](data/osm-kowloon-tong.js)，當中包括道路、鐵路、站點、建築、已提供嘅樓高同休憩用地。遊戲從當中嘅相連街線編排行車路徑。快照嘅建築同用地閉合線各自只剩一個相異頂點，外形、缺少嘅高度、遊戲站位及車道闊度由遊戲估算。[地圖換算及車線](minibus/district.js) 同[模型重建](minibus/world.js) 提供製作方式。小巴畫面底部長期顯示資料歸屬。

## 其他資料

- **香港天文台**：1991–2020 氣候平均值、香港標準時間、氣象站座標及年曆校準資料。只摘錄相關數值及自行撰寫解說，資料出處保留喺 `data/hk-climate-normals-1991-2020.json`、`src/hk-environment.js` 同 `SOURCES.md`。唔將資料聲稱為即時天氣或當日預報。
- **NOAA Global Monitoring Laboratory**：太陽位置及日出日落計算公式；公式用本作 JavaScript 自行實作，冇引入外部程式庫。
- **康文署、古物古蹟辦事處、路政署、發展局、政府新聞公報、星光大道營運者**：只參考已公開嘅事實、尺寸、材料、外形特徵同位置關係，再自行重建模型、路牌、圖案及文案。
- **GeoNames**：星光大道西段參考點，經公開索引取得；資料源 https://www.geonames.org/6951519/ ，GeoNames 資料使用 Creative Commons Attribution 4.0（CC BY 4.0），授權說明 https://www.geonames.org/about.html 及 https://creativecommons.org/licenses/by/4.0/ 。本作嘅 OSM 歸屬唔會取代 GeoNames 歸屬。

本 project 冇包含第三方場景相片、地圖圖磚、Google Maps／Street View 圖片、商標圖檔、名人手印掃描，或者專有交通字型。全部場景幾何、印章、招牌同音效由本地程式產生；中文字體使用裝置本身可用嘅字型。官方 PDF 只作研究參考，冇將佢哋打包成遊戲資產。
