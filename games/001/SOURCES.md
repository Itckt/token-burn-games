# 尖沙咀實景版：來源、數字同簡化範圍

查閱日期：**2026-11-26**。此日期代表本次研究時間，唔表示地圖索引、官方場地圖或氣候數據係當日重新測量。

## 1. 地理座標與街道關係

**© OpenStreetMap contributors** · OpenStreetMap 數據以 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 使用；詳見 `DATA_LICENSE.md`。

| 遊戲地點 | 北緯 | 東經 | 原資料標識 | 本次讀取來源 |
| --- | ---: | ---: | --- | --- |
| 天星碼頭 | 22.29354 | 114.16799 | OSM relation 14941144 | [GeoView](https://hk.geoview.info/jian_sha_ju_tian_xing_ma_tou_tsim_sha_tsui_star_ferry_pier,14941144r) |
| 鐘樓 | 22.29359 | 114.16954 | OSM way 37664321 | [Mapcarta](https://mapcarta.com/W37664321) |
| 香港文化中心 | 22.29372 | 114.17021 | OSM way 37664345 | [Mapcarta](https://mapcarta.com/25588672) |
| 香港太空館 | 22.29422 | 114.17187 | OSM way 184731574 | [Mapcarta](https://mapcarta.com/25588674) |
| 香港藝術館 | 22.29353 | 114.17203 | OSM node 10578103641 | [Mapcarta](https://mapcarta.com/25588676) |
| 梳士巴利花園 | 22.29395 | 114.17279 | OSM way 37664698 | [Mapcarta](https://mapcarta.com/W37664698) |
| 星光大道西段參考點 | 22.29320 | 114.17185 | GeoNames 6951519 | [Mapcarta](https://mapcarta.com/26248716) |

以鐘樓座標為局部原點，球面等距近似將經緯度轉成米：東向係 `+x`，北向係 `-z`。一個遊戲單位代表一米，唔會為咗將所有地標擠埋而任意縮短地標之間距離。HUD 顯示嘅座標係由遊戲位置反算嘅約數，唔係 GPS 觀測；JSON 保留所有輸入數字及轉換後座標。

街道、海濱及建築外框以 [康文署香港文化中心場地圖（2022 年 12 月）](https://www.lcsd.gov.hk/en/hkcc/common/images/Maps/HKCC%20Site%20Map_202212.pdf) 嘅位置關係手工重建：梳士巴利道喺北面、廣東道喺西面、彌敦道由北接入、天星碼頭及巴士總站喺西邊、文化中心同兩個博物館之間有公共步行空間，維港喺南面，星光大道向東延伸。

**精度界線：**地標中心座標有數字來源；呢啲中心點唔等於精確建築外牆。道路中心線、闊度、彎位、海岸折點、外框朝向、地面高度、池塘及觀察點係依官方圖意重建嘅簡化值，唔係直接下載嘅 OSM 路網或測量級 footprint。場景只重建所需海濱範圍，唔係整個尖沙咀交通模擬。原始 XML API 未能讀取，本作冇聲稱已用佢。

## 2. 真實細節點樣落到模型

| 來源 | 核實資料 | 遊戲實作 |
| --- | --- | --- |
| [古物古蹟辦事處：前九廣鐵路鐘樓](https://www.amo.gov.hk/en/historic-buildings/monuments/kowloon/monuments_43/index.html) | 1915 年建造；塔身 44 m，另有 7 m 避雷針；紅磚、花崗石、八角鐘樓；1990 年成為法定古蹟 | 51 m 總高度、紅磚塔身及淺色裝飾、四面鐘盤；鐘針跟隨所選香港時間 |
| [康文署：文化中心 35 周年介紹](https://www.lcsd.gov.hk/en/hkcc/35A/35A_exhibition.html) | 1989-11-08 開幕，陡斜曲線外形與展翼輪廓 | 粉米色建築、兩邊升高嘅曲面屋頂、外廊、廣場同棕櫚樹 |
| [香港太空館：關於我們](https://hk.space.museum/en/web/spm/about-us.html) | 1980 年啟用、蛋形圓頂；23 m 係內部天象廳投影幕直徑 | 白色橢圓穹頂同展覽翼；外殼尺寸標為估算，冇將 23 m 誤用成外徑 |
| [發展局：藝術館翻新](https://www.devb.gov.hk/en/home/my_blog/index_id_373.html) | 外牆凹凸纖維水泥板、水波概念、落地玻璃及屋頂新展廳 | 逐格立體摺面、白灰色外牆、海旁玻璃同上層展覽體量；光向改變時摺面明暗亦改變 |
| [政府新聞公報：梳士巴利花園重開](https://www.info.gov.hk/gia/general/201712/08/P2017120700363.htm) | 2017 年活化；兩館之間、橢圓中央草坪、環形路徑及面海座席 | 橢圓綠地、環狀小徑、樹木、長凳同海旁座席 |
| [星光大道官方介紹](https://www.avenueofstars.com.hk/en/about-aos/)；[政府園境介紹](https://www.greening.gov.hk/en/greening-landscape/landscape-corner/index_id_6.html) | 手印設於扶手；米糠製仿木欄杆；四個大型棚架，官方寫明 4 m 高；淺色再造玻璃鋪地 | 四個 4 m 棚架、木色扶手、淺色鋪面、原創象徵圖案；冇複製名人手印 |
| [文創產業發展處電影拍攝場地資料](https://fpf.ccidahk.gov.hk/en/location/detail.php?id=1086) | 星光大道長 440 m，2019 年翻新，手印移到扶手 | 保留約 440 m 嘅海濱段重建參考；實際步行導航按碰撞及所選觀察點計距離，唔硬寫成 440 m |
| [路政署標準圖 H2206D](https://www.hyd.gov.hk/en/technical_references/standard_drawings/hyd_standard_drawings/doc/section_2/pdf/h2206d.pdf) | 白底、黑字、黑邊；牌高 324 mm，長 750–2000 mm | 梳士巴利道／廣東道／彌敦道雙語街名牌，模型牌高 .324 m、黑白配色；系統字型近似排版 |
| [香港旅遊發展局：天星碼頭](https://www.discoverhongkong.com/eng/place-to-go/travel.guide-star-ferry-pier.html)；[運輸署渡輪資料](https://www.td.gov.hk/en/transport_in_hong_kong/public_transport/ferries/service_details/index.html) | 天星渡輪綠白配色、兩層船身；尖沙咀連接中環及灣仔 | 原創綠白雙層渡輪、碼頭拱形外觀、雙語地名；船位係固定藝術安排，唔係即時船班 |

所有建築係自行編寫嘅低多邊形外觀重建，冇使用下載相片貼圖。遠岸天際線保留約 1.5–3 km 嘅視覺空間，但樓宇輪廓係原創簡化背景，冇逐棟聲稱係準確 IFC／中銀模型。室內、交通標誌細節、斑馬線及地下通道並非完整重建。

## 3. 香港天氣與時間

- [香港天文台 1991–2020 每月氣象平均值](https://www.hko.gov.hk/en/cis/normal/1991_2020/normals.htm)：表 2 雨量及雨日；表 4 氣溫；表 5 濕度；表 6 雲量。全部 12 個月數值內嵌於遊戲，亦另附可讀 JSON。氣溫、濕度同雲量屬天文台總部氣候資料，唔係尖沙咀某個行人位置嘅即時實測。
- 例子：六月月平均氣溫 **28.3°C**、月雨量平均 **491.5 mm**；十二月分別係 **18.2°C／28.8 mm**。雨日指一日雨量至少 **0.1 mm** 嘅長期平均日數，唔係落雨概率；月雨量唔係某日落咗幾多雨。
- [天文台氣象站資料](https://www.weather.gov.hk/en/cis/stn.htm)：Star Ferry (Kowloon) 站為 **22°17′35″N、114°10′07″E**，作為海濱太陽計算嘅位置基準；站名只表示位置參照，冇下載風速或風向觀測。
- [天文台本地時間說明](https://www.hko.gov.hk/en/gts/time/basicterms-localtime.htm)：香港標準時間係 **UTC+8**。即使電腦設定喺其他時區，遊戲日期／太陽計算一樣用香港時間。
- [NOAA General Solar Position Calculations](https://gml.noaa.gov/grad/solcalc/solareqns.PDF)：用 fractional-year、equation-of-time、declination 近似求出太陽方位與高度，並用 90.833° 日出日落天頂角修正。由自己嘅 JavaScript 計算，唔用 API 或外部 library。
- 日照回歸測試用 [天文台 2026 年曆](https://www.hko.gov.hk/en/gts/astron2026/almanac2026_index.htm) 六月、九月、十一月及十二月四組資料獨立校準，容差 5 分鐘。2026-11-26 官方日出／日落為 **06:43／17:38 HKT**；本作近似公式輸出 **06:43／17:39**，所以畫面寫「估算」。

太陽方向、建築照明、陰影、暮光混合與鐘針隨所選時間更新。晴天／陣雨係可選情境，雲、星點、波浪、亮度及能見度係藝術呈現；冇把氣候平均數當成逐分鐘天氣模型。日期／時間選定後會停留，按「套用裝置嘅香港時間」先重新讀取電腦時鐘。網頁 `connect-src 'none'`，執行時唔會請求資料服務。

## 4. 原創玩法與可用性取捨

集章台、觀察地磚、奶茶交收點、尋景線索同攝影題全部係本作新增嘅原創遊戲設施。唔表示真實場地有印章服務、店舖或同款任務。

欄杆後方有保守碰撞邊界，避免玩家行入海；較大場景使用 3 m 導航搜尋格，但每段路仍然檢查完整線段碰撞。路線距離按世界米制幾何計算，唔按格數冒充米數。場景可供探索同認識城市外形，唔作實地導航或無障礙路線保證。
