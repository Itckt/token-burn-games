(function (root) {
  "use strict";
  const common = typeof module === "object" && module.exports;
  const drift = common ? require("./drift.js") : root.Isobar.drift;
  const ui = common ? require("./ui.js") : root.Isobar.ui;

  function mount({ get, all, listen, state, schedule, origin, place, showMap }) {
    const choices = all("[data-horizon]"), summary = get("drift-summary"), result = get("drift-result");
    const release = get("drift-release");
    let horizon = 30;

    function selectHorizon(minutes) {
      if (choices.some(choice => Number(choice.dataset.horizon) === minutes)) horizon = minutes;
      for (const choice of choices) choice.setAttribute("aria-pressed", String(Number(choice.dataset.horizon) === horizon));
    }

    function show(route) {
      state.drift = route;
      result.hidden = !route;
      if (!route) {
        summary.textContent = "按釋放時嘅風場，推算氣流粒子嘅路線。";
        schedule();
        return;
      }
      const launch = route.launch;
      const travel = route.reachedEye ? route.elapsed.toFixed(1) + " min 後進入風眼周圍 1 km" :
        route.minutes + " min 後 · 距離風眼 " + route.endKm.toFixed(1) + " km";
      summary.textContent = "T+ " + ui.clock(launch.time) + " · 釋放時模擬強度 " + launch.signal + " · " +
        "移動咗 " + route.distanceKm.toFixed(1) + " km · " + travel;
      schedule();
    }

    function plot(launch) { show(drift.trace(launch, horizon)); }
    function clear() { show(null); }

    function restore(route, minutes) {
      selectHorizon(minutes);
      // Preserve the captured route itself: restoring must not integrate it
      // again against the task's weather or the most recently selected time.
      show(route || null);
    }

    listen(release, "click", () => {
      const point = origin();
      if (!point) return;
      plot(drift.release(state, point));
      showMap();
    });
    for (const button of choices) listen(button, "click", () => {
      selectHorizon(Number(button.dataset.horizon));
      if (state.drift) plot(state.drift.launch);
    });
    listen(get("drift-inspect"), "click", () => { if (state.drift) place(state.drift.end); });
    listen(get("drift-clear"), "click", () => { release.focus({ preventScroll: true }); clear(); });
    return { clear, horizon: () => horizon, restore };
  }
  if (common) module.exports = { mount };
  else (root.Isobar ||= {}).driftPanel = { mount };
})(globalThis);
