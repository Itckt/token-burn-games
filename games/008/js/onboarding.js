(function (A) {
  "use strict";

  // This coach watches the same camera the player controls. It neither moves
  // the camera for them nor advances while they are reading another dialog.
  function bind(byId, { fly, clearInput }) {
    const startButton = byId("tutorial-start"), hud = byId("tutorial-hud");
    const exit = byId("tutorial-close"), progress = byId("tutorial-progress");
    const steps = [
      ["先望一望四周", "拖曳畫面，或者按方向鍵轉頭。手機可以一隻手拖畫面，另一隻手按方向掣。", "轉一轉鏡頭就可以繼續"],
      ["向前飛一小段", "按住 W 向前飛；手機按 ▲。飛夠 12 米就過關，E / Q 可以升降。", "向前飛 12 米"],
      ["試下煞停", "放開前進，再按住 X 煞停；手機按「煞停」。接近集章地標時，呢招最有用。", "按 X 或「煞停」完成練習"],
      ["識飛喇，出發！", "你已經識轉頭、飛行同煞停。上面揀「山海集章」就有 3 個地標等你；Shift 可以加速。", "3 / 3 完成 · 隨時可以重睇"]
    ];
    let enabled = false, running = false, step = 0, snapshot = null, latest = null;

    function showStep() {
      const [title, detail, feedback] = steps[step];
      byId("tutorial-step").textContent = step === 3 ? "起飛練習 / 完成" : "起飛練習 / " + (step + 1) + " · 3";
      byId("tutorial-title").textContent = title;
      byId("tutorial-detail").textContent = detail;
      byId("tutorial-feedback").textContent = feedback;
      progress.value = step;
      progress.setAttribute("aria-valuetext", "已完成 " + step + " / 3 步");
      hud.dataset.complete = String(step === 3);
      exit.textContent = step === 3 ? "知道喇" : "退出";
      byId("announcement").textContent = title + "。" + detail;
    }
    function capture(camera) {
      return { position: camera.position.slice(), yaw: camera.yaw, pitch: camera.pitch };
    }
    function start() {
      if (!enabled) return;
      clearInput();
      fly();
      clearInput();
      running = true;
      step = 0;
      snapshot = latest ? capture(latest) : null;
      hud.hidden = false;
      showStep();
      byId("world").focus({ preventScroll: true });
    }
    function close() {
      if (!running) return;
      running = false;
      hud.hidden = true;
      snapshot = null;
      clearInput();
    }
    function blocked() {
      return document.hidden || byId("guide").open || byId("observatory").open;
    }
    function update(camera) {
      latest = camera;
      if (!enabled || !running || !camera || step === 3 || blocked()) return;
      if (!snapshot) snapshot = capture(camera);
      if (camera.mode !== "fly") {
        snapshot = capture(camera);
        byId("tutorial-feedback").textContent = "揀返 Fly 飛行模式，繼續練習";
        return;
      }
      if (step === 0) {
        const yaw = Math.abs(Math.atan2(Math.sin(camera.yaw - snapshot.yaw), Math.cos(camera.yaw - snapshot.yaw)));
        const pitch = Math.abs(camera.pitch - snapshot.pitch);
        if (yaw < 0.16 && pitch < 0.12) return;
        clearInput();
        step = 1;
        snapshot = capture(camera);
        showStep();
      } else if (step === 1) {
        const travelled = Math.hypot(...camera.position.map((value, i) => value - snapshot.position[i]));
        byId("tutorial-feedback").textContent = Math.min(12, Math.floor(travelled)) + " / 12 米";
        if (travelled < 12) return;
        step = 2;
        snapshot = capture(camera);
        showStep();
      }
    }
    function brake() {
      if (!enabled || !running || step !== 2 || blocked() || latest?.mode !== "fly") return;
      clearInput();
      step = 3;
      showStep();
    }
    startButton.addEventListener("click", start);
    exit.addEventListener("click", () => {
      close();
      byId("world").focus({ preventScroll: true });
    });
    document.addEventListener("keydown", event => {
      if (event.code !== "KeyX" || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
      if (A.navigation.editing(event.target)) return;
      brake();
    });
    for (const button of byId("touch-flight").querySelectorAll("[data-key]")) {
      if (button.dataset.key === "KeyX") button.addEventListener("pointerdown", event => {
        if (event.button === 0) brake();
      });
    }
    return { start, close, update,
      setEnabled(value) {
        enabled = Boolean(value);
        startButton.disabled = !enabled;
        if (!enabled) close();
      },
      get active() { return running; }
    };
  }
  A.onboarding = { bind };
})(globalThis.FieldAtlas);
