# 資料來源、製作範圍同使用條款

呢份紀錄交代「扭扭街」今次實景及環境更新用過嘅資料、實際採用嘅內容，同原創插畫嘅範圍。
資料擷取及核對日期：**2026 年 11 月 26 日**。遊戲已內置所需資料，開局時唔會連線下載地圖、天氣或字型。

## 1. 今次實際重建咗邊度

| 場景 | 具名街道記錄 | 建築輪廓組 | 可選地標 |
| --- | ---: | ---: | --- |
| 尖沙咀海旁 `tst` | 8 | 24 | 鐘樓、天星渡輪碼頭、香港文化中心、香港太空館、香港藝術館 |
| 油麻地戲院街區 `ymt` | 10 | 32 | 油麻地戲院、紅磚屋 |
| 合計 | **18** | **56** | **7** |

18 項係兩個場景嘅街道記錄總數；例如彌敦道跨兩景出現，會分開計。
56 組係政府資料嘅建築組件輪廓，唔代表 56 幢獨立樓宇；同一建築嘅平台、塔樓可以重疊。
完整 feature IDs、查詢 URL、原始名稱同處理紀錄喺 [geography-provenance.json](data/geography-provenance.json)。

街站挑戰嘅油麻地、尖沙咀關卡會連到相應實景。
九龍塘、深水埗、旺角、中環四站保留原創抽象關卡名稱；今次冇為佢哋製作測繪街景或聲稱重建實際街道。

## 2. 地理資料來源同版本

| 資料 | 官方來源 | 今次採用版本 | Metadata 記錄日期 |
| --- | --- | --- | --- |
| 地政總署「道路中線」 | [CSDI metadata](https://portal.csdi.gov.hk/csdi-webpage/metadata/landsd_rcd_1637310758814_80061/html) | Revision：2026-11-10；`Transportation_RoadCentreline_20261110` | 2026-11-10 |
| 地政總署「建築物」 | [CSDI metadata](https://portal.csdi.gov.hk/csdi-webpage/metadata/landsd_rcd_1637211194312_35158/html) | Revision：2026-11-19；`Building_Outline_Public_v20261119` | 2026-11-24 |
| 文化中心場地位置圖 | [康文署 HKCC Site Map，2024 年 6 月](https://www.lcsd.gov.hk/en/hkcc/common/b5/hiring/files/HKCC%20Site%20Map%20%28Jun%202024%29.pdf) | 用作地標位置關係及場地辨認參考 | PDF 版本日期係 2024 年 6 月 |

**資料 revision、metadata 更新日期、今次擷取日期係三回事。** 上述日期亦唔等於每一個建築或路段最後改動嘅日期。
幾何資料直接取自 CSDI ArcGIS FeatureServer 第 0 層；查詢明確指定 `inSR=2326`、`outSR=2326`，唔係靠目測畫點。
道路資料衍生自 1:1000 地形數據；官方用途包括大概位置查詢及地圖註釋，遊戲地圖亦唔作導航或測量用途。

### 地圖點樣處理

- 座標系係 **Hong Kong 1980 Grid／EPSG:2326**，東向、北向座標單位都係米；唔係經緯度。
- 按兩個編輯選定範圍裁切道路，保留中間轉折；只選取足夠辨認街區嘅建築，並非完整地籍圖。
- 道路、輪廓座標四捨五入至 **0.1 米**；呢個係儲存精度，唔代表資料有 0.1 米實測準確度。
- 80 點或以上嘅複雜封閉輪廓使用 **0.25 米** Douglas–Peucker 容差簡化，保留方向，面積改變不超過 1%。
- 地標 pin 由原始輪廓嘅面積重心計出，再保留一位小數；**重心唔係入口、出入路線或現場測量點**。
- 道路標籤沿真實中線選位；梳士巴利道同上海街特別揀較空嘅路段，減少同地標標記重疊。
- 地圖北向上，東西及南北用同一縮放比例；**100 m 比例尺**亦用同一投影計算。
- 距離係 HK1980 平面座標上兩個輪廓重心嘅直線距離；例如戲院至紅磚屋約 **47.6 米**，唔係步行路程。
- 顯示線寬、標記大小、配色同文字位置經設計調整；冇從中線推算車道闊度，亦冇加入猜測嘅海岸線。

藝術館有一個來源名稱空白嘅平台組件，按同具名組件嘅重疊關係及官方場地圖歸入藝術館；原始空白名稱保留喺 provenance，冇扮成官方已命名資料。

## 3. 地標歷史、材料同形態參考

下表列出實際用喺地標卡、尋寶線索或原創插畫嘅事實。文字用廣東話重新整理，冇搬用來源照片。

| 地標／項目 | 官方或第一手來源 | 今次採用嘅內容 |
| --- | --- | --- |
| 前九廣鐵路鐘樓 | [古物古蹟辦事處](https://www.amo.gov.hk/en/historic-buildings/monuments/kowloon/monuments_43/index.html) | 1915 年建成、1990 年列為古蹟；44 米塔身、另有 7 米避雷針；紅磚、花崗石、八角形鐘室、白色柱及簷口。 |
| 天星小輪 | [天星小輪公司資料](https://www.starferry.com.hk/en/theCompany) | 渡輪服務前身始於 1880 年；天星小輪公司於 1898 年成立。碼頭位置及輪廓由 CSDI 提供。 |
| 香港文化中心 | [康文署 35 周年介紹](https://www.lcsd.gov.hk/en/hkcc/35A/35A_exhibition.html) | 1989 年 11 月 8 日開幕；陡斜、彎曲外形，鳥瞰似展開雙翼。 |
| 香港太空館 | [太空館「關於我們」](https://hk.space.museum/en/web/spm/about-us.html) | 1980 年 10 月開放；蛋形穹頂；本港首個普及天文及太空科學嘅天文館；天象廳內部半球形放映幕直徑 23 米。 |
| 香港藝術館 | [藝術館「Eye on the Museum (1)」](https://hk.art.museum/en/web/ma/resources/archive/education-resources/resources/eye-on-the-museum-1.html) | 前身於 1962 年設於中環大會堂高座；尖沙咀館址於 1991 年 11 月 15 日開幕。 |
| 油麻地戲院 | [康文署戲院及紅磚屋歷史](https://www.lcsd.gov.hk/en/ymtt/aboutus/introduction/history.html) | 1930 年落成、九龍現存唯一戰前戲院；2012 年重新開放；哭笑面具入口柱、中式斜屋頂、Art Deco 立面、荷蘭式山牆。 |
| 紅磚屋 | [康文署歷史](https://www.lcsd.gov.hk/en/ymtt/aboutus/introduction/history.html)、[古諮會歷史評估](https://www.aab.gov.hk/filemanager/aab/common/historicbuilding/en/185_Appraisal_En.pdf) | 1895 年落成、前抽水站工程師辦公室、2000 年評為一級歷史建築；紅磚、拱廊、鑄鐵雨水管、花崗石細節；兩層、瓦面斜屋頂及屋脊煙囪。 |
| 油麻地現行場地地址 | [康文署位置及交通](https://www.lcsd.gov.hk/en/ymtt/aboutus/locationmap.html) | 戲院係窩打老道 6 號；行政辦公室設於窩打老道 8 號紅磚屋一樓。 |
| 雙語街名牌 | [路政署標準圖 H2206D](https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2206d.pdf) | D 版，2022 年 11 月；白底、黑字黑框、中英街名置中。標準板高 324 mm；遊戲只取視覺及排版參考。 |

紅磚屋古諮會文件亦使用上海街 344 號呢個地址；地標卡採用康文署現行場地指引嘅窩打老道 8 號，兩個來源分別保留。
插畫入面嘅屋脊煙囪，參考現存紅磚屋建築；唔係將已拆除嘅抽水站大煙囪畫返出嚟。

## 4. 香港時間、氣候平均值同太陽表

全部環境資料來源、原始數值、欄位、時間範圍同 CSV SHA-256 喺 [environment-provenance.json](data/environment-provenance.json)。

| 資料 | 第一手來源 | 遊戲實際使用方式 |
| --- | --- | --- |
| 12 個月氣候平均值 | [香港天文台 1991–2020 normals](https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm) | 天文台站嘅月平均氣溫、相對濕度、月總雨量平均值、平均雲量；保留原表精度。 |
| 2026 年太陽表 | [HKO CSV](https://data.weather.gov.hk/weatherAPI/opendata/opendata.php?dataType=SRS&year=2026&rformat=csv)、[DATA.GOV.HK 資源頁](https://data.gov.hk/en-data/dataset/hk-hko-rss-times-of-sunrise-suntransit-sunset/resource/65e96ebd-956c-492e-9152-080422764487) | 2026 年 1 月 1 日至 12 月 31 日，共 **365 日**日出、日中天、日落；供應者係香港天文台。 |
| 太陽表適用範圍 | [2026 香港天文台年曆 Introduction](https://www.hko.gov.hk/en/gts/astron2026/files/HKO_almanac_2026.pdf) | 天文台參考位置、平均海平面同標準觀測條件；唔係每條街嘅遮擋或現場日照模型。 |
| 香港時間 | [天文台：協調世界時與香港時間](https://www.hko.gov.hk/en/gts/time/DetermineUTC.htm) | 裝置時鐘換算 **UTC+8**；冇連線向天文台或 NTP 校時。 |

月平均值係 1991–2020 嘅歷史氣候資料，唔係即時天氣、預報，亦唔係尖沙咀或油麻地獨立觀測。
雨量欄係一個月嘅平均總量，單位 mm；冇轉成落雨機率、當日雨量或雨勢強弱。
官方年總雨量平均值係 2431.2 mm，而已四捨五入嘅 12 個月數值相加係 2431.3 mm；本作保留月值，冇為夾總數而改資料。

2026 年日期使用內置太陽表；其他有效年份會明示未附太陽資料，改用固定時段示意，唔會套用錯年數據。
日出日落前後各 30 分鐘嘅顏色漸變、燈光、雨絲、薄霧同濕地反光都係視覺效果，唔係天文台定義嘅曙暮光或光照量度。
太陽、月亮圖案嘅畫面位置唔表示實際方位角、高度角或月相；使用者揀嘅晴／陰／雨亦只係場景設定。

## 5. 原創 SVG 同量度界線

`js/scenery.js` 嘅兩幅場景、材質 pattern、路牌同鐘針都由程式原創繪畫。
建築插畫參考上述可核對嘅材料及形態；**唔係實測立面、攝影重建或按統一距離觀看嘅透視圖**。
鐘樓保留 **44 米塔身對 7 米避雷針**嘅比例；約 **7 米**嘅平面邊長來自 CSDI `OBJECTID 250731` 四邊長推算。
鐘樓旋轉後嘅東西／南北包圍盒接近 10 米，唔可以當成正面闊度；插畫亦唔將呢個包圍盒套成立面尺寸。
太空館嘅 **23 米**係內部放映幕直徑，冇當成外殼直徑。其餘建築高度、開窗尺寸、前後距離同構圖都係示意。
紅磚、花崗石、瓦頂、鑄鐵等材料有來源支持；畫面色值、光暗、風化、接縫密度同反光效果屬原創設計，冇聲稱做過現場量色或材料測量。
街牌使用可用系統字型，冇附帶或下載 H2206D 提到嘅專有字型，亦冇虛構真實街道嘅門牌範圍。

本作冇使用 **OpenStreetMap 資料、Google Maps 圖片、Street View 圖片、地圖截圖或外部地圖瓦片**。
來源連結供查核；遊戲地圖用本地向量資料繪製，插畫用本地 SVG 程式產生。

## 6. 資料權利及隨附聲明

**地圖資料來源：香港特別行政區政府地政總署／空間數據共享平台（CSDI）。資料嘅知識產權屬政府及相關機構。**
CSDI 資料按 [CSDI 使用條款](https://portal.csdi.gov.hk/csdi-webpage/doc/TNC) 提供；重製及分發時須清楚識別政府、CSDI 來源，並保留相關知識產權確認。
本作保留來源、feature IDs 同加工紀錄；資料嘅原有權利及條款唔會因為放入遊戲而改變。

**氣候及天文資料來源：香港天文台、香港特別行政區政府。2026 太陽表經 DATA.GOV.HK 提供。**
氣候平均值摘自天文台網站，今次按網站 [非商業使用條件](https://www.hko.gov.hk/en/appweb/applink.htm) 整理，保留政府權利、天文台來源及指定聲明。
相關權利以 [天文台知識產權通知及使用條件](https://www.hko.gov.hk/en/readme/readme.htm) 為準；商業用途另有該來源列明嘅條件，本文件唔授予額外權利。
太陽 CSV 係 DATA.GOV.HK 列出、由天文台提供嘅資料；保留供應者及政府確認，並連同 [DATA.GOV.HK 使用條款](https://data.gov.hk/en/terms-and-conditions) 查閱。
外部資料唔會重新授權成原創遊戲程式或插畫；遊戲亦唔代表政府、天文台或任何資料提供者認可、合作或背書。

本地完整通知可直接開 [hko-notice.html](data/hko-notice.html)。隨附文件包括：

- [HKO-TERMS.txt](data/HKO-TERMS.txt)：來源確認、知識產權通知及非商業使用條件。
- [HKO-DISCLAIMER.txt](data/HKO-DISCLAIMER.txt)：英文指定免責聲明。
- [HKO-DISCLAIMER-ZH.txt](data/HKO-DISCLAIMER-ZH.txt)：中文指定免責聲明。
- [hko-solar-2026.csv](data/hko-solar-2026.csv)：下載保存嘅 2026 年原始太陽表。

## 7. 維護同查核

幾何及數值以本地 provenance 同原始 CSV 為依據；更新來源時，要同時更新資料版本、擷取日期、引用及相關測試。
`tests/geography.test.js` 檢查實際地標及路口座標、輪廓完整性、北向及比例、距離同來源鏈；環境測試另檢查月值、逐日太陽表及時區行為。
對外分享時，請連同 `data/`、呢份來源說明及完整 project 保留，令下一位讀者可以分辨官方資料、處理結果同原創內容。
