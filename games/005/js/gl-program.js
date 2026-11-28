(function (root) {
  'use strict';
  // WebGL 1 requires matching varying and shared-uniform precision in both stages.
  root.CupGLProgram = function (gl, vertexSource, fragmentSource) {
    const format=gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT);
    const header='precision '+(format && format.precision ? 'highp' : 'mediump')+' float;\nprecision mediump int;\n';
    const program=gl.createProgram(), shaders=[];
    try {
      for (const [type,source] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]) {
        const shader=gl.createShader(type);
        shaders.push(shader);
        gl.shaderSource(shader,header+source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program,shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      return program;
    } catch (error) {
      gl.deleteProgram(program);
      throw error;
    } finally {
      for (const shader of shaders) gl.deleteShader(shader);
    }
  };
})(globalThis);
