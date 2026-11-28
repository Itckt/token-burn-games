(function (root) {
  "use strict";
  const common = typeof module === "object" && module.exports;

  // All replay minutes are relative to 2018-09-16 00:00 Hong Kong Time.
  // This archive never samples the procedural storm or synthesizes station data.
  const BASE_EPOCH = Date.UTC(2018, 8, 15, 16);
  const REFERENCE_DAY = "2018-09-16", REPLAY_START = 0, REPLAY_END = 1440;
  const HKT_OFFSET = 8 * 60, MISSION_TOLERANCE = 5;
  const freeze = value => {
    if (value && typeof value === "object") {
      for (const item of Object.values(value)) freeze(item);
      Object.freeze(value);
    }
    return value;
  };
  const SOURCES = freeze({
    "hko-mangkhut-track": { id: "hko-mangkhut-track", title: "香港天文台：山竹六小時位置及強度資料",
      url: "https://www.hko.gov.hk/en/publica/tc/tc2018/six_hrly_data_mangkhut.html" },
    "hko-2018-signals": { id: "hko-2018-signals", title: "香港天文台：2018 年警告信號時間表（表 4.3）",
      url: "https://www.hko.gov.hk/en/publica/tc/tc2018/table43.html" },
    "hko-mangkhut-report": { id: "hko-mangkhut-report", title: "香港天文台：超強颱風山竹報告",
      url: "https://www.hko.gov.hk/en/publica/tc/tc2018/section3_5rpt.html" },
    "hko-mangkhut-wind": { id: "hko-mangkhut-wind", title: "香港天文台：山竹最大陣風及最高小時平均風速（表 3.5.1）",
      url: "https://www.hko.gov.hk/en/publica/tc/tc2018/table351.html" },
    "hko-mangkhut-tide": { id: "hko-mangkhut-tide", title: "香港天文台：山竹最高水位及風暴潮（表 3.5.5）",
      url: "https://www.hko.gov.hk/en/publica/tc/tc2018/table355.html" },
    "hko-2018-definitions": { id: "hko-2018-definitions", title: "香港天文台：2018 年報資料定義",
      url: "https://www.hko.gov.hk/en/publica/tc/tc2018/section1.html" },
    "hko-2018-track-units": { id: "hko-2018-track-units", title: "香港天文台：最佳路徑風速單位及平均時段",
      url: "https://www.hko.gov.hk/en/publica/tc/tc2018/section5.html" },
    "hko-sun-20180916": { id: "hko-sun-20180916", title: "香港天文台：2018 年 9 月 16 日日出日落預算",
      url: "https://www.info.gov.hk/gia/wr/201809/15/P2018091501091p.htm" }
  });
  const CATEGORY_NAMES = freeze({ "SuperT": "超強颱風", "S.T.": "強颱風", "T.": "颱風", "S.T.S.": "強烈熱帶風暴", "T.S.": "熱帶風暴" });
  const DAYLIGHT = freeze({ sunrise: 370, sunset: 1106, sourceId: "hko-sun-20180916",
    kind: "astronomical-prediction", note: "日出日落係天文預算；唔代表山竹當日實際見到陽光。" });
  const ARCHIVE_NOTE = "測站卡係天文台記錄嘅歷史極值，只對應列出時間；唔係滑桿當刻嘅連續實測。";
  const TRACK_NOTE = "實心路徑點係天文台六小時最佳路徑估算；點與點之間只作線性插值，唔係逐分鐘觀測。";
  const DISPLAY_NOTE = "地圖光色同風暴符號只作視覺示意，唔係實測風雨場或天氣預報。";

  const minuteOf = iso => (Date.parse(iso) - BASE_EPOCH) / 60000;
  function formatHKT(minute, includeDate = true) {
    if (!Number.isFinite(minute)) return "—";
    const stamp = new Date(BASE_EPOCH + (Math.round(minute) + HKT_OFFSET) * 60000);
    if (!Number.isFinite(stamp.getTime())) return "—";
    const clock = String(stamp.getUTCHours()).padStart(2, "0") + ":" + String(stamp.getUTCMinutes()).padStart(2, "0");
    return (includeDate ? stamp.getUTCDate() + "/" + (stamp.getUTCMonth() + 1) + " " : "") + clock + " HKT";
  }

  // A local subset bracketing the entire 16 September replay. Original source
  // coordinates retain their 0.1-degree precision and wind remains in m/s too.
  const TRACK = freeze([
    ["2018-09-15T00:00:00Z", "SuperT", 930, 59, 18.1, 120.7],
    ["2018-09-15T06:00:00Z", "SuperT", 945, 52, 18.5, 119.7],
    ["2018-09-15T12:00:00Z", "SuperT", 945, 52, 19.3, 118.3],
    ["2018-09-15T18:00:00Z", "SuperT", 945, 52, 19.8, 116.9],
    ["2018-09-16T00:00:00Z", "S.T.", 950, 49, 20.7, 115.1],
    ["2018-09-16T06:00:00Z", "S.T.", 950, 49, 21.5, 113.5],
    ["2018-09-16T12:00:00Z", "T.", 965, 39, 22.0, 111.7],
    ["2018-09-16T18:00:00Z", "S.T.S.", 975, 31, 22.4, 110.0],
    ["2018-09-17T00:00:00Z", "T.S.", 988, 23, 22.8, 108.6]
  ].map(([utc, category, centralPressureHpa, maxWindMS, lat, lon]) => ({
    utc, minute: minuteOf(utc), hkt: formatHKT(minuteOf(utc)), category, categoryLabel: CATEGORY_NAMES[category],
    centralPressureHpa, maxWindMS, maxWindKmh: maxWindMS * 3.6, lat, lon,
    windAveragingMinutes: 10, kind: "best-track-estimate", sourceId: "hko-mangkhut-track"
  })));

  function at(input) {
    if (!Number.isFinite(input)) return null;
    const minute = Math.max(TRACK[0].minute, Math.min(TRACK.at(-1).minute, input));
    let right = TRACK.findIndex(fix => fix.minute >= minute);
    if (right < 0) right = TRACK.length - 1;
    const upper = TRACK[right], exact = upper.minute === minute;
    const lower = exact ? upper : TRACK[Math.max(0, right - 1)];
    const fraction = exact ? 0 : (minute - lower.minute) / (upper.minute - lower.minute);
    const mix = key => lower[key] + (upper[key] - lower[key]) * fraction;
    const category = lower.category === upper.category ? lower.category : null;
    return { minute, requestedMinute: input, hkt: formatHKT(minute),
      utc: new Date(BASE_EPOCH + minute * 60000).toISOString(),
      lat: mix("lat"), lon: mix("lon"), centralPressureHpa: mix("centralPressureHpa"),
      maxWindMS: mix("maxWindMS"), maxWindKmh: mix("maxWindMS") * 3.6,
      windAveragingMinutes: 10, category, categoryLabel: category ? CATEGORY_NAMES[category] : "兩筆強度分類之間",
      categoryBefore: lower.category, categoryAfter: upper.category,
      interpolated: !exact, clamped: minute !== input, fromMinute: lower.minute, toMinute: upper.minute,
      kind: exact ? "best-track-estimate" : "best-track-interpolation", sourceId: "hko-mangkhut-track" };
  }

  const SIGNALS = freeze([
    [-1540, "1", "一號戒備", 1, null], [-460, "3", "三號強風", 3, null],
    [70, "8NE", "八號東北烈風或暴風", 8, "NE"], [460, "9", "九號烈風或暴風風力增強", 9, null],
    [580, "10", "十號颶風", 10, null], [1180, "8SE", "八號東南烈風或暴風", 8, "SE"],
    [1760, "3", "三號強風", 3, null], [2320, "1", "一號戒備", 1, null],
    [2590, "0", "所有熱帶氣旋警告取消", 0, null]
  ].map(([minute, code, label, number, direction]) => ({ minute, code, label, number, direction,
    hkt: formatHKT(minute), kind: "historical-warning", sourceId: "hko-2018-signals" })));

  function signalAt(minute) {
    if (!Number.isFinite(minute)) return null;
    let index = -1;
    for (let i = 0; i < SIGNALS.length && SIGNALS[i].minute <= minute; i++) index = i;
    if (index < 0) return { code: "0", number: 0, direction: null, label: "山竹警告未生效", minute: null,
      effectiveUntil: SIGNALS[0].minute, kind: "historical-warning", sourceId: "hko-2018-signals" };
    return { ...SIGNALS[index], effectiveUntil: SIGNALS[index + 1]?.minute ?? null };
  }

  const STATION_NAMES = freeze({ hko: "香港天文台總部", waglan: "橫瀾島", "quarry-bay": "鰂魚涌潮汐站", "tai-po-kau": "大埔滘潮汐站" });
  const OBSERVATIONS = freeze([
    { id: "hko-pressure", stationId: "hko", metric: "pressure", label: "最低瞬時海平面氣壓",
      value: 977.0, digits: 1, unit: "hPa", minute: 808, extreme: "minimum", aggregation: "instantaneous",
      aggregationLabel: "瞬時最低值", datum: "mean-sea-level", datumLabel: "海平面氣壓",
      sourceId: "hko-mangkhut-report", note: "呢個係香港天文台總部量到嘅氣壓，唔係山竹風眼中心氣壓。" },
    { id: "waglan-gust", stationId: "waglan", metric: "gust", label: "最大陣風",
      value: 220, digits: 0, unit: "km/h", minute: 614, extreme: "maximum", aggregation: "gust-peak",
      aggregationLabel: "陣風峰值；唔係平均風速", direction: "NE", sourceId: "hko-mangkhut-wind",
      note: "最大陣風 220 km/h 同最高小時平均風速 158 km/h 係唔同統計量；唔好互相代替。" },
    { id: "waglan-hourly-wind", stationId: "waglan", metric: "hourly-wind", label: "最高小時平均風速",
      value: 158, digits: 0, unit: "km/h", minute: 660, extreme: "maximum", aggregation: "hour-ending-60-minute-mean",
      aggregationLabel: "11:00 結束嘅 60 分鐘平均", averagingMinutes: 60, direction: "NE", sourceId: "hko-mangkhut-wind",
      definitionSourceId: "hko-2018-definitions", note: "平均窗結束喺整點。正文另列嘅最高 60 分鐘平均 161 km/h，唔係呢張表嘅整點小時平均。" },
    { id: "quarry-level", stationId: "quarry-bay", metric: "sea-level", label: "最高總水位",
      value: 3.88, digits: 2, unit: "m", minute: 882, extreme: "maximum", aggregation: "recorded-peak",
      aggregationLabel: "該站最高水位", datum: "chart-datum", datumLabel: "海圖基準面以上（CD）",
      sourceId: "hko-mangkhut-tide", note: "總水位以海圖基準面起計；唔係岸上水浸深度，亦唔等於風暴潮增水。" },
    { id: "quarry-surge", stationId: "quarry-bay", metric: "storm-surge", label: "最大風暴潮增水",
      value: 2.35, digits: 2, unit: "m", minute: 882, extreme: "maximum", aggregation: "recorded-peak",
      aggregationLabel: "該站最大風暴潮", datum: "astronomical-tide", datumLabel: "天文潮水位以上嘅增水",
      sourceId: "hko-mangkhut-tide", note: "2.35 m 係高過預計天文潮嘅部分；總水位係 3.88 m CD。" },
    { id: "taipo-level", stationId: "tai-po-kau", metric: "sea-level", label: "最高總水位",
      value: 4.71, digits: 2, unit: "m", minute: 754, extreme: "maximum", aggregation: "recorded-peak",
      aggregationLabel: "該站最高水位", datum: "chart-datum", datumLabel: "海圖基準面以上（CD）",
      sourceId: "hko-mangkhut-tide", note: "呢個係大埔滘潮汐站嘅水位；唔係整個大埔區嘅水浸深度。" },
    { id: "taipo-surge", stationId: "tai-po-kau", metric: "storm-surge", label: "最大風暴潮增水",
      value: 3.40, digits: 2, unit: "m", minute: 754, extreme: "maximum", aggregation: "recorded-peak",
      aggregationLabel: "該站最大風暴潮", datum: "astronomical-tide", datumLabel: "天文潮水位以上嘅增水",
      sourceId: "hko-mangkhut-tide", note: "大埔滘最大增水 3.40 m；鰂魚涌係 2.35 m，反映唔同測站有唔同結果。" }
  ].map(record => ({ ...record, stationName: STATION_NAMES[record.stationId], hkt: formatHKT(record.minute),
    kind: "historical-station-extremum", isTimeSeries: false })));

  function recordsForStation(stationId) { return OBSERVATIONS.filter(record => record.stationId === stationId); }
  function recordById(id) { return OBSERVATIONS.find(record => record.id === id) || null; }
  function readingsAt(stationId, minute, tolerance = 0) {
    if (!Number.isFinite(minute) || !Number.isFinite(tolerance) || tolerance < 0) return [];
    return recordsForStation(stationId).filter(record => Math.abs(record.minute - minute) <= tolerance);
  }
  function formatObservation(record) {
    return record ? record.value.toFixed(record.digits) + " " + record.unit + (record.datum === "chart-datum" ? " CD" : "") : "—";
  }

  const EVENTS = freeze([
    ...SIGNALS.filter(event => event.minute >= REPLAY_START && event.minute <= REPLAY_END).map(event => ({
      id: "signal-" + event.code, minute: event.minute, title: "改發" + event.label, kind: "warning", sourceId: event.sourceId, approximate: false })),
    { id: "waglan-gust", minute: 614, title: "橫瀾島最大陣風 220 km/h", stationId: "waglan", recordId: "waglan-gust",
      kind: "observation", sourceId: "hko-mangkhut-wind", approximate: false },
    { id: "taipo-level", minute: 754, title: "大埔滘最高水位 4.71 m CD", stationId: "tai-po-kau", recordId: "taipo-level",
      kind: "observation", sourceId: "hko-mangkhut-tide", approximate: false },
    { id: "closest", minute: 780, title: "約 13:00 最接近香港", kind: "narrative", approximate: true,
      description: "山竹中心約喺天文台總部南南西 100 km；時間同距離係官方報告嘅約數，唔係一筆新增精確路徑點。", sourceId: "hko-mangkhut-report" },
    { id: "hko-pressure", minute: 808, title: "天文台最低氣壓 977.0 hPa", stationId: "hko", recordId: "hko-pressure",
      kind: "observation", sourceId: "hko-mangkhut-report", approximate: false },
    { id: "quarry-level", minute: 882, title: "鰂魚涌最高水位 3.88 m CD", stationId: "quarry-bay", recordId: "quarry-level",
      kind: "observation", sourceId: "hko-mangkhut-tide", approximate: false }
  ].sort((a, b) => a.minute - b.minute).map(event => ({ ...event, hkt: formatHKT(event.minute) })));

  const TASKS = freeze([
    { id: "pressure-record", recordId: "hko-pressure", title: "01 · 九龍低壓紀錄",
      goal: "搵到九龍市區 977.0 hPa 嘅最低瞬時海平面氣壓紀錄，選對測站，再將時間軸移到記錄時刻。",
      hint: "查香港天文台總部嘅資料卡，留意最低氣壓發生時間。可以按「跳到記錄時刻」。" },
    { id: "island-gust", recordId: "waglan-gust", title: "02 · 離島陣風紀錄",
      goal: "喺香港南面離島搵最大陣風 220 km/h 嘅記錄，選對測站同發生時間；唔好同小時平均風速混淆。",
      hint: "橫瀾島卡有陣風同小時平均兩個數值；今次要揀陣風發生嘅 10:14。" },
    { id: "harbour-water", recordId: "quarry-level", title: "03 · 維港總水位",
      goal: "喺港島東岸搵最高總水位 3.88 m CD 嘅記錄，選對測站同時間，並比較 2.35 m 風暴潮增水。",
      hint: "查鰂魚涌潮汐站；總水位由海圖基準面量起，風暴潮係高過天文潮嘅部分。" }
  ]);

  function createMission() { return { status: "active", round: 0, score: 0, results: [], feedback: "" }; }
  function currentTask(session) {
    if (!session || session.status === "complete") return null;
    const task = TASKS[session.round];
    return task ? { ...task, record: recordById(task.recordId), toleranceMinutes: MISSION_TOLERANCE } : null;
  }
  function submitMission(session, stationId, minute) {
    if (!session || session.status !== "active") return { accepted: false, passed: false, advanceable: false,
      code: "inactive", message: "請先睇回饋，再去下一項觀測。" };
    const task = currentTask(session);
    let code, message;
    if (!task || !Object.prototype.hasOwnProperty.call(STATION_NAMES, stationId)) {
      code = "invalid-station"; message = "先喺地圖或者測站按鈕選一個有歷史紀錄嘅站。";
    } else if (!Number.isFinite(minute) || minute < REPLAY_START || minute > REPLAY_END) {
      code = "invalid-time"; message = "請將時間軸留喺 2018 年 9 月 16 日嘅回放範圍。";
    } else if (stationId !== task.record.stationId) {
      code = "wrong-station"; message = "呢個站未符合今次目標。再比對測站資料卡入面嘅量度種類、數值同位置。";
    } else if (Math.abs(minute - task.record.minute) > MISSION_TOLERANCE) {
      code = "wrong-time"; message = "測站揀啱咗。請將時間軸移到 " + task.record.hkt + " 附近，再核對一次。";
    } else {
      const record = task.record;
      message = "核對成功：" + record.stationName + "喺 " + record.hkt + " 錄得" + record.label + " " + formatObservation(record) + "。";
      if (record.id === "quarry-level") message += "同一時刻風暴潮增水係 2.35 m；兩個數值用唔同基準。";
      session.results.push({ round: session.round, recordId: record.id, stationId, minute: record.minute, points: 100 });
      session.score += 100;
      session.status = "feedback";
      session.feedback = message;
      return { accepted: true, passed: true, advanceable: true, code: "verified", message, record, points: 100 };
    }
    session.feedback = message;
    return { accepted: code !== "invalid-station" && code !== "invalid-time", passed: false,
      advanceable: false, code, message, points: 0 };
  }
  function nextMission(session) {
    if (!session || session.status !== "feedback") return false;
    if (session.round + 1 === TASKS.length) session.status = "complete";
    else { session.round++; session.status = "active"; session.feedback = ""; }
    return true;
  }
  function missionSummary(session) {
    return { status: session.status, completed: session.results.length, rounds: TASKS.length,
      score: session.score, maxScore: TASKS.length * 100, finished: session.status === "complete",
      title: session.status === "complete" ? "山竹歷史觀測員" : "歷史核對進行中",
      results: session.results.map(result => ({ ...result })) };
  }

  const api = { REFERENCE_DAY, REPLAY_START, REPLAY_END, BASE_EPOCH, MISSION_TOLERANCE,
    SOURCES, DAYLIGHT, TRACK, SIGNALS, OBSERVATIONS, EVENTS, STATION_NAMES, TASKS,
    ARCHIVE_NOTE, TRACK_NOTE, DISPLAY_NOTE, formatHKT, at, signalAt, recordsForStation, recordById, readingsAt, formatObservation,
    createMission, currentTask, submitMission, nextMission, missionSummary };
  if (common) module.exports = api;
  else (root.Isobar ||= {}).historyCase = api;
})(globalThis);
