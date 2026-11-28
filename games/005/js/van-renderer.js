(function (root) {
  'use strict';
  const M=root.CupMath, S=root.VanScene, game=root.LastOrders, identity=M.identity();
  const vert=`
    attribute vec3 aPosition, aNormal, aColor;
    attribute vec2 aUV;
    uniform mat4 uView, uModel;
    varying vec3 vWorld, vNormal, vColor;
    varying vec2 vUV;
    void main() {
      vec4 p=uModel*vec4(aPosition,1.0);
      gl_Position=uView*p;
      vWorld=p.xyz;
      vNormal=(uModel*vec4(aNormal,0.0)).xyz;
      vColor=aColor;
      vUV=aUV;
    }`;
  const frag=`
    uniform sampler2D uSigns;
    uniform float uDay, uWarm, uBrake;
    uniform vec3 uCab, uSun;
    varying vec3 vWorld, vNormal, vColor;
    varying vec2 vUV;
    void main() {
      vec3 n=normalize(vNormal);
      // At dusk it is the bright sector of SKY that lights the street. Do
      // not shine direct light up from a sun that has already set.
      float skyKey=max(0.0,dot(n,vec3(uSun.x,max(0.0,uSun.y),uSun.z)));
      float cityKey=max(0.0,dot(n,normalize(vec3(-0.58,0.67,0.74))));
      float key=mix(cityKey,skyKey,uDay);
      float sky=0.5+0.5*n.y;
      vec3 ambient=mix(vec3(0.49,0.54,0.69),vec3(0.69,0.72,0.78),uDay);
      vec3 sun=mix(vec3(0.32,0.35,0.37),vec3(0.64,0.42,0.24),uWarm);
      vec3 color=vColor*(ambient+0.13*sky+sun*key);
      if (vUV.x>=0.0) {
        vec3 lettering=texture2D(uSigns,vUV).rgb;
        color=lettering*(0.91+0.09*key)+vec3(0.025,0.012,0.003);
      } else if (vUV.x < -5.5) {
        color=mix(vec3(0.54,0.13,0.09),vec3(1.0,0.31,0.14),uBrake);
      } else if (vUV.x < -4.5) {
        vec2 grid=vec2(vWorld.x*0.51,vWorld.z*0.86);
        grid.x+=0.5*mod(floor(grid.y),2.0);
        vec2 seam=abs(fract(grid)-0.5);
        float joint=smoothstep(0.47,0.5,max(seam.x,seam.y));
        color*=1.0-0.10*joint;
      } else if (vUV.x < -3.5) {
        float crossfall=exp(-0.13*abs(vWorld.z+3.0));
        float pools=pow(0.5+0.5*cos((vWorld.x+1.0)*0.42),4.0);
        color+=crossfall*pools*(1.0-uDay*0.6)*vec3(0.14,0.082,0.028);
        vec2 travel=vec2(cos(uCab.z),-sin(uCab.z)), rel=vWorld.xz-uCab.xy;
        float ahead=dot(rel,travel)-2.45, across=abs(dot(rel,vec2(-travel.y,travel.x)));
        float cone=1.0-smoothstep(0.12,0.46+0.15*max(0.0,ahead),abs(across-0.72));
        float beam=smoothstep(0.0,0.7,ahead)*(1.0-smoothstep(1.5,11.0,ahead))*cone;
        color+=vec3(0.47,0.34,0.15)*beam*(1.0-0.65*uDay);
      } else if (vUV.x < -2.5) {
        color=mix(color,vColor,0.87)+0.045;
      } else if (vUV.x < -1.5 && abs(n.y)<0.25 && vWorld.y>2.8) {
        vec2 coord=vec2(dot(vWorld.xz,vec2(n.z,-n.x))/2.1,vWorld.y/3.05);
        vec2 pane=fract(coord);
        float opening=step(0.16,pane.x)*step(pane.x,0.84)*step(0.23,pane.y)*step(pane.y,0.84);
        float lamp=step(2.0,mod(floor(coord.x)*3.0+floor(coord.y)*5.0,7.0));
        vec3 dark=mix(vec3(0.12,0.23,0.27),vec3(0.35,0.49,0.53),uDay);
        vec3 lit=mix(vec3(1.0,0.72,0.40),vec3(0.96,0.79,0.58),uDay);
        vec3 paneColor=mix(dark,lit,lamp*(1.0-0.55*uDay));
        paneColor*=0.78+0.22*step(0.037,abs(pane.x-0.5));
        color=mix(color,paneColor,opening);
        color*=0.86+0.14*smoothstep(0.0,0.1,pane.y);
      }
      float haze=0.67*smoothstep(27.0,120.0,-vWorld.z);
      vec3 mist=mix(vec3(0.26,0.35,0.45),vec3(0.75,0.63,0.58),uDay);
      gl_FragColor=vec4(mix(color,mist,haze),1.0);
    }`;
  const shops=[
    ['茶餐廳','CHA CHAAN TENG','#a8422a','#fff0c7'],
    ['冰　室','BING SUTT','#eee3c4','#285548'],
    ['鮮　花','FLOWER STALL','#35644e','#f8cda5'],
    ['粥　麵','CONGEE & NOODLES','#c4cda4','#294d43'],
    ['祥　記','PROVISIONS','#69454c','#ffe1bb'],
    ['夜更速遞','CURL CLUB','#f7dfaa','#93412c'],
    ['收　貨','DELIVERY BAY','#286652','#fff0b9']
  ];
  function signAtlas(gl,texture,course) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=512;
    gl.bindTexture(gl.TEXTURE_2D,texture);
    const ctx=canvas.getContext('2d');
    if (ctx) {
      const w=canvas.width/S.atlasCols,h=canvas.height/S.atlasRows;
      const street=course.street.nameEN.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());
      const plate=root.CupWeather.streetSignSpec;
      const signs=[...shops,[course.street.nameZH,street,plate.background,plate.foreground]];
      signs.forEach(([zh,en,bg,fg],i)=>{
        const x=i%S.atlasCols*w,y=Math.floor(i/S.atlasCols)*h;
        ctx.fillStyle=bg;ctx.fillRect(x,y,w,h);
        ctx.fillStyle=fg;ctx.fillRect(x+3,y+3,w-6,1.5);ctx.fillRect(x+3,y+h-4,w-6,1.5);
        ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.font='bold 31px "Microsoft JhengHei", sans-serif';ctx.fillText(zh,x+w/2,y+23,w-14);
        ctx.font='bold 13px Arial, sans-serif';ctx.fillText(en,x+w/2,y+49,w-14);
      });
      ['雲吞麵','茶餐廳'].forEach((name,index)=>{
        const x=index*w,y=4*h;
        ctx.fillStyle=index?'#eee0b4':'#a93931';ctx.fillRect(x,y,w,h);
        ctx.fillStyle=index?'#245d4d':'#fff1c9';ctx.textAlign='center';
        ctx.save();ctx.translate(x+w/2,y);ctx.scale(10,1);
        ctx.font='bold 17px "Microsoft JhengHei", sans-serif';
        [...name].forEach((letter,i)=>ctx.fillText(letter,0,11+i*21));
        ctx.restore();
      });
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
    } else {
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([239,219,178,255]));
    }
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  class VanRenderer {
    constructor(canvas) {
      this.canvas=canvas;
      const gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true});
      if (!gl) throw new Error('WebGL unavailable');
      this.gl=gl;
      const program=root.CupGLProgram(gl,vert,frag);
      gl.useProgram(program);
      this.attributes=['aPosition','aNormal','aColor','aUV'].map(key=>gl.getAttribLocation(program,key));
      this.u={};
      for (const key of ['View','Model','Signs','Day','Warm','Sun','Brake','Cab']) this.u[key]=gl.getUniformLocation(program,'u'+key);
      gl.uniform1i(this.u.Signs,0);
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
      gl.clearColor(0,0,0,0);
      for (const loc of this.attributes) gl.enableVertexAttribArray(loc);
      this.texture=gl.createTexture();
      this.buffers={};
      this.upload('van',S.van()); this.upload('marker',S.marker());
      this.resize();
    }
    upload(name,mesh) {
      const gl=this.gl, buffers=this.buffers[name] || {vertices:gl.createBuffer(),indices:gl.createBuffer()};
      gl.bindBuffer(gl.ARRAY_BUFFER,buffers.vertices);
      gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffers.indices);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
      buffers.count=mesh.indices.length;
      this.buffers[name]=buffers;
    }
    draw(name,model=identity) {
      const gl=this.gl,b=this.buffers[name];
      gl.uniformMatrix4fv(this.u.Model,false,model);
      gl.bindBuffer(gl.ARRAY_BUFFER,b.vertices);
      this.attributes.forEach((location,i)=>gl.vertexAttribPointer(location,i===3?2:3,gl.FLOAT,false,root.CupMeshes.STRIDE*4,i*12));
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b.indices);
      gl.drawElements(gl.TRIANGLES,b.count,gl.UNSIGNED_SHORT,0);
    }
    resize() {
      const gl=this.gl,canvas=this.canvas,width=canvas.clientWidth,height=canvas.clientHeight;
      if (!(width>0 && height>0)) return;
      const ratio=Math.min(root.devicePixelRatio || 1,1.5,1440/width,850/height);
      const w=Math.max(1,Math.round(width*ratio)), h=Math.max(1,Math.round(height*ratio));
      if (canvas.width!==w || canvas.height!==h) { canvas.width=w;canvas.height=h; }
      gl.viewport(0,0,w,h);
      this.width=w;this.height=h;
    }
    render(run,reduced) {
      const gl=this.gl,w=this.width,h=this.height;
      if (!w || !h) return;
      const course=game.courses[run.index], s=game.settings(run.index,run.pace);
      if (this.course!==course) {
        this.upload('block',S.block(course).mesh);
        signAtlas(gl,this.texture,course); this.course=course; this.halfBay=null;
        gl.uniform3fv(this.u.Sun,course.sun);
        gl.uniform1f(this.u.Day,course.lighting.daylight);gl.uniform1f(this.u.Warm,course.lighting.warmth);
      }
      if (this.halfBay!==s.halfBay) { this.upload('bay',S.bay(course,s.halfBay)); this.halfBay=s.halfBay; }
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const preview=run.phase==='ready', metres=preview ? s.target-3.8 : run.distance;
      const p=course.pose(metres);
      const delivered=run.result && run.result.grade!=='miss';
      let view=preview || delivered ? S.arrivalCamera(course,p,w,h) : S.camera(p,w,h);
      if (reduced && !preview && !delivered) {
        const mid=course.pose(s.target*0.55);
        // Fix the camera for the whole approach for players sensitive to tracking motion.
        const span=Math.max(26,(s.target+36)*h/w);
        const target=[mid.x,3,mid.z-2];
        view=M.multiply(M.ortho(-span*w/h/2,span*w/h/2,-span/2,span/2,0.2,230),M.lookAt(M.add(target,[10,14,32]),target));
      }
      gl.uniformMatrix4fv(this.u.View,false,view);
      gl.uniform3fv(this.u.Cab,[p.x,p.z,p.yaw]);
      gl.uniform1f(this.u.Brake,run.phase==='braking' || run.result ? 1 : 0);
      this.draw('block'); this.draw('bay');
      if (run.phase==='driving' || run.phase==='braking') {
        const mark=course.pose(metres+game.stoppingDistance(run.speed,s.brake));
        this.draw('marker',M.multiply(M.translation(mark.x,0,mark.z),M.rotateY(mark.yaw)));
      }
      const model=M.multiply(M.translation(p.x,0.15,p.z),M.rotateY(p.yaw));
      const noseDip=!reduced && run.phase==='braking' ? -0.035*Math.sin(Math.PI*run.speed/s.speed) : 0;
      this.draw('van',noseDip ? M.multiply(model,M.rotateZ(noseDip)) : model);
    }
  }
  root.VanRenderer=VanRenderer;
})(globalThis);
