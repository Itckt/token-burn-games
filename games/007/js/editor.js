"use strict";

function bindTwistEditor(session, byId, changed, focusPuzzle) {
  const input = byId("algorithm-input"), feedback = byId("algorithm-feedback");
  const play = byId("algorithm-play"), invert = byId("algorithm-invert");
  const examples = [];
  const presetNames = {
    "Corner loop": ["四步角塊循環", "做六次，所有色格就會返到原位。"],
    "Checkerboard": ["棋盤花紋", "由六面還原開始，砌出六面棋盤花紋。"],
    "Kowloon shuttle": ["九龍來回線", "上面半轉之間，觀察左右兩邊點樣交替轉動。"],
    "Three corners": ["三角塊換位", "跟住三塊角塊，睇佢哋點樣交換位置。"]
  };
  let draft = [];

  function refresh() {
    play.disabled = !draft.length || !session.canStartSequence;
    play.title = session.exerciseActive || session.trialActive ? "返回自由練習後，先可以播放公式。" : "由而家嘅位置播放呢段公式。";
  }

  function explainError(error) {
    const reason = String(error.message).replace(/^Character \d+ — /, "");
    let message = "公式格式唔啱，試吓輸入 R U R′ U′。";
    const direct = {
      "Enter a sequence of turns.": "輸入一段轉動記號試吓。",
      "use a positive repeat count without leading zeros.": "重複次數要大過 0，開頭唔可以有 0。",
      "close this group with a right parenthesis.": "呢組公式未寫完，請補返右括號 )。",
      "add a turn inside this group.": "括號入面要有轉動記號。",
      "close this expression with a right bracket.": "呢組公式未寫完，請補返右方括號 ]。",
      "add a turn before the separator.": "分隔符號前面要有轉動記號。",
      "separate the two parts with a comma or colon.": "兩部分中間要加逗號 , 或冒號 :。",
      "add a turn after the separator.": "分隔符號後面要有轉動記號。",
      "expected U, R, F, D, L, B or a group.": "請用大寫 U、R、F、D、L、B，或者括號公式。"
    };
    const chars = reason.match(/^use at most (\d+) characters\.$/);
    const turns = reason.match(/^the expanded sequence exceeds (\d+) turns\.$/);
    const depth = reason.match(/^use at most (\d+) nested groups\.$/);
    const unexpected = reason.match(/^unexpected '(.+)' in this sequence\.$/);
    if (direct[reason]) message = direct[reason];
    else if (chars) message = "最多輸入 " + chars[1] + " 個字元。";
    else if (turns) message = "展開之後超過 " + turns[1] + " 步，請縮短公式或減少重複次數。";
    else if (depth) message = "括號最多可以包 " + depth[1] + " 層。";
    else if (unexpected) message = "呢個位置唔應該有「" + unexpected[1] + "」。";
    return error.position ? "第 " + error.position + " 個字：" + message : message;
  }

  function updateEditor() {
    try {
      draft = TwistNotation.parse(input.value);
      feedback.textContent = draft.length ? draft.length + " 步" : "輸入一段公式試吓。";
      feedback.classList.remove("invalid");
      input.setAttribute("aria-invalid", "false");
    } catch (error) {
      draft = [];
      feedback.textContent = explainError(error);
      feedback.classList.add("invalid");
      input.setAttribute("aria-invalid", "true");
    }
    const effect = draft.length ? TwistAnalysis.effect(draft) : null;
    byId("effect-corners").textContent = effect?.corners ?? "—";
    byId("effect-edges").textContent = effect?.edges ?? "—";
    byId("effect-repeats").textContent = effect ? effect.repetitions + "×" : "—";
    for (const [button, preset] of examples) button.setAttribute("aria-pressed", String(input.value === preset.text));
    invert.disabled = !draft.length;
    refresh();
  }

  for (const preset of TwistNotation.PRESETS) {
    const button = document.createElement("button");
    button.className = "preset";
    button.textContent = presetNames[preset.name]?.[0] || preset.name;
    button.title = presetNames[preset.name]?.[1] || preset.tip;
    button.addEventListener("click", () => { input.value = preset.text; updateEditor(); });
    byId("algorithm-presets").append(button);
    examples.push([button, preset]);
  }
  input.value = TwistNotation.PRESETS[0].text;
  input.addEventListener("input", updateEditor);
  invert.addEventListener("click", () => {
    input.value = TwistCube.inverseSequence(draft).map(TwistNotation.formatMove).join(" ");
    updateEditor();
  });
  play.addEventListener("click", () => {
    if (session.playAlgorithm(draft)) {
      changed();
      focusPuzzle();
    }
  });
  updateEditor();
  return refresh;
}
