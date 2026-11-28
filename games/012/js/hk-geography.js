(function (root) {
  "use strict";
  // Numeric facts and source keys only. Full provenance, assumptions and reuse
  // notes are in docs/HK_GEOGRAPHY.md; this module never requests remote data.
  const EARTH_RADIUS_M = 6371008.8;
  const RAD = Math.PI / 180, DEG = 180 / Math.PI;
  const checkedOn = "2026-11-26";
  const record = value => Object.freeze({ ...value, sourceIds: Object.freeze(value.sourceIds) });

  const SITES = Object.freeze({
    harbour: record({
      id: "harbour", name: "尖沙咀文化中心海旁", nameEN: "Cultural Centre viewing deck",
      latitude: 22 + 17 / 60 + 35 / 3600,
      longitude: 114 + 10 / 60 + 10 / 3600,
      elevationM: 10.1, hours: 8, sourceYear: 2018, checkedOn,
      coordinateResolutionArcsec: 1,
      note: "以天文台 2018 年簡報 T6 監測點作虛擬視點；10.1 m 為當年站點高度，非今日實測眼高。",
      sourceIds: ["HKO_2018_T6"]
    }),
    astropark: record({
      id: "astropark", name: "西貢天文公園", nameEN: "Hong Kong Astropark",
      latitude: 22 + 22 / 60 + 34.7 / 3600,
      longitude: 114 + 20 / 60 + 9.6 / 3600,
      elevationM: null, hours: 8, sourceYear: null, checkedOn,
      coordinateResolutionArcsec: 0.1,
      note: "座標來自太空館官方 FAQ；未有核實海拔，畫面以理想地平線示意。",
      sourceIds: ["LCSD_ASTROPARK_FAQ", "LCSD_ASTROPARK"]
    })
  });

  // Coordinates are the representative WGS84 points in the government's
  // location-library address links, not a surveyed building footprint. Heights
  // are published building heights, not elevations above a common sea datum.
  // Zero ground elevation is an explicit display assumption for all three.
  // No angular width is claimed: their silhouette widths are renderer artwork.
  const LANDMARKS = Object.freeze([
    record({
      id: "ifc2", name: "國際金融中心二期", nameEN: "Two International Finance Centre",
      latitude: 22.285317613301107, longitude: 114.15927199283765,
      heightM: 415, heightApproximate: true, baseElevationM: 0,
      baseElevationAssumed: true, shape: "ifc", sourceYear: null, checkedOn,
      note: "採政府取景庫約 415 m；其他官方介紹有 420 m，量度口徑未統一。",
      sourceIds: ["FPF_IFC2", "FPF_IFC2_MAP"]
    }),
    record({
      id: "centralPlaza", name: "中環廣場", nameEN: "Central Plaza",
      latitude: 22.280180099393792, longitude: 114.17361405212525,
      heightM: 374, heightApproximate: true, baseElevationM: 0,
      baseElevationAssumed: true, shape: "spire", sourceYear: null, checkedOn,
      note: "374 m 為旅發局公布建築高度；塔底海拔與外形闊度未作實地測量。",
      sourceIds: ["FPF_CENTRAL_PLAZA", "FPF_CENTRAL_PLAZA_MAP", "HKTB_CENTRAL_PLAZA"]
    }),
    record({
      id: "cheungKong", name: "長江集團中心", nameEN: "Cheung Kong Center",
      latitude: 22.279538137427075, longitude: 114.16052442910531,
      heightM: 290, heightApproximate: true, baseElevationM: 0,
      baseElevationAssumed: true, shape: "box", sourceYear: null, checkedOn,
      note: "採政府取景庫 290 m；只用作約略仰角示意，並非屋頂測量標高。",
      sourceIds: ["FPF_CHEUNG_KONG", "FPF_CHEUNG_KONG_MAP"]
    })
  ]);

  const ASTROPARK_FACILITIES = record({
    parkAreaM2: 1200, areaApproximate: true,
    zoneCount: 3, armillaryHeightM: 3.16, telescopePierCount: 10,
    binocularCount: 4, binocularApertureMm: 80, binocularMagnification: 20,
    lowPierHeightM: 1, highPierHeightM: 1.3, pierHeightsApproximate: true,
    sourceYear: null, checkedOn,
    note: "器材尺度可作原創場景參考；位置排列與遠山輪廓並無測量。",
    sourceIds: ["LCSD_ASTROPARK", "LCSD_ASTROPARK_FAQ", "LCSD_ASTROPARK_FACILITIES"]
  });

  function finite(value, name) {
    if (!Number.isFinite(value)) throw new RangeError(name + " must be finite");
    return value;
  }

  function coordinate(point, name) {
    if (!point || typeof point !== "object") throw new TypeError(name + " must be a coordinate");
    const latitude = finite(point.latitude, name + ".latitude");
    const longitude = finite(point.longitude, name + ".longitude");
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      throw new RangeError(name + " must use latitude [-90, 90] and longitude [-180, 180]");
    }
    return { latitude: latitude * RAD, longitude: longitude * RAD };
  }

  // Initial bearing is clockwise from true north. Distance is the spherical
  // surface arc; it is not a walking route, sightline length or ellipsoidal survey.
  // At coincident/antipodal points no unique heading exists: return 0 by convention.
  function greatCircle(from, to) {
    const a = coordinate(from, "from"), b = coordinate(to, "to");
    const dLat = b.latitude - a.latitude, dLon = b.longitude - a.longitude;
    const rawH = Math.sin(dLat / 2) ** 2
      + Math.cos(a.latitude) * Math.cos(b.latitude) * Math.sin(dLon / 2) ** 2;
    const h = Math.max(0, Math.min(1, rawH));
    const distanceM = 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
    const east = Math.sin(dLon) * Math.cos(b.latitude);
    const north = Math.cos(a.latitude) * Math.sin(b.latitude)
      - Math.sin(a.latitude) * Math.cos(b.latitude) * Math.cos(dLon);
    const bearingDeg = Math.hypot(east, north) < 1e-14 ? 0
      : (Math.atan2(east, north) * DEG + 360) % 360;
    return { bearingDeg, distanceM };
  }

  function elevationAngleDeg(distanceM, observerElevationM, targetElevationM) {
    finite(distanceM, "distanceM"); finite(observerElevationM, "observerElevationM");
    finite(targetElevationM, "targetElevationM");
    if (distanceM < 0 || distanceM > Math.PI * EARTH_RADIUS_M) {
      throw new RangeError("distanceM must be a shortest surface arc");
    }
    if (observerElevationM <= -EARTH_RADIUS_M || targetElevationM <= -EARTH_RADIUS_M) {
      throw new RangeError("elevations must lie outside the Earth's centre");
    }
    const angle = distanceM / EARTH_RADIUS_M;
    const targetRadius = EARTH_RADIUS_M + targetElevationM;
    const horizontal = targetRadius * Math.sin(angle);
    // Stable form of targetRadius * cos(angle) - observerRadius.
    const vertical = targetElevationM - observerElevationM
      - 2 * targetRadius * Math.sin(angle / 2) ** 2;
    return Math.atan2(vertical, horizontal) * DEG;
  }

  function apparentHeightDeg(distanceM, heightM, observerElevationM = 0, baseElevationM = 0) {
    finite(heightM, "heightM");
    if (heightM < 0) throw new RangeError("heightM must be nonnegative");
    return elevationAngleDeg(distanceM, observerElevationM, baseElevationM + heightM)
      - elevationAngleDeg(distanceM, observerElevationM, baseElevationM);
  }

  // Tangent plane at the observer. Keep the small curvature term so the
  // direction to a mesh vertex agrees with the existing angular field chart.
  function localMetres(from, to, elevationM) {
    const { distanceM, bearingDeg } = greatCircle(from, to);
    const arc = distanceM / EARTH_RADIUS_M, bearing = bearingDeg * RAD;
    const radius = EARTH_RADIUS_M + finite(elevationM, "elevationM");
    const observer = finite(from.elevationM ?? 0, "observer elevation"), eye = finite(from.eyeHeightM ?? 0, "eye height");
    if (radius <= 0 || observer <= -EARTH_RADIUS_M || eye < 0) throw new RangeError("Invalid local elevation");
    const horizontal = radius * Math.sin(arc);
    const up = elevationM - observer - eye - 2 * radius * Math.sin(arc / 2) ** 2;
    return { east: horizontal * Math.sin(bearing), north: horizontal * Math.cos(bearing), up };
  }

  function landmarkProjection(from, landmark) {
    const route = greatCircle(from, landmark);
    const observerElevationAssumed = from.elevationM == null;
    const observerElevationM = observerElevationAssumed ? 0 : finite(from.elevationM, "elevationM");
    const eyeHeightM = from.eyeHeightM == null ? 0 : finite(from.eyeHeightM, "eyeHeightM");
    const baseElevationAssumed = landmark.baseElevationM == null || landmark.baseElevationAssumed === true;
    const baseElevationM = landmark.baseElevationM == null ? 0 : finite(landmark.baseElevationM, "baseElevationM");
    const heightM = finite(landmark.heightM, "heightM");
    if (heightM < 0 || eyeHeightM < 0) throw new RangeError("heightM and eyeHeightM must be nonnegative");
    const eyeElevationM = observerElevationM + eyeHeightM;
    const baseElevationDeg = elevationAngleDeg(route.distanceM, eyeElevationM, baseElevationM);
    const elevationDeg = elevationAngleDeg(route.distanceM, eyeElevationM, baseElevationM + heightM);
    return { ...route, elevationDeg, baseElevationDeg,
      heightAngleDeg: elevationDeg - baseElevationDeg,
      baseElevationAssumed, observerElevationAssumed,
      // Even documented heights and coordinates are representative source facts,
      // and this display uses a sphere with no refraction or intervening terrain.
      approximate: true };
  }

  // Approximate pier positions. The two inner control points shape a game
  // crossing out into the harbour, not a recorded ferry track.
  const ferryControls = [
    { latitude: 22.2935, longitude: 114.1680 }, { latitude: 22.2921, longitude: 114.1659 },
    { latitude: 22.2875, longitude: 114.1699 }, { latitude: 22.2838, longitude: 114.1751 }
  ].map(point => localMetres(SITES.harbour, point, 0));
  function routePoint(t) {
    const u = 1 - t, [a, b, c, d] = ferryControls;
    const component = key => u*u*u*a[key] + 3*u*u*t*b[key] + 3*u*t*t*c[key] + t*t*t*d[key];
    return { east: component("east"), north: component("north") };
  }
  const ferryTrack = [];
  for (let i = 0; i <= 64; i++) {
    const point = routePoint(i / 64), last = ferryTrack[i - 1];
    point.metres = last ? last.metres + Math.hypot(point.east - last.east, point.north - last.north) : 0;
    ferryTrack.push(Object.freeze(point));
  }
  const FERRY_TRACK = Object.freeze(ferryTrack);
  const FERRY_LENGTH_M = FERRY_TRACK[FERRY_TRACK.length - 1].metres;
  function ferryPosition(metres, returning = false) {
    const s = Math.max(0, Math.min(FERRY_LENGTH_M, finite(metres, "metres")));
    let lo = 0, hi = FERRY_TRACK.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (FERRY_TRACK[mid].metres < s) lo = mid;
      else hi = mid;
    }
    const a = FERRY_TRACK[lo], b = FERRY_TRACK[hi], length = b.metres - a.metres;
    const east = (b.east - a.east) / length, north = (b.north - a.north) / length;
    return { east: a.east + east * (s - a.metres), north: a.north + north * (s - a.metres),
      courseEast: returning ? -east : east, courseNorth: returning ? -north : north };
  }
  // Positive lies to the right of the landmark when looking from the deck.
  function sightlineOffset(point, bearingDeg) {
    const az = bearingDeg * RAD;
    return point.east * Math.cos(az) - point.north * Math.sin(az);
  }
  function ferryCrossing(bearingDeg, offsetM = 0) {
    let previous = sightlineOffset(FERRY_TRACK[0], bearingDeg) - offsetM;
    for (let i = 1; i < FERRY_TRACK.length; i++) {
      const a = FERRY_TRACK[i - 1], b = FERRY_TRACK[i];
      const next = sightlineOffset(b, bearingDeg) - offsetM;
      if (previous >= 0 && next <= 0) {
        return a.metres + (b.metres - a.metres) * previous / (previous - next);
      }
      previous = next;
    }
    return null;
  }

  const api = { SITES, LANDMARKS, ASTROPARK_FACILITIES, EARTH_RADIUS_M,
    greatCircle, apparentHeightDeg, landmarkProjection, localMetres,
    FERRY_TRACK, FERRY_LENGTH_M, ferryPosition, sightlineOffset, ferryCrossing };
  if (typeof module === "object" && module.exports) module.exports = api;
  else (root.OrbitAtlas ||= {}).hkGeography = api;
})(globalThis);
