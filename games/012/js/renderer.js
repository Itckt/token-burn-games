(function (root) {
  "use strict";
  const common = typeof module === "object" && module.exports;
  const dep = name => common ? require("./" + name + ".js") : root.OrbitAtlas[name];
  const M = dep("math"), G = dep("geometry"), textures = dep("surfaces"), shaders = dep("shaders");
  const { orbits } = dep("physics"), { bodies, planets, sun, moon, byId } = dep("catalog");
  const { shape: lunarShape, moonMatrix } = dep("lunar");
  const { celestialNorth, observerAt, sites } = dep("sky");
  const { APSIDES } = dep("observations");
  const air = {
    sun: [0, 0, 0], moon: [0, 0, 0], mercury: [0, 0, 0], venus: [0.23, 0.16, 0.08], earth: [0.24, 0.54, 0.85],
    mars: [0.19, 0.09, 0.04], jupiter: [0.17, 0.15, 0.12], saturn: [0.18, 0.16, 0.11],
    uranus: [0.18, 0.32, 0.33], neptune: [0.12, 0.25, 0.46]
  };
  const studioLight = M.normalize([-0.68, 0.69, 0.64]);
  const origin = [0, 0, 0], identity = M.bodyMatrix(origin, 1);
  const greenwich = Object.freeze({ latitude: 0, longitude: 0 });
  function geographicNormal(latitude, longitude) {
    const lat = M.radians(latitude), lon = M.radians(longitude);
    // Match geometry.sphere and the surface maps: Greenwich is +Z, east is +X.
    return [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
  }
  function earthModel(days, position = origin, radius = 1) {
    const frame = observerAt(days, greenwich);
    // Use the same J2000 north pole and sidereal meridian as the sky station.
    // A screen-space axial tilt alone places the pole at the wrong azimuth.
    return M.basisMatrix(position, frame.east, celestialNorth, frame.up, radius);
  }
  const hongKong = sites.find(site => site.id === "kowloon");
  const harbourSite = sites.find(site => site.id === "harbour");
  const geography = common ? require("./hk-geography.js") : root.OrbitAtlas.hkGeography;
  const { normalForMonth } = common ? require("./hk-reference.js") : root.OrbitAtlas.hkReference;
  const previewFerry = geography.ferryPosition(320);
  const januaryAir = normalForMonth(1);
  // Victoria Peak, rounded summit location and published 552 m elevation.
  const peak = geography.localMetres(harbourSite, { latitude: 22.275, longitude: 114.144 }, 552);
  const peakAz = Math.atan2(-peak.east, -peak.north);
  const peakY = peak.up / Math.hypot(peak.east, peak.north, peak.up);
  const hongKongNormal = geographicNormal(hongKong.latitude, hongKong.longitude);
  const hongKongEast = [Math.cos(M.radians(hongKong.longitude)), 0, -Math.sin(M.radians(hongKong.longitude))];
  const hongKongRing = M.basisMatrix(M.scale(hongKongNormal, 1.014), hongKongEast, hongKongNormal,
    M.cross(hongKongEast, hongKongNormal), 0.035);
  const hongKongDot = M.bodyMatrix(M.scale(hongKongNormal, 1.014), 0.021);
  function rotatingModel(body, days, position, radius) {
    if (body.id === "earth") return earthModel(days, position, radius);
    const spin = M.wrap(days, Math.abs(body.spinDays)) / body.spinDays * M.TAU;
    const tilted = M.bodyMatrix(body.id === "saturn" ? origin : position, radius, M.radians(body.tilt), spin);
    // Saturn's pole has a fixed azimuth as the surface rotates beneath the rings.
    return body.id === "saturn" ? M.multiply(M.bodyMatrix(position, 1, 0, -0.88), tilted) : tilted;
  }
  const sectorColors = {
    perihelion: { fill: [1, 0.64, 0.32, 0.23], edge: [1, 0.64, 0.32, 0.78] },
    aphelion: { fill: [0.46, 0.72, 1, 0.23], edge: [0.46, 0.72, 1, 0.78] }
  };

  function program(gl, sources) {
    const handle = gl.createProgram();
    const compiled = [];
    try {
      for (const [type, source] of [[gl.VERTEX_SHADER, sources.vertex], [gl.FRAGMENT_SHADER, sources.fragment]]) {
        const shader = gl.createShader(type);
        compiled.push(shader);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || "Shader compilation failed");
        gl.attachShader(handle, shader);
      }
      gl.bindAttribLocation(handle, 0, "aPosition");
      gl.bindAttribLocation(handle, 1, "aData");
      gl.linkProgram(handle);
      if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(handle) || "Shader linking failed");
    } catch (error) {
      gl.deleteProgram(handle);
      throw error;
    } finally {
      compiled.forEach(shader => gl.deleteShader(shader));
    }
    const uniforms = new Map();
    return { handle, at(name) {
      if (!uniforms.has(name)) uniforms.set(name, gl.getUniformLocation(handle, name));
      return uniforms.get(name);
    } };
  }

  function buffer(gl, target, data, usage = gl.STATIC_DRAW) {
    const handle = gl.createBuffer();
    gl.bindBuffer(target, handle);
    gl.bufferData(target, data, usage);
    return handle;
  }
  function mesh(gl, source) {
    return { vertex: buffer(gl, gl.ARRAY_BUFFER, source.vertices),
      index: buffer(gl, gl.ELEMENT_ARRAY_BUFFER, source.indices), count: source.indices.length };
  }
  function pathBuffer(gl, data) {
    return { buffer: buffer(gl, gl.ARRAY_BUFFER, data), count: data.length / 3 };
  }
  function vertices(gl, handle, size, extra = 0) {
    const stride = (size + extra) * 4;
    gl.bindBuffer(gl.ARRAY_BUFFER, handle);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, size, gl.FLOAT, false, stride, 0);
    if (extra) {
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, extra, gl.FLOAT, false, stride, size * 4);
    } else gl.disableVertexAttribArray(1);
  }
  function drawMesh(gl, shape) {
    vertices(gl, shape.vertex, 3, 2);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, shape.index);
    gl.drawElements(gl.TRIANGLES, shape.count, gl.UNSIGNED_SHORT, 0);
  }
  function upload(gl, bitmap) {
    const handle = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, handle);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, bitmap.width, bitmap.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, bitmap.data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    return handle;
  }

  class Renderer {
    constructor(canvas, portrait = false) {
      this.canvas = canvas;
      const gl = canvas.getContext("webgl", { alpha: portrait, antialias: true, depth: true, premultipliedAlpha: true });
      if (!gl) throw new Error("WebGL is unavailable");
      this.gl = gl;
      this.programs = {};
      const names = portrait ? ["body", "rings"] : Object.keys(shaders);
      for (const name of names) this.programs[name] = program(gl, shaders[name]);
      this.sphere = mesh(gl, G.sphere());
      this.ring = mesh(gl, G.ring());
      this.textures = new Map();
      if (!portrait) {
        this.quad = buffer(gl, gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]));
        this.tracks = new Map();
        this.sectors = new Map();
        this.trails = [];
        this.lunarTrack = pathBuffer(gl, G.orbitPath(lunarShape, 1, 128));
        for (const body of planets) {
          const orbit = orbits[body.id];
          this.tracks.set(body.id, pathBuffer(gl, G.orbitPath(orbit, body.track)));
          this.sectors.set(body.id, Object.keys(APSIDES).map(kind => ({
            ...pathBuffer(gl, G.apsisSector(orbit, body.track, kind)), ...sectorColors[kind]
          })));
        }
        this.stars = this.pointBuffer(G.stars());
        this.asteroids = this.pointBuffer(G.asteroidBelt());
        this.dust = upload(gl, textures.dustMap());
      }
      gl.clearColor(0, 0, 0, portrait ? 0 : 1);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
    }
    pointBuffer(data) {
      return { buffer: buffer(this.gl, this.gl.ARRAY_BUFFER, data), count: data.length / 5 };
    }
    use(name) {
      const p = this.programs[name];
      this.gl.useProgram(p.handle);
      return p;
    }
    resize(width, height, ratio = 1) {
      const density = Math.min(ratio, 2, Math.sqrt(2400000 / Math.max(1, width * height)));
      const w = Math.max(1, Math.round(width * density)), h = Math.max(1, Math.round(height * density));
      if (this.canvas.width !== w) this.canvas.width = w;
      if (this.canvas.height !== h) this.canvas.height = h;
      this.ratio = density;
      this.gl.viewport(0, 0, w, h);
    }
    alphaBlend() {
      const gl = this.gl;
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
    sphereBody(body, model, view, light, eyepiece = false) {
      const gl = this.gl, p = this.use("body");
      if (!this.textures.has(body.id)) this.textures.set(body.id, upload(gl, textures.textureFor(body.id)));
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.textures.get(body.id));
      gl.uniform1i(p.at("uSurface"), 0);
      gl.uniformMatrix4fv(p.at("uVP"), false, view.matrix);
      gl.uniformMatrix4fv(p.at("uModel"), false, model);
      gl.uniform3fv(p.at("uEye"), view.eye);
      gl.uniform3fv(p.at("uLight"), light);
      gl.uniform3fv(p.at("uPole"), M.normalize([model[4], model[5], model[6]]));
      gl.uniform3fv(p.at("uAir"), air[body.id]);
      gl.uniform1f(p.at("uStar"), body.id === "sun" ? 1 : 0);
      gl.uniform1f(p.at("uRinged"), body.id === "saturn" ? 1 : 0);
      gl.uniform1f(p.at("uEyepiece"), eyepiece ? 1 : 0);
      drawMesh(gl, this.sphere);
    }
    drawRings(model, center, radius, view, light) {
      const gl = this.gl, p = this.use("rings");
      gl.uniformMatrix4fv(p.at("uVP"), false, view.matrix);
      gl.uniformMatrix4fv(p.at("uModel"), false, model);
      gl.uniform3fv(p.at("uLight"), light);
      gl.uniform3fv(p.at("uCenter"), center);
      gl.uniform1f(p.at("uRadius"), radius);
      gl.disable(gl.CULL_FACE);
      this.alphaBlend();
      drawMesh(gl, this.ring);
      gl.disable(gl.BLEND);
    }
    points(group, view, sky) {
      const gl = this.gl, p = this.use("points");
      gl.uniformMatrix4fv(p.at("uVP"), false, view.matrix);
      gl.uniform1f(p.at("uSky"), sky ? 1 : 0);
      gl.uniform1f(p.at("uRatio"), this.ratio);
      vertices(gl, group.buffer, 3, 2);
      gl.drawArrays(gl.POINTS, 0, group.count);
    }
    earthMarker(model, view) {
      const center = [model[12], model[13], model[14]], radius = Math.hypot(model[0], model[1], model[2]);
      const clip = M.transform(view.matrix, center);
      if (clip[3] <= 0 || Math.abs(clip[2]) > clip[3]) return;
      const pixelRadius = radius * view.focalLength * this.canvas.height / (2 * clip[3] * this.ratio);
      if (!(pixelRadius >= 24)) return;
      const normal = M.normalize(M.transform(model, hongKongNormal, 0).slice(0, 3));
      const site = M.add(center, M.scale(normal, radius));
      if (M.dot(normal, M.normalize(M.subtract(view.eye, site))) <= 0.10) return;
      const gl = this.gl, p = this.use("path");
      gl.uniformMatrix4fv(p.at("uVP"), false, view.matrix);
      gl.uniformMatrix4fv(p.at("uModel"), false, M.multiply(model, hongKongRing));
      gl.uniform4fv(p.at("uColor"), [0.35, 0.95, 0.79, 1]);
      drawMesh(gl, this.ring);
      gl.uniformMatrix4fv(p.at("uModel"), false, M.multiply(model, hongKongDot));
      gl.uniform4fv(p.at("uColor"), [1, 0.74, 0.40, 1]);
      drawMesh(gl, this.sphere);
    }
    orbitGuides(states, view, options) {
      const gl = this.gl;
      const sectors = options.sweeps && this.sectors.get(options.selected);
      if (sectors || options.orbits) {
        const p = this.use("path");
        gl.uniformMatrix4fv(p.at("uVP"), false, view.matrix);
        gl.uniformMatrix4fv(p.at("uModel"), false, identity);
        if (sectors) {
          for (const sector of sectors) {
            vertices(gl, sector.buffer, 3);
            gl.uniform4fv(p.at("uColor"), sector.fill);
            gl.drawArrays(gl.TRIANGLE_FAN, 0, sector.count - 1);
            gl.uniform4fv(p.at("uColor"), sector.edge);
            gl.drawArrays(gl.LINE_STRIP, 0, sector.count);
          }
        }
        if (options.orbits) {
          for (const [id, track] of this.tracks) {
            gl.uniform4fv(p.at("uColor"), id === options.selected
              ? [0.95, 0.60, 0.33, 0.80] : [0.57, 0.66, 0.70, 0.42]);
            vertices(gl, track.buffer, 3);
            gl.drawArrays(gl.LINE_LOOP, 0, track.count);
          }
          if (options.moon) {
            gl.uniformMatrix4fv(p.at("uModel"), false, options.moon.guide);
            gl.uniform4fv(p.at("uColor"), [0.68, 0.78, 0.94, 0.72]);
            vertices(gl, this.lunarTrack.buffer, 3);
            gl.drawArrays(gl.LINE_LOOP, 0, this.lunarTrack.count);
          }
        }
      }
      if (options.linkTarget) {
        const p = this.use("link");
        gl.uniformMatrix4fv(p.at("uVP"), false, view.matrix);
        gl.uniform3fv(p.at("uFrom"), states[options.selected].position);
        gl.uniform3fv(p.at("uTo"), states[options.linkTarget].position);
        vertices(gl, this.quad, 2);
        gl.drawArrays(gl.LINES, 0, 2);
      }
    }
    motionTrails(from, to, day, duration, view) {
      const gl = this.gl, p = this.use("trail");
      gl.uniformMatrix4fv(p.at("uVP"), false, view.matrix);
      gl.uniform1f(p.at("uRatio"), this.ratio);
      for (const [i, id] of [from, to].entries()) {
        if (!Object.hasOwn(orbits, id)) continue;
        const track = this.trails[i] ||= { vertices: new Float32Array(G.TRAIL_FLOATS) };
        if (track.id !== id || track.day !== day || track.duration !== duration) {
          G.writeMotionTrail(track.vertices, orbits[id], byId[id].track, day, duration);
          if (track.buffer) {
            gl.bindBuffer(gl.ARRAY_BUFFER, track.buffer);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, track.vertices);
          } else track.buffer = buffer(gl, gl.ARRAY_BUFFER, track.vertices, gl.DYNAMIC_DRAW);
          Object.assign(track, { id, day, duration });
        }
        vertices(gl, track.buffer, 3, 2);
        gl.uniform3fv(p.at("uTint"), i === 0 ? [1, 0.71, 0.40] : [0.42, 0.91, 0.82]);
        gl.drawArrays(gl.LINE_STRIP, 0, G.TRAIL_STEPS + 1);
        gl.drawArrays(gl.POINTS, G.TRAIL_STEPS + 1, G.TRAIL_MARKS);
      }
    }
    scene(states, days, view, options) {
      const gl = this.gl;
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      const sky = this.use("sky");
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.dust);
      gl.uniform1i(sky.at("uDust"), 0);
      vertices(gl, this.quad, 2);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.depthMask(false);
      this.alphaBlend();
      this.points(this.stars, view, true);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.enable(gl.CULL_FACE);

      let saturnModel, saturnLight, earth;
      for (const body of bodies) {
        const pos = states[body.id].position;
        const model = rotatingModel(body, days, pos, body.radius);
        const light = body.id === "sun" ? studioLight : M.normalize(M.scale(pos, -1));
        if (body.id === "saturn") { saturnModel = model; saturnLight = light; }
        if (body.id === "earth") earth = model;
        this.sphereBody(body, model, view, light);
      }
      if (options.moon) this.sphereBody(moon, options.moon.model, view, options.moon.light);
      if (options.selected === "earth") this.earthMarker(earth, view);
      gl.disable(gl.CULL_FACE);
      gl.depthMask(false);
      this.alphaBlend();
      this.orbitGuides(states, view, options);
      if (options.trailDays > 0) this.motionTrails(options.selected, options.destination, days, options.trailDays, view);
      this.points(this.asteroids, view, false);
      const glow = this.use("glow");
      gl.uniformMatrix4fv(glow.at("uVP"), false, view.matrix);
      const size = sun.radius * 6;
      gl.uniform2f(glow.at("uSize"), size * view.projection[0], size * view.projection[5]);
      gl.blendFunc(gl.ONE, gl.ONE);
      vertices(gl, this.quad, 2);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      this.drawRings(saturnModel, states.saturn.position, byId.saturn.radius, view, saturnLight);
      gl.depthMask(true);
    }
    portrait(body, width, height, ratio = 1) {
      this.resize(width, height, ratio);
      const aspect = width / height;
      const halfHeight = Math.max(1.14, (body.id === "saturn" ? 2.38 : 1.17) / aspect);
      const distance = halfHeight / Math.tan(M.radians(12)) + 0.10;
      const eye = M.scale(M.normalize([0.12, body.id === "saturn" ? 0.48 : 0.23, 1]), distance);
      const view = { eye, matrix: M.multiply(M.perspective(M.radians(24), aspect, 0.1, Math.max(30, distance + 5)),
        M.lookAt(eye, origin)) };
      const model = M.bodyMatrix(origin, 1, M.radians(body.tilt), body.id === "earth" ? -0.26 : 0.23);
      this.drawGlobe(body, model, view, studioLight, false);
    }
    eyepiece(body, days, observation, width, height, ratio = 1) {
      this.resize(width, height, ratio);
      // Parallel rays keep the projected terminator and disk fraction consistent with the readout.
      const aspect = width / height, extent = body.id === "saturn" ? 2.42 : 1.13;
      const halfHeight = extent / Math.min(1, aspect);
      const projection = M.orthographic(halfHeight, aspect, 0.5, 9.5);
      const eye = M.scale(observation.eye, 5);
      const view = { eye, matrix: M.multiply(projection, M.lookAt(eye, origin, celestialNorth)) };
      const model = body === moon ? moonMatrix(observation.lunar, origin, 1) : rotatingModel(body, days, origin, 1);
      this.drawGlobe(body, model, view, body === sun ? studioLight : observation.light, true);
    }
    drawGlobe(body, model, view, light, eyepiece) {
      const gl = this.gl;
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      this.sphereBody(body, model, view, light, eyepiece);
      if (body.id === "saturn") this.drawRings(model, origin, 1, view, light);
    }
  }

  // Dedicated harbour programs keep a waterfront visit independent of the
  // atlas's meshes and textures. Both passes use the same solar direction.
  const harbourPrecision = `#ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
  `;
  const harbourSky = {
    vertex: harbourPrecision + `
      attribute vec2 aPosition;
      varying vec2 vScreen;
      void main() { vScreen = aPosition; gl_Position = vec4(aPosition, 1.0, 1.0); }`,
    fragment: harbourPrecision + `
      varying vec2 vScreen;
      uniform vec3 uForward, uRight, uUp, uSun;
      uniform vec4 uFerry;
      uniform vec2 uAir, uPeak;
      uniform float uPhase, uEyeHeight;
      float hash(vec2 p) {
        vec3 q = fract(p.xyx * vec3(0.1031,0.1057,0.0973));
        q += dot(q, q.yzx + 19.19);
        return fract((q.x + q.y) * q.z);
      }
      float cloudNoise(vec2 p) {
        vec2 i = floor(p), a = fract(p);
        a = a*a*(3.0-2.0*a);
        return mix(mix(hash(i),hash(i+vec2(1,0)),a.x),
                   mix(hash(i+vec2(0,1)),hash(i+vec2(1)),a.x),a.y);
      }
      void main() {
        vec3 ray = normalize(uForward + vScreen.x * uRight + vScreen.y * uUp);
        float az = atan(-ray.x, ray.z);
        float light = smoothstep(-0.105, 0.085, uSun.y);
        float west = max(0.0, dot(normalize(ray.xz), normalize(uSun.xz)));
        float moisture = smoothstep(0.68,0.84,uAir.y);
        vec3 horizon = mix(vec3(0.55,0.44,0.59), vec3(1.0,0.73,0.51), light);
        horizon += vec3(0.18,0.10,0.035) * pow(west, 12.0);
        vec3 zenith = mix(vec3(0.075,0.14,0.29), vec3(0.27,0.50,0.64), light);
        vec3 color = mix(horizon, zenith, pow(smoothstep(-0.02,0.57,ray.y),0.57));
        // Streaks sit in angular sky coordinates so they stay put during a pan.
        vec2 sky = vec2(az * 4.3 + 8.0, ray.y * 15.0 + 2.0);
        float bank = 0.68*cloudNoise(sky) + 0.32*cloudNoise(2.6*sky);
        float edge = 0.84 - 0.46*uAir.x;
        float cloud = smoothstep(edge-0.08,edge+0.12,bank) * smoothstep(0.01,0.13,ray.y);
        vec3 underside = mix(zenith*0.91, vec3(0.75,0.60,0.62), light*0.68 + west*0.20);
        color = mix(color, mix(horizon,underside,smoothstep(edge,edge+0.17,bank)), cloud*0.70);
        float sunDistance = length(ray - uSun);
        color += vec3(0.31,0.15,0.048) * exp(-sunDistance * 13.0) * light;
        color = mix(color, vec3(1.0,0.94,0.75), 1.0 - smoothstep(0.0043,0.0056,sunDistance));

        float da = az - uPeak.x;
        float peak = exp(-9.0 * da * da);
        float foothills = 0.068 + 0.024*sin(az*7.0) + 0.012*sin(az*18.0) + 0.004*sin(az*42.0);
        float farRidge = mix(foothills,uPeak.y,peak);
        float nearRidge = 0.042 + 0.036*peak + 0.016*sin(az*9.0+1.5) + 0.006*sin(az*28.0);
        vec3 mountain = mix(vec3(0.23,0.27,0.39),vec3(0.60,0.49,0.52),light);
        mountain = mix(mountain,horizon,0.08+0.21*moisture);
        color = mix(color, mountain, 1.0 - smoothstep(farRidge,farRidge+0.002,ray.y));
        color = mix(color, mountain * vec3(0.72,0.81,0.90), 1.0 - smoothstep(nearRidge,nearRidge+0.002,ray.y));
        if (ray.y < 0.0) {
          float distanceM = min(2600.0, uEyeHeight / max(0.003, -ray.y));
          vec2 p = ray.xz * distanceM;
          float phase = uPhase * 0.8;
          float ripple = 0.5 + 0.5 * sin(distanceM * 0.42 + phase + 2.9*sin(p.x*0.074 + phase*0.3));
          float flecks = ripple * (0.5 + 0.5*sin(p.x*0.21 + p.y*0.047 + phase));
          float haze = exp(-max(-ray.y, 0.0) * 5.5);
          vec3 water = mix(vec3(0.055,0.16,0.22), vec3(0.39,0.48,0.51), light * 0.55 + haze * 0.35);
          float sunPath = pow(west, 105.0) * light;
          color = mix(water, horizon, haze*0.18 + sunPath*0.28);
          color += (vec3(0.045,0.082,0.094) + sunPath*vec3(0.60,0.39,0.17))
                 * smoothstep(0.46,0.93,flecks) * (1.0-smoothstep(1100.0,2500.0,distanceM));
          vec2 relative = p - uFerry.xy;
          float astern = -dot(relative,uFerry.zw);
          float across = abs(dot(relative,vec2(-uFerry.w,uFerry.z)));
          float trail = smoothstep(7.0,17.0,astern)*(1.0-smoothstep(24.0,116.0,astern));
          float ridge = abs(across - (1.8+0.22*astern));
          float wake = trail * (1.0-smoothstep(0.7,3.2,ridge)) * (0.46+0.54*ripple);
          color = mix(color,vec3(0.77,0.86,0.82),wake*0.70);
        }
        gl_FragColor = vec4(color * (1.0 - 0.048*dot(vScreen,vScreen)), 1.0);
      }`
  };

  const harbourCity = {
    vertex: harbourPrecision + `
      attribute vec3 aPosition;
      attribute vec4 aData;
      uniform mat4 uVP;
      uniform float uMirror, uPhase, uWaterY;
      uniform vec4 uFerry;
      varying vec4 vFace;
      varying float vHeight;
      void main() {
        vFace = aData;
        vHeight = aPosition.y - uWaterY;
        vec3 pos = aPosition;
        if (aData.w >= 8.0) {
          mat2 course = mat2(uFerry.z,uFerry.w,-uFerry.w,uFerry.z);
          pos.xz = uFerry.xy + course * pos.xz;
          vFace.xy = course * aData.xy;
        }
        if (uMirror > 0.5) {
          pos.y = uWaterY - vHeight;
          pos.x += 1.9 * sin(vHeight * 0.10 + uPhase);
        }
        gl_Position = uVP * vec4(pos,1.0);
      }`,
    fragment: harbourPrecision + `
      uniform vec3 uSun;
      uniform float uMirror, uPhase;
      uniform vec2 uAir;
      varying vec4 vFace;
      varying float vHeight;
      float pattern(vec2 cell) {
        return fract(13.13 * fract(cell.x*0.173 + cell.y*0.317) * fract(cell.y*0.137 + 0.23));
      }
      void main() {
        float mat = vFace.w, light = smoothstep(-0.105,0.085,uSun.y);
        float face = dot(vFace.xy,uSun.xz);
        vec3 glass = mix(vec3(0.12,0.22,0.30),vec3(0.27,0.40,0.45),light);
        if (mat < 1.5) glass = mix(glass,vec3(0.40,0.42,0.48),0.36 + 0.12*mat);
        if (abs(mat-4.0) < 0.1) glass *= vec3(1.23,1.02,0.88);
        vec3 color = glass * (0.70 + 0.36*max(0.0,face) + 0.13*min(vHeight/400.0,1.0));
        color += vec3(0.40,0.23,0.14) * light * pow(max(0.0,face),2.0);
        if (mat < 5.0) {
          vec2 facade = vec2(vFace.z/6.4,vHeight/5.2), uv = fract(facade);
          float panes = smoothstep(0.12,0.26,uv.x) * (1.0-smoothstep(0.77,0.93,uv.x))
                      * smoothstep(0.16,0.33,uv.y) * (1.0-smoothstep(0.76,0.96,uv.y));
          float on = smoothstep(0.59,0.69,pattern(floor(facade)));
          vec3 lamp = mix(vec3(0.67,0.83,0.82),vec3(1.0,0.73,0.39),pattern(floor(facade)+1.0));
          color = mix(color, lamp, panes * on * (0.81-0.49*light));
          float rib = 1.0 - smoothstep(0.04,0.15,uv.x);
          color += vec3(0.12,0.16,0.17)*rib * (mat >= 2.0 ? 1.0 : 0.3);
          if (mat < 1.5) color = mix(color,vec3(0.53,0.52,0.59),0.08+0.15*smoothstep(0.68,0.84,uAir.y));
        } else if (mat < 7.5) {
          color = mix(vec3(0.37,0.48,0.52),vec3(0.87,0.72,0.53),light*max(0.0,face));
          if (mat > 6.5) color = vec3(0.98,0.62,0.42);
        } else {
          color = vec3(0.055,0.31,0.235);
          if (mat > 10.5) color = vec3(0.91,0.87,0.71);
          if (abs(mat-9.0) < 0.1) {
            float pane = smoothstep(0.14,0.26,fract(vFace.z/1.75)) * smoothstep(0.19,0.30,fract((vHeight-0.32)/2.35));
            float lamps = (1.0-light)*smoothstep(0.18,0.57,pattern(vec2(floor(vFace.z/1.75),floor(vHeight/2.35))));
            color = mix(vec3(0.91,0.88,0.74),mix(vec3(0.11,0.23,0.25),vec3(1.0,0.78,0.41),lamps),pane);
          }
          if (mat > 12.5) color = vec3(0.15,0.20,0.21);
          color *= 0.81 + 0.13*light + 0.14*max(0.0,face);
          if (abs(mat-12.0) < 0.1) color = vec3(1.0,0.92,0.70);
        }
        if (uMirror > 0.5) {
          float ripple = 0.5 + 0.5*sin(gl_FragCoord.y*0.95 + uPhase + sin(gl_FragCoord.x*0.037));
          gl_FragColor = vec4(mix(color,vec3(0.20,0.37,0.42),0.34),0.13+0.45*ripple);
        } else gl_FragColor = vec4(color,1.0);
      }`
  };

  class HarbourRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      const gl = canvas.getContext("webgl", { alpha: false, antialias: true, depth: true });
      if (!gl) throw new Error("Harbour WebGL unavailable");
      this.gl = gl;
      this.sky = program(gl, harbourSky);
      this.city = program(gl, harbourCity);
      this.quad = buffer(gl, gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]));
      const waterfront = G.harbourMesh();
      this.mesh = buffer(gl, gl.ARRAY_BUFFER, waterfront);
      this.count = waterfront.length / 7;
      this.ferryUniform = new Float32Array(4);
      gl.depthFunc(gl.LEQUAL);
    }
    draw(view, sun, phase, width, height, ratio, ferry = previewFerry, climate = januaryAir) {
      const gl = this.gl, canvas = this.canvas;
      const scale = Math.min(ratio, 2, Math.sqrt(1000000 / (width * height)));
      const w = Math.max(1, Math.floor(width * scale)), h = Math.max(1, Math.floor(height * scale));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      gl.viewport(0, 0, w, h);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(this.sky.handle);
      gl.uniform3fv(this.sky.at("uForward"), view.forward);
      gl.uniform3fv(this.sky.at("uRight"), view.right);
      gl.uniform3fv(this.sky.at("uUp"), view.up);
      gl.uniform3fv(this.sky.at("uSun"), sun);
      const boat = this.ferryUniform;
      boat[0] = ferry.east; boat[1] = -ferry.north; boat[2] = ferry.courseEast; boat[3] = -ferry.courseNorth;
      gl.uniform4fv(this.sky.at("uFerry"), boat);
      gl.uniform2f(this.sky.at("uAir"), climate.cloudPct / 100, climate.meanRHPct / 100);
      gl.uniform2f(this.sky.at("uPeak"), peakAz, peakY);
      gl.uniform1f(this.sky.at("uPhase"), phase);
      gl.uniform1f(this.sky.at("uEyeHeight"), harbourSite.elevationM);
      vertices(gl, this.quad, 2);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.useProgram(this.city.handle);
      gl.uniformMatrix4fv(this.city.at("uVP"), false, view.matrix);
      gl.uniform3fv(this.city.at("uSun"), sun);
      gl.uniform4fv(this.city.at("uFerry"), boat);
      gl.uniform2f(this.city.at("uAir"), climate.cloudPct / 100, climate.meanRHPct / 100);
      gl.uniform1f(this.city.at("uPhase"), phase);
      gl.uniform1f(this.city.at("uWaterY"), -harbourSite.elevationM);
      vertices(gl, this.mesh, 3, 4);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(this.city.at("uMirror"), 1);
      gl.drawArrays(gl.TRIANGLES, 0, this.count);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.uniform1f(this.city.at("uMirror"), 0);
      gl.drawArrays(gl.TRIANGLES, 0, this.count);
    }
  }

  const api = { program, earthModel, geographicNormal, Renderer, HarbourRenderer };
  if (common) module.exports = api;
  else (root.OrbitAtlas ||= {}).renderer = api;
})(globalThis);
