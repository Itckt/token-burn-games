(function (root, factory) {
  const common = typeof module === 'object' && module.exports;
  const api = factory(common ? require('./roster.js') : root.Rift.roster, common ? require('./drills.js') : root.Rift.drills);
  if (common) module.exports = api;
  else root.Rift.workshop = api;
})(globalThis, function (Roster, Drills) {
  'use strict';

  const MODE_COPY = {
    bridge:['浸大橋接力 · BU Bridge Relay','沿浸大橋鬥快傳送 400 米。機械過咗發光標線就可以傳送，兩部最快。按 A → B → A 接力，到第三個地標即贏。未到終點就喺 85 秒比里程。'],
    standard:['電塔攻防 · Relay battle','新手首選。拆晒對面兩座電塔即贏；3 分鐘到時先比存活塔數，再比總耐久。'],
    rush:['綠燈快線 · Greenlight Rush','新玩法。每 14 秒轉燈，先提示 3 秒，再開放 11 秒綠燈。獨佔綠燈線中心 2 秒可得 1 分及 1 能量；先 3 分勝。綠燈線雙方移動快 30%，善用天橋轉線。'],
    freight:['夜更推車 · Freight Shift','推車附近機械較多嗰方會推得郁，每邊最多計 3 部；同數就停。送到兩架車即勝；75 秒到時比送貨數。'],
    salvage:['保險絲回收 · Salvage Circuit','執保險絲、保護帶貨機械，每 12 秒自動入庫。機械被毀會跌貨；先到 8 分兼領先即勝。'],
    escort:['校園送貨 · Parcel Run','55 秒小練習。護送 A 線綠色運貨機穿過送貨門；貨車到達嗰刻要仍然生存。'],
    watch:['守夜當值 · Night Watch','45 秒防守練習。守住受損 B 線電塔；第 5、16、28 秒會有一波增援。']
  };

  function create(doc) {
    const byId = id => doc.getElementById(id);
    const format = byId('setup-mode'), difficulty = byId('setup-difficulty');
    let draft, slot, draftRival;
    function element(tag, text) {
      const el = doc.createElement(tag);
      if (text !== undefined) el.textContent = text;
      return el;
    }
    for (const [id, mode] of Object.entries(Drills.FORMATS)) {
      const option = element('option', (MODE_COPY[id]?.[0] || mode.name) + ' · ' + mode.duration + 's');
      option.value = id;
      format.append(option);
    }
    for (const [id, rival] of Object.entries(Drills.RIVALS)) {
      const option = element('option', rival.label);
      option.value = id;
      difficulty.append(option);
    }
    function describeMode() {
      byId('setup-brief').textContent = MODE_COPY[format.value]?.[1] || Drills.FORMATS[format.value].brief;
      difficulty.disabled = format.value === 'watch';
      difficulty.value = difficulty.disabled ? 'standard' : draftRival;
      byId('difficulty-brief').textContent = difficulty.disabled ? '守夜當值有三輪指定增援。' : Drills.RIVALS[difficulty.value].brief;
    }
    format.addEventListener('change', describeMode);
    difficulty.addEventListener('change', () => { draftRival = difficulty.value; describeMode(); });
    const slots = Roster.DEFAULT_DECK.map((_, i) => {
      const button = element('button'), name = element('span');
      button.append(element('kbd', i + 1), name);
      button.addEventListener('click', () => { slot = i; refresh(); });
      byId('setup-slots').append(button);
      return {button, name};
    });
    const rows = Roster.CARDS.map(card => {
      const button = element('button'), img = element('img'), copy = element('span'), status = element('em');
      button.dataset.card = card.id;
      button.setAttribute('aria-label', card.name + ', ' + card.cost + ' energy. ' + card.info);
      img.alt = '';
      img.hidden = true;
      copy.append(element('strong', card.localName || card.name), element('small', card.cost + ' 能量 · ' + (card.localRole || card.role)));
      button.append(img, copy, status);
      button.title = card.name + ' · ' + (card.localInfo || card.info);
      button.addEventListener('click', () => { Roster.equip(draft, slot, card.id); refresh(); });
      byId('setup-roster').append(button);
      return {card, button, img, status};
    });
    function refresh() {
      slots.forEach(({button, name}, i) => {
        name.textContent = Roster.CARD[draft[i]].localName || Roster.CARD[draft[i]].name;
        button.setAttribute('aria-label', 'Slot ' + (i + 1) + ', ' + name.textContent);
        button.setAttribute('aria-pressed', String(slot === i));
      });
      for (const {card, button, status} of rows) {
        const position = draft.indexOf(card.id);
        status.textContent = position === -1 ? '' : String(position + 1);
        status.hidden = position === -1;
        button.setAttribute('aria-pressed', String(position === slot));
      }
      const selected = Roster.CARD[draft[slot]];
      byId('setup-intel').textContent = '卡位 ' + (slot + 1) + ' · ' + selected.name + ' / ' + (selected.localName || selected.name) + '。' + (selected.localInfo || selected.info);
    }
    return {
      open(deck, mode, portraits, index, rival = 'standard') {
        draft = [...deck];
        slot = index;
        format.value = mode;
        draftRival = rival;
        describeMode();
        for (const {card, img} of rows) {
          img.hidden = !portraits;
          if (portraits) img.src = portraits[card.id];
        }
        refresh();
      },
      choice() { return {deck:[...draft], mode:format.value, difficulty:Drills.difficultyFor(format.value, difficulty.value)}; }
    };
  }
  return {create};
});
