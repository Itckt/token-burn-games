# 資料來源、精度同使用條款

**核對及封存日期：2026-11-26。**「實景維港」係離線、有日期嘅重建情景：程式播放時間唔等於現實時間，唔會連線讀取即時天氣、潮位或船隻位置。原創夜遊場景同玩法仍然包含虛構元素。

## 地圖：有來源嘅座標，經裁切嘅範圍

採用 WGS84 經緯度，範圍 **114.150–114.180°E、22.278–22.300°N**；原點 **22.289°N、114.1665°E**。局部米制投影以東方為 +x、北方為 -z；**1 場景單位 = 10 米**，有來源嘅高度同比例。

- **道路**：地政總署 [Road Centreline 資料頁](https://portal.csdi.gov.hk/csdi-webpage/metadata/landsd_rcd_1637310758814_80061/html)／[原始 GeoJSON](https://portal.csdi.gov.hk/csdi-webpage/file-api?dataset_id=landsd_rcd_1637310758814_80061&format=geojson&layer_name=RoadCentreLine)。基於 LIS 1:1,000 地形資料，metadata 日期 2026-11-10；本作選取 **14 個街名、184 條線段、1,081 個頂點／裁切交點**。包括干諾道中、民耀街、龍和道、梳士巴利道、廣東道、彌敦道及漆咸道南；唔係完整街道資料庫。
- **海岸**：地政總署 [1:50,000 地形圖資料頁](https://portal.csdi.gov.hk/csdi-webpage/metadata/landsd_rcd_1637221775627_85634/html)／[HYDRLINE 原始 GeoJSON](https://portal.csdi.gov.hk/csdi-webpage/file-api?dataset_id=landsd_rcd_1637221775627_85634&format=geojson&layer_name=HYDRLINE)，metadata 日期 2026-11-18。篩選 `SLN/COA`，沿完全相同端點串接，得到七條岸線。原圖已做 1:50,000 地圖綜合，唔係新測量嘅高精度岸線。

處理只保留選定範圍、插入邊界交點、串接岸線同轉換場景座標；內部原頂點保留。七個地塊沿裁切框閉合，框邊唔當海岸線。`js/real-data.js` 保留來源 ID、經緯度、網址及處理說明；ZIP 只附所需節錄，冇包入全港原始大檔。Metadata 日期唔代表每條記錄同日重新測量。

道路闊度、標線、平地／海堤約 3.5 米高度、碼頭上蓋同普通樓宇係建模估值；冇重建實際地勢、每幢樓嘅足印或每條道路嘅車線。

## 碼頭、航程同動畫

[運輸署公共交通資料](https://data.gov.hk/en-data/dataset/hk-td-tis_23-routes-fares-geojson)嘅[渡輪 GeoJSON](https://static.data.gov.hk/td/routes-fares-geojson/JSON_FERRY.json) route **7030** 提供中環七號碼頭 **114.161145°E、22.286943°N**，以及尖沙咀天星碼頭 **114.168635°E、22.293762°N**；來源記錄日期為 2023-03-31，兩點直線相距約 **1.08 公里**。[官方服務資料](https://www.td.gov.hk/en/transport_in_hong_kong/public_transport/ferries/service_details/index.html)列航程約九分鐘；[天星小輪](https://starferry.com.hk/en/service)提供服務時段參考。

遊戲用九分鐘過海、一分鐘停泊嘅循環模型；班次、附近水面泊位同中間航線係示意，唔係官方時間表、GPS 或 AIS 航跡。兩岸標記用官方碼頭點，動畫泊位同各自標記相距少於 100 米。原創白綠雙頭船嘅 35×8×8 米外形屬估值。

## 六個地標：位置、已核實高度、近似外形

位置取自 **Wikidata P625／CC0**：係公開位置標記，唔係測量建築足印。模型嘅長寬、朝向、窗格、細部同周邊普通樓宇經原創簡化；未有可靠尺寸嘅部分唔標成實測。

| 地標／座標來源 | 尺度依據 |
|---|---|
| [IFC 二期](https://www.wikidata.org/wiki/Q14226100) | [設計建築師](https://pcparch.com/work/ifc-hong-kong)列 420 米；採用呢個口徑，唔同來源嘅測高定義可以唔同。 |
| [中銀大廈](https://www.wikidata.org/wiki/Q214855) | [中銀香港](https://www.bochk.com/en/aboutus/corpprofile/boctower.html)：主體 315 米、連雙桅 367.4 米。 |
| [香港摩天輪](https://www.wikidata.org/wiki/Q18119458) | [民政事務總署](https://www.gohk.gov.hk/en/spots/spot_detail.php?spot=Hong+Kong+Observation+Wheel)：全高 60 米、42 個車廂；輪徑同支架角度屬估值。 |
| [前九廣鐵路鐘樓](https://www.wikidata.org/wiki/Q692288) | [古物古蹟辦事處](https://www.amo.gov.hk/en/historic-buildings/monuments/kowloon/monuments_43/index.html)：44 米塔身，加 7 米避雷針。 |
| [香港文化中心](https://www.wikidata.org/wiki/Q598086) | 外形參考[場館官方資料](https://www.lcsd.gov.hk/en/hkcc/35A/35A_exhibition.html)；約 42 米高、148×104 米外形包圍範圍同屋頂曲線屬模型估值。 |
| [香港太空館](https://www.wikidata.org/wiki/Q1144740) | [場館官方資料](https://hk.space.museum/en/web/spm/about-us.html)確認蛋形穹頂；**23 米係內部投影幕直徑**。模型約 28 米高、43 米外殼直徑屬估值。 |

## 香港時間、日照、潮汐同天氣

`js/real-conditions.js` 封存下列資料，日期固定為 **2026-11-26，HKT／UTC+8**：

- **太陽**：[2026 天文年曆](https://www.hko.gov.hk/en/gts/astron2026/files/HKO_almanac_2026.pdf)嘅日出 **06:43**、中天 **12:10**、日落 **17:38**。[天文資料計算位置](https://www.hko.gov.hk/en/gts/astronomy/astro_portal.html)係平均海平面、22°18′7.3″N／114°10′27.6″E。太陽方向採簡化赤緯／時角模型；−21.1° 赤緯係模型近似值。[曙暮光資料](https://www.hko.gov.hk/en/gts/astron2011/twilight.htm)嘅十一月下旬約 24 分鐘，用嚟推算 06:19／18:02，唔係當日精密星曆。
- **潮汐**：鰂魚涌[每小時預報](https://www.hko.gov.hk/tide/QUBtextPH2026.htm)加[漲退潮表](https://www.hko.gov.hk/tide/eQUBtext2026.html)（2026-02-24 版本）：04:28／0.38 米、11:35／1.67 米、14:48／1.42 米、22:02／2.81 米。00:00 接前一日 24:00 嘅 2.17 米；中間用保形插值。[潮汐註釋](https://www.hko.gov.hk/en/tide/enotes.htm)所列單位係 **m CD／高於海圖基準面**；CD 比香港主水平基準面低 0.146 米。呢啲係天文潮預測，套用到維港作情景參考，唔係中環實測水位，亦冇模擬風暴潮。
- **氣候**：[1991–2020 氣象正常值](https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm)提供十一月月平均 22.2°C、相對濕度 72%、雲量 58%、東風 9.9 km/h，模組亦保留七月對照。月平均唔係指定日期觀測或預報；清朗／微雨選項、能見度、雨強及霧霾屬情景參數。

## 霓虹參考同署名

霓虹招牌嘅直排、懸臂同街面層次參考 M+《[The Architecture of Communication](https://www.neonsigns.hk/neon-in-visual-culture/the-architecture-of-communication/?lang=en)》；招牌同材質由程式原創，冇複製文章圖像。

**地圖資料 © 香港特區政府地政總署、運輸署；CSDI Portal／DATA.GOV.HK。天文、潮汐及氣候資料 © 香港特區政府，由香港天文台網站提供。地標座標：Wikidata 貢獻者（CC0）。**

[CSDI 條款](https://portal.csdi.gov.hk/csdi-webpage/doc/TNC)容許按條款免費作商業及非商業下載、重製與分發，須清楚列出政府及 CSDI 來源，並承認政府／相關機構嘅知識產權；運輸署資料另見 [DATA.GOV.HK 條款](https://data.gov.hk/en/terms-and-conditions)。Wikidata 結構化資料依 [CC0](https://www.wikidata.org/wiki/Wikidata:Licensing)。

**天文台網站有獨立使用條款，唔套用 CSDI 授權。** 非商業使用須保留來源、知識產權告示、使用條件及指定免責聲明；商業使用須另獲事先書面授權。完整適用告示及條件按官方要求重載於 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。各來源嘅條款只涵蓋各自資料，唔代表成個專案所有內容都係公有領域。

## 旺角夜更街區

**(c) OpenStreetMap contributors.** 旺角用隨遊戲提供嘅 `data/osm-mong-kok.js`。呢個 ODbL 節錄有 1,176 條道路／行人路記錄同 1,071 個樓宇位置。原點係 22.318151° N、114.170399° E，檔內已用本地米制座標。724 筆記錄附有樓高。樓宇輪廓全部退化成重複點，所以畫面按最近道路同相鄰樓宇估算外形。同一錨點共用模型，保留較高嘅已知樓高。街闊、小巴站位、車道轉彎同車身係遊戲模型。日照沿用上面列出嘅香港天文台資料。[OpenStreetMap copyright and licence](https://www.openstreetmap.org/copyright)
