"use strict";

function bindTwistCheckpoints(session, byId, storage, restorePosition) {
  const shelf = new TwistCheckpoints.Shelf(storage);
  const name = byId("checkpoint-name"), save = byId("checkpoint-save");
  const restore = byId("checkpoint-restore"), clear = byId("checkpoint-clear"), status = byId("checkpoint-status");
  const slots = [];
  let selected = 0;

  function renderSlot(index) {
    const { button, preview, caption } = slots[index];
    const record = shelf.get(index);
    const net = record ? TwistCube.facelets(TwistCube.apply(TwistCube.create(), record.moves)) : null;
    preview.replaceChildren();
    for (const face of TwistCube.FACES) {
      const group = document.createElement("span");
      group.style.gridArea = face;
      for (let cell = 0; cell < 9; cell++) {
        const tile = document.createElement("i");
        if (net) tile.style.backgroundColor = TwistCube.FACE[net[face][cell]].color;
        group.append(tile);
      }
      preview.append(group);
    }
    const count = record && record.moves.length + " 步";
    caption.textContent = record ? record.name || count : "未儲存";
    const label = "位置 " + (index + 1) + "，" + caption.textContent + (record?.name ? "，" + count : "");
    button.title = label;
    button.setAttribute("aria-label", label);
  }

  function refresh() {
    const saved = !!shelf.get(selected), locked = session.trialActive || session.exerciseActive;
    name.disabled = save.disabled = locked;
    restore.disabled = clear.disabled = locked || !saved;
    save.textContent = saved ? "覆寫位置" : "儲存位置";
    byId("checkpoint-help").textContent = session.exerciseActive ? "返回自由練習後，先可以儲存、載入或清除位置。" :
      session.trialActive ? "結束計時賽後，先可以儲存或載入位置。" :
      "儲存最後完成嘅一轉。載入之後，可以由嗰個位置繼續自由練習。";
  }
  function select(index) {
    selected = index;
    slots.forEach(({ button }, i) => button.setAttribute("aria-pressed", String(index === i)));
    name.value = shelf.get(index)?.name || "";
    status.textContent = "";
    refresh();
  }
  for (let i = 0; i < TwistCheckpoints.SLOT_COUNT; i++) {
    const button = document.createElement("button"), label = document.createElement("span");
    const preview = document.createElement("span"), caption = document.createElement("strong");
    button.className = "checkpoint-slot";
    label.textContent = "位置 " + (i + 1);
    preview.className = "mini-net";
    preview.setAttribute("aria-hidden", "true");
    button.append(label, preview, caption);
    button.addEventListener("click", () => select(i));
    byId("checkpoint-slots").append(button);
    slots.push({ button, preview, caption });
    renderSlot(i);
  }
  select(0);

  save.addEventListener("click", () => {
    if (session.trialActive || session.exerciseActive) return;
    const persisted = shelf.save(selected, name.value, session.history);
    renderSlot(selected);
    select(selected);
    status.textContent = "位置 " + (selected + 1) + (persisted ? " 已儲存喺呢部機。" : " 只喺今次開啟保留。");
  });
  restore.addEventListener("click", () => {
    const record = shelf.get(selected);
    if (record && !session.trialActive && !session.exerciseActive) {
      restorePosition(record.moves, record.name || "位置 " + (selected + 1));
      status.textContent = "已載入位置 " + (selected + 1) + "。";
    }
  });
  clear.addEventListener("click", () => {
    if (session.trialActive || session.exerciseActive || !shelf.get(selected)) return;
    const persisted = shelf.clear(selected);
    renderSlot(selected);
    select(selected);
    status.textContent = "位置 " + (selected + 1) + (persisted ? " 已清除。" : " 只喺今次開啟清除。");
  });
  window.addEventListener("storage", event => {
    const editing = name.value !== (shelf.get(selected)?.name || "");
    const updated = shelf.sync(event.key);
    updated.forEach(renderSlot);
    if (updated.includes(selected)) {
      if (!editing) name.value = shelf.get(selected)?.name || "";
      status.textContent = "呢個位置啱啱喺另一個分頁改過。";
      refresh();
    }
  });
  return refresh;
}
