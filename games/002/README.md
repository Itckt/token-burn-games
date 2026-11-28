# Slipwake · 西環實景貨場 — Sai Wan Edition

**解壓成個 ZIP，雙擊 `index.html` 就可以玩。** 沿用原本 plain JavaScript + WebGL，唔需要安裝套件、啟動 server、build，亦唔需要上網。

以上一版 Harbour Edition 為基礎，今輪加入真實西環地理、香港氣候同太陽方向。新手可以先撳 **「新手熱身」**；熟手照舊按 Enter、WASD 或點場地直接開局。

- [圖文式開場指南](START_HERE.html)（本機瀏覽器打開）
- [廣東話玩法指南](PLAY_GUIDE_HK.md)
- [實景參考資料、資料日期與改編界線](SOURCES.html)（本機瀏覽器打開）
- [OSM 資料抽取、投影與授權](data/README.md)
- [五大弱點、修正及改動清單](CHANGELOG_HK.md)
- [測試紀錄與驗證範圍](QA_REPORT.md)

## 今次更新

### 真實西環岸線同街道

場景以 **西區公眾貨物裝卸區西南岸段** 為基礎。使用 OSM 原始節點建立連續岸地、城西道、干諾道西天橋同道路交匯；海在西北側，陸地在另一邊。上一版虛構唐樓同 KOWLOON 招牌移除，換成符合場地嘅岸牆、繫纜柱、輪胎護舷、流動吊機、躉船、叉車同篷貨。機械都係原創程序幾何，冇複製照片貼圖。

大堂撳 **「望闊啲」** 可以睇道路、天橋同堅尼地城游泳池嘅地理關係；開始正式局或教學會返回原本近鏡。撳 **G／「實景地圖」** 可選八個位置，睇真實比例、經緯度、距離同來源。細視窗可以撳 **「放大地圖」**，捲動睇路名；轉揀地點會自動置中，頂部亦有返回掣。全圖另外包括豐物道、西祥街北、西區副食品批發市場、屈地街電車廠、青洲岸線、燈塔同山頂標記。

### 真實時間、氣候參考、兩種日照

大堂可以揀 **「午飯鐘 12:00」** 或 **「收工前 16:30」**，日期固定 **2026-11-26，香港時間 UTC+8**。太陽方向按 USNO／NOAA 公式、場景經緯度同真北方位計算，會改變光源、靜態陰影、海面同霧色；玩家電腦時區唔會影響設定。

兩個 preset 共用香港天文台 **1991–2020 十一月平均**：氣溫 **22.2°C**、相對濕度 **72%**、雲量 **58%**、**月總雨量 39.3 mm**、盛行東風 **090°／9.9 km/h**。水紋順東風由東向西移動。呢啲係氣候參考，**唔係當日實測或預報**；雨量唔當成即時雨勢，色調同波浪屬美術演繹。

### 比例同原創部分

地理背景 **2 米／遊戲單位**；原有對戰區仍係 **27.4 × 16.3 遊戲單位**，即地圖上嘅 **54.8 × 32.6 米設計切片**。人物、掩體、設備擺位同建築未標註嘅高度屬風格化改編。實景圖用北向上及米制比例尺；雷達另加真北指示。原有 East／West／North 場區名稱保留作遊戲名稱，唔代表現實地理方向；青綠隊攻場地右面閘口。

正式局原有四模式、三分鐘規則、角色、戰術牌組、回放、六步安全教學、碼頭連攜、手感修正同離線開啟方式全部保留。換日照唔會重設比分、角色或牌組；打開實景手冊會暫停比賽。

## 真實資料與署名

**© OpenStreetMap contributors**

地理資料由 OpenStreetMap 官方 API 取得，快照日期 **2026-11-26**，包括 64 段道路、7 個路名、9 個地標，以及 724 個完整引用嘅 OSM elements。物件 ID、版本、時間、原始座標同取得網址保留喺 [原始資料檔](data/osm-western-source.json)。

原始抽取及 `src/site-data.js` 內嘅衍生地理資料以 [Open Database License（ODbL）1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。完整可機讀資料隨 ZIP 提供，詳情見 [授權聲明](data/LICENSE-OSM.txt) 及 [OSM copyright](https://www.openstreetmap.org/copyright)。遊戲畫面亦持續顯示 **© OpenStreetMap contributors**，可點開本機來源頁。

其他參考：海事處 **2021MAR004 泊位圖**、政府電影場地資料、路政署 **H 2206D 街名牌**、政府堅尼地城游泳池資料、天文台氣候平均／2026 年天文月曆、USNO 太陽座標公式同 NOAA 太陽方位公式。每項資料點樣用、有幾準同邊啲係改編，均列喺 [SOURCES.html](SOURCES.html)。

**冇用 Google Maps／Street View 圖像，冇地圖圖磚、外部 library、CDN、網頁字體下載或 build step。** 遊戲無執行期網絡請求；只有主動打開來源頁嘅外部連結先需要網絡。

## 測試

```sh
node tests/run.js
```

已用 Node.js **24.22.3** 跑過 **230 項測試，全部通過**，包括上一版全部 194 項，以及今輪新增 36 項地理資料、太陽模型、地圖、介面流程、渲染資源及水紋方向測試。交付驗證範圍見 [QA_REPORT.md](QA_REPORT.md)。冇新增任何 npm dependency；玩遊戲唔需要 Node.js。

另以現有 **Mesa llvmpipe／EGL** 真正編譯 GLSL 同光柵化場景，並檢查午間、黃昏同概覽四張畫面。已修正在低角度陽光下出現嘅陰影條紋同陰影貼圖取樣精度；較遠背景採簡化陰影，保留方向光及環境光。呢個係軟件圖形驅動驗證，唔代表完成各款實體顯示卡或 Windows 瀏覽器嘅效能測試。**正式遊戲只載入原生 WebGL renderer；測試替身只留喺 tests，臨時 QA 預覽頁同錄製工具不隨 ZIP 交付。**

---

## 原版說明與歷次功能紀錄

以下保留原版 README，Round 2–4 內嘅測試數字係當時歷史紀錄；目前總數以本頁上方為準。

# Slipwake · Relay Yard

An original, offline 3v3 arena brawler built with plain JavaScript and raw WebGL. You pilot Coilrunner, the teal runner with the amber ring. Two bot crewmates fight alongside you against three coral rivals on a floating freight deck. The Kowloon Tong campus crew has the yard for one lunchtime scrim.

## Play

Keep `index.html`, `styles.css`, and the `src` folder together. **Double-click `index.html`** in a desktop browser with WebGL enabled. All code, geometry, shaders, and sounds come from local files. The game runs directly from disk with a keyboard and mouse.

Pick a mode, then choose **Deploy**, press **Enter**, move with **WASD**, or left-click the deck to start. **Team skirmish** is the default and plays to **12 knockouts**. **Relay run** plays to **3 core deliveries**. In **Signal shift**, hold a rotating station to earn **30 signal points**. In **Freight tug**, escort a rail cart to score **2 hauls**. After **three minutes**, the higher score wins and equal scores draw.

From the result screen, **Tactical replay** shows the round on a map with a time slider. **Play again** starts a fresh round in the same mode. **Choose mode** returns to deployment, where **Edit deck** lets you equip three tactics.

| Control | Action |
| --- | --- |
| W A S D | Move up, left, down, and right relative to the screen. |
| Mouse | Aim at the deck or directly at a rival. |
| Left mouse button | Click for one pulse-driver shot. Hold for repeated fire. |
| Right mouse button | Mark a rival for both crewmates to focus. Right-click away from rivals to cancel. |
| Space | Slip dash in your movement direction. Standing still sends you along your aim. |
| E | Release an arc pulse that damages and pushes nearby rivals. Cover blocks both attacks. |
| F | Raise the return vane just before a bolt hits. You can also click its tile beneath your health. |
| 1 or 2 | Play the card in that hand slot. You can also click its tile. |
| R | Mark open deck under the cursor for your crewmates to rally. Move the pointer off the arena to call them to you. |
| Q | Pass the relay core toward the pointer. The dashed line previews the first catch or obstacle. |
| C | Open or close the six-runner crew sheet. A live round pauses while you read it. |
| Esc | Pause or return to the yard. The pause menu also offers a restart. |
| ? or / | Open or close the field guide. |
| M | Toggle sound. Sound starts muted. |

Cargo, vents, and barriers block shots and pulses. A slip dash can dodge an incoming bolt, but stops at cover. The ability tiles count down until each skill is ready again. A knocked-out runner returns to their team's bay after **3.2 seconds** with full health and a **1.25-second shield**. On the radar, circles mark teammates, diamonds mark rivals, and the amber ring marks you.

Switching away pauses a live match. If the graphics context reconnects, the same round waits in the pause menu. If WebGL is unavailable, the page displays recovery instructions.

## Run the tests

From this folder, run the following command with Node.js. The suite was verified with the already-installed Node **22.22.3**.

```sh
node tests/run.js
```

The runner uses Node's built-in test library in a single process. It needs no packages, server, browser, display, or network connection. The tests cover projection and picking, mesh winding and normals, navigation routes, swept collisions, damage, cooldowns, respawns, win conditions, particle lifetimes, and complete seeded bot matches.

Integration tests load the real HTML and scripts into a Node VM. They drive keyboard and pointer events, advance an animation clock, and check the HUD, sound controls, pause, rematches, and graphics recovery. A recording WebGL test double checks shader structure, matching varyings, uniforms, vertex-buffer bounds, and draw calls. GPU shader compilation, rendered appearance, and hardware frame rate require a WebGL device.

## How it works

- `src/math.js` handles column-major matrices, ray projection, vector operations, and swept intersection tests.
- `src/arena.js` supplies the layout shared by the meshes, collision rules, radar, and bot navigation grid.
- `src/game.js`, `src/controls.js`, and `src/effects.js` implement the fixed 60 Hz simulation, buffered inputs, and bounded particle effects. A seeded random generator makes matches reproducible for tests.
- `src/mesh.js` and `src/art.js` build the runners, cargo court, crane, and harbour scenery from triangles.
- `src/renderer.js` draws the lit arena, animated water, and particles through a damped overhead camera. Static meshes and the sun shadow map are built once per graphics context. Particle effects share one draw batch, and the render resolution is capped.
- `src/pickup.js` checks which runners can claim an objective. `src/relay.js`, `src/signal.js`, and `src/supply.js` apply the rules for cores, stations, and crane drops.
- `src/hud.js` and `src/hud-art.js` draw the live displays. `src/menus.js` builds the field guide, deck editor, crew sheet, and results. `src/client.js` handles input, optional synthesized audio, and the animation loop.

The pure logic files expose CommonJS exports to Node and share a small namespace when loaded as classic scripts by the local HTML page.

## Round 2

### Relay run

Pick up the gold core at midfield and carry it through the opposing gate. Your crew attacks east. The gold hexagon on the radar follows the core, and chevrons on the deck point a player carrier toward the gate. Bots escort their carrier and intercept the other crew’s.

Both crews in pickup range contest the core. Shielded and dashing runners sit out the pickup. A carrier can fire and play cards, moves at 82% speed, and regains the dash after releasing the core. A knockout drops it on the spot. Either crew can recover it after half a second, and an unattended core returns to midfield after eight seconds. Make a personal delivery in the final five seconds for the campus crew’s **Deadline delivery** callout.

### Tactic deck

Both modes start you with two cards in hand, one in reserve, and four energy. One energy returns every three seconds up to a total of six. A successful play draws the reserve into the slot you used and sends the played card to the back.

| Card | Energy | Effect |
| --- | --- | --- |
| Fork coil | 3 | Fire three 18-damage bolts in a fan along your aim. Your pulse driver keeps its own firing rhythm. |
| Patch reel | 2 | Restore up to 32 health to yourself and each nearby crewmate in sight. If nobody needs a repair, you keep the card and energy. |
| Catch net | 3 | Anchor a field at your feet for 3.2 seconds. It catches hostile bolts at the rim, lets friendly shots through, and leaves arc pulses in play. |

### Crew rallies

Press **R** to send both crewmates to the mint pennant for six seconds. They route around cargo and keep firing on the way. A new valid order moves the flag. A teammate carrying the core keeps heading for the goal. The flag appears on the radar and the control hint counts down its lifetime.

### Simulation and verification

Bot targeting and steering now live in `src/bots.js`. The core and card rules live in `src/relay.js` and `src/deck.js`. Fork coil and the pulse driver share swept projectile collisions. The core and gates use cached meshes, while the rally flag, catch net, and new particle effects share the existing draw batch.

The Node suite grew from **50 to 82 tests**. It covers contested pickups, goal-line knockouts, card exchanges, repairs behind cover, net expiry during a bolt crossing, and both crewmates reaching a rally around cargo. Regression tests cover a bot pinned at a corner, unequal shield and respawn timing, and a quick click losing its original aim. The page tests also exercise mode selection, the hand and energy display, rematches, and context recovery with a live core and net.

## Round 3

### Crane supplies

In all three modes, watch for a boxed cross on the radar. The first crane signals 15 seconds into play and lowers a blue crate over the next three seconds. Walk into its ring to restore up to **35 health** and gain **28% movement speed for five seconds**. The boost works while carrying the core. A knockout ends it.

A crate stays on deck for ten seconds. Both crews in range contest it. Once the ring clears, the closest eligible runner collects it. The hoists alternate every 28 seconds, even if somebody collects early. One nearby wounded bot from each crew can break off for supplies. A rally takes priority and a core carrier keeps running for the gate.

### Focus fire and the crew sheet

Right-click a rival to call the target for **five seconds**. Amber brackets on the radar and a tag over the runner identify the mark. Both crewmates aim at that rival while following their movement orders. Right-click a different rival to change targets, or right-click clear space to cancel. Cover still blocks their shots.

Press **C** or choose **Crew sheet** below the radar to see both teams' knockouts, assists, deaths, damage, and repairs. The last column tracks crates in skirmish, deliveries in relay, and points each runner helped secure in Signal shift. The result menu keeps the final sheet available.

You earn an assist when a crewmate knocks out a rival you damaged in the past six seconds or finishes your active focus target. Each helper gets one assist per knockout. Three assists in a skirmish earn a small nod to campus group projects.

### Stations, passes, and custom decks

- **Signal shift** moves between Midships, North slip, and South slip every 18 seconds. One uncontested second earns one team point. An empty or contested ring clears partial progress. The next site lights up four seconds before the change. Both outer circles now fit entirely on walkable deck.
- **Relay passing** gives the carrier an eight-unit throw on **Q**. Teammates can catch it, rivals can intercept, and a missed throw leaves a loose core. Bots look for a clear forward pass under pressure. A catch inside the opposing gate counts at the horn.
- **Edit deck** sets both hand slots and the reserve from five original cards. **Bank lens** costs three energy and sends a 34-damage bolt off one wall. **Haul line** costs two and pulls the first exposed rival toward you. A failed pull keeps the card and energy. Equipped decks carry across modes and rematches for the current session.

### Fixes and verification

Core pickups, station control, and supplies now share eligibility and contest checks. Swept bolts and passes respect the instant a shield or dodge ends within a tick. The renderer reuses one crate mesh and draws the crane cables, landing marks, orders, and particles in the existing effects batch.

Run `node tests/run.js` for all **130 tests**. The Node suite covers crate timing and bot detours, focus calls while firing, assist windows, crew-sheet navigation, deck editing, ricochets, interceptions, and last-tick deliveries. The offline page tests also check that the supply mesh stays cached and that graphics recovery preserves an active speed boost.

## Round 4

### Freight tug

Walk into the ring around the rail cart to push it toward the **east depot**. A second and third escort each add speed. One rival in the ring can stop the whole crew. An empty cart stays put, and rivals with sole control take it west. The freight gauge shows direction, distance to the depot and escort count. Twin rails mark the route on the radar.

Each docking scores one haul. Every eligible crewmate in the ring at docking gets credit on the crew sheet. After two seconds the cart returns to midfield for the next run. First to **two hauls** wins. Bots take separate escort positions around the cart, which carries a pair of insulated lunch tins for the Kowloon Tong canteen run.

### Return vane

Press **F** for a **0.3-second** window. Any hostile bolt that hits Coilrunner during that window reverses along its incoming path. It keeps its damage and remaining flight time, so a close-range return can knock out the shooter. The violet trail identifies a returned bolt, and its damage counts toward your stats.

The vane recharges in **four seconds**. You can move, fire and play cards while it is raised. A dash folds it immediately. Arc pulses still reach you, and a spawn shield absorbs incoming bolts until it expires.

### Tactical replay

Choose **Tactical replay** on the result screen to review the whole round. The map shows six numbered runners, their health, the objective, the score and two seconds of movement trails. **Play** runs the tape. Drag the time slider or focus it and use the arrow keys to move one second at a time. **Previous play** and **Next play** jump to knockouts, returns, catches, deliveries, station scores and shifts, or freight dockings. Plays on the same tick share one stop.

The recording stays in memory for the current round. Switching away pauses playback. **Esc** or **Back to result** returns to the final score, and a rematch starts a fresh recording.

### Timing and verification

Freight and signal control now credit only the portion of a tick during which each escort is eligible. A shield expiring exactly at the horn can change who occupies the ring without adding hold time or cart travel. The live HUD and replay share the radar drawing code and the same ordered stream of match events. The renderer uploads the trolley and rails once per graphics context.

Run `node tests/run.js` for **163 tests**, including **33 added in Round 4**. They cover partial-tick contests, docking at the horn, bolt returns after a ricochet, replay seeking across knockouts and respawns, keyboard navigation, and recovery of a finished tape after graphics interruption.

## Round 1 (Codex)

**西環空郵 / Harbour Post** is a solo courier run alongside the four crew matches. Double-click `index.html`, choose the cream postal ticket and select **起飛 · Launch**. Deliver three parcels before the shift ends. The drone follows Shing Sai Road and Connaught Road West past Kennedy Town Swimming Pool, signal H273 and Whitty Street Tram Depot. The last delivery is **840 m** from launch.

| Flight control | Action |
| --- | --- |
| A / D or ← / → | Choose the left or right flight lane. The drone holds that lane through bends. |
| W / S or ↑ / ↓ | Hold to boost or brake. The on-screen buttons toggle the same controls. |
| Space or the Post button | Hand off a parcel inside its amber gate. A missed gate holds the drone so you can change lanes and finish the handoff. The clock keeps running. |
| Esc or ? | Pause for the flight controls, resume, retry or return to the yard. |

**Regular** allows 88 seconds and a 9 m window on either side of a delivery. **Express** allows 51 seconds and 5 m. Nine mint rings can restore three seconds of boost apiece, up to a six-second charge. A handoff near the centre of the gate restores another two seconds. Three clean handoffs earn the gold postmark. The receipt records each delivery time and keeps the fastest successful run for each shift for the current session.

**(c) OpenStreetMap contributors**. The 17 connected, one-way road sections come from the bundled 2026-11-26 extract. Flight distances use the original WGS84 nodes projected into local metres. The 3D district draws all 64 road ways, with the 336 display vertices simplified to 200 using a 0.65 m tolerance and shared junctions retained. The market, pool and cargo office use their mapped building footprints. The depot uses its mapped site boundary. [Source extract](data/osm-western-source.json) · [Geographic data licence](data/LICENSE-OSM.txt)

The office has one tagged storey, modelled at 3.5 m. The market roof height of 10 m and pool crown of 14.4 m are visual estimates. The postal gates, equipment and flight altitude are game design. The 14,673-triangle district and its shadow map load when the postal ticket opens and are reused during flight.

The **3v3 對手** selector sets rival reaction time, aim and firing cadence across the four arena modes. The scoreboard calls out match point and the final fifteen seconds. Moving runners cast shadows along the selected Hong Kong sun direction, and sunlight glints off the wind-driven harbour water.

Run `node tests/run.js` for the full suite. **All 249 tests passed on Node 22.22.3**, including the 230 earlier cases. The 19 new tests cover source-way continuity, metre distances, street simplification, building meshes, delivery timing, difficulty, complete flights, graphics recovery and draw budgets. The time-zone regression now checks three actual host time zones in one Node process. Verification for this round used Node only. Hardware frame rate remains unmeasured.

## Round 1 (API)

Finished the interrupted **西環引水 / Berth Pilot** ticket. The page referenced a missing `src/pilot-ui.js`; the launch model and mooring simulation existed, but the ticket had no working session. Keep `pilot.css` beside `styles.css` and double-click `index.html` as before.

Choose the blue ticket and **開船 · Cast off**. From off **WD-04**, call at **WD-06 → WD-13 → WD-24**. Start with **Practice** (no deadline); **Timed** gives 80 seconds, a smaller berth box, and tighter speed and heading limits. The watch log records the time of each successful call.

- **W/S** ahead/astern, **A/D** port/starboard; arrow keys also work. On-screen controls toggle so a single pointer can operate both throttle and helm.
- Follow the water chevrons. The chart is **north-up**; the small steering pointer is **bow-relative**. At the headland, follow the turning mark rather than pointing straight through the quay.
- Slow down inside the bracket, turn parallel to the quay in either direction and hold **Space** for **1.2 continuous seconds**. The prompt distinguishes braking, aligning and tying. **Esc** or **?** pauses with the controls at hand.

The berth positions and the water outline (way **912162259**) use the bundled Western District Public Cargo Working Area data, **© OpenStreetMap contributors · ODbL 1.0**. The instrument converts simulation metres per second to knots using **1 nautical mile = 1,852 metres**, and reports heading relative to true north. The turning mark, nine-metre offshore target offsets, braking distance hint and approach tolerances are game design, **not navigation advice**.

The watch shares Harbour Post’s lazy district and lighting resources, uses the existing fixed-step clock, and caches the chart background. Switching tabs or losing graphics clears held controls and stops the watch until resumed. Returning to the ticket preserves the selected 3v3 match and deck. No network calls, new libraries or changes to the geographic extract.

`node tests/run.js` includes `tests/pilot.test.js` for source positions and bearings, mooring at the deadline, a driven first call, isolated controls, pause/recovery, retry, resource reuse and the final log.
