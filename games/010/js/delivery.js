/* The tea round follows shared OSM nodes. Distances and bike motion use metres. */
(function () {
  'use strict';
  const local = typeof module === 'object' && module.exports;
  const routes = local ? require('./delivery-routes.js') : PocketPlaces.deliveryRoutes;
  const modes = {
    guided:{speed:[5.4,6.6,7.4], tolerance:[3.4,2.8,2.2]},
    express:{speed:[6.8,8.2,9.2], tolerance:[2.5,1.9,1.4]}
  };
  const acceleration = 2.6, deceleration = 2.4;
  const signTip = 50;
  function routeOf(state) { return state.routeId === 'market' ? routes.market : routes.outbound; }
  function nextJunction(state) {
    const junction = routeOf(state).junctions[state.turns.length];
    return junction?.leg === state.leg ? junction : null;
  }
  function fresh(mode = 'guided', routeId = 'outbound') {
    return {mode:mode === 'express' ? mode : 'guided', routeId:routeOf({routeId}).id,
      phase:'ready', leg:0, metres:0, speed:0, score:0, misses:0, receipts:[],
      automatic:false, turns:[], triedExits:[]};
  }
  function depart(state) {
    if (state.phase === 'complete') return depart(fresh(state.mode,state.routeId));
    if (!['ready','delivered','missed'].includes(state.phase)) return state;
    const {stops} = routeOf(state);
    const leg = state.leg + Number(state.phase === 'delivered');
    const next = {...state, leg, speed:0, phase:'riding', automatic:false,
      misses:state.phase === 'delivered' ? 0 : state.misses};
    const fork = nextJunction(next);
    if (fork?.atHandoff) return {...next, phase:'junction', metres:fork.point.metres};
    if (state.phase === 'missed') {
      const cruise = modes[state.mode].speed[leg];
      const approach = 27 + cruise*cruise/(2*deceleration);
      const target = fork ? fork.point.metres : stops[leg].metres;
      next.metres = Math.max(leg ? stops[leg-1].metres : 0, target-approach);
    }
    return next;
  }
  function chooseExit(state,index) {
    if (state.phase !== 'junction' || !Number.isInteger(index) || state.triedExits.includes(index)) return state;
    const option = nextJunction(state).options[index];
    if (!option) return state;
    if (!option.onRoute) return {...state, triedExits:[...state.triedExits,index]};
    const turn = {leg:state.leg, firstTry:state.triedExits.length === 0};
    return {...state, phase:'riding', turns:[...state.turns,turn], triedExits:[]};
  }
  function brake(state) {
    return state.phase === 'riding' ? {...state, phase:'braking'} : state;
  }
  function tolerance(state) { return modes[state.mode].tolerance[state.leg]; }
  function prediction(state) {
    return state.metres + state.speed*state.speed/(2*deceleration) - routeOf(state).stops[state.leg].metres;
  }
  function stopped(state) {
    if (state.phase === 'turn-in') {
      return {...state, phase:'junction', speed:0, metres:nextJunction(state).point.metres};
    }
    const {stops} = routeOf(state);
    const error = state.metres - stops[state.leg].metres, margin = tolerance(state);
    if (state.automatic || Math.abs(error) > margin + 1e-8) {
      return {...state, phase:'missed', speed:0, misses:state.misses+1};
    }
    const tips = state.turns.filter(t => t.leg === state.leg && t.firstTry).length * signTip;
    const points = 100 + Math.round(100*Math.max(0,1-Math.abs(error)/margin)) + (state.misses ? 0 : 50) + tips;
    const receipt = {error, points, firstTry:state.misses === 0, signTips:tips};
    return {...state, phase:state.leg === stops.length-1 ? 'complete' : 'delivered', speed:0,
      score:state.score+points, receipts:[...state.receipts,receipt]};
  }
  function tick(state, dt) {
    if (!Number.isFinite(dt) || dt <= 0) return state;
    if (state.phase === 'riding') {
      const limit = modes[state.mode].speed[state.leg];
      const fork = nextJunction(state);
      if (fork) {
        // Accelerate, then brake to rest exactly at the sign. Solve for the
        // switching speed even when a retry starts too close to reach cruise.
        const gap = fork.point.metres - state.metres;
        const peak = Math.min(limit, Math.sqrt((2*acceleration*gap + state.speed**2)
          * deceleration / (acceleration + deceleration)));
        const rampTime = Math.max(0,(peak-state.speed)/acceleration);
        const rampMetres = (state.speed+peak)*rampTime/2;
        const coastTime = Math.max(0,(gap-rampMetres-peak**2/(2*deceleration))/peak);
        const switchTime = rampTime+coastTime;
        if (dt >= switchTime) {
          const arrival = {...state, phase:'turn-in', speed:peak, metres:fork.point.metres-peak**2/(2*deceleration)};
          return tick(arrival,dt-switchTime);
        }
      }
      const ramp = Math.min(dt,(limit-state.speed)/acceleration);
      const gain = state.speed*ramp + acceleration*ramp*ramp/2;
      const metres = state.metres + gain + limit*(dt-ramp);
      const boundary = routeOf(state).stops[state.leg].metres+tolerance(state);
      if (metres < boundary) {
        return {...state,metres,speed:Math.min(limit,state.speed+acceleration*ramp)};
      }
      // Apply the automatic brake at the exact crossing, even on a long frame.
      const gap = boundary-state.metres;
      const time = gap < gain ? (Math.sqrt(state.speed**2+2*acceleration*gap)-state.speed)/acceleration
        : ramp+(gap-gain)/limit;
      const crossing = {...state,metres:boundary,speed:Math.min(limit,state.speed+acceleration*time),
        phase:'braking',automatic:true};
      return tick(crossing,Math.max(0,dt-time));
    }
    if (state.phase !== 'braking' && state.phase !== 'turn-in') return state;
    const time = Math.min(dt,state.speed/deceleration);
    const next = {...state,metres:state.metres+time*(state.speed-deceleration*time/2),
      speed:Math.max(0,state.speed-deceleration*time)};
    return time >= state.speed/deceleration ? stopped(next) : next;
  }
  function maxScore(route) { return route.stops.length*250 + route.junctions.length*signTip; }
  const {path,stops,sample} = routes.outbound;
  const api = {path,stops,sample,routes,routeOf,modes,deceleration,signTip,maxScore,
    fresh,depart,brake,tick,tolerance,prediction,nextJunction,chooseExit};
  if (local) module.exports = api;
  else PocketPlaces.delivery = api;
})();
