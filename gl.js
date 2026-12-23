"use strict";
/* WebGL2 공통 도구: 은하(galaxy.js)와 홈의 행성(orbit.js)이 함께 씀 */
const GLKit = (gl) => {
  gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
  /* 셰이더 준비는 브라우저가 뒤에서 함. 다 되었는지 물어보고, 될 때까지 그리지 않아 화면이 멈칫하지 않음 */
  const side = gl.getExtension("KHR_parallel_shader_compile"), made = [], ready_ = () => !side || gl.isContextLost() || made.every((p) => gl.getProgramParameter(p, side.COMPLETION_STATUS_KHR));
  function program(vs, fs, out) {
    const p = gl.createProgram();
    made.push(p);
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, "#version 300 es\nprecision highp float;\nprecision highp sampler2D;\n" + src);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    if (out) gl.transformFeedbackVaryings(p, out, gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(p);
    const u = {}, units = {};
    let ready = false;
    function check() {                                          // 처음 쓸 때 확인함: 그동안 브라우저가 여러 셰이더를 나란히 준비해 화면이 멈칫하지 않음
      ready = true;
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error("shader " + gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join(" ") + gl.getProgramInfoLog(p));
      for (let i = 0; i < (gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0); i++) {
      const info = gl.getActiveUniform(p, i), name = info.name.replace("[0]", "");
      u[name] = [gl.getUniformLocation(p, info.name), info.type];
      if (info.type === gl.SAMPLER_2D) units[name] = Object.keys(units).length;
      }
    }
    /* 이름으로 값을 넣음. 텍스처는 저절로 번호를 매김 */
    return (values = {}) => {
      ready || check();
      gl.useProgram(p);
      for (const k in values) {
        if (!u[k]) continue;
        const [at, type] = u[k], v = values[k];
        if (type === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + units[k]); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(at, units[k]); }
        else if (type === gl.INT) gl.uniform1i(at, v);
        else if (type === gl.FLOAT) typeof v === "number" ? gl.uniform1f(at, v) : gl.uniform1fv(at, v);
        else if (type === gl.FLOAT_VEC2) gl.uniform2fv(at, v);
        else if (type === gl.FLOAT_VEC3) gl.uniform3fv(at, v);
        else if (type === gl.FLOAT_VEC4) gl.uniform4fv(at, v);
        else if (type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(at, false, v);
        else if (type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(at, false, v);
      }
    };
  }
  /* 그림을 받는 곳. hdr: 1보다 밝은 빛도 담음 */
  function target(w, h, { hdr = true, depth = false, mips = false, wrap = false } = {}) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const tex = gl.createTexture(), fbo = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, mips ? 1 + Math.floor(Math.log2(Math.max(w, h))) : 1, hdr ? gl.RGBA16F : gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    let z = null;
    if (depth) {
      z = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, z);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z);
    }
    return { tex, w, h, use() { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, w, h); }, free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fbo); z && gl.deleteRenderbuffer(z); } };
  }
  const none = gl.createVertexArray();
  const QUAD = "out vec2 uv; void main() { uv = vec2(gl_VertexID == 1 ? 2 : 0, gl_VertexID == 2 ? 2 : 0); gl_Position = vec4(uv * 2.0 - 1.0, 0, 1); }";
  const full = () => { gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const NOISE = `
    float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
    float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
    float fbm(vec3 p, int n) { float a = .5, s = 0.0; for (int i = 0; i < n; i++) { s += a * noise(p); p = p * 2.03 + vec3(17.1, 9.2, 5.7); a *= .5; } return s; }`;
  /* 빛 번짐: 반씩 줄였다가(밝은 곳만) 다시 키우며 더함 */
  const down = program(QUAD, `uniform sampler2D tex; uniform vec2 px; uniform float cut; in vec2 uv; out vec4 o;
    vec3 t(float x, float y) { vec3 c = min(texture(tex, uv + px * vec2(x, y)).rgb, 24.0); return cut > 0.0 ? c * smoothstep(cut * .5, cut * 1.6, max(c.r, max(c.g, c.b))) : c; }
    void main() { o = vec4((t(0., 0.) * 4.0 + t(-1., -1.) + t(1., -1.) + t(-1., 1.) + t(1., 1.)) / 8.0, 1); }`);
  const rise = program(QUAD, `uniform sampler2D tex; uniform vec2 px; uniform float mixin; in vec2 uv; out vec4 o; vec3 t(float x, float y) { return texture(tex, uv + px * vec2(x, y)).rgb; }
    void main() { o = vec4((t(-2., 0.) + t(2., 0.) + t(0., -2.) + t(0., 2.) + 2.0 * (t(-1., 1.) + t(1., 1.) + t(-1., -1.) + t(1., -1.))) / 12.0 * mixin, 1); }`);
  function bloom(w, h, steps = 5) {
    const chain = Array.from({ length: steps }, (_, i) => target(w / 2 ** (i + 1), h / 2 ** (i + 1)));
    return {
      tex: chain[0].tex,
      free() { chain.forEach((c) => c.free()); },
      run(from, cut) {
        gl.disable(gl.BLEND);
        chain.forEach((c, i) => { const s = i ? chain[i - 1] : from; c.use(); down({ tex: s.tex, px: [1 / s.w, 1 / s.h], cut: i ? 0 : cut }); full(); });
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        for (let i = steps - 1; i > 0; i--) { chain[i - 1].use(); rise({ tex: chain[i].tex, px: [.5 / chain[i].w, .5 / chain[i].h], mixin: .8 }); full(); }
        gl.disable(gl.BLEND);
      },
    };
  }
  /* 필름처럼 밝은 곳을 눌러 담음 (ACES 근사) + 띠 현상 막는 미세한 알갱이 */
  const TONE = `vec3 film(vec3 x) { x = clamp(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0.0, 1.0); return pow(x, vec3(1.0 / 2.2)); }
    float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) - .5; }`;
  return { ready: ready_, program, target, full, bloom, QUAD, NOISE, TONE, none };
};
/* 흑체 온도(K) → 빛 색 0~1. 별 색을 눈대중이 아니라 온도로 정함 */
function starColor(k) {
  const t = k / 100, c = (v) => Math.max(0, Math.min(255, v)) / 255;
  return [t <= 66 ? 1 : c(329.7 * (t - 60) ** -.1332), t <= 66 ? c(99.47 * Math.log(t) - 161.12) : c(288.12 * (t - 60) ** -.0755), t >= 66 ? 1 : t <= 19 ? 0 : c(138.52 * Math.log(t - 10) - 305.04)].map((v) => v ** 1.6);      // 빛의 세기로
}
/* 한 장 그리는 간격(ms). 화면이 120Hz 라도 60장까지만, 배터리로 쓸 때는 30장까지만 */
const Pace = { battery: false, get busy() { return !document.hasFocus() ? 66 : 32; } };
/* 충전기를 빼거나 꽂으면 바로 바뀜 */
navigator.getBattery && navigator.getBattery().then((b) => { const see = () => { Pace.battery = !b.charging; dispatchEvent(new Event("pace")); }; see(); b.addEventListener("chargingchange", see); }, () => {});
