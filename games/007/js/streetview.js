"use strict";

var TwistStreetView = (function (geometry, renderer, cube, game) {
  const vertex = `
    attribute vec3 aPosition, aNormal, aColour;
    uniform mat4 uModel, uVP;
    uniform vec3 uSky, uSun;
    varying mediump vec3 vColour;
    void main() {
      vec3 n = normalize((uModel * vec4(aNormal, 0.0)).xyz);
      vec3 p = aPosition;
      bool shadow = p.y <= -1.0;
      if (shadow) {
        float height = -1.0 - p.y;
        p.xz -= uSun.xz * height / max(0.55, uSun.y);
        p.y = 0.02;
      }
      float sun = max(dot(n, normalize(uSun)), 0.0);
      float sky = n.y * 0.5 + 0.5;
      float direct = smoothstep(-0.04, 0.10, uSun.y) * (1.0 - 0.76 * uSky.z);
      vec3 ambient = mix(vec3(0.45,0.60,0.72), vec3(0.77,0.83,0.85), uSky.x);
      vec3 beam = mix(vec3(0.32,0.29,0.22), vec3(0.64,0.32,0.12), uSky.y);
      vColour = aColour * (ambient * (0.80 + 0.20 * sky) + beam * sun * direct);
      if (shadow) vColour *= 1.0 - direct * 0.38;
      gl_Position = uVP * uModel * vec4(p, 1.0);
    }`;
  const fragment = `
    precision mediump float;
    varying vec3 vColour;
    void main() { gl_FragColor = vec4(vColour, 1.0); }`;
  const identity = new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);

  class Atlas {
    constructor(canvas, gl) {
      this.canvas = canvas;
      this.gl = gl;
      this.shader = renderer.program(gl, vertex, fragment, ["aPosition","aNormal","aColour"], ["uVP","uModel","uSky","uSun"]);
      this.models = new Map();
      this.die = this.upload(geometry.die());
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.clearColor(0, 0, 0, 0);
    }
    upload(data) {
      const gl = this.gl, buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      return { buffer, count: data.length / 9 };
    }
    draw(board, cam, model, sky, deviceScale = 1) {
      const gl = this.gl, shader = this.shader, canvas = this.canvas;
      if (!this.models.has(board)) this.models.set(board, this.upload(geometry.city(board, cam)));
      const dpr = Math.min(deviceScale || 1, 2);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(shader.handle);
      gl.uniformMatrix4fv(shader.uVP, false, cam.vp);
      gl.uniform3f(shader.uSky, sky.daylight, sky.warmth, sky.cloud);
      gl.uniform3f(shader.uSun, ...(sky.sun || [-0.55,0.82,-0.35]));
      const attributes = [shader.aPosition, shader.aNormal, shader.aColour];
      for (const attr of attributes) gl.enableVertexAttribArray(attr);
      for (const [part, transform] of [[this.models.get(board), identity], [this.die, model]]) {
        gl.bindBuffer(gl.ARRAY_BUFFER, part.buffer);
        attributes.forEach((attr, i) => gl.vertexAttribPointer(attr, 3, gl.FLOAT, false, 36, i * 12));
        gl.uniformMatrix4fv(shader.uModel, false, transform);
        gl.drawArrays(gl.TRIANGLES, 0, part.count);
      }
    }
  }

  function svg(tag, attributes, text) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes || {})) node.setAttribute(name, value);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function path(cam, points, height = 0) {
    return points.map((p, i) => (i ? "L" : "M") + cam.project(p, height).map(n => n.toFixed(2)).join(" ")).join("");
  }
  function located(cam, point, style, height = 0) {
    const [x,y] = cam.project(point, height);
    return svg("g", { class: style, transform: "translate(" + x.toFixed(2) + " " + y.toFixed(2) + ")" });
  }
  function paperMap(group, board, cam) {
    group.replaceChildren();
    for (const building of board.scene.buildings) {
      group.append(svg("path", { d: building.rings.map(ring => path(cam, ring) + "Z").join(""),
        "fill-rule": "evenodd", fill: geometry.materials[building.landmarkId] || "#7e9f8e",
        stroke: "#3c655e", "stroke-width": 1 }));
    }
    for (const road of board.scene.roads) group.append(svg("path", {
      d: road.paths.map(p => path(cam, p)).join(""), fill: "none", stroke: "#96aca0", "stroke-width": 4
    }));
  }
  function preview(group, board, from, to) {
    const cam = geometry.camera(board);
    paperMap(group, board, cam);
    group.append(svg("path", { d: board.edges.map(e => path(cam, e.path)).join(""), class: "roll-preview-roads" }));
    const start = board.nodes.get(from), edge = Object.values(start.exits).find(e => e.to === to);
    group.append(svg("path", { d: path(cam, edge.path), fill: "none", stroke: "#ffcc78", "stroke-width": 9 }));
    for (const stop of [start, board.nodes.get(to)]) {
      const pin = located(cam, stop.point);
      pin.append(svg("circle", { r: 12, fill: "#f7ddae", stroke: "#193f3b", "stroke-width": 5 }));
      group.append(pin);
    }
  }

  function bind(byId, move, redraw) {
    const canvas = byId("roll-canvas"), fallback = byId("roll-fallback"), token = byId("roll-token");
    let board, cam, atlas = null, attempted = false, lost = false;
    function showSurface() {
      const display = atlas ? "none" : "inline";
      fallback.setAttribute("display", display); token.setAttribute("display", display);
    }
    function graphics() {
      if (attempted || lost) return;
      attempted = true;
      try {
        const gl = canvas.getContext?.("webgl", { alpha: true, antialias: true, depth: true });
        if (gl) atlas = new Atlas(canvas, gl);
      } catch { /* The same intersections and controls run on the printed board. */ }
      showSurface();
    }
    canvas.addEventListener("webglcontextlost", e => {
      e.preventDefault(); atlas = null; lost = true; showSurface(); redraw();
    });
    canvas.addEventListener("webglcontextrestored", () => { attempted = lost = false; redraw(); });
    function setBoard(next) {
      graphics();
      if (board === next) return;
      board = next; cam = geometry.camera(board);
      paperMap(fallback, board, cam);
      const tracks = byId("roll-tracks");
      tracks.replaceChildren(svg("path", { class: "roll-centres", d: board.edges.map(e => path(cam, e.path)).join("") }));
      for (const node of board.nodes.values()) {
        const [cx,cy] = cam.project(node.point);
        tracks.append(svg("circle", { cx, cy, r: 3.8, class: "roll-junction" }));
      }
      const length = (50 * cam.scale).toFixed(2);
      tracks.append(svg("path", { d: "M24 43V22m-5 8 5-8 5 8", class: "roll-guide", transform: "rotate(" + cam.northAngle + " 24 33)" }),
        svg("text", { x: 24, y: 16, class: "roll-map-type", "text-anchor": "middle" }, "N"),
        svg("path", { d: "M22 370v5h" + length + "v-5", class: "roll-guide" }),
        svg("text", { x: 22, y: 364, class: "roll-map-type" }, "50 m"));
    }
    function markRun(run, hinted, moving) {
      const marks = byId("roll-marks"), choices = byId("roll-neighbours");
      const goal = board.nodes.get(run.delivery.goal), landmark = board.scene.landmarks.find(p => p.id === run.delivery.landmark);
      const marker = located(cam, goal.point, "roll-goal-pin");
      marker.append(svg("circle", { r: 15 }), svg("circle", { r: 11 }), svg("path", { d: "M0 -15v-15h19l-5 5 5 5H0" }));
      const label = located(cam, landmark.point, "roll-landmark-pin");
      const left = cam.project(landmark.point)[0] > geometry.WIDTH - 136;
      label.append(svg("path", { d: left ? "M0 0l-10 13h-8" : "M0 0l10 13h8" }),
        svg("text", { x: left ? -21 : 21, y: 18, "text-anchor": left ? "end" : "start" }, landmark.zh));
      marks.replaceChildren(label, marker);
      const visited = new Map();
      for (const { edge } of run.trail) visited.set([edge.from,edge.to].sort().join("/"), edge);
      byId("roll-trail").replaceChildren(svg("path", { d: [...visited.values()].map(e => path(cam, e.path)).join("") }));
      choices.replaceChildren();
      if (moving || run.won) return;
      for (const edge of Object.values(run.node.exits)) {
        const dest = board.nodes.get(edge.to), spec = game.DIRECTIONS[edge.dir];
        const pin = located(cam, dest.point, "roll-choice" + (hinted === edge.dir ? " hinted" : ""));
        pin.setAttribute("role", "button"); pin.setAttribute("tabindex", "0");
        pin.setAttribute("aria-label", "向" + spec.zh + "翻去" + dest.zh); pin.setAttribute("data-dir", edge.dir);
        pin.append(svg("circle", { r: 17, class: "roll-hit" }), svg("circle", { r: 8.6 }), svg("text", { y: 4.5 }, spec.arrow));
        pin.addEventListener("click", () => move(edge.dir));
        pin.addEventListener("keydown", e => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (!e.repeat) move(edge.dir);
          }
        });
        choices.append(pin);
      }
    }
    const top = svg("path", { d: "M0 -24l15 6-15 7-15-7Z" });
    const right = svg("path", { d: "M0 -11l15-7v14L0 3Z" });
    const left = svg("path", { d: "M0 -11l-15-7v14L0 3Z" });
    const letter = svg("text", { y: -14, "text-anchor": "middle" });
    token.replaceChildren(left, right, top, letter);
    function draw(run, travel, t, sky) {
      setBoard(run.board);
      const point = travel ? game.along(travel.edge, t) : run.node.point;
      if (atlas) {
        const model = geometry.dieMatrix(cam, point, travel?.faces || run.faces, travel?.edge.dir, t);
        atlas.draw(board, cam, model, sky, window.devicePixelRatio);
      } else {
        const faces = travel && t < 0.5 ? travel.faces : run.faces;
        const [x,y] = cam.project(point);
        token.setAttribute("transform", "translate(" + x + " " + (y - 5 * Math.sin(t * Math.PI)) + ")");
        for (const [shape, slot] of [[top,0],[right,2],[left,4]]) shape.setAttribute("fill", cube.FACE[faces[slot]].color);
        letter.textContent = faces[0];
      }
    }
    return { setBoard, markRun, draw };
  }
  return { Atlas, bind, preview };
})(typeof module !== "undefined" && module.exports ? require("./streetmesh.js") : TwistStreetMesh,
   typeof module !== "undefined" && module.exports ? require("./renderer.js") : TwistRenderer,
   typeof module !== "undefined" && module.exports ? require("./cube.js") : TwistCube,
   typeof module !== "undefined" && module.exports ? require("./streetroll.js") : TwistStreetRoll);

if (typeof module !== "undefined" && module.exports) module.exports = TwistStreetView;
