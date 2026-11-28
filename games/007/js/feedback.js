"use strict";

// Short sounds are synthesized locally, only after the player opts in.
function createTwistFeedback(byId, storage) {
  const toast = byId("status-toast"), button = byId("sound-toggle"), stage = byId("stage");
  let enabled = false, context = null, toastTimer = null, celebrationTimer = null;
  try { enabled = storage?.getItem("twistlab.sound.v1") === "on"; } catch { /* Optional preference. */ }

  function paint() {
    button.textContent = enabled ? "音效：開" : "音效：關";
    button.setAttribute("aria-pressed", String(enabled));
  }
  function tone(frequency, duration = 0.045, offset = 0) {
    if (!enabled) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      context ||= new Audio();
      if (context.state === "suspended") context.resume()?.catch(() => {});
      const oscillator = context.createOscillator(), gain = context.createGain();
      const start = context.currentTime + offset;
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.04, start + 0.007);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
      oscillator.start(start);
      oscillator.stop(start + duration + 0.01);
    } catch { /* Audio permissions must never prevent a turn. */ }
  }
  function notify(message) {
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.hidden = false;
    toastTimer = window.setTimeout(() => { toast.hidden = true; toastTimer = null; }, 2800);
  }
  function chime() {
    tone(523, 0.11);
    tone(659, 0.13, 0.09);
    tone(784, 0.18, 0.18);
  }
  function celebrate(message) {
    if (celebrationTimer !== null) window.clearTimeout(celebrationTimer);
    stage.classList.add("celebrate");
    celebrationTimer = window.setTimeout(() => { stage.classList.remove("celebrate"); celebrationTimer = null; }, 900);
    chime();
    if (message) notify(message);
  }
  button.addEventListener("click", () => {
    enabled = !enabled;
    try { storage?.setItem("twistlab.sound.v1", enabled ? "on" : "off"); } catch { /* Session preference still works. */ }
    paint();
    tone(660, 0.08);
  });
  paint();
  return { notify, celebrate, chime, turn() { tone(310, 0.035); },
    stamp() { tone(587, 0.07); tone(880, 0.12, 0.065); } };
}
