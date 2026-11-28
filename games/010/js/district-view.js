/* Static district, route ink and moving bicycle use three indexed draws. */
(function () {
  'use strict';
  const local=typeof module==='object' && module.exports;
  const M=local ? require('./math.js') : PocketPlaces.math;
  const G=local ? require('./mesh.js') : PocketPlaces.mesh;
  const renderer=local ? require('./renderer.js') : PocketPlaces.renderer;
  const model=local ? require('./district-model.js') : PocketPlaces.districtModel;
  const run=local ? require('./delivery.js') : PocketPlaces.delivery;
  const map=local ? require('./neighbourhood.js') : PocketPlaces.neighbourhood;
  const overview=state=>state.phase==='ready' || state.phase==='complete';
  const surface={
    vertex:`
      attribute vec3 a_position, a_normal, a_color;
      attribute float a_material, a_part;
      uniform mat4 u_camera, u_light;
      uniform vec4 u_riderPose;
      uniform float u_roll;
      varying mediump vec3 v_color, v_normal;
      varying mediump vec3 v_world;
      varying mediump vec3 v_light;
      varying mediump float v_material;
      void main() {
        float c=cos(u_riderPose.z), s=sin(u_riderPose.z);
        mat3 rotation=mat3(c,0.0,-s, 0.0,1.0,0.0, s,0.0,c);
        vec3 localPos=a_position;
        if(a_part>0.5 && a_part<2.5) {
          vec2 hub=vec2(0.91,a_part<1.5 ? -1.15 : 1.15);
          float cw=cos(u_roll), sw=sin(u_roll);
          localPos.yz=hub+mat2(cw,-sw,sw,cw)*(localPos.yz-hub);
        } else if(a_part>2.5) {
          float crank=a_part<3.5 ? 1.0 : -1.0;
          localPos.yz+=crank*vec2(sin(u_roll),cos(u_roll))*clamp(2.02-localPos.y,0.0,1.0)*0.23;
        }
        vec3 p=rotation*localPos*u_riderPose.w+vec3(u_riderPose.x,0.0,u_riderPose.y);
        v_world=p;
        v_normal=rotation*a_normal;
        v_color=a_color; v_material=a_material;
        v_light=(u_light*vec4(p,1.0)).xyz*0.5+0.5;
        gl_Position=u_camera*vec4(p,1.0);
      }`,
    fragment:`
      precision mediump float;
      uniform vec3 u_sun;
      uniform float u_night, u_rain, u_texel;
      uniform vec4 u_lampX, u_lampZ;
      uniform sampler2D u_shadow;
      varying mediump vec3 v_color, v_normal;
      varying mediump vec3 v_world;
      varying mediump vec3 v_light;
      varying mediump float v_material;
      float directLight(vec3 normal) {
        float angle=max(0.0,dot(normal,u_sun));
        if(u_sun.y<=0.0 || angle<=0.0) return 0.0;
        float light=0.0;
        for(int x=0;x<2;x++) for(int y=0;y<2;y++) {
          vec2 offset=(vec2(float(x),float(y))-0.5)*u_texel*1.5;
          vec2 depth=texture2D(u_shadow,v_light.xy+offset).rg;
          light+=step(v_light.z-0.0018-0.0018*(1.0-angle),dot(depth,vec2(1.0,1.0/255.0)));
        }
        return light*0.25*angle;
      }
      void main() {
        vec3 n=normalize(v_normal);
        float sky=n.y*0.5+0.5;
        float lowSun=1.0-smoothstep(0.02,0.49,u_sun.y);
        vec3 sunshine=mix(vec3(0.45,0.40,0.29),vec3(0.68,0.34,0.15),lowSun);
        vec3 day=v_color*(vec3(0.59,0.66,0.70)+0.17*sky+
          sunshine*directLight(n)*(1.0-0.63*u_rain));
        day=mix(day,day*vec3(0.84,0.94,1.0),0.5*u_rain);
        vec3 night=v_color*(vec3(0.20,0.31,0.41)+0.19*sky+
          0.12*max(0.0,dot(n,vec3(-0.42,0.81,0.41))));
        if(v_material>0.5 && v_material<1.5) night=vec3(1.0,0.76,0.38);
        if(v_material>1.5 && v_material<2.5) night=mix(v_color,vec3(1.0,0.52,0.21),0.48);
        if(v_material>2.5 && v_material<3.5) night=v_color*1.06;
        if(u_night>0.0 && v_world.y<7.0) {
          vec4 dx=(vec4(v_world.x)-u_lampX)/10.5, dz=(vec4(v_world.z)-u_lampZ)/10.5;
          vec4 falloff=max(vec4(1.0)-dx*dx-dz*dz,vec4(0.0));
          float pool=dot(falloff,falloff)*(1.0-smoothstep(3.0,7.0,v_world.y));
          night+=vec3(0.58,0.30,0.09)*pool*(0.35+0.65*sky);
          if(v_material>3.5) {
            vec4 streak=max(vec4(1.0)-dx*dx*6.0-dz*dz*0.42,vec4(0.0));
            night+=vec3(0.52,0.32,0.14)*dot(streak,streak)*u_rain;
          }
        }
        gl_FragColor=vec4(mix(day,night,u_night),1.0);
      }`
  };
  const shadow={
    vertex:`attribute vec3 a_position;
      uniform mat4 u_camera;
      void main() { gl_Position=u_camera*vec4(a_position,1.0); }`,
    fragment:`precision mediump float;
      void main() {
        float z=min(gl_FragCoord.z,0.9999);
        vec2 packedDepth=fract(z*vec2(1.0,255.0));
        packedDepth.x-=packedDepth.y/255.0;
        gl_FragColor=vec4(packedDepth,0.0,1.0);
      }`
  };
  function createGPU(gl) {
    const res=renderer.graphicsResources(gl);
    try {
      const ink=res.program(surface,{a_position:0,a_normal:1,a_color:2,a_material:3,a_part:4},
        ['camera','light','riderPose','roll','sun','night','rain','texel','shadow','lampX','lampZ']);
      const cast=res.program(shadow,{a_position:0},['camera']);
      gl.useProgram(ink.handle);
      gl.uniform4f(ink.lampX,...model.lamps.map(p=>p[0]));
      gl.uniform4f(ink.lampZ,...model.lamps.map(p=>p[1]));
      const limit=Math.min(...gl.getParameter(gl.MAX_VIEWPORT_DIMS),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
      const depth=res.target(Math.min(1024,limit,gl.getParameter(gl.MAX_TEXTURE_SIZE)));
      function upload(batches) {
        return batches.map(b=>({vertex:res.buffer(gl.ARRAY_BUFFER,b.vertices),
          index:res.buffer(gl.ELEMENT_ARRAY_BUFFER,b.indices), count:b.indices.length}));
      }
      const town=upload(model.town()), bike=upload(model.courier());
      const paint={};
      for (const route of Object.values(run.routes)) {
        const book={overview:upload(model.overview(route)), signs:route.junctions.map(j=>upload(model.signMarkings(j)))};
        for (const [mode,rules] of Object.entries(run.modes)) {
          book[mode]=route.stops.map((_,i)=>upload(model.markings(i,rules.tolerance[i],route)));
        }
        paint[route.id]=book;
      }
      function drawMesh(mesh,shaded) {
        for (const batch of mesh) {
          gl.bindBuffer(gl.ARRAY_BUFFER,batch.vertex);
          const stride=G.STRIDE*4;
          gl.vertexAttribPointer(0,3,gl.FLOAT,false,stride,0);
          if (shaded) {
            gl.vertexAttribPointer(1,3,gl.FLOAT,false,stride,12);
            gl.vertexAttribPointer(2,3,gl.FLOAT,false,stride,24);
            gl.vertexAttribPointer(3,1,gl.FLOAT,false,stride,44);
            gl.vertexAttribPointer(4,1,gl.FLOAT,false,stride,52);
          }
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,batch.index);
          gl.drawElements(gl.TRIANGLES,batch.count,gl.UNSIGNED_SHORT,0);
        }
      }
      let lightMatrix=M.identity(), previousSun=null;
      function draw(matrix,state,bicycle,sky,animate) {
        const [east,north,up]=sky.info.solar.directionENU, sun=[east,up,-north];
        gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
        gl.enableVertexAttribArray(0);
        if (up>0 && (!previousSun || previousSun.some((v,i)=>Math.abs(v-sun[i])>1e-5))) {
          const lightView=M.lookAt(M.add(model.centre,M.scale(sun,230)),model.centre);
          lightMatrix=M.multiply(M.ortho(-137,137,-137,137,55,405),lightView);
          gl.bindFramebuffer(gl.FRAMEBUFFER,depth.framebuffer);
          gl.viewport(0,0,depth.size,depth.size);
          gl.clearColor(1,1,1,1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
          gl.useProgram(cast.handle);
          gl.uniformMatrix4fv(cast.camera,false,lightMatrix);
          for (let i=1;i<5;i++) gl.disableVertexAttribArray(i);
          drawMesh(town,false); previousSun=sun;
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);
        gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
        gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,depth.color);
        gl.useProgram(ink.handle);
        gl.uniform1i(ink.shadow,0); gl.uniform1f(ink.texel,1/depth.size);
        gl.uniformMatrix4fv(ink.camera,false,matrix); gl.uniformMatrix4fv(ink.light,false,lightMatrix);
        gl.uniform3fv(ink.sun,sun); gl.uniform1f(ink.night,sky.info.solar.night); gl.uniform1f(ink.rain,sky.rain);
        gl.uniform1f(ink.roll,animate ? state.metres/(1.65*.73) : 0);
        for (let i=1;i<5;i++) gl.enableVertexAttribArray(i);
        const book=paint[run.routeOf(state).id];
        const trail=state.phase==='junction' ? book.signs[state.turns.length]
          : overview(state) ? book.overview : book[state.mode][state.leg];
        gl.uniform4f(ink.riderPose,0,0,0,1); drawMesh(town,true); drawMesh(trail,true);
        gl.uniform4f(ink.riderPose,bicycle.x,bicycle.z,bicycle.yaw,1.65); drawMesh(bike,true);
      }
      return {draw,limit,dispose:res.dispose};
    } catch (error) {
      res.dispose();
      throw error;
    }
  }

  function paintPlan(canvas,matrix,state,sky) {
    const c=canvas.getContext('2d');
    if (!c) return;
    const w=canvas.width, h=canvas.height, dark=sky.info.solar.night>.5;
    const point=p=>M.project([p[0],0,p[1]],matrix,w,h);
    const px=Math.hypot(matrix[0]*w/2,matrix[1]*h/2);
    function path(points) {
      c.beginPath();
      points.forEach((p,i)=>{ const a=point(p); if (i) c.lineTo(a.x,a.y); else c.moveTo(a.x,a.y); });
    }
    const {west,east,north,south}=model.bounds;
    c.clearRect(0,0,w,h); c.save(); path([[west,north],[east,north],[east,south],[west,south]]);
    c.closePath(); c.fillStyle=dark ? '#50645e' : '#c8c7a9'; c.fill(); c.clip();
    c.lineJoin='round'; c.lineCap='round';
    for (const p of model.parks) {
      path(p.ring); c.closePath(); c.fillStyle=p.id==='temple-site' ? '#a65e45' : '#80a578'; c.fill();
    }
    for (const extra of [1.8,0]) {
      c.strokeStyle=extra ? '#d7cab0' : '#526865';
      for (const road of model.roads) { path(road.points); c.lineWidth=(road.width+extra)*px; c.stroke(); }
    }
    const route=run.routeOf(state);
    if (state.phase==='junction') {
      run.nextJunction(state).options.forEach((o,i)=>{
        path(o.points); c.lineWidth=1.6*px; c.strokeStyle=model.exitColors[i]; c.stroke();
      });
    } else {
      const all=overview(state);
      const start=!all && state.leg ? route.stops[state.leg-1].metres : 0;
      const end=route.stops[all ? route.stops.length-1 : state.leg].metres;
      path(route.section(start,end)); c.lineWidth=1.45*px; c.strokeStyle='#ffcf7d'; c.stroke();
      for (const stop of all ? route.stops : [route.stops[state.leg]]) {
        const margin=all ? 1.5 : run.tolerance(state);
        path(route.section(stop.metres-margin,stop.metres+margin));
        c.lineWidth=5*px; c.strokeStyle='#70d6a5'; c.stroke();
      }
    }
    c.restore();
  }
  function mount(getSky) {
    const $=id=>document.getElementById(id), canvas=$('run-canvas'), plan=$('run-plan'), stage=$('run-stage');
    const landmarks=['temple','garden'].map(id=>{
      const [x,z]=map.project(map.places.find(p=>p.id===id).coordinate);
      return {element:$('run-label-'+id),point:[x,id==='temple' ? 9.3 : .5,z]};
    });
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    let follow=!motion.matches, gpu=null, matrix=null, wide=null, current=run.fresh();
    let width=0, height=0, ratio=0, planKey='', wideNorth='';
    let shownRoute=null, shownFork=null, signView=null, pins=[];
    function pin(element,point) {
      const pos=M.project(point,matrix,100,100);
      element.style.left=pos.x+'%'; element.style.top=pos.y+'%';
    }
    // Only rebuild the list of world anchors when their meaning (or the frame) changes.
    function setAnchors(route,fork) {
      shownRoute=route; shownFork=fork; matrix=null;
      signView=fork ? model.junctionCamera(width,height,fork) : null;
      $('run-north').style.transform=fork ? 'rotate(0deg)' : wideNorth;
      $('run-camera').disabled=Boolean(fork);
      pins=[];
      for (const marker of landmarks) {
        marker.element.hidden=Boolean(fork);
        if (!fork) pins.push(marker);
      }
      route.stops.forEach(({point},i)=>{
        const element=$('run-pin-'+i); element.hidden=Boolean(fork);
        if (!fork) pins.push({element,point:[point.x,.5,point.z]});
      });
      model.exitColors.forEach((color,i)=>{
        const element=$('run-sign-'+i), option=fork?.options[i];
        element.hidden=!option;
        if (option) {
          const [x,z]=option.points.at(-1);
          element.style.backgroundColor=color; element.style.color='#213f34';
          pins.push({element,point:[x,.28,z]});
        }
      });
    }
    function render(state=current) {
      current=state;
      if (!wide) return;
      const route=run.routeOf(state), fork=state.phase==='junction' ? run.nextJunction(state) : null;
      const position=route.sample(state.metres), sky=getSky();
      if (fork) {
        // At a shared node sample() faces down the next edge. Don't turn the bike
        // or change the street plate to the answer before the player chooses it.
        const incoming=route.sample(state.metres-.01);
        position.yaw=incoming.yaw; position.road=incoming.road;
      }
      const road=overview(state) ? null : position.road;
      const streetName=road?.chinese || '榕樹頭';
      if ($('run-road-zh').textContent!==streetName) {
        $('run-road-zh').textContent=streetName;
        $('run-road-en').textContent=road ? road.name.toUpperCase() : 'YUNG SHU TAU';
      }
      if (route!==shownRoute || fork!==shownFork) setAnchors(route,fork);
      const tracking=gpu && follow && !fork && !overview(state);
      const t=tracking ? Math.min(1,state.metres/16) : 0;
      const next=signView || (t ? model.trackingCamera(wide,route.sample(state.metres+4),t*t*(3-2*t)) : wide);
      if (next!==matrix) {
        matrix=next;
        for (const marker of pins) pin(marker.element,marker.point);
      }
      if (gpu) gpu.draw(matrix,state,position,sky,!motion.matches);
      else {
        const ink=fork ? 'sign'+state.turns.length : overview(state) ? 'all' : state.mode+state.leg;
        const key=[route.id,ink,sky.info.solar.night>.5].join('/');
        if (key!==planKey) { paintPlan(plan,matrix,state,sky); planKey=key; }
      }
      pin($('run-rider'),[position.x,gpu ? 6.2 : .5,position.z]);
    }
    function resize() {
      const rect=stage.getBoundingClientRect(), dpr=window.devicePixelRatio || 1;
      if (rect.width<=0 || rect.height<=0 || (width===rect.width && height===rect.height && ratio===dpr)) return;
      width=rect.width; height=rect.height; ratio=dpr;
      const [w,h]=renderer.bufferSize(width,height,Math.min(dpr,1.6),gpu?.limit || 4096);
      const active=gpu ? canvas : plan;
      active.width=w; active.height=h;
      wide=model.camera(width,height);
      const origin=M.project([0,0,0],wide,width,height), north=M.project([0,0,-1],wide,width,height);
      const angle=Math.atan2(north.x-origin.x,origin.y-north.y)*180/Math.PI;
      wideNorth='rotate('+angle+'deg)';
      shownRoute=null; planKey=''; render();
    }
    function display() {
      canvas.hidden=!gpu; plan.hidden=Boolean(gpu);
      $('run-camera').hidden=!gpu;
      $('run-map-kind').textContent=gpu ? '街區模型 · 3D' : '街區平面圖 · 2D';
      width=0; resize();
    }
    function initialize() {
      try {
        const gl=canvas.getContext('webgl',{alpha:true,depth:true,antialias:true});
        gpu=gl ? createGPU(gl) : null;
      } catch { gpu=null; }
      display();
    }
    canvas.addEventListener('webglcontextlost',event=>{ event.preventDefault(); gpu=null; display(); });
    canvas.addEventListener('webglcontextrestored',initialize);
    function cameraMode(value) {
      follow=value;
      $('run-camera').setAttribute('aria-pressed',String(follow));
      render();
    }
    $('run-camera').addEventListener('click',()=>cameraMode(!follow));
    motion.addEventListener('change',()=>cameraMode(!motion.matches));
    $('run-camera').setAttribute('aria-pressed',String(follow));
    window.addEventListener('resize',resize);
    if (window.ResizeObserver) new window.ResizeObserver(resize).observe(stage);
    initialize();
    return {render,get accelerated() { return Boolean(gpu); }};
  }
  const api={surface,shadow,createGPU,mount};
  if (local) module.exports=api;
  else PocketPlaces.districtView=api;
})();
