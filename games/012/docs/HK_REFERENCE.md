# 香港天文台本地參考資料

呢份項目保存咗 **2026 年全年 365 日日出／日中天／日落、月出／月中天／月落時間**，以及 **1991–2020 年 12 個月嘅氣候常態**。所有資料喺 **2026-11-26** 擷取同核對，再嵌入 `js/hk-reference.js`；開遊戲時唔會向天文台、DATA.GOV.HK 或其他網站發請求。

資料來源係香港天文台，知識產權由香港特別行政區政府擁有。日月出沒資料由香港天文台透過 DATA.GOV.HK 提供。氣候表摘錄自香港天文台出版嘅網站。呢個項目同天文台冇合作、聯繫或認可關係；完整官方公告、使用條件同免責聲明保存在 [HKO-NOTICES.txt](../data/hko/HKO-NOTICES.txt)，下文亦列出適用條款。

## 三種資料要分清楚

| 內容 | 代表乜嘢 | 唔代表乜嘢 |
| --- | --- | --- |
| 2026 年官方日月出沒表 | 天文台公布嘅指定日期天文事件時間，精確至分鐘；屬預先計算年曆 | 當日現場觀測紀錄、實際天氣、任意其他年份嘅表 |
| 1991–2020 氣候常態 | 30 年資料嘅各月平均，用嚟了解季節背景 | 今日天氣、指定晚間實況、天氣預報、觀星成功機率 |
| 遊戲星圖、天體高度、模型出沒時間 | 項目現有簡化軌道同觀測模型即時計算嘅結果 | 天文台官方星曆，或者可以靠固定分鐘偏移校準嘅精密星曆 |

`snapshotDate` 係呢份項目擷取／核對資料嘅日期，唔係天文台發布全年表嘅日期。原始 SRS／MRS JSON 冇發布時間欄位，所以下載資料嘅 `sourcePublicationDate` 明確保留 `null`。氣候常態發布公告日期係 **2021-02-04**；統計期間一直係 **1991–2020**。

## 官方來源

| 本地 source ID | 內容及日期 | 官方連結 |
| --- | --- | --- |
| `HKO-SRS-2026` | 2026 年日出、日中天、日落時間；資料集標示每年更新 | [DATA.GOV.HK 日出資料集](https://data.gov.hk/tc-data/dataset/hk-hko-rss-times-of-sunrise-suntransit-sunset)；[實際下載嘅全年 JSON](https://data.weather.gov.hk/weatherAPI/opendata/opendata.php?dataType=SRS&rformat=json&year=2026) |
| `HKO-MRS-2026` | 2026 年月出、月中天、月落時間；資料集標示每年更新 | [DATA.GOV.HK 月出資料集](https://data.gov.hk/tc-data/dataset/hk-hko-rss-times-of-moonrise-moontransit-moonset)；[實際下載嘅全年 JSON](https://data.weather.gov.hk/weatherAPI/opendata/opendata.php?dataType=MRS&rformat=json&year=2026) |
| `HKO-NORMALS-1991-2020` | 1991–2020 月平均；表 2 雨量、表 4 平均氣溫、表 5 平均相對濕度、表 6 平均雲量 | [香港氣象要素之月平均值](https://www.hko.gov.hk/tc/cis/normal/1991_2020/normals.htm)；[2021-02-04 發布公告](https://www.hko.gov.hk/en/Whats-New/105637/1991-2020-Climatological-Normals-for-Hong-Kong) |
| `HKO-ASTRO-PORTAL` | 觀星網頁註解所列嘅參考座標及平均海平面 | [天氣資料及天文觀測](https://www.hko.gov.hk/tc/gts/astronomy/astro_portal.html) |
| `HKO-REFRACTION-2017` | 日出／日落上邊緣定義、平均折射；文章日期 2017 年 8 月，作者唐宇煇 | [大氣折射對日出和日落時間的影響](https://www.hko.gov.hk/tc/education/astronomy-and-time/astronomy/00493-effect-of-atmospheric-refraction-on-the-times-of-sunrise-and-sunset.html) |
| `HKO-TWILIGHT` | 民用、航海、天文曙暮光角度定義 | [甚麼是曙暮光？](https://www.hko.gov.hk/tc/education/astronomy-and-time/astronomy/00408-what-is-twilight.html) |

API 結構可對照 [天文台開放數據 API 說明書](https://data.weather.gov.hk/weatherAPI/doc/HKO_Open_Data_API_Documentation_tc.pdf)，本次閱覽版本係 **1.13／2025 年 9 月**。呢份項目逐筆驗證嘅係實際下載嘅 2026 年 response，唔會用說明書內較舊嘅示例年份當成數據。

額外交叉核對：現有夜更任務用到嘅 1 月 1 日及 1 月 15 日，已對照 [天文台 2026 年 1 月月曆 PDF](https://www.hko.gov.hk/tc/gts/astron2026/files/2026cal01.pdf)；全年表入口係 [2026 年年曆](https://www.hko.gov.hk/tc/gts/astron2026/almanac2026_index.htm)。本項目冇把年曆 PDF 圖像當成遊戲素材，亦冇聲稱遊戲畫面由官方認證。

## 時區、地點及缺值

**所有官方鐘面時間都係香港時間 HKT，即 UTC+08:00。** 每一行講嘅係該個香港曆日內發生嘅事件；`rise → transit → set` 係欄位名稱順序，唔保證係同一日嘅先後順序。例如 2026-01-01 月落係 04:33、月出係 15:28；04:33 唔可以自行改成翌日。

天文台觀星資料嘅參考位置係 **北緯 22°18′7.3″、東經 114°10′27.6″，平均海平面**。模組 `HKO_SITE` 保存嘅十進制座標係 `22 + 18/60 + 7.3/3600` 及 `114 + 10/60 + 27.6/3600`。原有九龍塘觀測站仍然係 22.34°N、114.18°E；兩個位置唔相同。

全年太陽三種事件都有數值。原始月亮 JSON 有 **38 個空字串欄位**：13 次月出、13 次月中天、12 次月落。模組只將呢啲空字串轉成 `null`，意思係**官方表喺嗰個曆日冇列出該事件**。唔會補成 00:00、由相鄰日插值，或者假設係網絡故障。

| 香港日期 | 日出 | 日中天 | 日落 | 月出 | 月中天 | 月落 |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-01-01 | 07:03 | 12:27 | 17:51 | 15:28 | 22:34 | 04:33 |
| 2026-01-15 | 07:05 | 12:33 | 18:00 | 04:06 | 09:28 | 14:49 |
| 2026-12-26 | 07:00 | 12:24 | 17:47 | 20:20 | 02:09 | 09:01 |

## 原始 JSON 同本地 schema

`data/hko/sun-2026-original.json` 同 `moon-2026-original.json` 係直接保存嘅 response bytes，冇重排、格式化或者改值。兩份 response 各有 365 行，結構如下：

```json
{
  "fields": ["YYYY-MM-DD", "RISE", "TRAN.", "SET"],
  "data": [
    ["2026-01-01", "07:03", "12:27", "17:51"]
  ]
}
```

上面只係結構例子；完整 365 行喺原始檔。月亮嘅空欄喺原始檔係 `""`。

`js/hk-reference.js` 以 classic script 嵌入相同資料；CommonJS 亦可直接 `require`。每行正規化為：

```javascript
{
  date: "2026-01-01", // HKT civil date
  sun: { rise: "07:03", transit: "12:27", set: "17:51" },
  moon: { rise: "15:28", transit: "22:34", set: "04:33" }
}
```

時間欄位只接受 00:00 至 23:59 嘅 `HH:mm` 字串；月亮容許 `null`。資料初始化時檢查 365 個連續日期、完整欄位、時間格式及 12 個月份。所有對外資料陣列、每行、嵌套事件、metadata 同座標都深層凍結，UI 唔可以誤改官方值。

| API | 結果 |
| --- | --- |
| `lookupByDate("2026-MM-DD")` | 該日期 immutable row；無效日期或 2026 以外回 `null` |
| `lookupByDay(gameDays)` | 先把遊戲 J2000 days 轉成 HKT 日期，再查表；無資料回 `null` |
| `officialEventDay(date, time)` | 純時間轉換：指定日期嘅 HKT `HH:mm` → 遊戲 days；缺值、無效日期／時間、越出遊戲日期範圍回 `null` |
| `normalForMonth(1..12)` | 指定月份 immutable normal row；唔接受字串、自動取整或超出範圍嘅月份 |
| `validateRows(value)`、`validateNormals(value)` | 檢查本地表嘅完整性同 schema，回 boolean；唔修改輸入 |

`officialEventDay` 可以轉換其他有效年份嘅民用時間，**但唔表示該年有官方表**；UI 應先 `lookupByDay`／`lookupByDate`。日期之外嘅畫面可以照用模型，但官方欄應顯示「無官方表」。

轉換例子：`officialEventDay("2026-01-01", "07:03")` 對應 `2025-12-31T23:03:00Z`。唔依賴電腦所設時區，亦唔會因月落鐘面早過月出而推去翌日。

## 12 個月氣候常態

以下四項都係天文台站嘅資料。表 6 另外有京士柏日照數據，但呢個模組冇混用嗰個站嘅欄位。

| 月 | 平均雲量 % | 平均氣溫 °C | 平均相對濕度 % | 月總雨量平均 mm |
| --- | ---: | ---: | ---: | ---: |
| 1 | 62 | 16.5 | 74 | 33.2 |
| 2 | 72 | 17.1 | 79 | 38.9 |
| 3 | 77 | 19.5 | 82 | 75.3 |
| 4 | 77 | 23.0 | 83 | 153.0 |
| 5 | 76 | 26.3 | 83 | 290.6 |
| 6 | 77 | 28.3 | 82 | 491.5 |
| 7 | 72 | 28.9 | 81 | 385.8 |
| 8 | 70 | 28.7 | 81 | 453.2 |
| 9 | 66 | 27.9 | 78 | 321.4 |
| 10 | 58 | 25.7 | 73 | 120.3 |
| 11 | 58 | 22.2 | 72 | 39.3 |
| 12 | 57 | 18.2 | 70 | 28.8 |

normal row 結構係 `{month, cloudPct, meanTempC, meanRHPct, rainfallMm}`。原表 HTML 以文字備存於 `data/hko/normals-1991-2020-original.html.txt`，正規化嘅 12 行 JSON 喺 `normals-1991-2020.json`。抽取表 2／4／5／6 嘅月行後，測試會逐格比對 runtime 數值。

季節場景可以參考呢個月嘅平均雲量，營造多雲／較少雲嘅示意，但**62% 雲量唔等於 62% 觀測失敗機率，491.5 mm 月雨量亦唔等於某一晚落咁多雨**。溫度／濕度嘅月平均唔可以直接當成指定晚間嘅折射或透明度輸入。介面應保留「1991–2020 月平均／非即時／非預報」字眼，唔據此聲稱某晚能見度。

## 官方表同遊戲模型點比較

天文台解釋，日出／日落係太陽**上邊緣**喺地平線出現／消失。用平均太陽半徑 16 角分同平均大氣折射 34 角分，中心高度約為 **−50 角分，即 −0.8333°**。官方日出日落已計入折射等因素。

現有遊戲 `dayPlan` 以天體**中心穿過幾何水平線（0°）**計算；軌道亦係簡化模型。即使加入 −50 角分門檻，仍然唔會自然變成官方星曆。比較時間差時，要保留「模型減官方」嘅正負號，使用同一個香港曆日，並清楚講明站點及定義。地形、樓宇遮擋、海拔同實際大氣狀況亦會影響現場看到嘅情況。

曙暮光用太陽中心喺水平線下嘅角度區分：**民用 −6°、航海 −12°、天文 −18°**。九龍塘夜更任務採用太陽高度不高於 −6°，係為明亮月亮／行星而設嘅遊戲門檻，唔等於全黑天文夜空。月光、雲同城市照明都會改變實際天空亮度；本地氣候常態唔會補成一份虛構即時天氣報告。

## 來源完整性同測試

| 原始檔 | SHA-256 |
| --- | --- |
| `sun-2026-original.json` | `b42468b51599e8ec5abb0b381a70e245b887f1ebc1924d0284c96bd9c3e5b799` |
| `moon-2026-original.json` | `f6b20a6ec5c51780680b9795592f599ce6c2a35734c488beaad369f2e80545f0` |
| `normals-1991-2020-original.html.txt` | `366da4ccf2705c16bae2bed272da59a10a1e6edf6a56596a78d3f11721f7e3e0` |

[manifest.json](../data/hko/manifest.json) 記錄各個原始 response／來源頁文字、擷取日期、來源 URL、byte 數同雜湊。`*.html.txt` 係唔會執行嘅來源文字，唔係遊戲入口，亦唔會載入入面提及嘅外部 script 或樣式。

只需要現有 Node 測試環境，唔需要新增 package：

```bash
node --test tests/hk-reference.test.js
```

14 個測試涵蓋原始資料逐格一致、全年日期完整、全部 2,152 個有效事件時區 round-trip、缺項／午夜／年界、三個電腦時區、12 個月來源表格核對、畸形資料及深層 immutable，並驗 classic-script 喺冇 loader／網絡時照樣提供資料。佢哋係新加測試，唔取代原有遊戲測試。

更新資料應另行下載、保留新原始檔及來源日期，完整驗證日期／欄位／缺值、重建嵌入表及雜湊，再跑測試。遊戲本身冇隱藏更新機制。

## 授權及署名

日月表列喺 DATA.GOV.HK 開放數據平台。其 [使用條款及條件](https://data.gov.hk/tc/terms-and-conditions)（本次閱覽係第 1.2 版，2025-05-26 更新）容許按條款免費使用、下載同分發，涵蓋商業及非商業用途，並要求清楚註明來源、政府／提供機構知識產權及 DATA.GOV.HK 署名。完整原頁文字保存為 `data-gov-terms-original.html.txt`。

氣候常態摘錄自天文台網站，依照 [香港天文台網站資料的使用條件（非商業用途）](https://www.hko.gov.hk/tc/appweb/applink.htm) 保存。條件要求準確複製、註明政府知識產權及天文台網站來源，轉載知識產權公告／條件，展示指定免責聲明。呢啲資料**唔係 public domain，亦冇被項目改成 MIT／CC0 授權**。網站資料如另作商業用途，要按天文台相應條款處理；呢段唔改動遊戲原創程式碼本身嘅權利。

本資料包已附 [天文台知識產權公告與免責聲明原頁](../data/hko/hko-intellectual-property-original.html.txt)、[非商業使用條件原頁](../data/hko/hko-noncommercial-conditions-original.html.txt)，以及方便離線閱讀嘅 [完整原文 HKO-NOTICES.txt](../data/hko/HKO-NOTICES.txt)。下列係適用於本項目摘錄資料嘅官方指定免責聲明，按其使用條件轉載；法律原文保留原有書面中文：

> **免責聲明**
>
> 本網站／刊物／產品／服務載有一些複製或摘錄自香港天文台(下稱「天文台」)網站的資料，有關網站包括https://www.weather.gov.hk和https://www.hko.gov.hk，以及weather.gov.hk和hko.gov.hk的子域。本網站／刊物／產品／服務所載任何內容提供複製或摘錄自天文台網站所載的資料或連接至天文台網站的連結，並不構成天文台與任何人就本網站／刊物／產品／服務，或所載任何內容有任何形式的合作或聯繫。本網站／刊物／產品／服務並無任何資料構成任何申述、保證或暗示天文台同意、認可、推薦或批准本網站／刊物／產品／服務的任何內容。對於任何因使用、不當使用、依據或不能使用本網站／刊物／產品／服務的任何內容而引致或涉及的任何損失、毀壞或損害(包括但不限於因而造成的損失、毀壞或損害)，天文台概不承擔任何法律責任、義務或責任。
