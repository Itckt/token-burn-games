# Nightferry 夜渡 — 實景維港與原創夜攝

一個原創、離線嘅 3D 海港探索遊戲。今次喺上一版完整遊戲上，加入以政府地理資料、公開地標資料同香港天文台數據重建嘅 **「實景維港」**。可以沿真實兩岸睇地標、坐示意渡輪過海、觀察一日潮汐同日照，儲齊六枚實景手記印章。

上一版嘅 **「原創夜渡」** 完整保留：紅帆、叮叮、山腰纜車、時間球鐘樓、六枚夜遊印章同九十秒攝影挑戰。呢個模式仍係香港風格嘅虛構港灣；新實景模式有獨立嘅場景、時鐘同手記進度。

## 點開：同原版一樣

1. 將成個 ZIP **解壓縮**，唔好直接喺壓縮檔預覽入面開。
2. 保留 `index.html`、`style.css`、`js`、`data` 同 `mong-kok` 資料夾喺同一層。
3. **雙擊 `index.html`**。Windows 可以右鍵揀「開啟方式」，用 Microsoft Edge 開。
4. 見到海港後，按右上角 **「實景維港 ↗」** 進入新模式。再按 **「返原創夜渡」** 就會返到原本位置；原創模式嘅逐步教學用 **H** 開啟。
5. 想揸紅頂小巴，按頁首 **「旺角夜更 ↗」**。揀班次，按「開車」出發。

遊戲本體唔需要安裝、登入、Node.js、npm、HTTP server 或 build。完全沿用本地 HTML 開啟方式，冇新增第三方 dependency。模型、窗紋、霓虹字、倒影同光效都由程式喺裝置上產生，唔使下載素材。

瀏覽器需要開啟 JavaScript、支援 WebGL，同容許硬件加速。系統開咗「減少動態效果」時，初始畫面會暫停；按播放就可以繼續。

## 今次新增：一程真實嘅維港

### 地理同模型

範圍係中環至尖沙咀，約東西 3.09 公里、南北 2.44 公里。以 **22.289°N、114.1665°E** 為原點，東為 +x、北為 -z，**1 個場景單位 = 10 米**；樓高同水平距離用同一比例。

- **14 個真實街名、184 段道路**：用地政總署 Road Centreline 節錄，保留原座標，包含干諾道中、民耀街、民光街、龍和道、梳士巴利道、廣東道、彌敦道、漆咸道南等。道路闊度同標線係美術估值。
- **兩岸海岸同碼頭輪廓**：用地政總署 1:50,000 地形圖海岸線，保留凹位同碼頭之間嘅海面；唔用直線假岸替代。來源本身有地圖綜合，唔係測量級岸線。
- **六個地標**：鐘樓嘅紅磚、石色線腳、四面鐘同八角圓拱；文化中心曲面屋頂；太空館蛋形穹頂；60 米摩天輪同 42 個車廂；420 米口徑嘅 IFC 二期；315 米主體／367.4 米連雙桅嘅中銀大廈。
- **街道細節**：背景樓避開實際道路同水面；七塊有金屬斜撐嘅細尺度雙面招牌，分布喺彌敦道、廣東道、德輔道中附近，採用原創雙語店名。呢啲店舖、普通背景樓同燈光唔代表真實商戶或逐棟測繪。
- **白綠雙頭渡輪**：真實運輸署碼頭點連接附近海面泊位，九分鐘示意航程、一分鐘停泊，相向船隻分開通過。中間航線同班次唔係 GPS／AIS 或官方時間表。

地標位置取自 Wikidata 公開座標標記，屬近似位置。IFC 採設計建築師所列 420 米口徑；部分其他來源按唔同測高定義列 412 米。文化中心及太空館外部尺寸、其他地標佔地同朝向屬建模估值；太空館官方 **23 米** 指內部投影天幕，冇冒認成外殼直徑。摩天輪車廂喺呢個重建場景用固定姿態呈現。

### 實景點樣玩

| 操作 | 實景模式內容 |
| --- | --- |
| **1 / 天星過海** | 用渡輪船頂上方嘅觀景鏡頭跟船過海；唔係實船可進入位置嘅重現。 |
| **2 / 尖沙咀海濱** | 從北岸望中環天際線。 |
| **3 / 中環碼頭** | 從碼頭旁邊嘅南岸海濱望尖沙咀鐘樓同文化建築。 |
| **4 / 兩岸鳥瞰** | 北向上睇真實街道、碼頭同岸線，手記地圖有 500 米比例尺。 |
| **揀地標 → 帶我睇** | 去到可觀察該地標嘅推薦鏡位，再自己調整構圖。 |
| **C / 留低實景印章** | 主體喺畫面內、比例合適、冇畀主要樓宇遮住先會計；鳥瞰唔算地標攝影。 |
| **P / Postcard** | 匯出現時畫面，附日期、HKT 同資料署名。 |
| **Space / 暫停時間** | 同時停時鐘、渡輪同日照潮汐，仍然可以轉鏡、構圖。 |
| **香港時間軸** | 拖到當日 00:00–24:00；到 24:00 自動停，唔會錯用同一日潮位循環。 |
| **B / 望遠；滾輪** | 1×、2×、4×。拖鏡同方向鍵按倍率調整靈敏度。 |
| **R / 雙擊；M** | 鏡頭回中；收起介面睇風景。資料署名仍然保留。 |

六個實景印章獨立存喺 `nightferry.real-harbour.v1`。瀏覽器拒絕本地儲存時仍可以玩，會提示今次進度只保留到關頁。拍照遮擋檢查用主要樓宇包圍盒作近似，唔係逐像素辨識。進行原創九十秒挑戰時，實景切換暫時鎖住，完成或結束挑戰就會恢復。

### 有日期嘅時間同環境

情景日期固定為 **2026-11-26，香港時間 UTC+8**。正常播放係 **30× 時間**（一秒相當於半分鐘）；日照、鐘面、船隻同水位共用呢個時鐘。雨絲同細水紋用較慢嘅美術節奏，避免加速時閃動。

| 資料 | 用喺畫面嘅方式 |
| --- | --- |
| 日出 **06:43**、中天 **12:10**、日落 **17:38** | 用天文台年曆資料定日期；太陽方向用共享嘅簡化赤緯／時角模型，日落喺西南方，唔係固定畫喺同一角。 |
| 鰂魚涌逐小時預報潮位及四個漲退潮點 | 海面、反射平面同渡輪一齊升降；單位係 **米 CD／高於海圖基準面**。00:00 用前一日 24:00，避免整欄錯移一小時。 |
| 1991–2020 十一月氣候正常值 | 平均 22.2°C、東風 9.9 km/h、濕度 72%、雲量 58% 作季節參考；配合較乾爽港風、清朗同微雨三個美術情景。 |

**呢個係離線資料情景，唔係即時天氣或當日觀測。** 鰂魚涌潮位用作維港參考，冇聲稱係中環逐點實測；簡化太陽方向、曙暮光、霧霾及能見度唔係精密天文／氣象模擬。平坦地面、遠景同普通樓宇亦唔係完整香港數碼分身。

### 真實資料來源同署名

完整網址、資料日期、裁切方式、已核實數值與近似模型分界列喺 **[SOURCES.md](SOURCES.md)**；適用資料告示列喺 **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)**。

**地圖資料 © 香港特區政府地政總署、運輸署；CSDI Portal／DATA.GOV.HK。天文、潮汐及氣候資料 © 香港特區政府，由香港天文台網站提供。地標座標：Wikidata 貢獻者（CC0）。**

地標外形另參考古物古蹟辦事處、民政事務總署、康文署、Pelli Clarke & Partners 同中銀香港；招牌設計語彙參考 M+ NEONSIGNS.HK。旺角小巴街區用獨立嘅 OpenStreetMap 節錄。全部畫面幾何同紋理由程式產生。

天文台資料有獨立使用條款；非商業使用須保留所附告示，商業使用須另獲其事先書面授權。唔應將 CSDI 嘅資料條款套用到所有第三方資料。

---

## 原創夜渡玩法（上一版完整保留）

## 第一次玩：先影到一張

1. 喺 **「夜渡集印」** 揀 **「一帆夜色」**，按 **「帶我搵景」**。佢會幫你去到推薦路線，追蹤 **紅帆帆船 / Red-sailed junk**。
2. 等鏡頭轉完，睇畫面提供嘅取景提示。偏咗就按 **R** 回中；太大或太細可以按 **B** 改倍率。
3. 提示顯示構圖就緒後，按 **C**，或者按 **「快門 · 留低呢一刻」**，取得第一枚印。
4. 想保存呢個景色成 PNG，再按 **P** 開明信片，然後選 **Save PNG**。

**C 係交攝影任務；P 係匯出圖片。** 影相成功會更新任務進度，但唔會自動下載檔案。

唔想做任務亦可以自由睇景。按 **M** 切換 **「淨睇風景」**，收起／展開場景資訊，留返多啲畫面畀海港；再按一次就返到正常介面。

**H** 會重開可以跳過嘅逐步教學（**Esc** 可收起）：先認識畫面，再試拖曳、追蹤帆船，最後按 **C** 交第一張相。挑戰中重開教學會暫停挑戰，關閉後先繼續。

## 玩法一：六枚夜遊集印

每個任務都要揀啱追蹤目標，等鏡頭同倍率穩定，將主體放喺取景框中間，並且有合適大小、冇被主要樓宇擋住。單係開咗目標選單唔會自動完成。

| 印章 | 影邊樣 | 成功條件／小提示 |
| --- | --- | --- |
| **一帆夜色** | 紅帆帆船 | 對準帆船，等鏡頭企定就可以影，冇指定事件時間。 |
| **叮叮到站** | 海旁電車 | 要影到電車停站嗰幾秒。自由集印時可按 **N** 跳到下一站。 |
| **夜空開花** | 海上燈陣 | 等 **Night Bloom** 花形完全成形。變形途中唔計；按 **N** 可以跳到下一個完整圖案。 |
| **霧裏引航** | 海港燈塔 | 天氣揀 **海霧 / Sea mist**，等天氣漸變完成，再影燈塔。 |
| **穩穩落貨** | 貨運吊機 | 貨櫃已經落到躉船或岸邊先計。按 **N** 可跳到下一次落貨。 |
| **準點一瞬** | 報時鐘樓 | 要影紅色報時球落緊嗰一刻。按 **N** 跳到落球開始；自由集印容許暫停取景。 |

每張合格相有 **1–3 星**。主體越貼近中央、大小越合適、鏡頭越穩，分數就越高。已經儲到嘅印章可以重影；只會保留較好成績，唔會因為再影一張較差嘅相而跌星。

自由集印冇倒數，可以暫停、改速度、跳事件、換路線同天氣，慢慢試構圖。**「帶我搵景」** 只會帶你去推薦路線同追蹤主體，唔會自動轉天氣或者跳到任務事件；條件由你自己安排。六枚全部儲齊就完成呢段夜遊。

## 玩法二：90 秒夜攝挑戰

按挑戰嘅 **「開工」** 後，你要按次序影三個**不同主題**。主題組合由天際線 seed 決定；同一 seed 可以重玩比較成績。呢個模式嘅引路按鈕只會顯示目標線索，唔會自動幫你轉鏡頭；要自己用海圖或追蹤選單搵。

呢個模式考搵目標同取景速度，**唔要求集印模式嘅停站、落球或天氣條件**。你仍然要選中正確追蹤目標、等轉鏡完成、對準、穩定，再按 **C** 交相。下一個主題唔同，連續亂按快門唔會重複計分。

| 規則 | 點樣運作 |
| --- | --- |
| 時限 | 90 秒有效遊玩時間。暫停、切去其他分頁／隱藏畫面、開明信片時唔扣時間。 |
| 交相 | 要保持播放；挑戰暫停中唔可以交相計分。 |
| 暫停取景 | 挑戰暫停時亦會鎖住鏡頭、路線、追蹤、天氣同倍率操作；要繼續播放先可以重新構圖。 |
| 每張分數 | 合格相有 50–100 分，按置中程度、大小同穩定度計。 |
| 時間獎勵 | 交齊三張後，加上「剩餘秒數 × 2」並向下取整嘅獎勵分。 |
| 時間到 | 保留今轉已取得嘅相片分數，但冇完成時間獎勵。 |
| 公平規則 | 進行中固定 1× 速度，暫時鎖住改速度、**N** 跳事件、時間軸同重新生成天際線。 |
| 播放時仍可操作 | 換路線、揀追蹤目標、拖曳、回中、改倍率、調光線／天氣同暫停。 |
| 完結後 | 可以再玩，或者返自由集印；原本被鎖住嘅控制會恢復。 |

最高分可以喺同一瀏覽器保留。進行中嘅挑戰唔會跨重新載入續玩，避免離開後出現難以理解嘅倒數狀態。

## 操作一覽

| 操作 | 方法 |
| --- | --- |
| 望四周 | 用滑鼠／手指拖動畫面，或者按住方向鍵。 |
| 回中 | **R**，或者雙擊景色。 |
| 暫停／繼續 | **Space**，或者播放按鈕。 |
| 換路線 | **1–4**，或者路線按鈕。 |
| 改速度 | **S** 循環 ½×、1×、2×，或者直接揀倍率；挑戰進行中固定 1×。 |
| 拖時間軸 | 用滑鼠／手指拖，或者將焦點放喺時間軸後用方向鍵；挑戰進行中鎖住。 |
| 改光線 | **T** 循環午夜、藍調時刻、晨光；亦可用 Light 選單。 |
| 改天氣 | **W** 循環晴朗、海霧、驟雨；亦可用 Weather 選單。 |
| 追蹤景物 | 點海圖上嘅標記、按 **L** 循環，或者用 Look at 選單。 |
| 望遠鏡 | **B** 循環 1× → 2× → 4× → 1×。滑鼠停喺景色上，滾輪向上放大、向下縮小；滾輪到盡頭會停。 |
| 下一個事件 | **N**，或者目前景物下面嘅事件按鈕；冇事件嘅景物唔會顯示呢個按鈕。挑戰進行中鎖住。 |
| 交攝影任務 | **C**，或者影相按鈕。 |
| 匯出明信片 | **P**，或者 Postcard；之後按 **Save PNG**。**Esc** 關閉預覽。 |
| 新天際線 | **G**，或者 New skyline；挑戰進行中鎖住。 |
| 新手教學 | **H**。 |
| 淨睇風景／正常介面 | **M**。 |
| 全螢幕 | **F**，或者角落按鈕；視乎瀏覽器支援。 |

手機可以用「任務詳情 ＋」展開完整任務冊；底部「操作速查」可以展開全部快捷鍵。

當焦點喺選單、輸入欄或時間軸時，方向鍵會交返畀該控制，方便鍵盤操作。部分瀏覽器會保留自己嘅系統快捷鍵。

### 四條路線

| 鍵 | 路線 | 1× 下嘅循環長度 | 睇到啲乜 |
| --- | --- | --- | --- |
| **1** | Harbour drift | 2 分鐘 | 沿開揚水面慢慢遊，紅帆同天際線一齊入鏡。 |
| **2** | Neon passage | 1 分 36 秒 | 靠近海旁店舖同霓虹招牌，適合睇電車同燈塔。 |
| **3** | Rooftop glide | 2 分 30 秒 | 從較高角度俯瞰屋頂，亦適合睇空中燈陣。 |
| **4** | Ferry deck | 4 分鐘 | 真正跟住大渡輪當刻位置移動，眼前有黃銅欄杆，隨潮汐輕輕升降。 |

### 點解時間軸有時只郁鏡頭，有時會郁成個海港？

場景有兩個時間：**鏡頭路線時間**同**海港時間**。

前三條觀景路線嘅時間軸只改鏡頭喺路線上嘅位置，唔會令船、電車、吊機同燈陣一齊跳時間。你可以停低鏡頭，揀另一個角度睇同一瞬間。

**Ferry deck** 嘅鏡頭屬於渡輪，所以拖時間軸會連渡輪同成個海港一齊移到嗰一刻。**N** 跳事件亦會推進海港時間；喺船上時，渡輪時間讀數會一齊更新。

鐘樓錶面係遊戲內嘅加速時間，唔係你電腦嘅真實時間；開場顯示 23:58，每個海港秒相當於錶面 15 秒。90 秒挑戰另有自己嘅有效遊玩倒數，唔等於錶面時間。

## 原有海港景物全部保留

- **紅帆帆船、兩艘渡輪**：各自有航線同船尾水紋；大渡輪可以切到甲板視角。
- **碼頭摩天輪**：十二個吊艙保持垂直，輪圈每 84 個海港秒轉一圈。
- **海旁電車**：沿 Salt Steps、Study Pier、Lantern Market 三站來回；停站五秒，到總站換行車方向同頭尾燈。
- **海上燈陣**：72 點燈光組成 Twin Sails、Three Currents、Night Bloom；每個圖案保持十秒，再用六秒變成下一個。
- **浮動碼頭同潮汐尺**：三分鐘潮汐循環，最高至最低相差 1.72 米；躉船、渡輪、浮台同斜橋會跟水位移動。
- **海港燈塔**：32 秒一次旋轉光束，會照到船身同水面；海霧下更易睇。
- **貨運吊機**：四條鋼纜跟住吊鉤升降，將貨櫃喺岸邊同潮汐躉船之間搬運。
- **山腰纜車**：兩架不同顏色車廂相向移動，車廂保持水平；38 秒行車、六秒停站開關門，站內滑輪一齊轉。
- **報時鐘樓**：四面鐘同紅色報時球跟海港時間運作，定時升球、等候、落球。
- **原創香港小細節**：中英霓虹、Kowloon Tong 自修室、Table for Three、奶茶杯同纜車小書徽。

三種光線可以配三種天氣。改光線／天氣時，播放中會漸變；暫停時揀新設定會即時套用。漸變中途按暫停，會連當時嘅天氣／光色一齊凍住，繼續播放先再變。

海圖會顯示路線、鏡頭方向同各個景物。將滑鼠移到標記上可以睇名；點一下就追蹤。手機觸控嘅命中範圍較寬，細畫面會容易點啲。

## 明信片、天際線同存檔

### 保存 PNG

按 **P** 會即時截取當前景色，包括目前嘅放大倍率，並加上路線、時間同 skyline seed。按 **Save PNG** 會喺本機下載圖片；關閉預覽後返到原本嗰一刻，延續開預覽前嘅播放狀態。

明信片唔會代替任務快門，亦唔會自動交相。自由影風景同攝影任務可以分開使用。

### 再訪同一個天際線

**New skyline / G** 會用下一個 seed 生成城市，保留你當前鏡頭位置。

想再開同一個城市，可以喺檔案地址保留例如：

```text
index.html#seed=852
```

原本 `index.html?seed=852` 格式亦繼續支援。Seed 可以係 0 至 4,294,967,295 之間嘅整數。同一 seed 會重現同一組城市布局；船隻位置則由海港時間決定。

### 進度儲喺邊？

集印最佳成績、目前任務同挑戰最高分會嘗試儲喺瀏覽器嘅 `localStorage`。**本地檔案模式可能被瀏覽器拒絕儲存**；遇到呢種情況，遊戲照玩，進度會留喺今次開住嘅頁面，關閉或重新載入後可能消失。

換瀏覽器、用私人視窗、移動資料夾、換電腦或清除瀏覽資料，都唔保證會保留之前嘅進度。Seed 地址只重現天際線，唔包含你嘅印章或最高分。

遊戲唔會將相片、進度或者操作資料傳送出去。

## 上一輪改善咗乜

原版已經有豐富嘅海港模擬，但缺少完成目標、即時取景回饋同有節奏嘅新手引導。今次保留原有場景同所有觀景功能，補上六枚集印同限時夜攝兩個玩法，令睇景、等事件、調鏡頭變成有目的嘅操作。

操作方面，拖曳由固定「每個像素轉幾多角度」改成跟畫面大小、視角同倍率換算；一般追蹤轉鏡更快，大角度轉向仍然慢慢過渡。新增滾輪分級縮放，並擴大觸控海圖標記嘅可點範圍。

畫面方面，沿用原有 WebGL 管線，在最後合成時輕量柔化高對比邊緣，並調整 bloom 疊加，讓光亮鐘面同霓虹盡量保留原本嘅暖色。冇加入外置素材或新渲染套件，亦唔承諾任何指定裝置一定達到 60 fps。

## 開發同驗證

### 跑自動測試

遊戲唔需要 Node.js。只有想檢查程式時，先喺 project 資料夾用 Node.js 執行：

```sh
node tests/run.js
```

**實景維港版檢查：202 項自動測試全部通過，0 失敗、0 跳過。當時保留咗原有 147 項，加入 55 項實景測試。**

測試只用 Node 內置 test runner，唔需要 `npm install`。亦可以單獨跑鏡頭輸入測試：

```sh
node --test tests/input.test.js
```

測試覆蓋 seeded 城市、模型幾何、船隻同車廂清距、鏡頭連續性、時間邊界、不同尺寸／倍率拖曳、集印條件、挑戰計分、存檔失敗、頁面事件、明信片同圖像環境恢復。記錄型 WebGL 替身會檢查 buffer、uniform、倒影同 bloom pass 次序。

新增測試另覆蓋真實座標投影同等比尺、道路轉彎接駁、陸地及航道幾何、地標模型、日照與潮位資料、海面與船身同步、停泊／午夜邊界、渡輪折返鏡頭、直向螢幕取景、遮擋判定、兩個模式之間嘅狀態恢復，以及頁面控制、署名同離線資源載入。

七組 GLSL 程式已經喺系統嘅 Mesa OpenGL ES 2.0 完成 14 個 shader 階段編譯及連結檢查。亦用本輪實際模型、鏡頭同渲染參數做咗 **12 個實景鏡位、168 次繪圖呼叫嘅原生離屏畫面檢查，0 個 GL 錯誤**，覆蓋六個地標、兩岸、鳥瞰、夜景同渡輪來回。呢輪畫面檢查促成咗道路轉角接縫、中銀導覽被遮擋、中環鏡頭撞船同停泊船尾浪嘅修正。

原生離屏檢查唔係瀏覽器截圖：Canvas 文字紋理用本機字體重現，字形、光暈同邊緣覆蓋會有差異。驗證輔助程式只喺開發環境運行，冇放入遊戲，亦冇成為使用者需要安裝嘅 dependency。

**本次工作環境未能完成真實瀏覽器內嘅手動遊玩、介面視覺同效能驗證。** 自動測試同 shader 編譯通過，唔應解讀成已實測所有手機／Windows GPU；實際畫面同速度仍然視乎瀏覽器及裝置。

### 檔案分工

| 檔案 | 用途 |
| --- | --- |
| `index.html`、`style.css` | 介面、操作控制、教學同版面。 |
| `js/app.js` | 頁面事件、播放循環、輸入、玩法同渲染整合。 |
| `js/journey.js` | 集印、取景判定、限時挑戰、計分同安全讀寫存檔。 |
| `js/experience.js` | 任務冊、教學、取景提示、結果同介面回饋。 |
| `js/real-data.js` | 已裁切嘅政府道路、岸線、碼頭點、地標資料同米制座標投影。 |
| `js/real-conditions.js` | 固定日期嘅香港時間、太陽、潮位同氣候情景。 |
| `js/real-world.js` | 真實岸線、道路、六個地標、原創招牌同渡輪模型。 |
| `js/real-tour.js` | 實景鏡頭、渡輪航程、取景、地標手記同獨立存檔。 |
| `js/flight.js`、`js/lookouts.js` | 路線、鏡頭、倍率、景物追蹤同事件。 |
| `js/renderer.js`、`js/shaders.js` | WebGL 畫面、倒影、水面、bloom 同最後合成。 |
| `js/chart.js`、`js/postcard.js` | 海圖互動同 PNG 明信片。 |
| 其餘 `js` 模組 | 數學、模型、程式紋理、城市、船隻、電車、纜車、潮汐、燈陣、吊機、燈塔同鐘樓。 |
| `tests` | 原有同新增嘅自動測試及測試用替身。 |
| `SOURCES.md`、`THIRD_PARTY_NOTICES.md` | 真實資料來源、版本、近似範圍同適用署名／使用條件。 |

## 如果開唔到

- **只見到錯誤提示**：確認已經解壓縮全部檔案，冇將 `index.html` 單獨搬走；瀏覽器需要 JavaScript、WebGL 同硬件加速。
- **畫面太慢**：先縮細視窗，或者退出全螢幕。原有自適應解析度會按持續負載調整畫質；暫停亦可以慢慢取景。
- **圖像連線中斷**：頁面會顯示提示；瀏覽器恢復圖像環境後會嘗試重建場景。
- **影相唔計**：睇即時提示，確認係正確目標、鏡頭已停定、取景大小合適，同任務事件條件已滿足。挑戰暫停中要先繼續播放。
- **舊進度唔見咗**：檢查係咪換咗瀏覽器／路徑、使用私人視窗或者清除過本地資料；存檔失敗唔會阻止你繼續玩。

## Round 1 (Codex)

**旺角夜更 · Mong Kok Night Shift.** Double-click `index.html`, choose **旺角夜更**, and drive a cream-and-red public light bus through Kowloon. Board passengers at Mong Kok East, Tung Choi Street and Langham Place on a 777 m run. The road steers the bus. Hold **↑ / W** to accelerate, release to coast, hold **↓ / S** to brake, then press **Space** inside the amber bay. The three pedals also accept touch. **V** changes between the chase camera and the district overview. **P** pauses, and **Enter** starts, resumes or retries a shift.

Practice has unlimited time and progressively tighter bays. Express gives you **95 seconds**. Each stop earns up to 100 points for stopping near the centre. Missing a bay puts the next attempt 38 m back and costs 12 points on that stop. Express also charges five seconds per retry and awards one point per whole second left when the final doors open. The street map, braking cues, opening door, boarding passengers and stop-by-stop score sheet show how each approach went. Each difficulty keeps its own personal best when local storage is available.

**Map data (c) OpenStreetMap contributors**, licensed under the Open Database License. The supplied `data/osm-mong-kok.js` already projects coordinates into metres around **22.318151° N, 114.170399° E**, with east along +X and south along +Z. Its 1,176 road records provide street and footpath alignments. The route stitches mapped segments of Luen Wan Street, Yim Po Fong Street, Argyle Street and Shanghai Street, with rounded turns in the left-hand lane.

All 1,071 building records contain a single repeated coordinate. The scene fits estimated footprints to those anchors, clipping them against adjacent roads and neighbouring buildings. Coincident anchors share a model. The extract supplies 724 height values, including **255 m** for Langham Place Office Tower. Missing heights, the station canopy, shop signs and bus stops are modelled estimates. The service and timetable are fictional.

The shift opens at **17:33 HKT** on 26 November 2026. The harbour chapter’s Hong Kong Observatory solar model sets the dusk light around the **17:38** sunset. Headlamps illuminate the road, brake lights brighten under braking, and windows and shop signs stand out as daylight fades. The harbour field book now offers the next uncollected landmark after each stamp and a connection to Mong Kok after the sixth.

The district uses a single static mesh of **28,544 triangles**, one local sign atlas and reusable vehicle and passenger meshes. The opening frame takes **seven draw calls** including the sky. The game adjusts render resolution under sustained frame pressure. Hardware frame rate requires measurement on a player’s device.

**Node verification passed all 219 tests.** Run `node tests/run.js` for the original 202 tests and 17 new tests covering the route, building envelopes, corner visibility, stopping physics, scoring, keyboard and touch controls, the six-stamp harbour connection, context recovery and WebGL draw budgets.
