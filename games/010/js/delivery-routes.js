/* Dispatch cards use the same OSM node sequences for distance, signs and road paint. */
(function () {
  'use strict';
  const local = typeof module === 'object' && module.exports;
  const map = local ? require('./neighbourhood.js') : PocketPlaces.neighbourhood;
  const ways = new Map(map.data.ways.filter(w => w.highway).map(w => [w.id, w]));
  const places = new Map(map.places.map(p => [p.id, p]));
  const customers = {
    'market-temple': ['街市街口', '阿玲 · 廟街南口', 'Ah Ling · south end of Temple Street'],
    'public-shanghai': ['上海街口', '陳師傅 · 廚具舖', 'Mr Chan · kitchenware shop'],
    'public-temple': ['廟街北口', '阿燕 · 廟街北口', 'Ah Yin · north end of Temple Street']
  };

  function trace(segments) {
    const path = [];
    for (const [wayId, from, to] of segments) {
      const way = ways.get(wayId), start = way.nodeIds.indexOf(from), end = way.nodeIds.indexOf(to);
      if (start < 0 || end < 0 || start === end || (path.length && path.at(-1).id !== from)) {
        throw new Error('Disconnected dispatch card at ' + way.sourceId);
      }
      const direction = Math.sign(end - start);
      for (let i = start; ; i += direction) {
        if (!path.length || i !== start) {
          const [x, z] = map.project(way.coordinates[i]), last = path.at(-1);
          const metres = last ? last.metres + Math.hypot(x - last.x, z - last.z) : 0;
          path.push({id:way.nodeIds[i], x, z, metres, wayId});
        }
        if (i === end) break;
      }
    }
    return path;
  }
  function sample(path, metres) {
    const d = Math.max(0, Math.min(path.at(-1).metres, metres));
    let i = 1;
    while (i < path.length - 1 && path[i].metres <= d) i++;
    const a = path[i - 1], b = path[i], t = (d - a.metres) / (b.metres - a.metres);
    return {x:a.x + (b.x - a.x)*t, z:a.z + (b.z - a.z)*t,
      yaw:Math.atan2(b.x - a.x, b.z - a.z), road:ways.get(b.wayId)};
  }
  function section(path, from, to) {
    const points = [sample(path, from), ...path.filter(p => p.metres > from && p.metres < to), sample(path, to)];
    return points.map(p => [p.x, p.z]);
  }
  function card(id, segments, stopIds) {
    const path = trace(segments);
    const stops = stopIds.map(id => {
      const place = places.get(id), nodeId = Number(place.sourceId.split('/')[1]);
      const point = path.find(p => p.id === nodeId);
      const [short, customer, customerEn] = customers[id];
      return {place, point, short, customer, customerEn, metres:point.metres};
    });
    return {id, path, stops, junctions:[], sample:d => sample(path,d), section:(a,b) => section(path,a,b)};
  }
  const outbound = card('outbound', [
    [102640467,6550976193,1625210063], [149555137,1625210063,7560529772],
    [492704915,7560529772,1625210060], [102506140,1625210060,1636768897],
    [888280008,1636768897,1636768900], [102506142,1636768900,3742552691]
  ], ['market-temple','public-shanghai','public-temple']);
  const market = card('market', [
    [102506142,33004487,1636768900], [888280008,1636768900,1636768897],
    [102506140,1636768897,1625210060], [492704915,1625210060,7560529772],
    [149555137,7560529772,1625210063], [102640467,1625210063,6550976193]
  ], ['public-temple','public-shanghai','market-temple']);

  // A sign's pin lies 22 metres along its actual exit, including the hooked Market Street bend.
  const compass = [['北','N'],['東北','NE'],['東','E'],['東南','SE'],
    ['南','S'],['西南','SW'],['西','W'],['西北','NW']];
  function junction(leg, node, exits, clue, clueEn) {
    const index = market.path.findIndex(p => p.id === node), point = market.path[index];
    const options = exits.map(([wayId, to]) => {
      const branch = trace([[wayId, node, to]]), length = Math.min(22, branch.at(-1).metres);
      const points = section(branch, 0, length), [x,z] = points.at(-1);
      const bearing = Math.atan2(x-point.x, point.z-z);
      const [direction, heading] = compass[(Math.round(bearing/(Math.PI/4))+8)%8];
      const next = market.path[index+1];
      return {road:ways.get(wayId), to, points, direction, heading,
        onRoute:next.wayId === wayId && next.id === branch[1].id};
    });
    if (options.filter(o => o.onRoute).length !== 1) throw new Error('Ambiguous exit at ' + node);
    return {leg, point, options, clue, clueEn, atHandoff:point === market.stops[leg-1].point};
  }
  market.junctions = [
    junction(1, 1636768900, [[101166569,991295126],[888280008,1636768897]],
      '陳師傅喺花園西北角等茶。沿住花園北面向西行。', 'Mr Chan is at the northwest corner. Follow the north edge of the garden west.'),
    junction(2, 1636768897, [[102506140,1625210060],[441937730,1624950144],[441937732,991294942]],
      '阿玲喺廟街南口等茶。沿花園西邊向南行，再兜入街市街。', 'Ah Ling is at southern Temple Street. Head south along the west side of the garden.'),
    junction(2, 7560529772, [[492704915,276372740],[149555137,1625210063]],
      '到咗花園南面。轉入向東嘅彎位，就到廟街南口。', 'You have rounded the garden. Take the bend east towards southern Temple Street.')
  ];
  const routes = {outbound, market};
  if (local) module.exports = routes;
  else PocketPlaces.deliveryRoutes = routes;
})();
