# 真實香港資料來源與處理方法

核對及擷取日期：**2026-11-26（香港日期）**。呢份文件說明資料究竟用喺邊、點樣處理，以及邊啲係原創視覺表達。數據已內置專案，正常遊玩唔會呼叫任何外部 API。

## 1. 先分清四種資料

| 類型 | 喺遊戲入面點用 | 唔代表乜 |
| --- | --- | --- |
| 官方地理資料 | 道路中線、建築佔地、概化海岸、參考站位，投影成以公里計嘅地圖。 | 唔係 2018 年逐幢街景復原、導航圖或測量成果。 |
| 官方歷史紀錄 | 2018 年山竹警告時間、六小時最佳路徑估算、指定測站極值。 | 唔係即時天氣，亦唔會替冇資料嘅地點填入假讀數。 |
| 資料點之間嘅插值 | 每分鐘滑桿顯示相鄰路徑點之間嘅線性位置／氣壓／風速。 | 唔係天文台逐分鐘觀測，亦唔係重新分析嘅風暴模型。 |
| 本專案原創繪圖／舊 3D 模型 | 地標圖示、街名牌、日夜配色、雨線、原有風場與遊戲。 | 唔係來源機構嘅照片、雷達影像或實測風雨網格。 |

## 2. 香港地理資料

地圖線面來源：**香港特別行政區政府地政總署**；設施／古蹟位置另由**康樂及文化事務署、發展局古物古蹟辦事處**提供，經空間數據共享平台 CSDI 下載。

| 資料集 | 官方網址 | 實際用途 |
| --- | --- | --- |
| Road Centreline／道路中線 | [DATA.GOV.HK](https://data.gov.hk/en-data/dataset/hk-landsd-openmap-road-centreline)；[CSDI metadata](https://portal.csdi.gov.hk/csdi-webpage/metadata/landsd_rcd_1637310758814_80061/html) | 尖沙咀一帶實際道路线段、轉彎及雙語街名。原資料由 1:1000 地形資料衍生，主要供概略位置查詢及註記。 |
| Building／建築物 | [CSDI metadata](https://portal.csdi.gov.hk/csdi-webpage/metadata/landsd_rcd_1637211194312_35158/html) | 檔案地圖畫平面輪廓。維港測候艇使用相同輪廓、BaseHeight 同 TopHeight 重建各個結構嘅垂直範圍，欠高度嘅結構保留平面輪廓。 |
| 1:50 000 Topographic Map of Hong Kong | [CSDI metadata](https://portal.csdi.gov.hk/csdi-webpage/metadata/landsd_rcd_1637221775627_85634/html) | 香港本地海岸／岸線；按來源圖層類別挑選及拼接，唔將林地分類當陸地外輪廓。 |
| 康文署設施點 | [博物館](https://portal.csdi.gov.hk/csdi-webpage/metadata/lcsd_rcd_1629267205214_78787/html)；[表演場地](https://portal.csdi.gov.hk/csdi-webpage/metadata/lcsd_rcd_1629267205214_55423/html)；[公園](https://portal.csdi.gov.hk/csdi-webpage/metadata/lcsd_rcd_1629267205215_19292/html) | 太空館、藝術館、文化中心、九龍公園使用官方點位；公園只畫位置圖示，冇假造公園邊界。 |
| 法定古蹟範圍 | [古蹟辦 CSDI metadata](https://portal.csdi.gov.hk/csdi-webpage/metadata/devb_wb_rcd_1639040299687_46105/html) | 鐘樓標記用法定古蹟多邊形嘅面積重心；天星碼頭標記則用地政總署碼頭建築多邊形內部代表點，避免 U 形輪廓嘅重心落喺水上。 |
| 使用條款 | [CSDI Terms and Conditions](https://static.csdi.gov.hk/csdi-webpage/doc/TNC) | 本專案及畫面清楚鳴謝政府、地政總署、CSDI 及資料權利；完整條款以來源頁為準。 |

官方服務輸出經緯度後，內置為本地座標陣列；原始查詢、資料版本、數量、座標精度及拼接處理詳列於 `data/geography-sources.json`。資料集屬現行快照，**唔因為旁邊顯示 2018 天氣而變成 2018 街道／填海歷史圖**。

地圖用以天文台站位為中心嘅球面方位等距投影，平均地球半徑 6371.0088 km；中心到各點嘅球面距離保持一致，其他兩點距離用大圓公式計算。原始座標係來源提供嘅地理參考；畫面小數位係儲存及換算格式，唔表示有同等測量精度。

顯示會裁切範圍、概化資料或量化小數。道路線寬、路牌同地標圖示會為閱讀而放大，**佔地輪廓位置同街道連接先係按地理比例**。小比例尺海岸資料唔適合用嚟量碼頭邊緣幾米差距。

本次內置 1,319 個道路線段、1,894 個建築／結構多邊形、299 個本地陸地多邊形、80 個區域陸地多邊形，以及 10 個地標／測站點。道路同建築資料保留來源 feature ID；多個結構多邊形可能屬同一幢大廈，唔代表有 1,894 幢獨立大廈。

鳴謝文字：**© 香港特別行政區政府（地政總署、康樂及文化事務署、發展局古物古蹟辦事處、香港天文台）／CSDI Portal。**

## 3. 華南陸地背景

- [Natural Earth — Land, 1:10m](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-land/)。實際數字向量取自維護者公開 repository 嘅 `ne_10m_land.geojson` 快照，下載 SHA-256 詳列於來源 JSON；唔把 master 分支快照冒稱為網站 ZIP 版本。
- [Natural Earth Terms of Use](https://www.naturalearthdata.com/about/terms-of-use/)：地圖資料屬 public domain。

呢度嘅 **1:10m 係 1:10,000,000 比例尺，唔係 10 米精度**。只用喺華南廣域路徑背景；近距離香港地圖用地政總署資料。原始矢量經區域裁切，圖形由本專案自行繪製。

鳴謝：**Made with Natural Earth.**

## 4. 山竹歷史氣象與站位

| 官方資料 | 網址 | 程式用途 |
| --- | --- | --- |
| 山竹報告 | [HKO 報告](https://www.hko.gov.hk/en/publica/tc/tc2018/section3_5rpt.html) | 天文台 977.0 hPa 最低瞬時海平面氣壓；約 13:00／約 100 km 最接近香港嘅敘述及天氣背景。 |
| 六小時位置及強度 | [Best track table](https://www.hko.gov.hk/en/publica/tc/tc2018/six_hrly_data_mangkhut.html) | 保存原始 UTC、0.1 度座標、中心氣壓、m/s 及 km/h 換算；選取九筆包住回放日嘅資料。 |
| 警告信號時間 | [表 4.3](https://www.hko.gov.hk/en/publica/tc/tc2018/table43.html) | 01:10 八號東北、07:40 九號、09:40 十號、19:40 八號東南等精確切換邊界。 |
| 最大陣風／小時平均風速 | [表 3.5.1](https://www.hko.gov.hk/en/publica/tc/tc2018/table351.html) | 橫瀾島最大陣風 220 km/h（10:14）、最高小時平均 158 km/h（11:00）。 |
| 總水位／風暴潮 | [表 3.5.5](https://www.hko.gov.hk/en/publica/tc/tc2018/table355.html) | 鰂魚涌 3.88 m CD／2.35 m（14:42）；大埔滘 4.71 m CD／3.40 m（12:34）。 |
| 量度定義 | [年報第一節](https://www.hko.gov.hk/en/publica/tc/tc2018/section1.html)；[第五節](https://www.hko.gov.hk/en/publica/tc/tc2018/section5.html) | 區分陣風、整點小時平均及最佳路徑嘅 10 分鐘持續風速。 |
| 2018 氣象／風速儀站位置 | [表 1.2](https://www.hko.gov.hk/en/publica/tc/tc2018/table12.html)；[表 1.3](https://www.hko.gov.hk/en/publica/tc/tc2018/table13.html) | 香港天文台總部按表 1.2；橫瀾島風速儀按表 1.3。 |
| 現行參考站位 | [Climatological stations](https://www.hko.gov.hk/en/cis/stn.htm) | 鰂魚涌及大埔滘潮汐站參考位置。唔據此聲稱 2018 年站位同現行位置完全冇變。 |
| 當日日出日落 | [2018-09-15 天文台政府公報](https://www.info.gov.hk/gia/wr/201809/15/P2018091501091p.htm) | 16/9 日出 06:10、日落 18:26 HKT，控制地圖日夜配色；係天文預算，唔係日照觀測。 |

### 數值使用規則

- 所有畫面時間用 HKT，來源 UTC 先加八小時。滑桿 0 代表 2018-09-16 00:00 HKT，1440 代表翌日 00:00。
- 官方六小時最佳路徑本身係事後估算；中間分鐘嘅線性插值再額外標明，唔會添加假「官方」資料點。
- 13:00 嘅官方敘述保留「約」字。由稀疏路徑插值得出嘅距離，可能同報告約數有差異。
- 測站卡保留發生時間、統計窗口及水位基準。未收錄嘅測項唔填 0；亦唔用舊 3D 風場生成「歷史實測」。
- 橫瀾島 220 km/h 係陣風，256 km/h 屬大老山。表格最高整點小時平均 158 km/h，同正文最大 60 分鐘平均 161 km/h 有唔同平均窗口。
- 3.88／4.71 m CD 係由海圖基準面量起嘅總水位；2.35／3.40 m 係高過天文潮嘅增水。佢哋唔係岸上水浸深度。
- 輔助 100 km 圈只表達距離，唔係眼壁、烈風半徑或某個實測風速邊界。

完整可機讀來源及數值核對見 `data/history-sources.json`。資料來源：**香港天文台**；本遊戲與來源機構冇合作、背書或官方預報關係。

## 5. 原創畫面參考

只讀取建築及樣式資料作原創圖形參考，冇將來源照片剪貼入遊戲。

| 參考 | 官方／機構網址 | 轉化成嘅本專案圖形 |
| --- | --- | --- |
| 香港街名牌 | [路政署標準圖 H2206D](https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2206d.pdf) | 白底、黑字、黑邊、中英置中嘅原創街名標籤；使用系統字體，冇打包規格指定商業字體。 |
| 尖沙咀鐘樓 | [古物古蹟辦事處](https://www.amo.gov.hk/en/historic-buildings/monuments/kowloon/monuments_43/index.html) | 紅磚色塔身、淺色古典裝飾及頂部圓頂嘅簡化符號；圖示高度唔按建築實際高度呈現。 |
| 香港太空館 | [太空館官方簡介](https://hk.space.museum/en/web/spm/about-us.html) | 蛋形淺色圓頂符號。 |
| 香港文化中心 | [政府電影拍攝場地資料](https://fpf.ccidahk.gov.hk/en/location/detail.php?id=27) | 翼形屋頂嘅簡化輪廓；只參考建築形態。 |
| 天星碼頭／渡輪 | [天星小輪官方碼頭資料](https://www.starferry.com.hk/pier) | 綠白配色碼頭／船形符號；唔描繪山竹當日實際開航情況。 |

海面、雨線、地圖陰影、夜間點燈同色調係視覺表達，唔係從照片抽樣嘅色彩量度，亦唔係歷史天氣光照復原。

## 6. 無使用嘅外部內容

本版本**冇使用 OpenStreetMap 資料**，所以資料鳴謝採用實際使用嘅地政總署／CSDI、天文台同 Natural Earth。冇下載 Google Maps 或 Street View 圖片，冇第三方地圖瓦片，冇 CDN、外部字體服務或執行期網絡依賴。

原有 3D 風場內嘅「九龍塘見習觀測員」、「維港追雨」同模擬測站仍係遊戲故事。第一輪維港測候艇使用上述地理底圖。三個練習浮標分別設喺天星碼頭參考點以西 45 m、以南 122 m，鐘樓以東 72 m、以南 182 m，以及藝術館以東 34 m、以南 98 m。漂流、船速及取樣分數屬模擬，收集到嘅歷史電文標有原觀測站及 HKT 時間。
