# 扭扭街 · Twistlab HK

第二輪「香港實景版」，以上一輪扭扭街完整版本為基礎。保留精確方塊模型、廣東話實做教學、六站闖關、三個拼色目標、自動還原同進階練習；再加政府實際街道／建築輪廓、兩個原創實景參考插畫、天文台日期／氣候資料同地圖尋寶。

## 點開？同原本一樣

1. 將成個 ZIP **解壓縮**去一個資料夾。
2. 保持 `index.html`、兩個 CSS 檔、`js` 同 `data` 資料夾放埋一齊。
3. **雙擊 `index.html`**，用你原本嘅瀏覽器打開。

玩遊戲唔需要安裝 Node、npm、擴充功能，亦唔需要開 server。所有程式、幾何、shader、字母圖案、街景 SVG、地理／天文數據同音效都由本機檔案／瀏覽器內建功能提供；冇 CDN、外部字體或者遊戲網絡請求。來源連結只會喺你主動點擊時開網站，唔影響離線遊戲。

如果直接喺壓縮檔預覽入面開 HTML，旁邊嘅 JS/CSS 未必一齊解開，所以請先解壓縮成個 project。

## 今輪：香港實景升級

### 兩幅真正有座標嘅街區圖

喺「香港實景」揀尖沙咀或油麻地，可以點地圖編號，或者用下面中英雙語地標按鈕。SVG 編號亦支援 Tab、Enter／Space。

| 地區 | 已加入嘅實際內容 |
| --- | --- |
| 尖沙咀海旁 | 梳士巴利道、廣東道、彌敦道等 8 條街道；24 個建築輪廓；鐘樓、天星碼頭、文化中心、太空館、藝術館 5 個可揀地標 |
| 油麻地戲院街區 | 窩打老道、上海街、新填地街、彌敦道等 10 條街道；32 個建築輪廓；戲院同紅磚屋 2 個可揀地標 |

地圖資料直接節錄自地政總署經 CSDI 發布嘅道路中線及建築物多邊形。實際座標保留道路轉折、交會點、建築佔地形狀同方向。圖上北向上，東西／南北用同一比例，100 米比例尺由實際米制座標換算。

地標筆記有材料／歷史、官方來源，同圖中最近地標嘅中心直線距離。例如油麻地戲院至紅磚屋約 48 米。呢個係建築輪廓重心之間嘅直線，唔係門口距離、道路長度或步行路線。

部分小型建築冇列出；空白唔等於空地。地圖冇杜撰海岸線，亦唔係導航工具。資料下載日期係 2026-11-26；完整 feature IDs、查詢網址、座標處理方法見 `data/geography-provenance.json`。

### 睇得出建築細節嘅原創街景

方塊後面改成兩幅本機 SVG 建築插畫，唔載入相片或地圖圖片。

- **鐘樓**：紅磚、花崗石、白色簷口／柱、八角鐘亭；44 米塔身同 7 米避雷針用同一比例繪畫，塔身正面寬度參考約 7 米嘅政府 footprint。
- **尖沙咀其他地標**：文化中心嘅斜弧輪廓及面磚色調、太空館蛋形外殼，配海旁鋪地。太空館官方提到嘅 23 米係館內球幕，冇當作外殼直徑。
- **油麻地戲院**：中式斜瓦頂、Art Deco 立面、荷蘭式山牆、入口兩支哭笑面具柱，同真實中英館名。
- **紅磚屋**：兩層紅磚、拱廊、百葉窗、花崗石細節、鑄鐵雨水管同屋脊煙囪。
- **街牌**：參考路政署 H2206D 嘅白底黑字、圓角、英中雙語排列；用本機系統字體，冇附加字體檔或者虛構門牌範圍。

建築插畫嘅視點同排布經過美術編排；除有明確尺寸嘅鐘樓之外，其他立面冇宣稱實測比例。色碼按材料特徵作配色，唔係官方油漆規格。地圖負責真實平面位置；背景負責建築觀察同氣氛。太陽／月亮形狀亦係裝飾，唔顯示實際方位或月相。

### 真實香港時間、2026 日出日落，同清楚分開嘅天氣演示

畫面會用裝置時鐘換算 **UTC+8 香港時間**，每分鐘更新，唔受電腦所選時區影響；離線狀態唔會向天文台校時。

可以改「場景日期」同「場景香港時間」，或者撳「香港此刻」恢復跟時。鐘樓鐘面會顯示場景時間。

- 內置天文台 **2026 年 365 日**嘅日出、日中天、日落表；日期改變就用該日資料。天色按日出／日落轉換，晨昏前後嘅漸變屬插畫效果。
- 日出日落計算位置係天文台、平均海平面，唔代表某條街被大廈／山勢遮擋後嘅可見時間。
- 選其他年份仍可玩，畫面會明示「未附日出日落表」，轉用固定時段嘅天色示意，唔會假借 2026 年數據冒充另一年。
- 日期月份對應天文台 **1991–2020 氣候平均值**：平均氣溫、相對濕度、月總雨量、雲量。例如十一月係 22.2°C、72%、39.3mm、58%；六月平均月總雨量係 491.5mm。
- **晴／陰／雨係你選擇嘅天氣演示**：會改雲層、明暗、濕地反光、雨線。數值係歷史氣候，唔係即時氣溫／預報；月雨量唔會被當成落雨機率或雨勢。

鐘面更新只改 DOM／SVG，唔會令原有 WebGL 方塊不停重畫；隱藏分頁會停鐘面 timer，返嚟再同步。正在輸入日期／時間時，分鐘更新唔會覆寫未完成輸入。新增雨線保持靜態，亦有減少動態效果支援。

### 新玩法：實景尋寶

撳「開始尋寶」，跟四條材料、年代、方向線索，依次搵鐘樓、太空館、油麻地戲院同紅磚屋。可點地圖編號或地標列表答題；錯咗會有提示，可以再試，冇倒數。答啱獲得一張地標印章，下一題會帶你去相應街區。

可以暫停自由睇地圖，再由第一張未完成嘅印章繼續；集齊四張可以重玩。**尋寶印章只留喺今次開啟**，同方塊關卡嘅持久星級紀錄分開。

換街景、讀地標、調日期天氣同尋寶都唔會改方塊位置。只有明確撳「去尖沙咀／油麻地街站挑戰」先會載入 route-5／route-4 嘅預覽開局；再撳「開檔挑戰」先計步。計時賽進行時，呢個載入按鈕會停用。原有街站選單去到油麻地／尖沙咀時，亦會同步到對應實景；其他四站仍然係原有方塊關卡，冇假稱已測繪還原。

### 真實資料同來源聲明

地圖資料來源：**香港特別行政區政府地政總署／空間數據共享平台（CSDI）**。資料知識產權屬政府及相關機構，遊戲畫面亦有確認。氣候資料摘自香港天文台網站，知識產權屬香港特別行政區政府；太陽表由香港天文台經 DATA.GOV.HK 提供。

本版冇使用 OpenStreetMap 數據，亦冇使用 Google Maps 或 Street View 圖片。全部背景係 project 自己嘅向量圖；資料同原創程式／美術嘅權利範圍分開。

完整來源、資料用途同處理方法：[SOURCES.md](SOURCES.md)。天文台氣候網站資料保留其非商業使用條件，唔係將第三方資料重新授權做遊戲自有素材；官方完整聲明同條件已附喺 [本機資料告示](data/hko-notice.html) 及 `data/HKO-TERMS.txt`，主畫面亦顯示所需聲明。

## 第一次玩

首次開啟會見到「新手跟住做」。跟住操作台做四步：

1. `R`：右面順時針轉 90 度。
2. `R′`：右面逆時針轉 90 度，返到原位。
3. `U2`：上面轉 180 度。
4. 再做 `U2`：返到原位，完成教學。

每一步都係真實轉動；轉完先計完成。撳錯面／方向會有提示，唔會整亂教學位置。亮起嘅面按鈕、鍵盤，或者「試吓」按鈕都用得。

完成後可以直接去第一關。揀「返回原位練習」或略過，會還原開始教學之前最後完成嘅位置同方向設定。右上「新手跟住做」可以隨時重開；「由頭學」會重新開始四步。

教學完成／略過記號會儲存喺本機。儲存被限制時仍然可以玩，不過重新開檔可能會再顯示教學。

## 方塊嘅三種玩法

### 01 自由練習

保留原有八步 starter mix、手動扭面、打亂、自動還原、撤銷、公式慢播、回看同六面展開圖。

「重新開始」會清除未完成嘅動畫，還原六面並返回自由練習。畫面下面「歷史總步數」包括已載入嘅開局同所有完成咗嘅轉動；挑戰模式另有「你嘅步數」，只計當局操作。

### 02 香港街站闖關

六個由淺入深、冇倒數嘅任務。揀一站，再撳「開檔挑戰」；每次開始／重試都有同一個開局，方便你試唔同方法。

| 站 | 任務 | 三星參考步數 |
| --- | --- | ---: |
| 九龍塘 · 起步 | 右面轉咗一格，用逆向還原六面 | 1 |
| 深水埗 · 轉個彎 | 由兩步開局學倒轉次序 | 2 |
| 旺角 · 四步穿梭 | 拆解四步組合並還原六面 | 4 |
| 油麻地 · 十字路口 | 砌好 U 面十字，連側面顏色都要對準 | 3 |
| 尖沙咀 · 海旁接駁 | 換個方向，砌好 D 面十字 | 5 |
| 中環 · 全城接通 | 由五步打亂開始還原六面 | 5 |

十字任務只要求四條指定邊塊各自對準兩個中心；其他角塊／層未還原都可以過關。唔係淨係湊四格同色就當完成。

### 03 霓虹拼色

由六面還原開始，扭到 **54 格都同目標圖一致**。面名以中心格為準，轉視角唔會改目標方向。

| 圖案 | 玩法重點 | 三星參考步數 |
| --- | --- | ---: |
| 叮叮 · 雙線 | 一次半轉，認清交換嘅色帶 | 1 |
| 花磚 · 棋盤 | 用半轉組成六面經典棋盤 | 6 |
| 維港 · 雙翼 | 左右呼應嘅六步自訂色格 | 6 |

目標圖有顏色同字母。要對照背面／底面，可以拖曳 3D 方塊，或者撳「睇六面圖」。

### 星級、提示同紀錄

- **1 星**：完成目標。
- **2 星**：冇睇提示，而且用步數唔多過「參考 + 2」。
- **3 星**：冇睇提示，而且用步數唔多過參考步數。

參考步數係一條已驗證嘅示範路線，**唔代表全局最短解**。半轉只計一步。任何時候睇過「下一步」提示，當局最多一星；「再試呢關」會清除今局嘅提示記錄。

提示會先顯示動作同解釋，唔會擅自改動方塊。你可以自己撳亮起嘅面，或者用「試呢一步」。完整還原／拼色提示會利用實際轉動歷史，砌出一條已驗證可到達目標嘅路線；十字提示使用原有最短十字搜尋。

過關喺轉動正式完成嗰刻判定。多撳咗、仲排緊隊嘅動作會截停，唔會立即破壞過關位置。最佳紀錄先比較星級，再比較步數；較差嘅重玩成績唔會蓋過較好成績。

每關獨立儲存最佳紀錄。冇本機儲存權限時，紀錄會保留喺今次開啟，介面會講明。

## 常用控制

| 想做乜 | 操作 |
| --- | --- |
| 睇另一面 | 拖曳滑鼠／一隻手指；畫面有焦點時用方向鍵 |
| 放大縮細 | 滾輪／雙指縮放；畫面有焦點時用 `+` / `−` |
| 轉一面 | 點 3D 面、面按鈕、六面圖，或者按 `U R F D L B` |
| 逆時針 | 按住 `Shift`，或者開「逆時針」再揀面 |
| 180 度半轉 | 開「半轉 2」或者按 `2`，再揀面；再撳一次退出半轉 |
| 打亂 | 自由練習時撳「打亂」或 `S` |
| 撤銷 | 自由練習、停止轉動後撳「撤銷」或 `Z` |
| 自動還原／暫停／繼續 | 對應按鈕，或者畫面有焦點時按 `Space` |
| 視角歸位 | 視角按鈕或 `Home` |
| 放大遊戲區 | 放大按鈕；`Esc` 縮返 |
| 色弱／認色輔助 | 開 `Aa` 顯示每格字母；六面圖亦有字母 |
| 音效 | 右上「音效：關／開」；預設關閉，使用本機合成短音 |

**順時針／逆時針要正對嗰一面睇。** 拖曳只改鏡頭，唔會將右面 R 變成前面 F。

手動同撤銷嘅 90 度動畫固定約 **190ms**，180 度約 **237.5ms**；滑鼠、觸控、鍵盤同六面圖用同一套最多四步嘅排隊規則。操作台會顯示轉緊乜、仲有幾步排隊，滿咗會提示你等一陣。

「示範速度」只影響公式／自動還原等播放。原有計時賽保持固定 160ms 一個 90 度轉動，方便同一規則下比較。

## 進階練習室

撳畫面下面「進階練習室」展開。原有功能全部保留：

- **十字教練**：揀六面其中一面，跟蹤四條邊；睇最短十字提示，逐步做。
- **儲存練習位置**：三個位置槽，保留最後完成嘅整步同轉動歷史；可以載入後繼續撤銷／自動還原。
- **計時挑戰**：例如 `3-HKBU`，相同代碼產生相同打亂。第一轉開錶，還原停錶；切去其他分頁期間照計時間。「香港每日題」喺香港午夜換題。
- **公式練習**：支援 `R U R′ U′`、`(R U)3`、`[R,U]`、`[R:U]`，最多 256 步；有倒轉公式、受影響方塊分析同重複次數。
- **逐步回看**：公式／自動還原可暫停、前後逐步睇、拖進度條、保留指定位置再自己扭。
- **六面圖同追蹤**：54 格即時對照；可以選角塊／邊塊，或者 Alt 點 3D 方塊追蹤。
- **拆開睇**：分開小方塊睇結構，再撳合返埋。原有 renderer、幾何同鏡頭功能保留。

教學／街站／拼色期間會暫停自動還原、公式、撤銷、十字提示、計時賽同位置載入，避免同一局被其他工具改動或者誤記星級。返回自由練習就恢復；計時賽進行期間先結束計時賽，先可以轉玩法。

## 如果 3D 開唔到

可以先用你瀏覽器嘅硬件加速／WebGL 設定排查。遊戲亦會自動打開進階練習室，提供「用六面圖繼續玩」：教學、街站、拼色同轉面控制仍然運作。

自動還原使用本機 Worker。Worker 被限制、回覆錯誤或約八秒仍未回應時，會改用已驗證嘅轉動歷史逆序；唔會永遠卡喺「計算中」。

本機紀錄唔會上傳或跨裝置同步。資料被瀏覽器清除，或者本機儲存被限制時，舊紀錄可能無法再讀到；遊戲仍可運作。

## Project 結構

| 檔案／資料夾 | 用途 |
| --- | --- |
| `index.html` | 保留雙擊啟動；所有 scripts 都係本機 classic scripts |
| `styles.css`, `world.css` | 原有遊戲介面、實景插畫／地圖排版、日期天氣控制、手機版同減少動態支援 |
| `js/geography.js` | 兩個街區嘅本機地理節錄、等比例投影同米制距離 |
| `js/environment.js` | 12 個月氣候、365 日太陽表、UTC+8 時鐘同天色 |
| `js/scenery.js` | 原創本機 SVG 建築細節、鐘面同天氣圖層 |
| `js/worldpanel.js` | 實景地圖、資料卡、日期／天氣控制同四張地標尋寶 |
| `data` | 資料來源紀錄、原始太陽 CSV 同第三方聲明；遊戲所需數據已內置本機 JS |
| `SOURCES.md` | 完整真實參考資料、授權確認同精確度範圍 |
| `js/cube.js`, `math.js`, `mesh.js`, `renderer.js` | 原有精確方塊模型、幾何、鏡頭同 WebGL |
| `js/session.js`, `planner.js`, `solver.js` | 轉動狀態、播放、求解、逾時後備 |
| `js/arcade.js` | 關卡資料、目標判斷、提示、星級同最佳紀錄 |
| `js/playroom.js` | 教學／闖關／拼色介面同過關處理 |
| `js/feedback.js` | 可關閉本機短音、操作提示、完成回饋 |
| 其餘 `js` 模組 | 原有十字教練、公式、六面圖、計時賽、儲存位置同輸入控制 |
| `tests` | 完整原有測試，加上修正／新玩法回歸測試 |
| `CHANGELOG.md` | 五個主要弱點、對應改動同保留範圍 |
| `TESTING.md` | 實際驗證結果、測試範圍同未驗證部分 |

## 執行測試（開發先需要）

喺 project 資料夾，用 Node.js 22 或以上執行：

```sh
node tests/run.js
```

使用 Node 內建測試工具，唔需要 `npm install`。上一輪 151 項行為測試保留；今輪新增地理、日期／太陽表、實景插畫、地圖操作同尋寶測試，交付前 **184 個測試全部通過**。實際瀏覽器畫面／GPU 編譯未喺本次環境完成驗證，詳見 `TESTING.md`。

## Round 1 (Codex)

Double-click `index.html` and choose **街角翻骰 · Kowloon Roll**. Deliver a six-colour cube to the flagged junction with the requested letter on top. Each block rolls the whole cube a quarter turn. The metre counter follows the bends in the street.

| Delivery | Receiving junction | Top face | Fewest rolls |
| --- | --- | --- | ---: |
| 鐘樓報時 · Clock Tower | Salisbury Road × Canton Road | R | 1 |
| 戲院開鑼 · Yau Ma Tei Theatre | Waterloo Road × Reclamation Street | F | 3 |
| 星幕開場 · Space Museum | Salisbury Road × Nathan Road | D | 5 |
| 紅磚屋收件 · Red Brick Building | Waterloo Road × Shanghai Street | U | 7 |

Use the arrow keys, compass buttons or lit junctions. Each compass button previews the letter that will land on top. A wrong-face arrival leaves the delivery open. Try a loop, rewind a block with **回帶一步**, or ask for a shortest-route hint. The shortest unassisted solution earns three stars, up to two extra rolls earn two, and every other delivery earns one. Rewinding removes that roll from the count. Using a hint caps that attempt at one star. Each ticket keeps its best stamp on the device when storage is available. Closing the board keeps the current trips in memory and resumes the twist puzzle. On a fresh opening, the ticket picks the first delivery missing a stamp.

The two boards use the bundled **Hong Kong Lands Department / CSDI** survey. Its HK1980 coordinates are already in metres. The renderer subtracts a local origin before uploading the geometry. The game connects 24 surveyed junctions with 31 playable blocks. The underlying models use all 18 street records and 56 simplified building footprints, including courtyards. The receiving points are game stops at actual intersections. On delivery, the readout measures the straight-line distance to the landmark’s footprint centre. [Local survey provenance](data/geography-provenance.json)

The Clock Tower has its documented 44 m body and 7 m lightning rod. Other buildings use shallow model relief and illustrative roofs because the extract omits their heights. The Hong Kong scene clock, solar table and selected weather control the board lighting. Static district geometry and a lettered die take two WebGL draws per frame and fewer than 7,500 triangles together. Animation stops after each landing. Reduced-motion mode lands immediately, and the same missions run on the flat map when WebGL is unavailable.

The original twist tutorial and challenge hints now light the nine pieces in the requested layer and show the move beside the cube. The cube and its floor also pick up the selected sky colour, dusk reflections and softer cloud shadows.

The game displays the map community acknowledgement **(c) OpenStreetMap contributors**. The street and building files supplied for this edition are the government survey credited above.

Run **`node tests/run.js`** for the original suite and the new street-network, orientation, scoring, geometry, rendering and interaction tests.
