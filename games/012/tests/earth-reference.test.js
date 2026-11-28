"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { environment } = require("./fixtures.js");
const { Renderer } = require("../js/renderer.js");
const { bodies, byId } = require("../js/catalog.js");
const { systemAt } = require("../js/physics.js");
const { parseUTCMinute, MIN_DAYS, MAX_DAYS } = require("../js/time.js");
const { sites, observerAt, observe, degrees } = require("../js/sky.js");
const { OrbitCamera } = require("../js/camera.js");
const M = require("../js/math.js");

function near(actual, expected, tolerance = 1e-7) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} differs from ${expected}`);
}
function vectorNear(actual, expected, tolerance = 1e-7) {
  expected.forEach((value, index) => near(actual[index], value, tolerance));
}
function surfaceNormal(latitude, longitude) {
  const lat = M.radians(latitude), lon = M.radians(longitude);
  return [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
}
function globeFixture() {
  const canvas = environment().get("space"), renderer = new Renderer(canvas), gl = canvas.gl;
  renderer.resize(900, 450);
  const camera = new OrbitCamera(2);
  return { renderer, gl, canvas, render(day, view, options = {}) {
    const states = systemAt(day);
    gl.draws.length = 0;
    renderer.scene(states, day, view || camera.step(0, states, 2), { selected: "earth", ...options });
    const globes = gl.draws.filter(draw => draw.prog === renderer.programs.body.handle);
    return { draw: globes[bodies.indexOf(byId.earth)], states };
  } };
}
const renderedNormal = (model, normal) => M.normalize(M.transform(model, normal, 0).slice(0, 3));
function viewFromSite(day, direction = 1, distance = 10.5) {
  const center = systemAt(day).earth.position, up = observerAt(day, sites[0]).up;
  const eye = M.add(center, M.scale(up, byId.earth.radius * distance * direction));
  const fov = M.radians(28), projection = M.perspective(fov, 2, 0.045, 450);
  return { eye, projection, matrix: M.multiply(projection, M.lookAt(eye, center)), focalLength: 1 / Math.tan(fov / 2) };
}
const markers = fixture => fixture.gl.draws.filter(draw =>
  draw.prog === fixture.renderer.programs.path.handle && draw.mode === fixture.gl.TRIANGLES);

test("the rendered Earth's north pole follows the J2000 ecliptic frame, not the screen tilt axis", () => {
  const fixture = globeFixture(), tilt = M.radians(23.43929);
  const expectedNorth = [0, Math.cos(tilt), -Math.sin(tilt)];
  for (const day of [MIN_DAYS, -9000, 0, 9600.5, MAX_DAYS]) {
    const { draw, states } = fixture.render(day), model = draw.model;
    vectorNear(renderedNormal(model, [0, 1, 0]), expectedNorth);
    vectorNear(M.transform(model, [0, 0, 0]), states.earth.position, 1e-6);
    const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(axis => M.transform(model, axis, 0).slice(0, 3));
    axes.forEach(axis => near(Math.hypot(...axis), byId.earth.radius));
    near(M.dot(axes[0], axes[1]), 0);
    near(M.dot(axes[1], axes[2]), 0);
    near(M.dot(axes[2], axes[0]), 0);
    assert.ok(M.dot(M.cross(axes[0], axes[1]), axes[2]) > 0, "Earth's texture must not be mirrored");
  }
});

test("Greenwich and east-positive surface longitudes match the sidereal reference at J2000", () => {
  const { draw } = globeFixture().render(0), model = draw.model;
  const tilt = M.radians(23.43929);
  // NASA's reference GMST is 280.46061837 degrees at JD 2451545.
  for (const latitude of [-90, -33.92, 0, 22.34, 90]) {
    for (const longitude of [-180, -90, 0, 90, 114.18, 180]) {
      const theta = M.radians(280.46061837 + longitude), lat = M.radians(latitude);
      const x = Math.cos(lat) * Math.cos(theta), y = Math.cos(lat) * Math.sin(theta), z = Math.sin(lat);
      const expected = [x, z * Math.cos(tilt) - y * Math.sin(tilt), -y * Math.cos(tilt) - z * Math.sin(tilt)];
      vectorNear(renderedNormal(model, surfaceNormal(latitude, longitude)), expected);
    }
  }
});

test("Hong Kong's globe daylight and solar zenith agree with the sky station through the seasons", () => {
  const fixture = globeFixture(), site = sites[0], normal = surfaceNormal(site.latitude, site.longitude);
  const noons = [["2026-06-21T04:00", 84, 86], ["2026-12-21T04:00", 43, 45]];
  const moments = ["2026-01-01T00:00", "2026-03-20T04:00", "2026-06-21T16:00", ...noons.map(item => item[0])];
  for (const timestamp of moments) {
    const day = parseUTCMinute(timestamp), { draw } = fixture.render(day);
    const observer = observerAt(day, site), worldNormal = renderedNormal(draw.model, normal);
    const stationAltitude = degrees(observe("sun", observer).altitude);
    vectorNear(worldNormal, observer.up);
    const altitude = degrees(Math.asin(M.clamp(M.dot(worldNormal, draw.light), -1, 1)));
    // Globe lighting uses parallel solar rays; the topocentric station includes Earth's radius.
    near(90 - altitude, 90 - stationAltitude, 0.003);
    const noon = noons.find(item => item[0] === timestamp);
    if (noon) assert.ok(altitude > noon[1] && altitude < noon[2], `Unexpected Hong Kong noon altitude ${altitude}`);
  }
});

test("Earth turns eastwards at the sidereal rate without moving its axis or its UV meridian", () => {
  const fixture = globeFixture(), siderealDay = 360 / 360.98564736629;
  const first = fixture.render(0).draw.model;
  const quarter = fixture.render(siderealDay / 4).draw.model;
  const again = fixture.render(siderealDay).draw.model;
  const prime = renderedNormal(first, [0, 0, 1]);
  const east = renderedNormal(first, [1, 0, 0]);
  vectorNear(renderedNormal(quarter, [0, 0, 1]), east);
  vectorNear(renderedNormal(again, [0, 0, 1]), prime);
  vectorNear(renderedNormal(quarter, [0, 1, 0]), renderedNormal(first, [0, 1, 0]));
});

test("the Hong Kong locator stays on the geographic station and reuses existing meshes without GPU uploads", () => {
  const fixture = globeFixture(), { renderer, gl } = fixture;
  const budget = () => [gl.buffers.length, gl.uploads, gl.textures.length, gl.programs.length];
  const start = parseUTCMinute("2026-06-21T04:00");
  fixture.render(start, viewFromSite(start));
  const initial = budget();
  for (const day of [start, start + 0.25, start + 0.5, start - 182]) {
    const { states } = fixture.render(day, viewFromSite(day));
    const shown = markers(fixture);
    assert.equal(shown.length, 2);
    assert.equal(shown[0].vertex, renderer.ring.vertex);
    assert.equal(shown[1].vertex, renderer.sphere.vertex);
    for (const draw of shown) {
      assert.ok(draw.depth && draw.write && !draw.blend, "The locator must be depth-tested against Earth");
      const markerPosition = M.transform(draw.model, [0, 0, 0]).slice(0, 3);
      const fromEarth = M.subtract(markerPosition, states.earth.position);
      vectorNear(M.normalize(fromEarth), observerAt(day, sites[0]).up, 3e-6);
      near(Math.hypot(...fromEarth) / byId.earth.radius, 1.014, 3e-6);
    }
    assert.deepEqual(budget(), initial);
  }
});

test("the Hong Kong locator stays hidden behind Earth, in the overview and while another planet is selected", () => {
  const fixture = globeFixture(), day = parseUTCMinute("2026-12-21T04:00");
  fixture.render(day, viewFromSite(day));
  assert.equal(markers(fixture).length, 2);
  fixture.render(day, viewFromSite(day, -1));
  assert.equal(markers(fixture).length, 0, "The marker must not shine through Earth's far side");
  fixture.render(day, viewFromSite(day, 1, 200));
  assert.equal(markers(fixture).length, 0, "The marker must not crowd the distant orbital overview");
  fixture.render(day, viewFromSite(day), { selected: "saturn" });
  assert.equal(markers(fixture).length, 0);
});
