# 香港場景：氣候、陽光同街牌資料來源

本頁分開記錄官方數據、由公式計算嘅數值，同遊戲美術設定。場景係離線預設，**唔係即時天氣、天氣預報，亦唔聲稱重現指定日子實際落雨情況**。

## 氣候參考

資料來源：[香港天文台 1991–2020 月份氣候平均值](https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm)，表 2、4、5、6。

| 月份 | 平均溫度 °C | 平均每日最高／最低 °C | 平均相對濕度 | 14:00 平均濕度 | 平均雲量 | 平均每月雨量 mm | 平均每月日照時數 |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 五月 | 26.3 | 28.8／24.5 | 83% | 76% | 76% | 290.6 | 138.8 |
| 七月 | 28.9 | 31.6／26.9 | 81% | 74% | 72% | 385.8 | 197.3 |
| 十一月 | 22.2 | 24.5／20.3 | 72% | 65% | 58% | 39.3 | 172.3 |

溫度、濕度及雲量資料來自天文台；日照時數來自京士柏。每月雨量唔可以直接當作某一小時嘅雨勢，平均濕度亦唔能夠單獨決定有冇霧。因此模組內雨粒數量、濕地反光、霧密度、色調同環境光都係**明確標示嘅美術設定**，唔係從以上數字推算出嚟嘅氣象觀測。

## 太陽方向及時間

- 位置參考：[天文台互動太陽路徑圖](https://www.hko.gov.hk/en/gts/astronomy/SunPathDay3_ue.htm) 預設使用海平面、北緯 **22.3020°**、東經 **114.1743°**。遊戲亦接受場景本身嘅緯度、經度。
- 時間採用香港時間 **UTC+8**：[天文台太陽中天時間說明](https://www.weather.gov.hk/en/gts/astronomy/Sun_Transit.htm)。唔依賴玩家電腦所在時區。
- 方向計算用 [NOAA General Solar Position Calculations](https://www.gml.noaa.gov/grad/solcalc/solareqns.PDF) 嘅 fractional-year 近似公式：先算均時差同赤緯，再算真太陽時、時角、高度角同方位角。閏年分母使用 366。
- 方位角由正北順時針量度；世界座標係 **X 向東、Y 向上、Z 向南**。`sun.light` 係由場景指向太陽嘅單位向量，會保留太陽落到地平線以下嘅實際計算結果。

校驗基準：[天文台 2026 年十一月曆](https://www.weather.gov.hk/en/gts/astron2026/files/2026cal11.pdf) 所列 **2026-11-26：日出 06:43、中天 12:10、日落 17:38**，全部係香港時間。測試容許本模組季節近似同官方表相差四分鐘；日出／日落校驗以太陽中心高度 −0.833°，近似處理太陽半徑同大氣折射。樓宇、山體或高架位置遮住太陽，唔代表天文日落時間改變。

呢個輕量公式適合當代遊戲場景，唔係天文測量工具。唔應將 NOAA 較完整 Meeus 計算器嘅精度聲明套用到呢個簡化公式。參考：[NOAA 計算說明](https://gml.noaa.gov/grad/solcalc/calcdetails.html)。

## 離線場景預設

| ID | 固定日期／香港時間 | 場景設定 |
| --- | --- | --- |
| `nov-afternoon` | 2026-11-26 14:00 | 秋日下午，乾地、較清晰嘅斜射光 |
| `nov-dusk` | 2026-11-26 17:06 | 日落前低角度陽光；方向同長影由太陽位置決定 |
| `july-rain` | 2026-07-15 14:00 | 人手設計嘅陰雨濕地效果，參考七月氣候背景 |
| `night` | 2026-11-26 20:00 | 夜色及街燈氣氛；保留足夠環境光方便遊玩 |

夜間 `environment.light` 使用月色感嘅人造補光，**唔係計算出嚟嘅月球位置**；`lightSource` 會標為 `night-fill`。`environment.sun` 仍然提供真正嘅太陽計算結果。改動時鐘會重新計算照明，即使選咗夜景後調到下午，太陽都會返回日間位置。

### Renderer 使用資料

`environment(presetId, hour?, {latitude, longitude, timezone}?)` 回傳：

- `sun`：高度角、方位角、真太陽方向，以及均時差等原始計算值。
- `light`：實際渲染方向；日間等於 `sun.light`，夜間係補光。
- `ambient`、`direct`、`shadow`：環境光、直射光及陰影強度比例。
- `sky`、`sunColor`、`fog.color`：0–1 RGB；`fog.density` 為場景世界單位使用嘅美術參數。
- `rain`、`wetness`：0–1 視覺強度，唔係毫米雨量，亦唔會自行修改彈珠物理。
- `climate`：對應月份嘅長期氣候參考；`night`、`lightSource` 區分夜景同太陽照明。

## 香港街牌同過路處外觀

官方街牌參考：[路政署標準圖 H2206D — Street Name Plate with Building Numbers](https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2206d.pdf)，圖上 D 修訂日期為 2022 年 11 月。

- 白底、黑字、黑邊，英文上排、中文下排；兩種語文置中。
- 高 324 mm，長 750–2000 mm，以 50 mm 遞增；圓角半徑 25 mm。
- 英文字體指定 Transport Medium：大寫 70 mm、小寫及門牌數字 50 mm；中文字體 Avector HK BlackBold 高 98 mm。遊戲只可用現有系統字體作視覺近似，冇附加字體檔，唔聲稱字形完全一致。

街名牌唔應一概畫成綠色高速公路路牌。運輸署 [Signing System](https://www.td.gov.hk/en/road_safety/road_users_code/index/chapter_8_the_language_of_the_road/the_signing_system_/?print=1) 指出：一般方向牌藍底，快速公路綠底，地區目的地白底，臨時改道黃底。

過路處亦要分清：[運輸署 At-grade Pedestrian Crossings](https://www.td.gov.hk/en/transport_in_hong_kong/pedestrians/pedestrian_crossing_facilities/at_grade_pedestrian_crossings/index_t.html) 描述斑馬線為黑白間條、兩邊之字線同黃色閃燈；有交通燈控制嘅行人過路處使用黃色間條標記。呢啲外觀資料供場景設計參考。
