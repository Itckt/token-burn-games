(function (root, factory) {
  const common = typeof module === 'object' && module.exports;
  const load = name => common ? require('./' + name + '.js') : root.Rift[name];
  const api = factory(load('battle'), load('drills'));
  if (common) module.exports = api;
  else root.Rift.dialogs = api;
})(globalThis, function (B, Drills) {
  'use strict';

  function create(element) {
    function manual(content) {
      const quick = element('section', 'manual-quickstart');
      quick.append(element('h3', '', '三步上手'), element('p', '', '你係左邊青色隊；對面粉紅色係 Vanta。標準戰拆晒對面兩座塔就贏，3 分鐘到時比存活塔數，再比總耐久。'));
      const steps = element('ol', 'quickstart-list');
      for (const text of [
        '揀卡：按 1–4，或者撳機械人卡。睇清楚消耗同角色，窯爐重盾（Kiln Ram）頂前面、稜鏡飛蜂（Prism Wasp）喺後面支援。',
        '出兵：撳 A / B 線，或者按 Q / E。第一張卡落場先開始計時，機械人會自動行同打。',
        '守關鍵時刻：按 Z / X 幫 A / B 線開免費防護。5 秒內傷害減半，兩線共用 22 秒冷卻。'
      ]) steps.append(element('li', '', text));
      quick.append(steps, element('p', '', '想試其他玩法或者換卡？未出第一張卡之前，撳「模式 / 換卡」（Match setup）。主畫面教學卡會跟住你嘅操作逐步提示。'));
      quick.append(element('p', '', '「208 廣播道尾班車」可以隨時入去玩。巴士會自動加速，撳 Space 或掣切換煞車／鬆掣。喺三個站停定一秒上客。撳 P 暫停，Esc 返回對戰。'));
      quick.append(element('p', '', '浸大橋接力：兩隊訊號由偉衡體育中心附近出發，過逸夫行政樓、永隆銀行商學大樓，到伍宜孫博士大樓。跟 A、B、A 三棒出兵，過發光標線就連線。每隊一部傳 7.5 m/s，兩部傳 12 m/s；被定身期間暫停傳送。按 G 可暫停睇全程。'));
      const advanced = element('details', 'manual-advanced');
      advanced.append(element('summary', '', '進階規則、各種玩法同重播'));
      advanced.append(element('p', '', 'Choose a card, then click or tap a lane. Your units deploy beside your relay and fight automatically. Your first deployment starts the clock.'),
        element('p', '', 'Open Match setup before deploying to equip four of seven machines and choose a format. Parcel Run marks a carrier and its delivery arch in green. In Night Watch, defend the marked relay against three waves.'));
      const list = element('dl', 'control-list');
      const bindings = [
        ['揀卡', ['1', '2', '3', '4']], ['A / B 線出兵', ['Q', 'E']],
        ['瞄準／取消線圈', ['F']], ['揀線圈位置', ['←', '→']],
        ['A / B 線防護', ['Z', 'X']], ['轉線 A→B / B→A', ['C', 'B']],
        ['暫停／繼續', ['P']], ['切換戰術視角', ['V']], ['街區檢視／返回對戰', ['G']], ['開關聲音', ['M']], ['操作說明', ['?']]
      ];
      for (const [action, keys] of bindings) {
        const row = element('div'), shortcuts = element('dd');
        for (const key of keys) shortcuts.append(element('kbd', '', key));
        row.append(element('dt', '', action), shortcuts);
        list.append(row);
      }
      advanced.append(
        element('p', '', '九龍塘街區：按 G 或「街區檢視」可以睇真實座標嘅道路、建築輪廓同地標，對戰或重播會暫停；返回時保留原有進度。檢視期間出兵鍵唔會生效。季節選單只改光線同天氣畫面，唔改對戰規則；「資料」有來源、米尺說明、氣候常值同示意範圍。'),
        element('p', '', 'Hover over a bridge or focus its lane button to see a hologram at each deployment position.'),
        element('p', '', 'The gold signal cache stops at alternating bridges. Hold the marked center alone for 2 continuous seconds to collect 2 energy. An empty or contested center resets the link.'),
        element('p', '', 'Lane guard halves damage to your relay and units on one lane for 5 seconds. It costs no energy. Both lanes share a 22-second recharge.'),
        element('p', '', 'Spend 2 energy on a snare coil. Press F and click a bridge socket, or choose Home, Center or Away and use Q or E. The coil arms in 0.6s and watches for 6s. Its first catch deals 18 damage to every enemy machine in the field and holds them for 2s. They can still fight. Both lanes share a 14s recharge.'),
        element('p', '', '天橋轉線：花 1 能量，將來源線最接近橋心、而且距離橋心 2.2 格內嘅己方機械人，移去另一條線同一位置。C 係 A→B，B 係 B→A。兩線共用 12 秒冷卻；被線圈綁住嘅機械人同送貨機唔可以轉線。'),
        element('p', '', '綠燈快線：90 秒內追住綠燈線佔領橋心，連續獨佔 2 秒就得 1 分兼 1 能量，每輪只可連線一次。每 14 秒轉一次線，先有 3 秒預告，再開 11 秒綠燈；綠燈線行得快 30%。先到 3 分即贏，到時同分就和局。可以用天橋轉線趕上下一輪綠燈。'),
        element('p', '', 'In Freight Shift, the two carts move toward the rival dock when you have more escorts nearby. Up to three machines per side count on each lane. Equal numbers stop the cart. Snared escorts can push again when released. A delivery scores one point and the cart reloads at center after 4s. First to two wins. At the horn, equal deliveries draw.'),
        element('p', '', 'In Salvage Circuit, get a machine within the gold pickup frame while the other side is clear. Each machine holds three fuses. A wreck drops its fuses plus one. Every 12s the central mast banks both crews’ loads. Reach eight with a lead, or lead at the final uplink. Equal final scores draw.'),
        element('p', '', 'The Pleat Skiff’s gold ring shows its screen is ready. It can catch an enemy pulse, relay bolt or mortar shell on its lane once every 4s, even while snared.'),
        element('p', '', 'Energy refills by one about every 2.2 seconds, up to ten. In a relay battle, break both enemy relays to win. At the buzzer, surviving relays decide the match, then their total health. Equal totals draw.'),
        element('p', '', 'After the match, choose Watch replay. Drag the timeline or select a Key play to pause there. Choose 2s before for its lead-in. Press P to continue, or Take command to try another move. Original replay returns to the same frame.'),
        element('p', '', 'Open Replays for your three most recent finished matches. A saved replay supports the same controls and practice branches. Back to arena returns to your own board. A live match waits there paused.'));
      content.append(quick, list, advanced);
    }
    function history(content, match) {
      const table = element('table', 'match-stats');
      table.append(element('caption', '', 'Match totals'));
      const head = element('thead'), header = element('tr'), body = element('tbody');
      for (const title of ['Stat', 'You', 'Vanta']) header.append(element('th', '', title));
      head.append(header);
      let objective = ['Caches secured', match.captures];
      if (match.mode === 'freight') objective = ['Carts delivered', match.objective.score];
      if (match.mode === 'salvage') objective = ['Fuses banked', match.objective.score];
      if (match.mode === 'rush') objective = ['綠燈連線', match.objective.score];
      if (match.mode === 'bridge') objective = ['訊號里程 (m)', match.objective.meters.map(m=>m.toFixed(1))];
      for (const [label, values] of [
        ['Cards deployed', match.deployed], objective, ['Machines snared', match.coils.caught],
        ['Shots intercepted', match.intercepted], ['天橋轉線', match.transit?.moved || [0, 0]],
        ['Damage prevented by guard', match.guards.map(guard => guard.blocked)], ['HP repaired', match.repaired]
      ]) {
        const row = element('tr'), heading = element('th', '', label);
        heading.setAttribute('scope', 'row');
        row.append(heading, ...values.map(value => element('td', '', value)));
        body.append(row);
      }
      table.append(head, body);
      const list = element('ol', 'history-list');
      for (const event of match.log) {
        const row = element('li');
        row.dataset.side = String(event.side);
        row.append(element('time', '', B.formatTime(event.time)), element('span', '', event.message));
        list.append(row);
      }
      content.append(table, list);
    }
    function films(content, shelf, watch, offline) {
      const help = element('p', '', shelf.persistent ? 'Your last three finished matches, newest first.' : 'Your last three finished matches are available for this page session.');
      content.append(help);
      if (!shelf.entries.length) {
        content.append(element('p', 'shelf-empty', 'Finish a match to keep its replay here.'));
        return;
      }
      const list = element('ol', 'film-list'), status = element('p', 'film-status');
      status.setAttribute('role', 'status');
      for (const entry of shelf.entries) {
        const row = element('li'), copy = element('div'), mode = Drills.FORMATS[entry.setup.mode].name;
        const result = entry.winner === null ? 'Draw' : entry.winner === 0 ? 'Win' : 'Loss';
        const level = entry.setup.difficulty;
        const title = element('strong', '', level && level !== 'standard' ? mode + ' · ' + Drills.RIVALS[level].label : mode), badge = element('b', 'film-result', result);
        badge.dataset.side = String(entry.winner);
        const elapsed = B.formatTime(Math.floor(entry.ticks * B.STEP + 1e-8));
        copy.append(title, badge, element('time', '', elapsed), element('small', '', entry.setup.deck.map(id => B.CARD[id].name).join(' · ')));
        const button = element('button', 'secondary', 'Watch');
        button.setAttribute('aria-label', 'Watch ' + mode + ' · ' + result + ' · ' + elapsed);
        button.disabled = offline;
        button.addEventListener('click', () => {
          if (watch(entry) === false) {
            button.disabled = true;
            status.textContent = 'This replay could not be reconstructed.';
          }
        });
        row.append(copy, button);
        list.append(row);
      }
      content.append(list, status);
    }
    return {manual, history, films};
  }
  return {create};
});
